import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CelestialBody } from './CelestialBody';
import { SolarSystemData, CometDataList, SpacecraftDataList } from './SolarSystemData';
import { ConstellationManager } from './ConstellationManager';
import { Comet } from './Comet';
import { Spacecraft } from './Spacecraft';
import { TextureGenerator } from './TextureGenerator';
import { EventBus } from './EventBus';
import { PreferencesManager } from './PreferencesManager';
import { computeKeplerianState, KeplerianState, solveKepler } from './MathUtils';
import { i18n } from '../i18n';
import {
    buildAsteroidBelt,
    buildKuiperBelt,
    buildHabitableZone,
    buildEclipticGrid,
    buildStarfield,
    StarfieldHandle
} from './BeltBuilder';
import { createSpaceEnvironmentMap, EnvironmentMapHandle } from './EnvironmentMapGenerator';
import { LineBatcher } from './LineBatcher';

/** WebGL2 canvas/context pair acquired during boot capability probing, adopted by the renderer. */
export interface BootWebGLContext {
    canvas: HTMLCanvasElement;
    context: WebGL2RenderingContext;
}

export type SpacecraftJourneyPhase =
    | 'launch'
    | 'transfer'
    | 'cruise'
    | 'orbit'
    | 'return'
    | 'interstellar'
    | 'arrived'
    | 'ended';

export interface SpacecraftJourneyState {
    spacecraftName: string;
    spacecraft: Spacecraft;
    startMs: number;
    endMs: number;
    endsAtMissionEnd: boolean;
    calmSolarFrame: boolean;
    splitMs: number | null;
    splitProgress: number;
    holdDuration: number;
    duration: number;
    elapsed: number;
    progress: number;
    isPaused: boolean;
    isComplete: boolean;
    restoreTimeScale: number;
    userTookCamera: boolean;
    phase: SpacecraftJourneyPhase;
}

let pointLightReversedDepthPatched = false;

/**
 * Three.js r181 flips `texture2DCompare` and clears shadow maps to 0 when `reversedDepthBuffer`
 * is active, but `MeshDistanceMaterial` (`distanceRGBA_frag`) and `getPointShadow` still encode
 * linear distance as `0 = near, 1 = far`. Inverting `dist` and `dp` under `#ifdef USE_REVERSED_DEPTH_BUFFER`
 * keeps `PointLightShadow` working identically under both reversed-Z and standard/logarithmic depth.
 */
function patchPointLightReversedDepthShader(): void {
    if (pointLightReversedDepthPatched) return;
    pointLightReversedDepthPatched = true;
    const chunk = (THREE as any).ShaderChunk;
    const lib = (THREE as any).ShaderLib;
    if (chunk && typeof chunk.distanceRGBA_frag === 'string' && !chunk.distanceRGBA_frag.includes('USE_REVERSED_DEPTH_BUFFER')) {
        const patched = chunk.distanceRGBA_frag.replace(
            'dist = saturate( dist );',
            'dist = saturate( dist );\n\t#ifdef USE_REVERSED_DEPTH_BUFFER\n\tdist = 1.0 - dist;\n\t#endif'
        );
        chunk.distanceRGBA_frag = patched;
        if (lib?.distanceRGBA) {
            lib.distanceRGBA.fragmentShader = patched;
        }
    }
    if (chunk && typeof chunk.shadowmap_pars_fragment === 'string' && !chunk.shadowmap_pars_fragment.includes('dp = 1.0 - dp;')) {
        chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(
            'dp += shadowBias;',
            'dp += shadowBias;\n\t\t\t#ifdef USE_REVERSED_DEPTH_BUFFER\n\t\t\tdp = 1.0 - dp;\n\t\t\t#endif'
        );
    }
}

export class SceneManager {
    container: HTMLElement;
    private bootWebGL: BootWebGLContext | null = null;
    lineBatcher: LineBatcher | null = null;
    scene: THREE.Scene;
    camera!: THREE.PerspectiveCamera;
    renderer!: THREE.WebGLRenderer;
    composer!: EffectComposer;
    bloomPass!: UnrealBloomPass;
    private outputPass!: OutputPass;
    controls!: OrbitControls;
    clock: THREE.Clock;
    planets: CelestialBody[];
    comets: Comet[];
    spacecrafts: Spacecraft[];
    timeScale: number;
    showOrbits: boolean;
    showMoons: boolean;
    showComets: boolean;
    showSpacecrafts: boolean;
    showMeteors: boolean;
    showTrails: boolean;
    focusedBody: CelestialBody | Comet | Spacecraft | null;
    surfaceViewBody: CelestialBody | null;
    focusedStar: THREE.Object3D | null = null;
    focusedConstellation: string | null = null;
    constellationDistance: number = 20000;
    starMeshes: THREE.Object3D[];
    constellationManager: ConstellationManager;
    previousBodyPosition: THREE.Vector3 | null;
    asteroidBelt: THREE.InstancedMesh | null;
    kuiperBelt: THREE.InstancedMesh | null;
    showAsteroids: boolean;
    showKuiperBelt: boolean;
    showDwarfPlanets: boolean;
    showHabitableZone: boolean;
    showEclipticGrid: boolean;
    showConstellations: boolean;
    realisticLighting: boolean;
    showAxes: boolean;
    realisticDistances: boolean = false;
    realSizeRatio: number = 1.0;

    ambientLight: THREE.AmbientLight;
    pointLight: THREE.PointLight;
    private onResizeBound: () => void = () => {};
    private onOrientationChangeBound: () => void = () => {};
    private onSurfacePointerDownBound: (e: PointerEvent) => void = () => {};
    private onSurfacePointerMoveBound: (e: PointerEvent) => void = () => {};
    private onSurfacePointerUpBound: () => void = () => {};
    private isSurfaceDragging: boolean = false;
    private surfaceLastX: number = 0;
    private surfaceLastY: number = 0;
    private surfaceYaw: number = 0;
    private surfacePitch: number = 0.22; // ~12.6 deg above local horizon

    habitableZoneMesh: THREE.Mesh | null;
    eclipticGridMesh: THREE.PolarGridHelper | null;
    private starfieldHandle: StarfieldHandle | null = null;
    private envMapHandle: EnvironmentMapHandle | null = null;
    private lastFreeZoomTarget = new THREE.Vector3(Infinity, Infinity, Infinity);

    simDate: Date;
    baseDate: Date;
    tourMode: boolean;
    tourTargets: string[];
    tourIndex: number;
    tourTimer: number;
    tourInterval: number;

    measureMode: boolean;
    measureTargetA: CelestialBody | Comet | Spacecraft | null;
    measureTargetB: CelestialBody | Comet | Spacecraft | null;
    measureLine: THREE.Line | null;
    measureLabel: THREE.Sprite | null;
    currentMeasureDistance: {
        distanceScale: number;
        distanceAUVal: number;
        distanceMkmVal: number;
        distanceAU: string;
        distanceMkm: string;
        unitAU: string;
        unitMkm: string;
    } | null = null;
    onTimeScaleChange?: (newScale: number) => void;
    spacecraftJourney: SpacecraftJourneyState | null = null;
    onJourneyStateChange?: (state: SpacecraftJourneyState | null) => void;
    private isInternalJourneySync: boolean = false;
    private unregisterI18n?: () => void;
    private shadowFrameCounter: number = 0;
    private lastShadowSimTime: number = NaN;
    private lastShadowCasterMask: number = -1;
    private lastUpdatedSimTime: number = NaN;
    private lastUpdatedRealisticDistances: boolean = false;
    private lastMeasureRoundedAU: number = NaN;
    private lastMeasureTargetA: any = null;
    private lastMeasureTargetB: any = null;
    maxFps: number = 0;
    adaptiveResolution: boolean = true;
    private basePixelRatio: number = 1;
    private currentPixelRatio: number = 1;
    private isMobileDevice: boolean = false;
    private smoothedFrameMs: number = 16.67;
    private adaptiveSampleCount: number = 0;
    private adaptiveCooldownFrames: number = 0;
    private adaptiveStepUpFrames: number = 0;
    private lastAsteroidBeltRotY: number = 0;
    private lastKuiperBeltRotY: number = 0;
    private renderDirty: boolean = true;
    private idleAccumulatedTime: number = 0;
    private lastRenderedCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
    private lastRenderedCamQuat = new THREE.Quaternion(Infinity, Infinity, Infinity, Infinity);

    cameraTransition: {
        startPos: THREE.Vector3;
        endPos: THREE.Vector3;
        startTarget: THREE.Vector3;
        endTarget: THREE.Vector3;
        targetBody?: CelestialBody | Comet | Spacecraft | null;
        endOffset?: THREE.Vector3;
        progress: number;
        duration: number;
    } | null = null;

    private static readonly _vPos = new THREE.Vector3();
    private static readonly _vDelta = new THREE.Vector3();
    private static readonly _vLocalPos = new THREE.Vector3();
    private static readonly _vCamPos = new THREE.Vector3();
    private static readonly _vPlanetPos = new THREE.Vector3();
    private static readonly _vLookTarget = new THREE.Vector3();
    private static readonly _vPosA = new THREE.Vector3();
    private static readonly _vPosB = new THREE.Vector3();
    private static readonly _vMid = new THREE.Vector3();
    private static readonly _vOffset = new THREE.Vector3();
    private static readonly _vLocalUp = new THREE.Vector3();
    private static readonly _vZenith = new THREE.Vector3();
    private static readonly _vEast = new THREE.Vector3();
    private static readonly _vNorthTangent = new THREE.Vector3();
    private static readonly _vAuA = new THREE.Vector3();
    private static readonly _vAuB = new THREE.Vector3();
    private static readonly _vOldFocusPos = new THREE.Vector3();
    private static readonly _vOldTransPos = new THREE.Vector3();
    private static readonly _vJourneyPos = new THREE.Vector3();
    private static readonly _vJourneyTarget = new THREE.Vector3();
    private static readonly _vJourneyOffset = new THREE.Vector3();
    private static readonly _vJourneyEarth = new THREE.Vector3();
    private static readonly _vJourneyDesiredCam = new THREE.Vector3();
    private static readonly _keplerState: KeplerianState = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 };

    public static readonly EARTH_YEAR_SIM_SECONDS = (2 * Math.PI) / 0.5;
    public static readonly DAYS_PER_YEAR = 365.25;

    public static readonly SPEED_PRESETS = {
        realTime: (1 / 86400) * ((2 * Math.PI) / 0.5) / 365.25,
        oneHour: (1 / 24) * ((2 * Math.PI) / 0.5) / 365.25,
        oneDay: 1.0 * ((2 * Math.PI) / 0.5) / 365.25,
        oneWeek: 7.0 * ((2 * Math.PI) / 0.5) / 365.25,
        oneMonth: (365.25 / 12) * ((2 * Math.PI) / 0.5) / 365.25
    };

    public static readonly REALISTIC_TIME_SCALE = SceneManager.SPEED_PRESETS.oneDay;
    public static readonly DEFAULT_TIME_SCALE = SceneManager.SPEED_PRESETS.realTime;

    public static daysPerSecondToTimeScale(daysPerSec: number): number {
        return (daysPerSec * SceneManager.EARTH_YEAR_SIM_SECONDS) / SceneManager.DAYS_PER_YEAR;
    }

    public static timeScaleToDaysPerSecond(timeScale: number): number {
        return (timeScale * SceneManager.DAYS_PER_YEAR) / SceneManager.EARTH_YEAR_SIM_SECONDS;
    }

    public getFormattedTimeSpeed(scale: number = this.timeScale): string {
        const isEn = i18n.currentLanguage === 'en';
        if (scale === 0) {
            return isEn ? 'Paused' : (i18n.t('controls.speedPresets.paused') || 'Paused');
        }
        if (scale <= SceneManager.SPEED_PRESETS.realTime * 1.5) {
            return isEn ? 'Real-Time (1:1)' : (i18n.t('controls.speedPresets.realTime') || 'Real-Time (1:1)');
        }
        const fmt = (val: number) => isEn
            ? val.toFixed(1)
            : i18n.formatNumber(val, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

        const daysPerSec = SceneManager.timeScaleToDaysPerSecond(scale);
        const hoursPerSec = daysPerSec * 24;
        if (daysPerSec < 0.9) {
            if (hoursPerSec < 0.1) {
                const minsPerSec = hoursPerSec * 60;
                const minUnitVal = i18n.t('controls.speedUnits.minPerSec');
                const unit = isEn
                    ? 'min/s'
                    : (minUnitVal && minUnitVal !== 'controls.speedUnits.minPerSec' ? minUnitVal : 'min/s');
                return `${fmt(minsPerSec)} ${unit}`;
            }
            const unit = isEn ? 'hr/s' : (i18n.t('controls.speedUnits.hrPerSec') || 'hr/s');
            return `${fmt(hoursPerSec)} ${unit}`;
        }
        if (daysPerSec >= 0.9 && daysPerSec < 6.5) {
            const unit = isEn ? 'day/s' : (i18n.t('controls.speedUnits.dayPerSec') || 'day/s');
            return `${fmt(daysPerSec)} ${unit}`;
        }
        if (daysPerSec >= 6.5 && daysPerSec < 27) {
            const weeksPerSec = daysPerSec / 7;
            const unit = isEn ? 'wk/s' : (i18n.t('controls.speedUnits.wkPerSec') || 'wk/s');
            return `${fmt(weeksPerSec)} ${unit}`;
        }
        const monthsPerSec = daysPerSec / (SceneManager.DAYS_PER_YEAR / 12);
        const unit = isEn ? 'mo/s' : (i18n.t('controls.speedUnits.moPerSec') || 'mo/s');
        return `${fmt(monthsPerSec)} ${unit}`;
    }

    constructor(container: HTMLElement, bootWebGL: BootWebGLContext | null = null) {
        this.container = container;
        this.bootWebGL = bootWebGL;
        this.scene = new THREE.Scene();
        this.clock = new THREE.Clock();
        this.planets = [];
        this.comets = [];
        this.spacecrafts = [];
        this.timeScale = SceneManager.DEFAULT_TIME_SCALE;
        this.showOrbits = PreferencesManager.get('showOrbits');
        this.showMoons = PreferencesManager.get('showMoons');
        this.showComets = PreferencesManager.get('showComets');
        this.showSpacecrafts = PreferencesManager.get('showSpacecraft');
        this.showMeteors = PreferencesManager.get('showMeteors');
        this.showTrails = PreferencesManager.get('showTrails');
        this.focusedBody = null;
        this.surfaceViewBody = null;
        this.focusedStar = null;
        this.focusedConstellation = null;
        this.constellationDistance = 20000;
        this.starMeshes = [];
        this.previousBodyPosition = null;
        this.asteroidBelt = null;
        this.kuiperBelt = null;
        this.showAsteroids = PreferencesManager.get('showAsteroids');
        this.showKuiperBelt = PreferencesManager.get('showKuiperBelt');
        this.showDwarfPlanets = PreferencesManager.get('showDwarfPlanets');
        this.showHabitableZone = PreferencesManager.get('showHabitableZone');
        this.showEclipticGrid = PreferencesManager.get('showEclipticGrid');
        this.showConstellations = PreferencesManager.get('showConstellations');
        this.realisticLighting = PreferencesManager.get('realisticLighting');
        this.showAxes = PreferencesManager.get('showAxes');
        this.realisticDistances = PreferencesManager.get('realisticDistances');

        this.ambientLight = new THREE.AmbientLight();
        this.pointLight = new THREE.PointLight();

        this.habitableZoneMesh = null;
        this.eclipticGridMesh = null;

        this.simDate = new Date();
        this.baseDate = new Date(Date.UTC(2000, 0, 1, 12, 0, 0)); // J2000 epoch
        this.tourMode = false;
        this.tourTargets = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
        this.tourIndex = 0;
        this.tourTimer = 0;
        this.tourInterval = 12;

        this.measureMode = PreferencesManager.get('measureMode');
        this.maxFps = Number(PreferencesManager.get('maxFps')) || 0;
        this.adaptiveResolution = PreferencesManager.get('adaptiveResolution') ?? true;
        this.measureTargetA = null;
        this.measureTargetB = null;
        this.measureLine = null;
        this.measureLabel = null;

        this.constellationManager = new ConstellationManager(this.scene);

        this.init();
    }

    setMaxFps(fps: number) {
        const clamped = Math.max(0, Math.floor(Number(fps) || 0));
        this.maxFps = clamped;
        PreferencesManager.set('maxFps', clamped);
    }

    setAdaptiveResolution(enabled: boolean) {
        this.adaptiveResolution = Boolean(enabled);
        PreferencesManager.set('adaptiveResolution', this.adaptiveResolution);
        if (!this.adaptiveResolution && this.currentPixelRatio !== this.basePixelRatio) {
            this.applyPixelRatio(this.basePixelRatio);
        }
    }

    private getSimTimePassed(): number {
        const yearsSince2000 = (this.simDate.getTime() - this.baseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        return yearsSince2000 * SceneManager.EARTH_YEAR_SIM_SECONDS;
    }

    private syncBelts(simTimePassed: number, forceMatrix: boolean = false) {
        const twoPi = Math.PI * 2;
        if (this.asteroidBelt && (forceMatrix || this.showAsteroids)) {
            this.asteroidBelt.rotation.y = (((0.05 * simTimePassed) % twoPi) + twoPi) % twoPi;
            if (forceMatrix || Math.abs(this.asteroidBelt.rotation.y - this.lastAsteroidBeltRotY) >= 1e-4) {
                this.lastAsteroidBeltRotY = this.asteroidBelt.rotation.y;
                this.asteroidBelt.updateMatrix?.();
                this.asteroidBelt.updateMatrixWorld?.(true);
            }
        }
        if (this.kuiperBelt && (forceMatrix || this.showKuiperBelt)) {
            this.kuiperBelt.rotation.y = (((0.01 * simTimePassed) % twoPi) + twoPi) % twoPi;
            if (forceMatrix || Math.abs(this.kuiperBelt.rotation.y - this.lastKuiperBeltRotY) >= 1e-4) {
                this.lastKuiperBeltRotY = this.kuiperBelt.rotation.y;
                this.kuiperBelt.updateMatrix?.();
                this.kuiperBelt.updateMatrixWorld?.(true);
            }
        }
    }

    private static rotatePlanarOffsetForJump(oldPos: THREE.Vector3, newPos: THREE.Vector3, offset: THREE.Vector3) {
        const oldPlanarSq = oldPos.x * oldPos.x + oldPos.z * oldPos.z;
        const newPlanarSq = newPos.x * newPos.x + newPos.z * newPos.z;
        if (oldPlanarSq <= 1e-4 || newPlanarSq <= 1e-4) return;
        const dTheta = Math.atan2(newPos.z, newPos.x) - Math.atan2(oldPos.z, oldPos.x);
        if (Math.abs(dTheta) <= 1e-7) return;
        const cosA = Math.cos(dTheta);
        const sinA = Math.sin(dTheta);
        const ox = offset.x;
        const oz = offset.z;
        offset.x = ox * cosA - oz * sinA;
        offset.z = ox * sinA + oz * cosA;
    }

    private refreshAllLODs() {
        if (!this.camera) return;
        const camPos = this.camera.position;
        const focusedSpacecraftParent: CelestialBody | null =
            (this.focusedBody && this.spacecrafts.includes(this.focusedBody as Spacecraft))
                ? ((this.focusedBody as any).parentCelestialBody ?? null)
                : null;
        for (let i = 0; i < this.planets.length; i++) {
            const planet = this.planets[i];
            planet.hasShadowCastingChild = focusedSpacecraftParent !== null && (
                focusedSpacecraftParent === planet ||
                (Array.isArray(planet.moons) && planet.moons.includes(focusedSpacecraftParent))
            );
            const isFocused = this.focusedBody === planet ||
                this.surfaceViewBody === planet ||
                planet.hasShadowCastingChild ||
                (this.focusedBody !== null && Array.isArray(planet.moons) && planet.moons.includes(this.focusedBody as any));
            planet.updateLOD?.(camPos, isFocused);
        }
        if (this.showComets) {
            for (let i = 0; i < this.comets.length; i++) {
                const comet = this.comets[i];
                comet.updateLOD?.(camPos, this.focusedBody === comet);
            }
        }
        if (this.showSpacecrafts) {
            for (let i = 0; i < this.spacecrafts.length; i++) {
                const sc = this.spacecrafts[i];
                sc.updateLOD?.(camPos, this.focusedBody === sc);
            }
        }
    }

    private finalizeEphemerisSync() {
        this.refreshAllLODs();
        this.scene.updateMatrixWorld?.(true);
        if (this.lineBatcher && this.camera && this.controls) {
            this.lineBatcher.invalidateDynamic?.();
            const rebaseDistance = Math.max(1e-4, this.camera.position.distanceTo(this.controls.target) * 0.25);
            this.lineBatcher.sync(this.camera.position, rebaseDistance);
        }
        this.lastShadowSimTime = NaN;
        this.renderDirty = true;
        if (this.renderer?.shadowMap) {
            this.renderer.shadowMap.needsUpdate = true;
        }
        if (this.measureMode) {
            this.updateMeasurement();
        }
    }

    setSimDate(newDate: Date) {
        if (!this.isInternalJourneySync && this.spacecraftJourney) {
            this.stopSpacecraftJourney(false);
        }
        let hasOldFocusedPos = false;
        if (this.focusedBody?.mesh) {
            (this.focusedBody as CelestialBody).ensureTransformUpToDate?.();
            this.focusedBody.mesh.updateWorldMatrix?.(true, false);
            this.focusedBody.mesh.getWorldPosition(SceneManager._vOldFocusPos);
            hasOldFocusedPos = true;
        }
        let hasOldTransitionPos = false;
        if (this.cameraTransition?.targetBody?.mesh) {
            (this.cameraTransition.targetBody as CelestialBody).ensureTransformUpToDate?.();
            this.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false);
            this.cameraTransition.targetBody.mesh.getWorldPosition(SceneManager._vOldTransPos);
            hasOldTransitionPos = true;
        }

        // Clear motion trails across all planets, dwarf planets, and moons before jumping epochs
        // so pre-jump orbital trail arcs and cross-system chord lines are never left behind.
        this.planets.forEach(planet => {
            planet.clearTrail?.();
        });

        this.simDate = new Date(newDate.getTime());
        this.spacecrafts.forEach(sc => sc.setFocusedPreview?.(false));
        this.syncEphemeris(false);

        const isUnlaunchedSpacecraft = (target: any): target is Spacecraft =>
            Boolean(
                target &&
                this.spacecrafts.includes(target as Spacecraft) &&
                (target as Spacecraft).baseGroup &&
                !(target as Spacecraft).baseGroup.visible
            );

        if (isUnlaunchedSpacecraft(this.focusedBody)) {
            const sc = this.focusedBody;
            const fallbackName =
                (sc as any).parentCelestialBody?.data?.name ||
                sc.data?.targetBody ||
                'Earth';
            this.focusOnBody(fallbackName, false);
        } else if (this.cameraTransition?.targetBody && isUnlaunchedSpacecraft(this.cameraTransition.targetBody)) {
            const sc = this.cameraTransition.targetBody;
            const fallbackName =
                (sc as any).parentCelestialBody?.data?.name ||
                sc.data?.targetBody ||
                'Earth';
            this.focusOnBody(fallbackName, true);
        } else if (this.surfaceViewBody?.mesh) {
            this.updateSurfaceCamera(this.surfaceViewBody);
        } else if (this.cameraTransition?.targetBody?.mesh && this.cameraTransition.endOffset) {
            this.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false);
            this.cameraTransition.targetBody.mesh.getWorldPosition(this.cameraTransition.endTarget);
            if (hasOldTransitionPos) {
                SceneManager.rotatePlanarOffsetForJump(
                    SceneManager._vOldTransPos,
                    this.cameraTransition.endTarget,
                    this.cameraTransition.endOffset
                );
            }
            this.cameraTransition.endPos.copy(this.cameraTransition.endTarget).add(this.cameraTransition.endOffset);
            if (this.previousBodyPosition) {
                this.previousBodyPosition.copy(this.cameraTransition.endTarget);
            } else {
                this.previousBodyPosition = this.cameraTransition.endTarget.clone();
            }
            if (this.camera && this.controls) {
                const p = Math.min(this.cameraTransition.progress, 1);
                const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
                this.camera.position.lerpVectors(this.cameraTransition.startPos, this.cameraTransition.endPos, ease);
                this.controls.target.lerpVectors(this.cameraTransition.startTarget, this.cameraTransition.endTarget, ease);
                this.controls.update();
            }
        } else if (this.focusedBody?.mesh) {
            this.focusedBody.mesh.updateWorldMatrix?.(true, false);
            this.focusedBody.mesh.getWorldPosition(SceneManager._vPos);
            const refOldPos = hasOldFocusedPos ? SceneManager._vOldFocusPos : this.previousBodyPosition;
            if (refOldPos && this.camera) {
                SceneManager._vOffset.copy(this.camera.position).sub(refOldPos);
                SceneManager.rotatePlanarOffsetForJump(refOldPos, SceneManager._vPos, SceneManager._vOffset);
                this.camera.position.copy(SceneManager._vPos).add(SceneManager._vOffset);
            }
            if (this.previousBodyPosition) {
                this.previousBodyPosition.copy(SceneManager._vPos);
            } else {
                this.previousBodyPosition = SceneManager._vPos.clone();
            }
            if (this.controls) {
                this.controls.target.copy(SceneManager._vPos);
                this.controls.update();
            }
        }

        this.finalizeEphemerisSync();
    }

    syncEphemeris(finalize: boolean = true) {
        const simTimePassed = this.getSimTimePassed();
        this.lastUpdatedSimTime = simTimePassed;
        this.lastUpdatedRealisticDistances = this.realisticDistances;

        this.planets.forEach(planet => {
            planet.update(0, simTimePassed, 0, true);
        });
        this.comets.forEach(comet => {
            comet.update(0, simTimePassed, 0);
            if (!this.showComets) {
                if (comet.mesh) comet.mesh.visible = false;
                if (comet.orbitLine) comet.orbitLine.visible = false;
                if (comet.tailParticles) comet.tailParticles.visible = false;
            }
        });
        this.spacecrafts.forEach(sc => {
            sc.update(0, simTimePassed, this.simDate, 0);
            if (!this.showSpacecrafts) {
                if (sc.mesh) sc.mesh.visible = false;
                if (sc.orbitLine) sc.orbitLine.visible = false;
            }
        });
        this.syncBelts(simTimePassed, true);
        this.scene.updateMatrixWorld?.(true);

        if (finalize) {
            this.finalizeEphemerisSync();
        }
    }

    init() {
        this.scene.background = new THREE.Color(0x02050d);

        // Reversed-Z (EXT_clip_control) or logarithmic depth buffer + 1e-4 near plane allows seamless zoom
        // from 50,000-unit skybox right down to 0.0055-unit realistic-scale planets and spacecraft without
        // clipping or Z-fighting. Prefer reversed-Z when supported so fragment shaders do not write gl_FragDepth
        // and hardware early-Z remains enabled.
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.0001,
            100000
        );
        this.camera.position.set(0, 100, 400);

        const isMobile = ('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) || window.innerWidth <= 768;
        this.isMobileDevice = isMobile;
        const maxDPR = isMobile ? 1.75 : 2;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDPR);
        this.basePixelRatio = dpr;
        this.currentPixelRatio = dpr;

        const glCtx = this.bootWebGL?.context;
        const dbgExt = glCtx?.getExtension?.('WEBGL_debug_renderer_info');
        const unmaskedRenderer = (dbgExt && glCtx?.getParameter?.(dbgExt.UNMASKED_RENDERER_WEBGL)) || '';
        const isIntelD3D11 = /Intel/i.test(String(unmaskedRenderer)) && /D3D11/i.test(String(unmaskedRenderer));
        // On Intel D3D11 GPUs, clearDepth(0.0) under EXT_clip_control bypasses hardware Hi-Z fast depth clear
        // on the 8192x4096 PointLightShadow atlas and 4x MSAA target (~3 ms/frame slower than logarithmicDepthBuffer).
        const supportsReversedDepth = !isIntelD3D11 && Boolean(glCtx?.getExtension?.('EXT_clip_control'));
        if (supportsReversedDepth) {
            patchPointLightReversedDepthShader();
        }

        // Canvas-level MSAA is disabled: every frame is drawn through the EffectComposer, whose
        // multisampled HalfFloat render target performs the anti-aliasing. A multisampled default
        // framebuffer would only add memory and resolve bandwidth for the final fullscreen quad.
        // Adopt the context created by the boot WebGL probe (if any) instead of creating a second one.
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.bootWebGL?.canvas,
            context: this.bootWebGL?.context,
            antialias: false,
            powerPreference: 'high-performance',
            reversedDepthBuffer: supportsReversedDepth,
            logarithmicDepthBuffer: !supportsReversedDepth
        } as THREE.WebGLRendererParameters);
        this.bootWebGL = null;
        // Avoid synchronous program/shader info-log round-trips to the GPU process in production builds
        if (import.meta.env.PROD && this.renderer.debug) {
            this.renderer.debug.checkShaderErrors = false;
        }
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(dpr);
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        if (this.renderer.info) {
            this.renderer.info.autoReset = false;
        }
        this.container.appendChild(this.renderer.domElement);

        const maxAniso = this.renderer.capabilities?.getMaxAnisotropy?.() ?? 16;
        TextureGenerator.setMaxAnisotropy(maxAniso);

        // Post-processing pipeline: RenderPass -> UnrealBloomPass -> OutputPass (ACES tone mapping + sRGB)
        const renderScene = new RenderPass(this.scene, this.camera);
        const bloomWidth = Math.max(1, Math.floor(window.innerWidth / 2));
        const bloomHeight = Math.max(1, Math.floor(window.innerHeight / 2));
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(bloomWidth, bloomHeight),
            0.78, // balanced cinematic HDR bloom strength
            0.52, // soft organic radius
            0.85  // HDR threshold
        );
        // 2D bloom & output passes never need depth testing or depth renderbuffers
        const anyBloom = this.bloomPass as any;
        if (anyBloom.renderTargetBright) anyBloom.renderTargetBright.depthBuffer = false;
        anyBloom.renderTargetsHorizontal?.forEach((rt: THREE.WebGLRenderTarget) => { rt.depthBuffer = false; });
        anyBloom.renderTargetsVertical?.forEach((rt: THREE.WebGLRenderTarget) => { rt.depthBuffer = false; });
        if (anyBloom.materialHighPassFilter) {
            anyBloom.materialHighPassFilter.depthTest = false;
            anyBloom.materialHighPassFilter.depthWrite = false;
        }
        anyBloom.separableBlurMaterials?.forEach((m: THREE.Material) => {
            m.depthTest = false;
            m.depthWrite = false;
        });
        if (anyBloom.compositeMaterial) {
            anyBloom.compositeMaterial.depthTest = false;
            anyBloom.compositeMaterial.depthWrite = false;
        }
        // Trim redundant deep 50x29 & 25x15 bloom mip levels: 3 half-res mips (KERNEL_RADIUS 6, 10, 14)
        // span ~50% of viewport height while saving 4 HalfFloat RTs, 4 fullscreen passes, and 2 blur programs.
        if (Array.isArray(anyBloom.renderTargetsHorizontal) && anyBloom.renderTargetsHorizontal.length > 3) {
            for (let i = 3; i < anyBloom.renderTargetsHorizontal.length; i++) {
                anyBloom.renderTargetsHorizontal[i]?.dispose?.();
                anyBloom.renderTargetsVertical?.[i]?.dispose?.();
                anyBloom.separableBlurMaterials?.[i]?.dispose?.();
            }
            anyBloom.renderTargetsHorizontal.length = 3;
            if (Array.isArray(anyBloom.renderTargetsVertical)) anyBloom.renderTargetsVertical.length = 3;
            if (Array.isArray(anyBloom.separableBlurMaterials)) anyBloom.separableBlurMaterials.length = 3;
            anyBloom.nMips = 3;
            if (Array.isArray(anyBloom.bloomTintColors)) {
                anyBloom.bloomTintColors.length = 3;
            }
            if (anyBloom.compositeMaterial?.uniforms) {
                anyBloom.compositeMaterial.defines = { NUM_MIPS: 3 };
                anyBloom.compositeMaterial.uniforms.bloomFactors.value = [1.0, 0.6, 0.2];
                anyBloom.compositeMaterial.uniforms.bloomTintColors.value = anyBloom.bloomTintColors;
                delete anyBloom.compositeMaterial.uniforms.blurTexture4;
                delete anyBloom.compositeMaterial.uniforms.blurTexture5;
                anyBloom.compositeMaterial.fragmentShader = `varying vec2 vUv;
                    uniform sampler2D blurTexture1;
                    uniform sampler2D blurTexture2;
                    uniform sampler2D blurTexture3;
                    uniform float bloomStrength;
                    uniform float bloomRadius;
                    uniform float bloomFactors[NUM_MIPS];
                    uniform vec3 bloomTintColors[NUM_MIPS];
                    float lerpBloomFactor(const in float factor) {
                        float mirrorFactor = 1.2 - factor;
                        return mix(factor, mirrorFactor, bloomRadius);
                    }
                    void main() {
                        gl_FragColor = (bloomStrength * 1.6667) * (
                            lerpBloomFactor(bloomFactors[0]) * vec4(bloomTintColors[0], 1.0) * texture2D(blurTexture1, vUv) +
                            lerpBloomFactor(bloomFactors[1]) * vec4(bloomTintColors[1], 1.0) * texture2D(blurTexture2, vUv) +
                            lerpBloomFactor(bloomFactors[2]) * vec4(bloomTintColors[2], 1.0) * texture2D(blurTexture3, vUv)
                        );
                    }`;
                anyBloom.compositeMaterial.needsUpdate = true;
            }
        }

        if (anyBloom._fsQuad && Array.isArray(anyBloom.renderTargetsHorizontal) && anyBloom.renderTargetsHorizontal.length > 0) {
            // Bloom composition is fused directly into OutputPass, eliminating UnrealBloomPass's final
            // CopyShader additive pass into the full-res MSAA readBuffer (and its 2nd full-screen MSAA
            // blitFramebuffer resolve) plus 8 redundant clears before opaque NoBlending fullscreen quads.
            anyBloom.blendMaterial?.dispose?.();
            anyBloom.render = (
                renderer: THREE.WebGLRenderer,
                _writeBuffer: THREE.WebGLRenderTarget,
                readBuffer: THREE.WebGLRenderTarget,
                _deltaTime: number,
                maskActive: boolean
            ) => {
                const oldAutoClear = renderer.autoClear;
                renderer.autoClear = false;
                if (maskActive) renderer.state.buffers.stencil.setTest(false);

                anyBloom.highPassUniforms.tDiffuse.value = readBuffer.texture;
                anyBloom.highPassUniforms.luminosityThreshold.value = this.bloomPass.threshold;
                anyBloom._fsQuad.material = anyBloom.materialHighPassFilter;
                renderer.setRenderTarget(anyBloom.renderTargetBright);
                anyBloom._fsQuad.render(renderer);

                let inputRT = anyBloom.renderTargetBright;
                for (let i = 0; i < anyBloom.nMips; i++) {
                    const blurMat = anyBloom.separableBlurMaterials[i];
                    anyBloom._fsQuad.material = blurMat;

                    blurMat.uniforms.colorTexture.value = inputRT.texture;
                    blurMat.uniforms.direction.value = (UnrealBloomPass as any).BlurDirectionX;
                    renderer.setRenderTarget(anyBloom.renderTargetsHorizontal[i]);
                    anyBloom._fsQuad.render(renderer);

                    blurMat.uniforms.colorTexture.value = anyBloom.renderTargetsHorizontal[i].texture;
                    blurMat.uniforms.direction.value = (UnrealBloomPass as any).BlurDirectionY;
                    renderer.setRenderTarget(anyBloom.renderTargetsVertical[i]);
                    anyBloom._fsQuad.render(renderer);

                    inputRT = anyBloom.renderTargetsVertical[i];
                }

                anyBloom._fsQuad.material = anyBloom.compositeMaterial;
                anyBloom.compositeMaterial.uniforms.bloomStrength.value = this.bloomPass.strength;
                anyBloom.compositeMaterial.uniforms.bloomRadius.value = this.bloomPass.radius;
                anyBloom.compositeMaterial.uniforms.bloomTintColors.value = anyBloom.bloomTintColors;
                renderer.setRenderTarget(anyBloom.renderTargetsHorizontal[0]);
                anyBloom._fsQuad.render(renderer);

                if (maskActive) renderer.state.buffers.stencil.setTest(true);
                renderer.autoClear = oldAutoClear;
            };
        }

        const outputPass = new OutputPass();
        outputPass.needsSwap = false;
        this.outputPass = outputPass;
        const anyOutput = outputPass as any;
        if (anyOutput.material) {
            anyOutput.material.depthTest = false;
            anyOutput.material.depthWrite = false;
            if (anyOutput.uniforms && anyBloom.renderTargetsHorizontal?.[0]?.texture) {
                anyOutput.uniforms.tBloom = { value: anyBloom.renderTargetsHorizontal[0].texture };
                anyOutput.uniforms.bloomMix = { value: 1.0 };
                anyOutput._outputColorSpace = this.renderer.outputColorSpace;
                anyOutput._toneMapping = this.renderer.toneMapping;
                anyOutput.material.defines = {
                    SRGB_TRANSFER: '',
                    ACES_FILMIC_TONE_MAPPING: ''
                };
                anyOutput.material.fragmentShader = `
                    precision highp float;
                    uniform sampler2D tDiffuse;
                    uniform sampler2D tBloom;
                    uniform float bloomMix;
                    #include <tonemapping_pars_fragment>
                    #include <colorspace_pars_fragment>
                    varying vec2 vUv;
                    void main() {
                        gl_FragColor = texture2D( tDiffuse, vUv );
                        if ( bloomMix > 0.0 ) {
                            vec4 bloomSample = texture2D( tBloom, vUv );
                            gl_FragColor.rgb += bloomSample.rgb * bloomSample.a * bloomMix;
                        }
                        #ifdef LINEAR_TONE_MAPPING
                            gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
                        #elif defined( REINHARD_TONE_MAPPING )
                            gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
                        #elif defined( CINEON_TONE_MAPPING )
                            gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
                        #elif defined( ACES_FILMIC_TONE_MAPPING )
                            gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
                        #elif defined( AGX_TONE_MAPPING )
                            gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
                        #elif defined( NEUTRAL_TONE_MAPPING )
                            gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
                        #elif defined( CUSTOM_TONE_MAPPING )
                            gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
                        #endif
                        #ifdef SRGB_TRANSFER
                            gl_FragColor = sRGBTransferOETF( gl_FragColor );
                        #endif
                    }`;
                anyOutput.material.needsUpdate = true;
                if (typeof anyOutput.render === 'function') {
                    const origOutputRender = anyOutput.render.bind(outputPass);
                    anyOutput.render = (
                        renderer: THREE.WebGLRenderer,
                        writeBuffer: THREE.WebGLRenderTarget,
                        readBuffer: THREE.WebGLRenderTarget,
                        deltaTime: number,
                        maskActive: boolean
                    ) => {
                        anyOutput.uniforms.tBloom.value = anyBloom.renderTargetsHorizontal[0].texture;
                        anyOutput.uniforms.bloomMix.value = this.bloomPass.enabled ? 1.0 : 0.0;
                        origOutputRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
                    };
                }
            }
        }

        const rtWidth = Math.max(1, Math.floor(window.innerWidth * dpr));
        const rtHeight = Math.max(1, Math.floor(window.innerHeight * dpr));
        // RenderPass, UnrealBloomPass, and OutputPass (renderToScreen=true) all have needsSwap=false and
        // only ever touch readBuffer (renderTarget2). Keep writeBuffer (renderTarget1) as a 1x1 stub to
        // halve full-screen MSAA RGBA16F + Depth24 VRAM and avoid resizing an unused MSAA target.
        const stubWriteTarget = new THREE.WebGLRenderTarget(1, 1, {
            depthBuffer: false,
            type: THREE.HalfFloatType
        });
        this.composer = new EffectComposer(this.renderer, stubWriteTarget);
        const anyComposer = this.composer as any;
        if (anyComposer.renderTarget1 && anyComposer.renderTarget2) {
            anyComposer.renderTarget2.dispose?.();
            const sceneRenderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
                samples: (isMobile || isIntelD3D11) ? 2 : 4,
                type: THREE.HalfFloatType
            });
            sceneRenderTarget.texture.name = 'EffectComposer.rt2';
            anyComposer.renderTarget2 = sceneRenderTarget;
            anyComposer.readBuffer = sceneRenderTarget;
            anyComposer.swapBuffers = () => {};
            anyComposer._width = window.innerWidth;
            anyComposer._height = window.innerHeight;
            anyComposer.copyPass?.dispose?.();
            anyComposer.setSize = (width: number, height: number) => {
                anyComposer._width = width;
                anyComposer._height = height;
                const effW = Math.max(1, Math.floor(width * anyComposer._pixelRatio));
                const effH = Math.max(1, Math.floor(height * anyComposer._pixelRatio));
                anyComposer.renderTarget2.setSize(effW, effH);
                if (Array.isArray(anyComposer.passes)) {
                    for (let i = 0; i < anyComposer.passes.length; i++) {
                        anyComposer.passes[i].setSize(effW, effH);
                    }
                }
            };
        }
        this.composer.addPass(renderScene);
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(outputPass);
        this.bloomPass.enabled = PreferencesManager.get('enableBloom');
        this.syncBloomResolution();

        // Controls
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.autoRotate = false;
        this.controls.enableZoom = true;
        this.controls.enablePan = true;
        this.controls.mouseButtons = {
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.PAN
        };
        this.controls.addEventListener('start', () => {
            this.cameraTransition = null;
            if (this.spacecraftJourney && !this.spacecraftJourney.userTookCamera) {
                this.spacecraftJourney.userTookCamera = true;
                if (this.focusedBody?.mesh) {
                    this.focusedBody.mesh.updateWorldMatrix?.(true, false);
                    this.focusedBody.mesh.getWorldPosition(SceneManager._vPos);
                    if (this.previousBodyPosition) {
                        this.previousBodyPosition.copy(SceneManager._vPos);
                    } else {
                        this.previousBodyPosition = SceneManager._vPos.clone();
                    }
                }
            }
            this.renderDirty = true;
            this.updateZoomLimits();
        });
        this.controls.addEventListener?.('change', () => {
            this.renderDirty = true;
        });

        // Surface View interactive horizon look-around listeners
        this.setupSurfaceLookControls();

        // Lighting (Sun)
        this.ambientLight = new THREE.AmbientLight(0xffffff, this.realisticLighting ? 0.04 : 0.16);
        this.ambientLight.matrixAutoUpdate = false;
        this.ambientLight.updateMatrix?.();
        this.scene.add(this.ambientLight);
        this.ambientLight.updateMatrixWorld?.(true);
        this.ambientLight.matrixWorldAutoUpdate = false;

        this.pointLight = new THREE.PointLight(0xfffcf5, this.realisticLighting ? 3.45 : 3.1, 0, 0);
        this.pointLight.castShadow = true;

        // Point-light shadows are packed into a 4x2 atlas of cube faces, so the backing texture is
        // (4 * mapSize) x (2 * mapSize) plus an equally sized depth buffer. 4096 per face meant a
        // 16384x8192 atlas (~1 GB of VRAM) on GPUs that allow it; 2048 keeps it at 8192x4096 on
        // discrete GPUs, while 1024 (4096x2048) cuts integrated/mobile shadow fill-rate by 75%.
        const shadowMapSize = (isMobile || isIntelD3D11) ? 1024 : 2048;
        this.pointLight.shadow.mapSize.width = shadowMapSize;
        this.pointLight.shadow.mapSize.height = shadowMapSize;
        this.pointLight.shadow.camera.near = 10;
        this.pointLight.shadow.camera.far = 2000;
        this.pointLight.shadow.bias = -0.0001;
        this.pointLight.shadow.normalBias = 0.05;
        this.pointLight.matrixAutoUpdate = false;
        this.pointLight.updateMatrix?.();
        this.scene.add(this.pointLight);
        this.pointLight.updateMatrixWorld?.(true);
        this.pointLight.matrixWorldAutoUpdate = false;

        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.shadowMap.needsUpdate = true;

        // Starfield & Major Catalog Stars
        this.starfieldHandle = buildStarfield(this.scene, this.renderer);
        this.starMeshes = this.starfieldHandle.starMeshes;

        // Constellations
        this.constellationManager.createConstellations();
        this.constellationManager.toggleVisibility(this.showConstellations);

        // Solar System Bodies & Belts
        this.createPlanets();
        this.createComets();
        this.asteroidBelt = buildAsteroidBelt(this.scene, this.showAsteroids);
        this.kuiperBelt = buildKuiperBelt(this.scene, this.showKuiperBelt);
        this.createSpacecrafts();
        this.habitableZoneMesh = buildHabitableZone(this.scene, this.showHabitableZone);
        this.eclipticGridMesh = buildEclipticGrid(this.scene, this.showEclipticGrid);

        // Merge orbit paths and motion trails into a handful of draw calls; world matrices are
        // refreshed manually once per frame in update() so the batcher sees current transforms.
        this.lineBatcher = new LineBatcher(this.scene);
        this.scene.matrixWorldAutoUpdate = false;

        // Resize and orientation handling
        this.onResizeBound = () => this.onWindowResize();
        this.onOrientationChangeBound = () => {
            setTimeout(() => this.onWindowResize(), 150);
        };
        window.addEventListener('resize', this.onResizeBound);
        window.addEventListener('orientationchange', this.onOrientationChangeBound);

        if (this.measureMode) {
            this.createMeasureTools();
        }
        this.updateZoomLimits();

        this.unregisterI18n = i18n.onLanguageChange(() => {
            this.lastMeasureRoundedAU = NaN;
            if (this.measureLabel) {
                (this.measureLabel as any).userData.lastText = null;
            }
            if (this.measureMode) {
                this.updateMeasurement();
            }
            this.planets.forEach(p => p.refreshLabel?.());
        });

        if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
            (document as any).fonts.ready.then(() => {
                this.planets.forEach(p => p.refreshLabel?.());
            }).catch(() => {});
        }

        // Apply all persisted layer & rendering preferences on boot so 3D scene matches UI toggles
        this.applyBootPreferences();
        this.syncEphemeris();
    }

    private setupSurfaceLookControls() {
        const dom = this.renderer?.domElement;
        if (!dom || typeof dom.addEventListener !== 'function') return;

        this.onSurfacePointerDownBound = (e: PointerEvent) => {
            if (!this.surfaceViewBody) return;
            this.isSurfaceDragging = true;
            this.surfaceLastX = e.clientX;
            this.surfaceLastY = e.clientY;
        };
        this.onSurfacePointerMoveBound = (e: PointerEvent) => {
            if (!this.surfaceViewBody || !this.isSurfaceDragging) return;
            const dx = e.clientX - this.surfaceLastX;
            const dy = e.clientY - this.surfaceLastY;
            this.surfaceLastX = e.clientX;
            this.surfaceLastY = e.clientY;
            this.surfaceYaw -= dx * 0.004;
            this.surfacePitch = THREE.MathUtils.clamp(this.surfacePitch + dy * 0.003, -0.35, 1.35);
            this.renderDirty = true;
        };
        this.onSurfacePointerUpBound = () => {
            this.isSurfaceDragging = false;
        };

        dom.addEventListener('pointerdown', this.onSurfacePointerDownBound);
        window.addEventListener('pointermove', this.onSurfacePointerMoveBound);
        window.addEventListener('pointerup', this.onSurfacePointerUpBound);
    }

    private applyBootPreferences() {
        if (!this.showOrbits) this.toggleOrbits(false);
        if (!this.showMoons) this.toggleMoons(false);
        if (!this.showDwarfPlanets) this.toggleDwarfPlanets(false);
        if (!this.showComets) this.toggleComets(false);
        if (!this.showSpacecrafts) this.toggleSpacecrafts(false);
        if (this.showTrails) this.toggleTrails(true);
        if (this.showMeteors) this.toggleMeteors(true);
        if (this.realisticLighting) this.toggleRealisticLighting(true);
        if (this.realisticDistances) this.toggleRealisticDistances(true);
        if (this.showAxes) this.toggleAxes(true);
    }

    createMeasureTools() {
        const material = new THREE.LineDashedMaterial({
            color: 0x34d399,
            linewidth: 2,
            scale: 1,
            dashSize: 10,
            gapSize: 5,
        });

        const geometry = new THREE.BufferGeometry();
        const linePositions = new Float32Array([0, 0, 0, 1, 1, 1]);
        geometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
        this.measureLine = new THREE.Line(geometry, material);
        this.measureLine.computeLineDistances();
        this.measureLine.visible = false;
        this.measureLine.frustumCulled = false;
        this.measureLine.renderOrder = 999;
        this.scene.add(this.measureLine);

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false });
        this.measureLabel = new THREE.Sprite(spriteMaterial);
        this.measureLabel.scale.set(60, 15, 1);
        this.measureLabel.visible = false;
        this.measureLabel.renderOrder = 1000;
        this.scene.add(this.measureLabel);
    }

    updateMeasureLabel(text: string) {
        if (!this.measureLabel || !this.measureLabel.material.map) return;

        if ((this.measureLabel as any).userData.lastText === text) return;
        (this.measureLabel as any).userData.lastText = text;

        const canvas = this.measureLabel.material.map.image as HTMLCanvasElement;
        const context = canvas.getContext('2d');
        if (!context) return;

        const fontStyle = 'Bold 46px "Exo 2", "Space Grotesk", "Inter", -apple-system, Arial, sans-serif';
        context.font = fontStyle;
        const textMetrics = context.measureText(text);
        const newWidth = Math.max(512, Math.ceil(textMetrics.width + 80));

        if (canvas.width !== newWidth) {
            canvas.width = newWidth;
            context.font = fontStyle;
        }

        context.clearRect(0, 0, canvas.width, canvas.height);

        context.fillStyle = 'rgba(8, 15, 32, 0.9)';
        context.beginPath();
        if (typeof (context as any).roundRect === 'function') {
            (context as any).roundRect(4, 4, canvas.width - 8, canvas.height - 8, 24);
        } else {
            context.rect(4, 4, canvas.width - 8, canvas.height - 8);
        }
        context.fill();
        context.strokeStyle = '#34d399';
        context.lineWidth = 4;
        context.stroke();

        context.fillStyle = '#6ee7b7';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(text, canvas.width / 2, canvas.height / 2);

        this.measureLabel.material.map.needsUpdate = true;

        const currentScaleY = this.measureLabel.scale.y;
        this.measureLabel.scale.set(currentScaleY * (canvas.width / canvas.height), currentScaleY, 1);
    }

    createPlanets() {
        SolarSystemData.forEach(data => {
            const planet = new CelestialBody(data, this.scene);
            this.planets.push(planet);
        });
    }

    createComets() {
        CometDataList.forEach(data => {
            const comet = new Comet(data, this.scene);
            this.comets.push(comet);
        });
    }

    public getPlanetPositionAtDate(bodyName: string, dateMs: number, out: THREE.Vector3): boolean {
        const body = this.planets.find(p => p.data.name === bodyName);
        if (!body || !body.data || body.data.distance === 0) return false;
        const dir = body.data.retrograde ? -1 : 1;
        const speed = body.data.period === 0 ? 0 : (dir / body.data.period) * 0.5;
        const yearsSince2000 = (dateMs - this.baseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        const simTimePassed = yearsSince2000 * SceneManager.EARTH_YEAR_SIM_SECONDS;
        const baseAngle = typeof body.data.baseLongitude === 'number' ? body.data.baseLongitude : 0;
        const angle = (((baseAngle + speed * simTimePassed) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const a = this.realisticDistances && body.data.distanceAU ? body.data.distanceAU * 130 : body.data.distance;
        const st = computeKeplerianState(
            angle,
            a,
            body.data.eccentricity ?? 0,
            !this.realisticDistances,
            body.data.inclination ?? 0,
            body.data.longitudeOfPerihelion ?? 0,
            body.data.longitudeOfAscendingNode ?? 0,
            dir,
            SceneManager._keplerState
        );
        out.set(st.x, st.y, st.z);
        return true;
    }

    createSpacecrafts() {
        const earthBody = this.planets.find(p => p.data.name === 'Earth');

        SpacecraftDataList.forEach(data => {
            let parentObject: THREE.Object3D = this.scene;
            let matchedTargetBody: CelestialBody | undefined;

            // Escaping interstellar probes (Voyager 1 & 2) are parented heliocentrically to the scene
            // rather than remaining stuck orbiting schematic Earth.
            if (data.targetBody && !data.escaping) {
                let targetBody = this.planets.find(p => p.data.name === data.targetBody);

                if (!targetBody) {
                    for (const planet of this.planets) {
                        const moon = planet.moons.find(m => m.data.name === data.targetBody);
                        if (moon) {
                            targetBody = moon as any;
                            break;
                        }
                    }
                }

                if (targetBody) {
                    targetBody.hasAttachedChildren = true;
                    matchedTargetBody = targetBody;
                    parentObject = targetBody.orbitGroup;
                }
            }

            const targetRef = matchedTargetBody;
            const spacecraft = new Spacecraft(data, parentObject, {
                lazyModel: true,
                getEnvironmentMap: () => this.getOrCreateSpacecraftEnvMap(),
                getEarthWorldPosition: earthBody
                    ? (out: THREE.Vector3) => {
                        earthBody.ensureTransformUpToDate?.();
                        earthBody.orbitGroup.updateWorldMatrix?.(true, false);
                        earthBody.orbitGroup.getWorldPosition(out);
                        return true;
                    }
                    : undefined,
                getEarthPositionAtDate: (dateMs: number, out: THREE.Vector3) =>
                    this.getPlanetPositionAtDate('Earth', dateMs, out),
                getBodyPositionAtDate: (bodyName: string, dateMs: number, out: THREE.Vector3) =>
                    this.getPlanetPositionAtDate(bodyName, dateMs, out),
                getTargetBodyWorldPosition: targetRef
                    ? (out: THREE.Vector3) => {
                        targetRef.ensureTransformUpToDate?.();
                        targetRef.orbitGroup.updateWorldMatrix?.(true, false);
                        targetRef.orbitGroup.getWorldPosition(out);
                        return true;
                    }
                    : undefined,
                getTargetPositionAtDate: targetRef && !targetRef.isMoon
                    ? (dateMs: number, out: THREE.Vector3) =>
                        this.getPlanetPositionAtDate(targetRef.data.name, dateMs, out)
                    : undefined
            });
            spacecraft.parentCelestialBody = matchedTargetBody;
            this.spacecrafts.push(spacecraft);
        });
    }

    /**
     * Lazily generate the PMREM space environment map only when a spacecraft builds its metallic
     * 3D model, avoiding synchronous PMREM shader compilation & convolution at boot and keeping
     * CUBEUV IBL shader math out of matte planet/ring/moon MeshStandardMaterials.
     */
    private getOrCreateSpacecraftEnvMap(): THREE.Texture | null {
        if (!this.envMapHandle) {
            this.envMapHandle = createSpaceEnvironmentMap(this.renderer);
        }
        return this.envMapHandle.texture;
    }

    /**
     * Compile all scene shader programs ahead of the first frame using the renderer's
     * non-blocking `compileAsync` (backed by KHR_parallel_shader_compile where available).
     * Without this, ~30 programs are linked synchronously during the first render, freezing
     * the main thread for several seconds on integrated GPUs.
     */
    async precompileShaders(): Promise<void> {
        const renderer = this.renderer as THREE.WebGLRenderer | undefined;
        if (!renderer || typeof renderer.compileAsync !== 'function') return;
        try {
            // Sync the line batcher first so merged LineSegments meshes are present on layer 0
            // and individual source orbit/trail lines are already moved to layer 31.
            this.scene.updateMatrixWorld?.();
            const camPos = this.camera.position;
            for (let i = 0; i < this.planets.length; i++) {
                this.planets[i].updateLOD?.(camPos, false);
            }
            if (this.showComets) {
                for (let i = 0; i < this.comets.length; i++) {
                    this.comets[i].updateLOD?.(camPos, false);
                }
            }
            if (this.showSpacecrafts) {
                for (let i = 0; i < this.spacecrafts.length; i++) {
                    this.spacecrafts[i].updateLOD?.(camPos, false);
                }
            }
            if (this.lineBatcher) {
                const rebaseDistance = Math.max(1e-4, this.camera.position.distanceTo(this.controls.target) * 0.25);
                this.lineBatcher.sync(this.camera.position, rebaseDistance);
            }
            // WebGLPrograms.getParameters only checks `currentRenderTarget === null` (offscreen vs screen
            // toneMapping / outputColorSpace). Bind the 1x1 non-MSAA stub writeBuffer instead of the
            // full-res MSAA readBuffer so precompilation doesn't block on MSAA FBO + Depth24 allocation.
            const previousTarget = renderer.getRenderTarget();
            renderer.setRenderTarget(this.composer?.writeBuffer ?? this.composer?.readBuffer ?? null);
            const origTraverse = this.scene.traverse;
            const cameraLayers = this.camera.layers;
            this.scene.traverse = (cb: (obj: THREE.Object3D) => any) => {
                const walkVisibleLayer0 = (node: THREE.Object3D) => {
                    if (!node.visible) return;
                    if ((node as any).isMesh || (node as any).isPoints || (node as any).isLine || (node as any).isSprite) {
                        if (!node.layers.test(cameraLayers)) return;
                    }
                    cb(node);
                    const children = node.children;
                    for (let i = 0, l = children.length; i < l; i++) {
                        walkVisibleLayer0(children[i]);
                    }
                };
                walkVisibleLayer0(this.scene);
            };
            let pending: Promise<unknown>;
            try {
                pending = renderer.compileAsync(this.scene, this.camera);
            } finally {
                this.scene.traverse = origTraverse;
                renderer.setRenderTarget(previousTarget);
            }
            await pending;
            this.clock?.getDelta?.();
        } catch {
            // Programs will compile lazily on first render instead
        }
    }

    /**
     * Size the UnrealBloomPass mip chain to half CSS resolution across all display pixel ratios
     * (`EffectComposer.addPass` and `setSize` otherwise scale every pass to `width * dpr`),
     * cutting bright-pass extraction and Mip-0 Gaussian blur fill-rate by 4x on 1x displays
     * and up to 16x on 2x Retina/4K displays while keeping smooth wide-radius solar bloom.
     */
    private syncBloomResolution() {
        if (!this.bloomPass) return;
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        const halfW = Math.max(1, Math.floor(w / 2));
        const halfH = Math.max(1, Math.floor(h / 2));
        this.bloomPass.setSize?.(halfW, halfH);
        if (this.bloomPass.resolution) {
            this.bloomPass.resolution.set(halfW, halfH);
        }
    }

    private applyPixelRatio(nextDpr: number) {
        const clamped = Math.max(0.75, Math.min(this.basePixelRatio, nextDpr));
        if (Math.abs(clamped - this.currentPixelRatio) < 0.01) return;
        this.currentPixelRatio = clamped;
        this.renderer.setPixelRatio(clamped);
        if (typeof (this.composer as any)?.setPixelRatio === 'function') {
            (this.composer as any).setPixelRatio(clamped);
        } else {
            this.composer?.setSize(window.innerWidth, window.innerHeight);
        }
        this.syncBloomResolution();
        this.renderDirty = true;
    }

    private updateAdaptiveResolution(frameMs: number) {
        if (this.adaptiveCooldownFrames > 0) {
            this.adaptiveCooldownFrames--;
            this.smoothedFrameMs = 16.67;
            return;
        }
        const clampedMs = Math.min(frameMs, 60);
        this.smoothedFrameMs = this.smoothedFrameMs * 0.92 + clampedMs * 0.08;

        const minRatio = this.isMobileDevice ? 0.75 : 0.85;
        const stepDownThreshold = this.currentPixelRatio > 1.0 ? 28.0 : 38.0;
        if (this.smoothedFrameMs > stepDownThreshold && this.currentPixelRatio > minRatio) {
            this.adaptiveSampleCount++;
            this.adaptiveStepUpFrames = 0;
            if (this.adaptiveSampleCount >= 120) {
                this.adaptiveSampleCount = 0;
                this.adaptiveCooldownFrames = 240;
                const next = Math.max(minRatio, Math.round((this.currentPixelRatio - 0.25) * 100) / 100);
                this.applyPixelRatio(next);
            }
        } else if (this.smoothedFrameMs < 13.0 && this.currentPixelRatio < this.basePixelRatio) {
            this.adaptiveStepUpFrames++;
            this.adaptiveSampleCount = 0;
            if (this.adaptiveStepUpFrames >= 300) {
                this.adaptiveStepUpFrames = 0;
                this.adaptiveCooldownFrames = 240;
                const next = Math.min(this.basePixelRatio, Math.round((this.currentPixelRatio + 0.25) * 100) / 100);
                this.applyPixelRatio(next);
            }
        } else {
            this.adaptiveSampleCount = 0;
            this.adaptiveStepUpFrames = 0;
        }
    }

    onWindowResize() {
        const isMobile = ('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) || window.innerWidth <= 768;
        this.isMobileDevice = isMobile;
        const maxDPR = isMobile ? 1.75 : 2;
        this.basePixelRatio = Math.min(window.devicePixelRatio || 1, maxDPR);
        this.currentPixelRatio = this.basePixelRatio;

        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(this.currentPixelRatio);
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.composer.setSize(window.innerWidth, window.innerHeight);
        this.syncBloomResolution();
        this.renderDirty = true;
        if (this.renderer?.shadowMap) {
            this.renderer.shadowMap.needsUpdate = true;
        }
    }

    private updateSurfaceCamera(target: CelestialBody) {
        if (!target.mesh) return;

        if (typeof target.mesh.updateWorldMatrix === 'function') {
            target.mesh.updateWorldMatrix(true, false);
        } else if (typeof target.mesh.updateMatrixWorld === 'function') {
            target.mesh.updateMatrixWorld(true);
        }

        const scale = target.tiltGroup?.scale ? target.tiltGroup.scale.x : 1;
        const baseRadius = target.data?.radius || 1;
        const actualRadius = baseRadius * scale;
        // Scale margin proportionally in realistic mode so observer stands right above the surface/cloud deck
        const worldMargin = this.realisticDistances ? actualRadius * 0.08 : Math.max(actualRadius * 0.08, 0.35);
        const localDistance = baseRadius + (worldMargin / Math.max(1e-6, scale));

        SceneManager._vLocalPos.set(localDistance, 0, 0);
        SceneManager._vCamPos.copy(SceneManager._vLocalPos).applyMatrix4(target.mesh.matrixWorld);
        target.mesh.getWorldPosition(SceneManager._vPlanetPos);

        this.camera.position.copy(SceneManager._vCamPos);

        // Local surface coordinate frame: Zenith (surface normal), North, and East horizon tangents
        SceneManager._vZenith.copy(SceneManager._vCamPos).sub(SceneManager._vPlanetPos);
        if (SceneManager._vZenith.lengthSq() > 1e-10) {
            SceneManager._vZenith.normalize();
        } else {
            SceneManager._vZenith.set(1, 0, 0);
        }

        SceneManager._vLocalUp.set(0, 1, 0).transformDirection(target.mesh.matrixWorld).normalize();
        SceneManager._vEast.crossVectors(SceneManager._vLocalUp, SceneManager._vZenith);
        if (SceneManager._vEast.lengthSq() < 1e-8) {
            SceneManager._vEast.set(0, 0, 1);
        } else {
            SceneManager._vEast.normalize();
        }
        SceneManager._vNorthTangent.crossVectors(SceneManager._vZenith, SceneManager._vEast).normalize();

        // Look across the curved planetary horizon (interactive yaw + pitch) with Zenith as camera.up
        const cosPitch = Math.cos(this.surfacePitch);
        const sinPitch = Math.sin(this.surfacePitch);
        SceneManager._vLookTarget.set(0, 0, 0)
            .addScaledVector(SceneManager._vEast, Math.cos(this.surfaceYaw) * cosPitch)
            .addScaledVector(SceneManager._vNorthTangent, Math.sin(this.surfaceYaw) * cosPitch)
            .addScaledVector(SceneManager._vZenith, sinPitch)
            .multiplyScalar(Math.max(10, actualRadius * 20))
            .add(SceneManager._vCamPos);

        this.camera.up.copy(SceneManager._vZenith);
        this.camera.lookAt(SceneManager._vLookTarget);
        this.controls.target.copy(SceneManager._vPlanetPos);
    }

    update() {
        const rawDelta = Math.min(this.clock.getDelta(), 0.1);
        const deltaTime = rawDelta * this.timeScale;

        const earthYearInSimSeconds = SceneManager.EARTH_YEAR_SIM_SECONDS;
        const journey = this.spacecraftJourney;
        const journeyPlaying = Boolean(journey && !journey.isPaused && !journey.isComplete);
        let journeyJustCompleted = false;

        if (journeyPlaying && journey) {
            journey.elapsed += rawDelta;
            const p = journey.elapsed <= journey.holdDuration
                ? 0
                : Math.min(1, (journey.elapsed - journey.holdDuration) / Math.max(0.1, journey.duration));
            journey.progress = p;
            const targetMs = this.computeJourneyDateMs(journey, p);
            this.simDate.setTime(targetMs);
            if (p >= 1) {
                journey.isComplete = true;
                journey.phase = journey.endsAtMissionEnd ? 'ended' : 'arrived';
                journeyJustCompleted = true;
            }
        } else {
            const yearsPassed = deltaTime / earthYearInSimSeconds;
            const msPassed = yearsPassed * 365.25 * 24 * 60 * 60 * 1000;
            this.simDate.setTime(this.simDate.getTime() + msPassed);
        }

        const yearsSince2000 = (this.simDate.getTime() - this.baseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        const simTimePassed = yearsSince2000 * earthYearInSimSeconds;

        // During multi-year Earth-orbiter journeys (ISS, Hubble, JWST post-L2), drive planetary positions
        // along a calm seasonal arc ending at exact endMs so Earth doesn't whip 28-36x around the Sun.
        let ephemerisSimTimePassed = simTimePassed;
        let visualDateMs = this.simDate.getTime();
        if (journeyPlaying && journey && !journeyJustCompleted) {
            visualDateMs = this.computeJourneyVisualDateMs(journey, journey.progress);
            const visualYearsSince2000 = (visualDateMs - this.baseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
            ephemerisSimTimePassed = visualYearsSince2000 * earthYearInSimSeconds;
            this.applyJourneySpacecraftPacing(journey, journey.progress, visualDateMs);
        } else if (journeyJustCompleted && journey) {
            journey.spacecraft.setJourneyOrbitalOverride?.(null, null);
        }

        if (this.tourMode) {
            this.tourTimer += rawDelta;
            if (this.tourTimer >= this.tourInterval) {
                this.tourTimer = 0;
                this.tourIndex = (this.tourIndex + 1) % this.tourTargets.length;
                const targetName = this.tourTargets[this.tourIndex];
                this.focusOnBody(targetName);
                EventBus.emit('tour-focus', targetName);
            }
        }

        const effectiveRawDelta = (this.timeScale > 0 || journeyPlaying) ? rawDelta : 0;

        this.starfieldHandle?.update(rawDelta);

        const shouldUpdateEphemeris =
            this.timeScale !== 0 ||
            journeyPlaying ||
            simTimePassed !== this.lastUpdatedSimTime ||
            this.realisticDistances !== this.lastUpdatedRealisticDistances;

        if (shouldUpdateEphemeris) {
            this.lastUpdatedSimTime = simTimePassed;
            this.lastUpdatedRealisticDistances = this.realisticDistances;

            CelestialBody.advanceVelocityPulse?.(effectiveRawDelta);
            CelestialBody.journeySmoothSpin = Boolean(journeyPlaying && !journeyJustCompleted);
            try {
                this.planets.forEach(planet => {
                    planet.update(deltaTime, ephemerisSimTimePassed, effectiveRawDelta);
                });
            } finally {
                CelestialBody.journeySmoothSpin = false;
            }

            if (this.habitableZoneMesh && this.showHabitableZone) {
                if (this.habitableZoneMesh.material instanceof THREE.ShaderMaterial) {
                    this.habitableZoneMesh.material.uniforms.time.value += effectiveRawDelta * 0.3;
                }
            }

            if (this.showComets) {
                this.comets.forEach(comet => {
                    comet.update(deltaTime, ephemerisSimTimePassed, effectiveRawDelta);
                });
            }

            if (this.showSpacecrafts) {
                this.spacecrafts.forEach(sc => {
                    sc.update(deltaTime, ephemerisSimTimePassed, this.simDate, effectiveRawDelta);
                });
            }

            this.syncBelts(ephemerisSimTimePassed, false);
        }

        if (journeyPlaying && journey) {
            const nextPhase = this.computeJourneyPhase(journey);
            const phaseChanged = nextPhase !== journey.phase;
            journey.phase = nextPhase;

            if (journeyJustCompleted) {
                if (!journey.endsAtMissionEnd) {
                    this.timeScale = journey.restoreTimeScale;
                    this.onTimeScaleChange?.(this.timeScale);
                }
                if (this.controls) {
                    this.controls.autoRotate = this.focusedBody === journey.spacecraft;
                }
                this.updateZoomLimits();
                this.onJourneyStateChange?.(journey);
            } else if (phaseChanged) {
                this.onJourneyStateChange?.(journey);
            }
        }

        if (this.surfaceViewBody?.mesh) {
            this.controls.enabled = false;
            this.updateSurfaceCamera(this.surfaceViewBody);
        } else if (journeyPlaying && journey && !journey.userTookCamera && this.focusedBody === journey.spacecraft) {
            this.applyJourneyCamera(journey, rawDelta, false);
            this.controls.enabled = true;
            this.controls.update();
        } else if (journey && journey.isPaused && !journey.isComplete && !journey.userTookCamera && this.focusedBody === journey.spacecraft) {
            this.controls.enabled = true;
            this.controls.update();
        } else if (this.cameraTransition) {
            this.cameraTransition.progress += rawDelta / this.cameraTransition.duration;
            const p = Math.min(this.cameraTransition.progress, 1);
            const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

            // Track moving celestial bodies live throughout the 1.2s camera flight so high-speed orbits never snap on arrival
            if (this.cameraTransition.targetBody?.mesh && this.cameraTransition.endOffset) {
                this.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false);
                this.cameraTransition.targetBody.mesh.getWorldPosition(this.cameraTransition.endTarget);
                this.cameraTransition.endPos.copy(this.cameraTransition.endTarget).add(this.cameraTransition.endOffset);
                if (this.previousBodyPosition) {
                    this.previousBodyPosition.copy(this.cameraTransition.endTarget);
                } else {
                    this.previousBodyPosition = this.cameraTransition.endTarget.clone();
                }
            }

            this.camera.position.lerpVectors(this.cameraTransition.startPos, this.cameraTransition.endPos, ease);
            this.controls.target.lerpVectors(this.cameraTransition.startTarget, this.cameraTransition.endTarget, ease);

            if (p >= 1) {
                this.cameraTransition = null;
                this.updateZoomLimits();
            }
            this.controls.update();
        } else if (this.focusedBody?.mesh) {
            this.focusedBody.mesh.updateWorldMatrix?.(true, false);
            this.focusedBody.mesh.getWorldPosition(SceneManager._vPos);

            if (this.previousBodyPosition) {
                SceneManager._vDelta.copy(SceneManager._vPos).sub(this.previousBodyPosition);
                this.camera.position.add(SceneManager._vDelta);
                this.previousBodyPosition.copy(SceneManager._vPos);
            } else {
                this.previousBodyPosition = SceneManager._vPos.clone();
            }

            this.controls.target.copy(SceneManager._vPos);
            this.controls.enabled = true;
            this.controls.update();
        } else {
            this.controls.enabled = true;
            this.previousBodyPosition = null;
            if (this.controls.target.distanceToSquared(this.lastFreeZoomTarget) > 0.25) {
                this.lastFreeZoomTarget.copy(this.controls.target);
                this.updateZoomLimits();
            }
            this.controls.update();
        }

        const cameraMoved =
            this.camera.position.distanceToSquared(this.lastRenderedCamPos) > 1e-12 ||
            (1 - Math.abs(this.camera.quaternion.dot(this.lastRenderedCamQuat))) > 1e-12;
        const isActiveOrDirty =
            this.timeScale !== 0 ||
            journeyPlaying ||
            this.cameraTransition !== null ||
            this.tourMode ||
            shouldUpdateEphemeris ||
            cameraMoved ||
            this.renderDirty;

        if (!isActiveOrDirty) {
            // When paused with a stationary camera and no dirty scene state, throttle keep-alive
            // redraws (for subtle background starfield twinkle) to ~4 Hz instead of 60-240 Hz.
            this.idleAccumulatedTime += rawDelta;
            if (this.idleAccumulatedTime < 0.25) {
                return;
            }
            this.idleAccumulatedTime = 0;
        } else {
            this.idleAccumulatedTime = 0;
        }
        this.renderDirty = false;
        this.lastRenderedCamPos.copy(this.camera.position);
        this.lastRenderedCamQuat.copy(this.camera.quaternion);

        if (isActiveOrDirty && this.adaptiveResolution && rawDelta > 0) {
            this.updateAdaptiveResolution(rawDelta * 1000);
        }

        this.updateMeasurement();

        // Update distance-based planet/moon LODs & secondary shell culling
        this.refreshAllLODs();

        // Schedule omnidirectional PointLight shadow cubemap updates strictly on shadow-caster LOD changes
        // or meaningful astronomical motion (the Sun-centered cubemap is 100% view-independent).
        if (this.renderer?.shadowMap) {
            let casterMask = 0;
            let hasMoonShadowCaster = false;
            const planetCount = Math.min(12, this.planets.length);
            for (let i = 0; i < planetCount; i++) {
                const p = this.planets[i];
                if (p.mesh?.castShadow) {
                    casterMask |= (1 << i);
                }
                const firstMoon = p.moons?.[0];
                if (firstMoon?.mesh?.castShadow) {
                    casterMask |= (1 << (i + 12));
                    hasMoonShadowCaster = true;
                }
            }
            const isSpacecraftShadowCaster = Boolean(
                this.focusedBody && this.spacecrafts.includes(this.focusedBody as Spacecraft)
            );
            if (isSpacecraftShadowCaster) {
                casterMask |= (1 << 28);
            }

            const hasFastShadowCaster = hasMoonShadowCaster || isSpacecraftShadowCaster;
            const shadowSimThreshold = isSpacecraftShadowCaster ? 2e-5 : (hasMoonShadowCaster ? 1.2e-4 : 0.008);
            const casterMaskChanged = casterMask !== this.lastShadowCasterMask;
            const isFirstShadowPass = Number.isNaN(this.lastShadowSimTime);
            const simMovedEnough = isFirstShadowPass || Math.abs(simTimePassed - this.lastShadowSimTime) >= shadowSimThreshold;

            this.shadowFrameCounter++;
            const minFrameInterval = hasFastShadowCaster ? 2 : 4;
            if (casterMaskChanged || isFirstShadowPass || (simMovedEnough && this.shadowFrameCounter >= minFrameInterval)) {
                this.renderer.shadowMap.needsUpdate = true;
                this.lastShadowSimTime = simTimePassed;
                this.lastShadowCasterMask = casterMask;
                this.shadowFrameCounter = 0;
            }
        }

        // Reset renderer stats manually before render so PerformanceMonitor captures full scene calls & triangles
        this.renderer.info?.reset?.();
        // World matrices are updated once here (scene.matrixWorldAutoUpdate is off) so the line batcher
        // sees this frame's transforms before mirroring orbit paths & trails into merged draw calls.
        this.scene.updateMatrixWorld?.();
        if (this.lineBatcher) {
            const rebaseDistance = Math.max(1e-4, this.camera.position.distanceTo(this.controls.target) * 0.25);
            this.lineBatcher.sync(this.camera.position, rebaseDistance);
        }
        // Always render through the composer (a disabled bloom pass is simply skipped). Rendering
        // directly to the canvas would require a second set of shader program variants (tone mapping
        // + sRGB output baked in), causing a multi-second compile stall whenever bloom is toggled.
        this.composer.render();
    }

    private computeJourneyDateMs(journey: SpacecraftJourneyState, progress: number): number {
        const p = Math.max(0, Math.min(1, progress));
        if (p <= 0) return journey.startMs;
        if (p >= 1) return journey.endMs;

        if (journey.splitMs !== null && journey.splitProgress > 0 && journey.splitProgress < 1) {
            if (p <= journey.splitProgress) {
                const u = p / journey.splitProgress;
                // Gentle ease-in out of Earth launch hold so Earth departure is unmistakable before accelerating into cruise
                const ease = u < 0.25 ? 0.25 * Math.pow(u / 0.25, 1.85) : u;
                return journey.startMs + (journey.splitMs - journey.startMs) * ease;
            } else {
                const v = (p - journey.splitProgress) / (1 - journey.splitProgress);
                const ease = v < 0.5
                    ? 2 * v * v
                    : 1 - Math.pow(-2 * v + 2, 2) / 2;
                return journey.splitMs + (journey.endMs - journey.splitMs) * ease;
            }
        }

        // Single-phase smooth ease-in-out
        const ease = p < 0.5
            ? 2 * p * p
            : 1 - Math.pow(-2 * p + 2, 2) / 2;
        return journey.startMs + (journey.endMs - journey.startMs) * ease;
    }

    private computeJourneyVisualDateMs(journey: SpacecraftJourneyState, progress: number): number {
        const p = Math.max(0, Math.min(1, progress));
        if (!journey.calmSolarFrame || p >= 1) {
            return this.computeJourneyDateMs(journey, p);
        }

        const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
        const name = journey.spacecraftName;

        if (name.includes('James Webb') && journey.splitMs !== null && journey.splitProgress > 0 && journey.splitProgress < 1) {
            const deploySpan = journey.splitMs - journey.startMs;
            const postSpan = (((journey.endMs - journey.splitMs) % YEAR_MS) + YEAR_MS) % YEAR_MS;
            const visualSplitMs = journey.endMs - postSpan;
            const visualStartMs = visualSplitMs - deploySpan;
            if (p <= journey.splitProgress) {
                const u = p / journey.splitProgress;
                const ease = u < 0.2 ? 0.2 * Math.pow(u / 0.2, 1.35) : u;
                return visualStartMs + deploySpan * ease;
            }
            const v = (p - journey.splitProgress) / (1 - journey.splitProgress);
            const easeV = v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
            return visualSplitMs + postSpan * easeV;
        }

        // Long-duration Earth orbiters (ISS, Hubble): smoothly glide Earth through a single calm seasonal arc (< 1 year)
        // ending at exact journey.endMs, avoiding 28-36 revolutions/10s sunlight strobe.
        const seasonalDelta = (((journey.endMs - journey.startMs) % YEAR_MS) + YEAR_MS) % YEAR_MS;
        const visualStartMs = journey.endMs - seasonalDelta;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        return visualStartMs + seasonalDelta * ease;
    }

    private applyJourneySpacecraftPacing(journey: SpacecraftJourneyState, progress: number, visualDateMs: number): void {
        const sc = journey.spacecraft;
        const p = Math.max(0, Math.min(1, progress));
        if (sc.data.escaping || p >= 1) {
            sc.setJourneyOrbitalOverride?.(null, null);
            return;
        }

        const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
        const twoPi = Math.PI * 2;
        const name = sc.data.name;

        if (name.includes('James Webb')) {
            // Keep JWST locked anti-sunward to Earth's calm visual heliocentric longitude throughout L2 cruise
            sc.setJourneyOrbitalOverride?.(sc.computeAngleAtDate(visualDateMs), null);
            return;
        }

        if (name.includes('Cassini') && journey.splitMs !== null && journey.splitProgress > 0 && p > journey.splitProgress) {
            const v = (p - journey.splitProgress) / Math.max(0.01, 1 - journey.splitProgress);
            const thetaStart = sc.computeAngleAtDate(journey.splitMs);
            const thetaEnd = sc.computeAngleAtDate(journey.endMs);
            const rawRevs = (journey.endMs - journey.splitMs) / (sc.data.period * YEAR_MS);
            const revs = Math.min(Math.floor(Math.max(0, rawRevs)), 4);
            const deltaMod = (((thetaEnd - thetaStart) % twoPi) + twoPi) % twoPi;
            const easeV = v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
            const angle = (((thetaStart + (revs * twoPi + deltaMod) * easeV) % twoPi) + twoPi) % twoPi;
            sc.setJourneyOrbitalOverride?.(angle, null);
            return;
        }

        // Earth orbiters (ISS, Hubble, Sputnik 1): smooth launch ascent + 4 calm readable inclined orbits landing on exact thetaEnd
        if (sc.arrivalTimestamp === null && sc.data.period > 0) {
            const thetaStart = sc.computeAngleAtDate(journey.startMs);
            const thetaEnd = sc.computeAngleAtDate(journey.endMs);
            const rawRevs = (journey.endMs - journey.startMs) / (sc.data.period * YEAR_MS);
            const revs = Math.min(Math.floor(Math.max(0, rawRevs)), 4);
            const deltaMod = (((thetaEnd - thetaStart) % twoPi) + twoPi) % twoPi;
            const easeP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            const angle = (((thetaStart + (revs * twoPi + deltaMod) * easeP) % twoPi) + twoPi) % twoPi;
            const ascent = Math.min(1, p / 0.14);
            sc.setJourneyOrbitalOverride?.(angle, ascent);
            return;
        }

        sc.setJourneyOrbitalOverride?.(null, null);
    }

    private computeJourneyPhase(journey: SpacecraftJourneyState): SpacecraftJourneyPhase {
        if (journey.isComplete || journey.progress >= 0.999) {
            return journey.endsAtMissionEnd ? 'ended' : 'arrived';
        }
        if (journey.progress <= 0.015) return 'launch';
        const sc = journey.spacecraft;
        if (sc.data.escaping) {
            return sc.isInTransit ? 'cruise' : 'interstellar';
        }
        if (sc.isReturning) {
            return 'return';
        }
        if (sc.isInTransit) {
            return sc.data.name.includes('Cassini') ? 'cruise' : 'transfer';
        }
        return 'orbit';
    }

    private applyJourneyCamera(journey: SpacecraftJourneyState, rawDelta: number, immediate: boolean): void {
        const sc = journey.spacecraft;
        if (!sc?.mesh || !this.camera || !this.controls) return;

        sc.mesh.updateWorldMatrix?.(true, false);
        sc.mesh.getWorldPosition(SceneManager._vJourneyPos);

        const p = Math.max(0, Math.min(1, journey.progress));
        const bell = Math.sin(p * Math.PI);
        const closeDist = Math.max(this.realisticDistances ? 0.015 : 1.8, sc.getVisualRadius() * 4.8);
        const name = sc.data.name;

        SceneManager._vJourneyTarget.copy(SceneManager._vJourneyPos);

        let desiredDist = closeDist;
        let elevRatio = 0.40;
        let azOffset = 0.72;

        if (name.includes('Apollo 11')) {
            if (sc.isInTransit) {
                const u = sc.transitProgress;
                const tBell = Math.sin(u * Math.PI);
                desiredDist = this.realisticDistances
                    ? (0.045 + 0.24 * tBell)
                    : (6.2 + 8.0 * tBell);
                elevRatio = 0.44 + 0.16 * tBell;
                const earth = this.planets.find(pl => pl.data.name === 'Earth');
                if (earth) {
                    earth.orbitGroup.updateWorldMatrix?.(true, false);
                    earth.orbitGroup.getWorldPosition(SceneManager._vJourneyEarth);
                    SceneManager._vJourneyTarget.lerp(SceneManager._vJourneyEarth, 0.28 * tBell);
                }
            } else {
                const parentBody = sc.parentCelestialBody as CelestialBody | undefined;
                if (parentBody?.orbitGroup) {
                    parentBody.orbitGroup.updateWorldMatrix?.(true, false);
                    parentBody.orbitGroup.getWorldPosition(SceneManager._vJourneyEarth);
                    SceneManager._vJourneyTarget.copy(SceneManager._vJourneyEarth);
                }
                desiredDist = this.realisticDistances ? 0.045 : 4.2;
                elevRatio = 0.40;
            }
        } else if (name.includes('Cassini')) {
            if (sc.isInTransit) {
                const u = sc.transitProgress;
                const tBell = Math.sin(u * Math.PI);
                desiredDist = this.realisticDistances
                    ? (0.06 + 720 * Math.pow(tBell, 0.85))
                    : (5.8 + 218 * Math.pow(tBell, 0.85));
                elevRatio = 0.36 + 0.34 * tBell;
                azOffset = 0.72 + 0.35 * tBell;
            } else {
                const postU = Math.max(0, Math.min(1, (p - journey.splitProgress) / Math.max(0.05, 1 - journey.splitProgress)));
                // Anchor camera calmly on Saturn while Cassini orbits, then swoop in for final close-up
                const hostBlend = postU < 0.72 ? 1.0 : Math.max(0, 1 - (postU - 0.72) / 0.28);
                const hostSmooth = hostBlend * hostBlend * (3 - 2 * hostBlend);
                const saturn = this.planets.find(pl => pl.data.name === 'Saturn');
                if (saturn && hostSmooth > 0.001) {
                    saturn.orbitGroup.updateWorldMatrix?.(true, false);
                    saturn.orbitGroup.getWorldPosition(SceneManager._vJourneyEarth);
                    SceneManager._vJourneyTarget.lerp(SceneManager._vJourneyEarth, hostSmooth);
                }
                const saturnFrame = this.realisticDistances ? 0.22 : 34;
                desiredDist = closeDist + (saturnFrame - closeDist) * hostSmooth;
                elevRatio = 0.42;
            }
        } else if (sc.data.escaping) {
            const radial = SceneManager._vJourneyPos.length();
            const wideSpan = this.realisticDistances
                ? Math.min(radial * 0.26, 3200)
                : Math.min(radial * 0.44, 460);
            const launchDist = this.realisticDistances ? 0.05 : 6.0;
            const endDist = closeDist;
            const baseDist = launchDist * (1 - p) + endDist * p;
            desiredDist = Math.max(closeDist, baseDist + wideSpan * Math.pow(bell, 0.75));
            elevRatio = 0.36 + 0.30 * bell;
            azOffset = 0.72 + 0.45 * bell;
        } else if (name.includes('James Webb')) {
            const earth = this.planets.find(pl => pl.data.name === 'Earth');
            const hostBlend = p < 0.72 ? Math.sin(Math.min(1, p / 0.72) * Math.PI) : 0;
            if (earth && hostBlend > 0.001) {
                earth.orbitGroup.updateWorldMatrix?.(true, false);
                earth.orbitGroup.getWorldPosition(SceneManager._vJourneyEarth);
                SceneManager._vJourneyTarget.lerp(SceneManager._vJourneyEarth, 0.45 * hostBlend);
            }
            const wideDist = this.realisticDistances ? Math.max(0.16, closeDist * 6) : 8.2;
            desiredDist = closeDist + (wideDist - closeDist) * Math.pow(bell, 0.65);
            elevRatio = 0.40 + 0.14 * bell;
        } else {
            // Earth orbiters (ISS, Hubble, Sputnik 1): anchor look-at calmly on Earth during orbital cruise
            // so Earth stays rock-steady with zero dizzy camera wobble, then glide smoothly in to spacecraft close-up.
            let hostWeight = 1.0;
            if (p < 0.12) {
                hostWeight = 0.35 + 0.65 * (p / 0.12);
            } else if (p > 0.78) {
                hostWeight = Math.max(0, 1 - (p - 0.78) / 0.22);
            }
            const hostSmooth = hostWeight * hostWeight * (3 - 2 * hostWeight);
            const earth = this.planets.find(pl => pl.data.name === 'Earth');
            if (earth && hostSmooth > 0.001) {
                earth.orbitGroup.updateWorldMatrix?.(true, false);
                earth.orbitGroup.getWorldPosition(SceneManager._vJourneyEarth);
                SceneManager._vJourneyTarget.lerp(SceneManager._vJourneyEarth, hostSmooth);
            }
            const wideDist = this.realisticDistances ? Math.max(0.055, closeDist * 4.5) : 7.4;
            desiredDist = closeDist + (wideDist - closeDist) * hostSmooth;
            elevRatio = 0.38 + 0.10 * hostSmooth;
            azOffset = 0.72 + 0.35 * p;
        }

        const planarDistSq = SceneManager._vJourneyTarget.x * SceneManager._vJourneyTarget.x + SceneManager._vJourneyTarget.z * SceneManager._vJourneyTarget.z;
        if (planarDistSq > 1e-4) {
            const invLen = 1 / Math.sqrt(planarDistSq);
            const toSunX = -SceneManager._vJourneyTarget.x * invLen;
            const toSunZ = -SceneManager._vJourneyTarget.z * invLen;
            const cosA = Math.cos(azOffset);
            const sinA = Math.sin(azOffset);
            const dirX = toSunX * cosA - toSunZ * sinA;
            const dirZ = toSunX * sinA + toSunZ * cosA;
            SceneManager._vJourneyOffset.set(dirX * desiredDist, desiredDist * elevRatio, dirZ * desiredDist);
        } else {
            SceneManager._vJourneyOffset.set(desiredDist * 0.85, desiredDist * elevRatio, desiredDist * 0.85);
        }

        SceneManager._vJourneyDesiredCam.copy(SceneManager._vJourneyTarget).add(SceneManager._vJourneyOffset);

        if (immediate) {
            this.camera.position.copy(SceneManager._vJourneyDesiredCam);
            this.controls.target.copy(SceneManager._vJourneyTarget);
        } else {
            const alpha = 1 - Math.exp(-Math.max(rawDelta, 0.001) * 4.2);
            // Translate with the stabilized camera target (e.g. Earth/Saturn during orbit cruise) so orbiter motion never shakes the camera
            if (this.previousBodyPosition) {
                SceneManager._vDelta.copy(SceneManager._vJourneyTarget).sub(this.previousBodyPosition);
                this.camera.position.add(SceneManager._vDelta);
                this.controls.target.add(SceneManager._vDelta);
            }
            this.camera.position.lerp(SceneManager._vJourneyDesiredCam, alpha);
            this.controls.target.lerp(SceneManager._vJourneyTarget, alpha);
        }

        if (this.previousBodyPosition) {
            this.previousBodyPosition.copy(SceneManager._vJourneyTarget);
        } else {
            this.previousBodyPosition = SceneManager._vJourneyTarget.clone();
        }
    }

    public startSpacecraftJourney(
        spacecraftName: string,
        launchDate: Date,
        endDate: Date,
        restoreTimeScale?: number
    ): boolean {
        const sc = this.spacecrafts.find(s => s.data.name === spacecraftName);
        if (!sc || Number.isNaN(launchDate.getTime())) return false;

        if (this.spacecraftJourney) {
            this.spacecraftJourney.spacecraft.setJourneyHighlight?.(false);
            this.spacecraftJourney.spacecraft.setJourneyOrbitalOverride?.(null, null);
            this.spacecraftJourney = null;
        }

        const startMs = launchDate.getTime();
        const rawEndMs = Number.isNaN(endDate.getTime()) ? Date.now() : endDate.getTime();
        const requestedEndMs = rawEndMs > startMs + 60_000
            ? rawEndMs
            : Math.max(startMs + 86_400_000, Date.now());
        // Completed historical missions (Sputnik 1, Apollo 11, Cassini) end at their historical mission endDate
        // rather than continuing to orbit after atmospheric reentry, splashdown, or Grand Finale.
        const endsAtMissionEnd = Boolean(
            sc.endTimestamp !== null &&
            sc.endTimestamp > startMs + 60_000 &&
            requestedEndMs >= sc.endTimestamp
        );
        const endMs = endsAtMissionEnd && sc.endTimestamp !== null
            ? sc.endTimestamp
            : requestedEndMs;

        const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
        let splitMs: number | null = null;
        let splitProgress = 0;
        let duration = 10.5;

        if (spacecraftName.includes('Apollo 11')) {
            // Full 8.14-day mission naturally spans ~39% outbound TLI, ~30% lunar orbit, ~31% return TEI
            splitMs = null;
            duration = 11.5;
        } else if (spacecraftName.includes('Cassini')) {
            splitMs = sc.arrivalTimestamp;
            splitProgress = 0.56;
            duration = 12.5;
        } else if (spacecraftName.includes('James Webb')) {
            splitMs = sc.arrivalTimestamp;
            splitProgress = 0.48;
            duration = 11.5;
        } else if (spacecraftName.includes('Voyager 1')) {
            // Exact Saturn flyby (1980-11-12) separates planetary Grand Tour from +35 deg interstellar climb
            splitMs = Date.UTC(1980, 10, 12, 23, 46, 0);
            splitProgress = 0.58;
            duration = 13.5;
        } else if (spacecraftName.includes('Voyager 2')) {
            // Exact Neptune flyby (1989-08-25) separates 4-planet Grand Tour from -38.5 deg interstellar dive
            splitMs = Date.UTC(1989, 7, 25, 3, 56, 0);
            splitProgress = 0.62;
            duration = 14.5;
        } else if (spacecraftName.includes('Sputnik 1')) {
            splitMs = null;
            duration = 10.5;
        }

        if (splitMs !== null && !(splitMs > startMs + 60_000 && splitMs < endMs - 60_000)) {
            splitMs = null;
            splitProgress = 0;
        }

        if (!this.showSpacecrafts) {
            this.toggleSpacecrafts(true);
        }
        if ((sc.parentCelestialBody as CelestialBody | undefined)?.isMoon && !this.showMoons) {
            this.toggleMoons(true);
        }
        this.clearSpacecraftFocusedPreviews(sc);
        sc.setFocusedPreview?.(false);
        sc.ensureModelBuilt?.();
        sc.setJourneyHighlight?.(true);

        const savedScale = (restoreTimeScale !== undefined && restoreTimeScale > 0)
            ? restoreTimeScale
            : (this.timeScale > 0 ? this.timeScale : SceneManager.DEFAULT_TIME_SCALE);

        this.timeScale = 0;
        this.onTimeScaleChange?.(0);

        const calmSolarFrame = Boolean(
            !sc.data.escaping &&
            sc.data.targetBody === 'Earth' &&
            (endMs - startMs) > YEAR_MS * 1.25
        );

        const journey: SpacecraftJourneyState = {
            spacecraftName: sc.data.name,
            spacecraft: sc,
            startMs,
            endMs,
            endsAtMissionEnd,
            calmSolarFrame,
            splitMs,
            splitProgress,
            holdDuration: 0.75,
            duration,
            elapsed: 0,
            progress: 0,
            isPaused: false,
            isComplete: false,
            restoreTimeScale: savedScale,
            userTookCamera: false,
            phase: 'launch'
        };
        this.spacecraftJourney = journey;
        this.applyTraceVisibility();

        this.isInternalJourneySync = true;
        this.planets.forEach(planet => planet.clearTrail?.());
        this.simDate = new Date(startMs);
        const initVisualMs = this.computeJourneyVisualDateMs(journey, 0);
        this.applyJourneySpacecraftPacing(journey, 0, initVisualMs);
        if (calmSolarFrame) {
            this.syncEphemerisAtVisualDate(initVisualMs);
        } else {
            this.syncEphemeris(false);
        }
        this.isInternalJourneySync = false;

        this.focusedBody = sc;
        this.surfaceViewBody = null;
        this.focusedStar = null;
        this.focusedConstellation = null;
        this.cameraTransition = null;
        this.camera.up.set(0, 1, 0);
        this.spacecrafts.forEach(s => s.setShadowCasting?.(s === sc));
        if (this.controls) {
            this.controls.autoRotate = false;
            this.controls.enabled = true;
        }

        this.applyJourneyCamera(journey, 0, true);
        this.updateZoomLimits();
        this.finalizeEphemerisSync();
        this.onJourneyStateChange?.(journey);
        return true;
    }

    public setSpacecraftJourneyPaused(paused: boolean): void {
        const journey = this.spacecraftJourney;
        if (!journey) return;
        if (!paused && journey.isComplete) {
            this.replaySpacecraftJourney();
            return;
        }
        journey.isPaused = paused;
        this.renderDirty = true;
        this.onJourneyStateChange?.(journey);
    }

    private syncEphemerisAtVisualDate(visualDateMs: number): void {
        const yearsSince2000 = (visualDateMs - this.baseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        const visualSimTime = yearsSince2000 * SceneManager.EARTH_YEAR_SIM_SECONDS;
        this.lastUpdatedSimTime = this.getSimTimePassed();
        this.lastUpdatedRealisticDistances = this.realisticDistances;

        this.planets.forEach(planet => {
            planet.update(0, visualSimTime, 0, true);
        });
        this.comets.forEach(comet => {
            comet.update(0, visualSimTime, 0);
            if (!this.showComets) {
                if (comet.mesh) comet.mesh.visible = false;
                if (comet.orbitLine) comet.orbitLine.visible = false;
                if (comet.tailParticles) comet.tailParticles.visible = false;
            }
        });
        this.spacecrafts.forEach(sc => {
            sc.update(0, visualSimTime, this.simDate, 0);
            if (!this.showSpacecrafts) {
                if (sc.mesh) sc.mesh.visible = false;
                if (sc.orbitLine) sc.orbitLine.visible = false;
            }
        });
        this.syncBelts(visualSimTime, true);
        this.scene.updateMatrixWorld?.(true);
    }

    public seekSpacecraftJourney(progress: number): void {
        const journey = this.spacecraftJourney;
        if (!journey) return;
        const p = Math.max(0, Math.min(1, progress));
        journey.progress = p;
        journey.elapsed = p <= 0 ? 0 : journey.holdDuration + p * journey.duration;
        journey.isComplete = p >= 1;

        this.isInternalJourneySync = true;
        this.simDate = new Date(this.computeJourneyDateMs(journey, p));
        const visualMs = this.computeJourneyVisualDateMs(journey, p);
        this.applyJourneySpacecraftPacing(journey, p, visualMs);
        if (journey.calmSolarFrame && p < 1) {
            this.syncEphemerisAtVisualDate(visualMs);
        } else {
            this.syncEphemeris(false);
        }
        this.isInternalJourneySync = false;

        journey.phase = this.computeJourneyPhase(journey);
        if (!journey.userTookCamera && this.focusedBody === journey.spacecraft) {
            this.applyJourneyCamera(journey, 0, true);
        }
        this.finalizeEphemerisSync();
        this.onJourneyStateChange?.(journey);
    }

    public replaySpacecraftJourney(): void {
        const journey = this.spacecraftJourney;
        if (!journey) return;
        journey.elapsed = 0;
        journey.progress = 0;
        journey.isPaused = false;
        journey.isComplete = false;
        journey.userTookCamera = false;
        journey.phase = 'launch';
        journey.spacecraft.setJourneyHighlight?.(true);

        this.timeScale = 0;
        this.onTimeScaleChange?.(0);
        if (this.controls) {
            this.controls.autoRotate = false;
        }
        this.focusedBody = journey.spacecraft;

        this.isInternalJourneySync = true;
        this.planets.forEach(planet => planet.clearTrail?.());
        this.simDate = new Date(journey.startMs);
        const visualMs = this.computeJourneyVisualDateMs(journey, 0);
        this.applyJourneySpacecraftPacing(journey, 0, visualMs);
        if (journey.calmSolarFrame) {
            this.syncEphemerisAtVisualDate(visualMs);
        } else {
            this.syncEphemeris(false);
        }
        this.isInternalJourneySync = false;

        this.applyJourneyCamera(journey, 0, true);
        this.updateZoomLimits();
        this.finalizeEphemerisSync();
        this.onJourneyStateChange?.(journey);
    }

    public stopSpacecraftJourney(restoreClock: boolean = true): void {
        const journey = this.spacecraftJourney;
        if (!journey) return;
        journey.spacecraft.setJourneyHighlight?.(false);
        journey.spacecraft.setJourneyOrbitalOverride?.(null, null);
        const savedScale = journey.restoreTimeScale;
        const wasFocused = this.focusedBody === journey.spacecraft;
        const atHistoricEnd = journey.endsAtMissionEnd && this.simDate.getTime() >= journey.endMs;
        const wasCalmFrame = journey.calmSolarFrame && !journey.isComplete;
        this.spacecraftJourney = null;
        this.applyTraceVisibility();
        this.planets.forEach(planet => planet.clearTrail?.());
        if (wasCalmFrame) {
            this.syncEphemeris(true);
            if (wasFocused && journey.spacecraft.mesh) {
                journey.spacecraft.mesh.updateWorldMatrix?.(true, false);
                journey.spacecraft.mesh.getWorldPosition(SceneManager._vPos);
                if (this.previousBodyPosition) {
                    this.previousBodyPosition.copy(SceneManager._vPos);
                }
            }
        }
        if (restoreClock && !atHistoricEnd && this.timeScale === 0 && savedScale > 0) {
            this.timeScale = savedScale;
            this.onTimeScaleChange?.(this.timeScale);
        }
        if (this.controls && wasFocused) {
            this.controls.autoRotate = true;
        }
        this.updateZoomLimits();
        this.refreshAllLODs();
        this.renderDirty = true;
        this.onJourneyStateChange?.(null);
    }

    public getSpacecraftJourneyState(): SpacecraftJourneyState | null {
        return this.spacecraftJourney;
    }

    private getMissionRelevantBodies(sc: Spacecraft): { planets: Set<string>; moons: Set<string> } {
        const planets = new Set<string>(['Earth']);
        const moons = new Set<string>();
        const name = sc.data?.name || '';

        if (name.includes('Voyager 1')) {
            planets.add('Jupiter');
            planets.add('Saturn');
        } else if (name.includes('Voyager 2')) {
            planets.add('Jupiter');
            planets.add('Saturn');
            planets.add('Uranus');
            planets.add('Neptune');
        } else if (name.includes('Cassini')) {
            planets.add('Saturn');
        } else if (name.includes('Apollo 11')) {
            moons.add('Moon');
        } else {
            const target = sc.data?.targetBody;
            if (target) {
                if ((sc.parentCelestialBody as CelestialBody | undefined)?.isMoon) {
                    moons.add(target);
                } else {
                    planets.add(target);
                }
            }
        }

        return { planets, moons };
    }

    private applyTraceVisibility(): void {
        const journey = this.spacecraftJourney;

        if (!journey) {
            this.planets.forEach(planet => {
                const showOrbit = planet.data?.isDwarfPlanet
                    ? (this.showOrbits && this.showDwarfPlanets)
                    : this.showOrbits;
                planet.toggleOrbit?.(showOrbit);
                planet.toggleTrails?.(this.showTrails);
            });
            this.comets.forEach(comet => {
                comet.toggleOrbit?.(this.showOrbits && this.showComets);
            });
            this.spacecrafts.forEach(sc => {
                sc.toggleOrbit?.(this.showOrbits);
            });
            return;
        }

        const relevant = this.getMissionRelevantBodies(journey.spacecraft);

        // During spacecraft missions:
        // 1. Disable & clear all planetary/moon motion trails so fast multi-year playback never leaves jagged chords.
        // 2. Keep orbit lines only for the mission's participating planets/moons and the active spacecraft itself,
        //    hiding unrelated planets, dwarf planets, moons, comets, and other spacecraft trajectories.
        this.planets.forEach(planet => {
            planet.toggleTrails?.(false);
            const isMissionPlanet = relevant.planets.has(planet.data?.name);
            const showPlanetOrbit =
                this.showOrbits &&
                isMissionPlanet &&
                (!planet.data?.isDwarfPlanet || this.showDwarfPlanets);
            planet.toggleOrbit?.(showPlanetOrbit);
            planet.moons?.forEach(moon => {
                const showMoonOrbit = this.showOrbits && relevant.moons.has(moon.data?.name);
                moon.toggleOrbit?.(showMoonOrbit);
            });
        });

        this.comets.forEach(comet => {
            comet.toggleOrbit?.(false);
        });

        this.spacecrafts.forEach(sc => {
            const isMissionSc = sc === journey.spacecraft;
            sc.toggleOrbit?.(isMissionSc ? this.showOrbits : false);
        });
    }

    toggleOrbits(visible: boolean) {
        this.showOrbits = visible;
        this.renderDirty = true;
        PreferencesManager.set('showOrbits', visible);
        this.applyTraceVisibility();
    }

    toggleComets(visible: boolean) {
        this.showComets = visible;
        this.renderDirty = true;
        PreferencesManager.set('showComets', visible);
        const simTimePassed = visible ? this.getSimTimePassed() : 0;
        this.comets.forEach(comet => {
            if (visible) {
                comet.update(0, simTimePassed, 0);
            }
            if (comet.mesh) comet.mesh.visible = visible;
            if (comet.orbitLine) comet.orbitLine.visible = visible && this.showOrbits && !this.spacecraftJourney;
            if (comet.tailParticles) comet.tailParticles.visible = visible;
        });
    }

    toggleMoons(visible: boolean) {
        this.showMoons = visible;
        this.renderDirty = true;
        PreferencesManager.set('showMoons', visible);
        this.planets.forEach(planet => planet.toggleMoons?.(visible));
    }

    toggleMeteors(visible: boolean) {
        this.showMeteors = visible;
        this.renderDirty = true;
        PreferencesManager.set('showMeteors', visible);
        this.planets.forEach(planet => planet.toggleMeteors?.(visible));
    }

    toggleTrails(visible: boolean) {
        this.showTrails = visible;
        this.renderDirty = true;
        PreferencesManager.set('showTrails', visible);
        this.applyTraceVisibility();
    }

    toggleSpacecrafts(visible: boolean) {
        this.showSpacecrafts = visible;
        this.renderDirty = true;
        PreferencesManager.set('showSpacecraft', visible);
        const simTimePassed = visible ? this.getSimTimePassed() : 0;
        this.spacecrafts.forEach(sc => {
            if (visible) {
                sc.update(0, simTimePassed, this.simDate, 0);
            }
            if (typeof sc.setSpacecraftVisible === 'function') {
                sc.setSpacecraftVisible(visible);
            } else {
                const isLaunched = !sc.baseGroup || sc.baseGroup.visible !== false;
                if (sc.mesh) sc.mesh.visible = visible && isLaunched;
                if (sc.orbitLine) sc.orbitLine.visible = visible && this.showOrbits && isLaunched;
            }
        });
        if (visible) {
            this.refreshAllLODs();
        }
    }

    toggleAsteroids(visible: boolean) {
        this.showAsteroids = visible;
        this.renderDirty = true;
        PreferencesManager.set('showAsteroids', visible);
        if (this.asteroidBelt) {
            this.asteroidBelt.visible = visible;
            if (visible) {
                this.syncBelts(this.getSimTimePassed(), true);
            }
        }
    }

    toggleKuiperBelt(visible: boolean) {
        this.showKuiperBelt = visible;
        this.renderDirty = true;
        PreferencesManager.set('showKuiperBelt', visible);
        if (this.kuiperBelt) {
            this.kuiperBelt.visible = visible;
            if (visible) {
                this.syncBelts(this.getSimTimePassed(), true);
            }
        }
    }

    toggleDwarfPlanets(visible: boolean) {
        this.showDwarfPlanets = visible;
        this.renderDirty = true;
        PreferencesManager.set('showDwarfPlanets', visible);
        this.planets.forEach(planet => {
            if (planet.data?.isDwarfPlanet) {
                planet.orbitGroup.visible = visible;
            }
        });
        this.applyTraceVisibility();
    }

    toggleConstellations(visible?: boolean): boolean {
        const next = this.constellationManager.toggleVisibility(visible);
        this.showConstellations = next;
        this.renderDirty = true;
        PreferencesManager.set('showConstellations', next);
        return next;
    }

    toggleBloom(visible?: boolean): boolean {
        const next = visible !== undefined ? visible : (this.bloomPass ? !this.bloomPass.enabled : !PreferencesManager.get('enableBloom'));
        if (this.bloomPass) {
            this.bloomPass.enabled = next;
        }
        this.renderDirty = true;
        PreferencesManager.set('enableBloom', next);
        return next;
    }

    toggleHabitableZone(visible: boolean) {
        this.showHabitableZone = visible;
        this.renderDirty = true;
        PreferencesManager.set('showHabitableZone', visible);
        if (this.habitableZoneMesh) {
            this.habitableZoneMesh.visible = visible;
        }
    }

    toggleEclipticGrid(visible: boolean) {
        this.showEclipticGrid = visible;
        this.renderDirty = true;
        PreferencesManager.set('showEclipticGrid', visible);
        if (this.eclipticGridMesh) {
            this.eclipticGridMesh.visible = visible;
        }
    }

    toggleRealisticLighting(visible: boolean) {
        this.realisticLighting = visible;
        this.renderDirty = true;
        PreferencesManager.set('realisticLighting', visible);
        if (this.ambientLight) {
            this.ambientLight.intensity = visible ? 0.04 : 0.16;
        }
        if (this.pointLight) {
            this.pointLight.intensity = visible ? 3.45 : 3.1;
        }
    }

    toggleAxes(visible: boolean) {
        this.showAxes = visible;
        this.renderDirty = true;
        PreferencesManager.set('showAxes', visible);
        this.planets.forEach(planet => planet.toggleAxes?.(visible));
    }

    toggleRealisticDistances(visible: boolean) {
        this.realisticDistances = visible;
        PreferencesManager.set('realisticDistances', visible);
        this.updateRealisticSizes();
    }

    setRealSizeRatio(ratio: number) {
        this.realSizeRatio = ratio;
        this.updateRealisticSizes();
    }

    updateRealisticSizes() {
        const sun = this.planets.find(p => p.data.name === 'Sun');
        if (sun && sun.labelSprite) {
            sun.showLabel = this.realisticDistances;
            sun.labelSprite.visible = this.realisticDistances;
            if (this.realisticDistances) {
                sun.ensureLabelRendered?.();
            }
        }

        this.planets.forEach(planet => {
            planet.rebuildOrbit?.(this.realisticDistances, this.realSizeRatio);
            if (planet.labelSprite) {
                planet.showLabel = this.realisticDistances;
                planet.labelSprite.visible = this.realisticDistances;
                if (this.realisticDistances) {
                    planet.ensureLabelRendered?.();
                }
            }
        });

        this.comets.forEach(comet => {
            comet.rebuildOrbit?.(this.realisticDistances, this.realSizeRatio);
        });

        this.spacecrafts.forEach(sc => {
            sc.rebuildOrbit?.(this.realisticDistances, this.realSizeRatio);
        });

        this.applyTraceVisibility();

        if (this.pointLight) {
            this.pointLight.shadow.camera.far = this.realisticDistances ? 10000 : 2000;
            this.pointLight.shadow.camera.updateProjectionMatrix();
        }

        this.syncEphemeris();

        // Re-frame currently focused body smoothly if scale changed drastically
        if (this.focusedBody && 'data' in this.focusedBody && this.focusedBody.data?.name) {
            this.focusOnBody(this.focusedBody.data.name, false);
        } else {
            this.updateZoomLimits();
        }
    }

    private clearSpacecraftFocusedPreviews(except?: Spacecraft) {
        const simTimePassed = this.getSimTimePassed();
        this.spacecrafts.forEach(sc => {
            if (sc !== except && sc.isFocusedPreview) {
                sc.setFocusedPreview?.(false);
                sc.update(0, simTimePassed, this.simDate, 0);
            }
        });
    }

    focusOnBody(name: string, smooth: boolean = true) {
        if (this.spacecraftJourney && this.spacecraftJourney.spacecraftName !== name) {
            this.stopSpacecraftJourney(true);
        }
        this.renderDirty = true;
        let target: CelestialBody | Comet | Spacecraft | undefined;

        const findTarget = (body: CelestialBody) => {
            if (body.data.name === name) {
                target = body;
            }
            body.moons.forEach(findTarget);
        };

        this.planets.forEach(findTarget);
        target = target || this.comets.find((c: Comet) => c.data.name === name);
        target = target || this.spacecrafts.find((s: Spacecraft) => s.data.name === name);

        if (target && target.mesh) {
            if (this.spacecrafts.includes(target as Spacecraft)) {
                const sc = target as Spacecraft;
                this.clearSpacecraftFocusedPreviews();
                if (!this.showSpacecrafts) {
                    this.toggleSpacecrafts(true);
                }
                if ((sc.parentCelestialBody as CelestialBody | undefined)?.isMoon && !this.showMoons) {
                    this.toggleMoons(true);
                }
                // Never materialize a spacecraft in 3D space before its launch date or after its mission end date.
                // Instead, smoothly focus its host celestial body while keeping simDate unchanged so the dossier's
                // "Jump to Launch Date" button can replay the historical mission on demand.
                const simMs = this.simDate.getTime();
                const isOutsideMissionWindow =
                    (typeof sc.launchTimestamp === 'number' && simMs < sc.launchTimestamp) ||
                    (typeof sc.endTimestamp === 'number' && simMs > sc.endTimestamp);
                if (isOutsideMissionWindow) {
                    sc.setFocusedPreview?.(false);
                    sc.update(0, this.getSimTimePassed(), this.simDate, 0);
                    const fallbackName =
                        (sc as any).parentCelestialBody?.data?.name ||
                        sc.data?.targetBody ||
                        'Earth';
                    this.focusOnBody(fallbackName, smooth);
                    return;
                }
            } else {
                this.clearSpacecraftFocusedPreviews();
            }
            (target as Spacecraft).ensureModelBuilt?.();
            if ('data' in target && target.data?.name) {
                TextureGenerator.ensureDeferredLoaded?.(target.data.name, () => {
                    this.renderDirty = true;
                });
                if (target.data.name === 'Earth') {
                    TextureGenerator.ensureDeferredLoaded?.('EarthClouds', () => {
                        this.renderDirty = true;
                    });
                }
            }
            if ('moons' in target && Array.isArray((target as CelestialBody).moons)) {
                (target as CelestialBody).moons.forEach(m => {
                    TextureGenerator.ensureDeferredLoaded?.(m.data.name, () => {
                        this.renderDirty = true;
                    });
                });
            }
            (target as CelestialBody).ensureTransformUpToDate?.();
            target.mesh.updateWorldMatrix?.(true, false);
            target.mesh.getWorldPosition(SceneManager._vPos);

            const hasCustomVisualRadius = typeof (target as Spacecraft).getVisualRadius === 'function';
            const hasRadius = 'radius' in target.data && typeof target.data.radius === 'number';
            const scale = ('tiltGroup' in target && target.tiltGroup)
                ? (target.tiltGroup.scale?.x || 1.0)
                : (target.mesh.scale?.x || 1.0);
            const rawRadius = hasRadius ? (target.data as any).radius : 0.5;
            const visualRadius = hasCustomVisualRadius
                ? (target as Spacecraft).getVisualRadius()
                : (hasRadius ? rawRadius * scale : 0.5 * (this.realisticDistances ? 0.005 : 1.0));

            let distance = (hasRadius || hasCustomVisualRadius)
                ? visualRadius * 4.5
                : (this.realisticDistances ? Math.max(0.012, scale * 2.5) : 2.5);

            // Ringed worlds get slightly wider framing so entire ring plane fits inside viewport
            if ('rings' in target.data && (target.data as any).rings) {
                distance = visualRadius * 5.6;
            }

            // Comets need wider framing to showcase ion & dust tails
            if ('tailParticles' in target) {
                distance = Math.max(distance, this.realisticDistances ? 16 : 40);
            }

            // Frame the sunlit 3/4 hemisphere rather than landing on the pitch-black night side!
            const endOffset = new THREE.Vector3();
            const isSun = target.data.name === 'Sun';
            const planarDistSq = SceneManager._vPos.x * SceneManager._vPos.x + SceneManager._vPos.z * SceneManager._vPos.z;

            if (!isSun && planarDistSq > 1e-4) {
                const invLen = 1 / Math.sqrt(planarDistSq);
                const toSunX = -SceneManager._vPos.x * invLen;
                const toSunZ = -SceneManager._vPos.z * invLen;
                // Rotate 41 deg in azimuth from sub-solar line so sunlit day side, golden terminator, and city-lit night crescent are all clearly visible
                const angle = 0.72;
                const cosA = Math.cos(angle);
                const sinA = Math.sin(angle);
                const dirX = toSunX * cosA - toSunZ * sinA;
                const dirZ = toSunX * sinA + toSunZ * cosA;
                endOffset.set(dirX * distance, distance * 0.38, dirZ * distance);
            } else {
                endOffset.set(distance * 0.85, distance * 0.42, distance * 0.85);
            }

            const targetCamPos = SceneManager._vPos.clone().add(endOffset);

            if (smooth && this.focusedBody !== target) {
                this.cameraTransition = {
                    startPos: this.camera.position.clone(),
                    endPos: targetCamPos,
                    startTarget: this.controls.target.clone(),
                    endTarget: SceneManager._vPos.clone(),
                    targetBody: target,
                    endOffset,
                    progress: 0,
                    duration: 1.2
                };
            } else {
                this.camera.position.copy(targetCamPos);
                this.controls.target.copy(SceneManager._vPos);
                this.cameraTransition = null;
            }

            this.focusedBody = target;
            this.surfaceViewBody = null;
            this.focusedStar = null;
            this.focusedConstellation = null;
            this.camera.up.set(0, 1, 0);

            this.spacecrafts.forEach(sc => sc.setShadowCasting?.(sc === target));
            if (this.renderer?.shadowMap) {
                this.renderer.shadowMap.needsUpdate = true;
            }

            this.previousBodyPosition = SceneManager._vPos.clone();

            this.controls.autoRotate = true;
            this.controls.autoRotateSpeed = 0.5;

            this.updateZoomLimits();
            if (!smooth) {
                this.refreshAllLODs();
            }
        }
    }

    focusOnStar(starMesh: THREE.Object3D, smooth: boolean = true) {
        if (this.spacecraftJourney) {
            this.stopSpacecraftJourney(true);
        }
        this.renderDirty = true;
        this.clearSpacecraftFocusedPreviews();
        this.focusedBody = null;
        this.surfaceViewBody = null;
        this.previousBodyPosition = null;
        this.controls.autoRotate = false;
        this.focusedConstellation = null;
        this.focusedStar = starMesh;
        this.camera.up.set(0, 1, 0);

        const starPos = starMesh.position.clone();
        const cameraPos = starPos.clone().normalize().multiplyScalar(40000);

        if (smooth) {
            this.cameraTransition = {
                startPos: this.camera.position.clone(),
                endPos: cameraPos,
                startTarget: this.controls.target.clone(),
                endTarget: starPos.clone(),
                progress: 0,
                duration: 1.2
            };
        } else {
            this.camera.position.copy(cameraPos);
            this.controls.target.copy(starPos);
            this.cameraTransition = null;
        }

        this.controls.enabled = true;
        this.controls.minDistance = 200;
        this.controls.maxDistance = 20000;
    }

    focusOnConstellation(name: string, smooth: boolean = true) {
        const group = this.constellationManager.constellationMeshes.find(g => g.userData.name === name);
        if (!group) return;
        if (this.spacecraftJourney) {
            this.stopSpacecraftJourney(true);
        }
        this.renderDirty = true;

        if (!this.constellationManager.isVisible) {
            this.toggleConstellations(true);
        }

        const box = new THREE.Box3().setFromObject(group);
        const center = new THREE.Vector3();
        box.getCenter(center);

        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);

        this.clearSpacecraftFocusedPreviews();
        this.focusedBody = null;
        this.surfaceViewBody = null;
        this.previousBodyPosition = null;
        this.controls.autoRotate = false;
        this.focusedStar = null;
        this.focusedConstellation = name;
        this.camera.up.set(0, 1, 0);

        const vFov = this.camera.fov * (Math.PI / 180);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
        const minFov = Math.min(vFov, hFov);

        const padding = 1.7;
        const distance = (sphere.radius * padding) / Math.sin(minFov / 2);
        this.constellationDistance = distance;

        const dir = center.clone().normalize();
        const targetCamPos = center.clone().sub(dir.clone().multiplyScalar(distance));

        if (targetCamPos.length() < 50) {
            targetCamPos.add(new THREE.Vector3(60, 60, 0));
        }

        if (smooth) {
            this.cameraTransition = {
                startPos: this.camera.position.clone(),
                endPos: targetCamPos,
                startTarget: this.controls.target.clone(),
                endTarget: center.clone(),
                progress: 0,
                duration: 1.2
            };
        } else {
            this.camera.position.copy(targetCamPos);
            this.controls.target.copy(center);
            this.cameraTransition = null;
        }

        this.controls.enabled = true;
        this.controls.minDistance = Math.max(distance * 0.1, 100);
        this.controls.maxDistance = Math.max(distance * 3, 100000);
    }

    updateZoomLimits(): void {
        if (!this.controls) return;

        if (this.cameraTransition || (this.spacecraftJourney && !this.spacecraftJourney.isComplete)) {
            this.controls.minDistance = 0.0005;
            this.controls.maxDistance = 100000;
            return;
        }

        if (this.focusedConstellation) {
            this.controls.minDistance = Math.max(this.constellationDistance * 0.1, 100);
            this.controls.maxDistance = Math.max(this.constellationDistance * 3, 100000);
            return;
        }

        if (this.focusedStar) {
            this.controls.minDistance = 200;
            this.controls.maxDistance = 20000;
            return;
        }

        if (this.focusedBody && this.focusedBody.mesh) {
            const target = this.focusedBody;
            const isSun = target.data?.name === 'Sun';
            const hasCustomVisualRadius = typeof (target as Spacecraft).getVisualRadius === 'function';
            const scale = ('tiltGroup' in target && target.tiltGroup)
                ? target.tiltGroup.scale.x
                : (target.mesh?.scale?.x || 1.0);
            const rawRadius = ('data' in target && target.data && 'radius' in target.data) ? target.data.radius : 0.5;
            const visualRadius = hasCustomVisualRadius
                ? (target as Spacecraft).getVisualRadius()
                : rawRadius * scale;

            const nearPlane = this.camera?.near ?? 0.0001;
            const minFloor = hasCustomVisualRadius
                ? Math.max(nearPlane * 2.5, visualRadius * 0.35)
                : (this.realisticDistances ? nearPlane * 2.5 : 0.4);
            const surfaceMargin = Math.max(visualRadius * 0.25, nearPlane * 2, minFloor);
            const minDistance = visualRadius + surfaceMargin;

            let maxDistance: number;
            if (isSun) {
                maxDistance = this.realisticDistances ? 25000 : 5000;
            } else if ('tailParticles' in target) {
                maxDistance = this.realisticDistances ? 4000 : 1000;
            } else if ('targetBody' in target.data && target.data.targetBody) {
                maxDistance = this.realisticDistances ? 2500 : 600;
            } else if ('isMoon' in target && target.isMoon) {
                maxDistance = this.realisticDistances ? 3000 : 800;
            } else {
                maxDistance = this.realisticDistances ? 8000 : 1800;
            }

            this.controls.minDistance = Math.max(minDistance, nearPlane * 2);
            this.controls.maxDistance = Math.max(maxDistance, this.controls.minDistance * 1.5);
        } else {
            const sun = this.planets.find(p => p.data.name === 'Sun');
            const sunScale = (sun && sun.tiltGroup) ? sun.tiltGroup.scale.x : 1.0;
            const sunRadius = (sun ? sun.data.radius : 25) * sunScale;

            const targetPos = this.controls.target;
            const distFromSun = targetPos.length();

            if (distFromSun < sunRadius * 2) {
                const sunMinFloor = this.realisticDistances ? sunRadius * 1.25 : 30;
                this.controls.minDistance = Math.max(sunRadius * 1.25, sunMinFloor);
            } else {
                const closestRadius = this.getClosestBodyRadiusAt(targetPos);
                const freeFloor = this.realisticDistances ? 0.005 : 1.0;
                this.controls.minDistance = Math.max(closestRadius * 1.25, freeFloor);
            }

            this.controls.maxDistance = this.realisticDistances ? 25000 : 5000;
        }
    }

    private getClosestBodyRadiusAt(pos: THREE.Vector3): number {
        let closestRadius = 0;
        let minDistanceSq = 10000;

        const checkBody = (body: CelestialBody) => {
            if (body.mesh) {
                body.mesh.getWorldPosition(SceneManager._vPos);
                const dSq = pos.distanceToSquared(SceneManager._vPos);
                if (dSq < minDistanceSq) {
                    minDistanceSq = dSq;
                    const scale = body.tiltGroup ? body.tiltGroup.scale.x : 1.0;
                    closestRadius = body.data.radius * scale;
                }
            }
            body.moons.forEach(checkBody);
        };

        this.planets.forEach(checkBody);
        return closestRadius;
    }

    public getAstronomicalPositionAU(target: any, outVec: THREE.Vector3): THREE.Vector3 {
        if (!target) return outVec.set(0, 0, 0);

        const rawName = target.data?.name || target.name || '';
        if (rawName === 'Sun') {
            return outVec.set(0, 0, 0);
        }

        const planet = this.planets.find(p => p === target || (rawName !== '' && p.data?.name === rawName));
        if (planet && planet.data) {
            const a = planet.data.distanceAU ?? ((planet.data.distance ?? 0) / 130);
            if (a === 0) {
                return outVec.set(0, 0, 0);
            }
            const st = computeKeplerianState(
                planet.angle ?? 0,
                a,
                planet.data.eccentricity ?? 0,
                false,
                planet.data.inclination ?? 0,
                planet.data.longitudeOfPerihelion ?? 0,
                planet.data.longitudeOfAscendingNode ?? 0,
                planet.data.retrograde ? -1 : 1,
                SceneManager._keplerState
            );
            return outVec.set(st.x, st.y, st.z);
        }

        for (const p of this.planets) {
            const moon = p.moons?.find(m => m === target || (rawName !== '' && m.data?.name === rawName));
            if (moon && moon.data) {
                this.getAstronomicalPositionAU(p, outVec);
                const parentX = outVec.x;
                const parentY = outVec.y;
                const parentZ = outVec.z;
                const a = moon.data.distanceAU ?? ((moon.data.distance ?? 0) / 130);
                const st = computeKeplerianState(
                    moon.angle ?? 0,
                    a,
                    moon.data.eccentricity ?? 0,
                    false,
                    moon.data.inclination ?? 0,
                    moon.data.longitudeOfPerihelion ?? 0,
                    moon.data.longitudeOfAscendingNode ?? 0,
                    moon.data.retrograde ? -1 : 1,
                    SceneManager._keplerState
                );
                return outVec.set(parentX + st.x, parentY + st.y, parentZ + st.z);
            }
        }

        const comet = this.comets.find(c => c === target || (rawName !== '' && c.data?.name === rawName));
        if (comet && comet.data) {
            const a = comet.data.distanceAU || (comet.data.semiMajorAxis / 13);
            const e = comet.e ?? comet.data.eccentricity ?? 0;
            const b = a * Math.sqrt(Math.max(0, 1 - e * e));
            const E = solveKepler(comet.angle ?? 0, e);
            const x = a * (Math.cos(E) - e);
            const z = -b * Math.sin(E);
            const incRad = THREE.MathUtils.degToRad(comet.data.inclination ?? 0);
            const argPeriRad = THREE.MathUtils.degToRad(comet.data.argumentOfPeriapsis ?? 0);
            const ascNodeRad = THREE.MathUtils.degToRad(comet.data.longitudeOfAscendingNode ?? 0);
            if (incRad !== 0 || argPeriRad !== 0 || ascNodeRad !== 0) {
                const cosY = Math.cos(argPeriRad);
                const sinY = Math.sin(argPeriRad);
                const x1 = x * cosY + z * sinY;
                const z1 = -x * sinY + z * cosY;
                const cosX = Math.cos(incRad);
                const sinX = Math.sin(incRad);
                const y2 = -z1 * sinX;
                const z2 = z1 * cosX;
                if (ascNodeRad !== 0) {
                    const cosO = Math.cos(ascNodeRad);
                    const sinO = Math.sin(ascNodeRad);
                    return outVec.set(x1 * cosO + z2 * sinO, y2, -x1 * sinO + z2 * cosO);
                }
                return outVec.set(x1, y2, z2);
            }
            return outVec.set(x, 0, z);
        }

        const sc = this.spacecrafts.find(s => s === target || (rawName !== '' && s.data?.name === rawName));
        if (sc && sc.data) {
            if (sc.data.escaping) {
                const launchMs = sc.data.launchDate ? new Date(sc.data.launchDate).getTime() : NaN;
                const scName = sc.data.name || '';
                const isVoyager1 = scName.includes('Voyager 1');
                const isVoyager2 = scName.includes('Voyager 2');

                if (!Number.isNaN(launchMs) && this.simDate) {
                    const yearsSinceLaunch = Math.max(0, (this.simDate.getTime() - launchMs) / (365.25 * 24 * 60 * 60 * 1000));
                    if (isVoyager1 || isVoyager2) {
                        const auPerYear = isVoyager1 ? 3.483 : 2.914;
                        const radialDistAU = 1.0 + yearsSinceLaunch * auPerYear;
                        const azimuth = isVoyager1 ? 1.8059 : 1.2175;
                        const elevation = THREE.MathUtils.degToRad(isVoyager1 ? 35.01 : -38.45);
                        const cosEl = Math.cos(elevation);
                        outVec.set(
                            radialDistAU * cosEl * Math.cos(azimuth),
                            radialDistAU * Math.sin(elevation),
                            radialDistAU * cosEl * Math.sin(azimuth)
                        );
                    } else {
                        const speed = (sc.data.speed || 1) * 5;
                        const effectiveSimTimePassed = yearsSinceLaunch * SceneManager.EARTH_YEAR_SIM_SECONDS;
                        outVec.set(
                            ((sc.data.distance ?? 0) + speed * effectiveSimTimePassed) / 130,
                            0,
                            ((speed * 0.5) * effectiveSimTimePassed) / 130
                        );
                    }
                } else {
                    const speed = (sc.data.speed || 1) * 5;
                    const yearsSince2000 = (this.simDate.getTime() - this.baseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
                    const simTimePassed = yearsSince2000 * SceneManager.EARTH_YEAR_SIM_SECONDS;
                    outVec.set(
                        ((sc.data.distance ?? 0) + speed * simTimePassed) / 130,
                        0,
                        ((speed * 0.5) * simTimePassed) / 130
                    );
                }

                if (sc.data.inclination) {
                    const incRad = THREE.MathUtils.degToRad(sc.data.inclination);
                    const cosX = Math.cos(incRad);
                    const sinX = Math.sin(incRad);
                    const vy = outVec.y;
                    const vz = outVec.z;
                    outVec.y = vy * cosX - vz * sinX;
                    outVec.z = vy * sinX + vz * cosX;
                }
                return outVec;
            } else {
                const targetBodyName = sc.data.targetBody || 'Earth';
                let parentBody: CelestialBody | undefined = this.planets.find(p => p.data?.name === targetBodyName);
                if (!parentBody) {
                    for (const p of this.planets) {
                        const moon = p.moons?.find(m => m.data?.name === targetBodyName);
                        if (moon) {
                            parentBody = moon;
                            break;
                        }
                    }
                }

                let parentX = 0;
                let parentY = 0;
                let parentZ = 0;
                if (parentBody) {
                    this.getAstronomicalPositionAU(parentBody, outVec);
                    parentX = outVec.x;
                    parentY = outVec.y;
                    parentZ = outVec.z;
                }

                const a = sc.data.distanceAU ?? ((sc.data.distance ?? 0) / 130);
                const e = sc.data.eccentricity ?? 0;
                const b = a * Math.sqrt(Math.max(0, 1 - e * e));
                const angle = sc.angle ?? 0;
                let localX = 0;
                let localZ = 0;
                if (e > 0) {
                    const E = solveKepler(angle, e);
                    localX = a * (Math.cos(E) - e);
                    localZ = -b * Math.sin(E);
                } else {
                    localX = Math.cos(angle) * a;
                    localZ = -Math.sin(angle) * a;
                }

                let localY = 0;
                if (sc.data.inclination) {
                    const incRad = THREE.MathUtils.degToRad(sc.data.inclination);
                    localY = -localZ * Math.sin(incRad);
                    localZ = localZ * Math.cos(incRad);
                }
                return outVec.set(parentX + localX, parentY + localY, parentZ + localZ);
            }
        }

        if (target.mesh) {
            target.mesh.updateWorldMatrix?.(true, false);
            target.mesh.getWorldPosition(outVec);
        } else if (target.orbitGroup) {
            target.orbitGroup.updateWorldMatrix?.(true, false);
            target.orbitGroup.getWorldPosition(outVec);
        } else {
            outVec.set(0, 0, 0);
        }
        return outVec.divideScalar(130);
    }

    updateMeasurement() {
        if (!this.measureMode) {
            if (this.measureLine) this.measureLine.visible = false;
            if (this.measureLabel) this.measureLabel.visible = false;
            return;
        }
        if ((!this.measureLine || !this.measureLabel) && this.measureTargetA && this.measureTargetB) {
            this.createMeasureTools();
        }
        if (!this.measureLine || !this.measureLabel) {
            if (this.measureLine) this.measureLine.visible = false;
            if (this.measureLabel) this.measureLabel.visible = false;
            return;
        }

        if (this.measureTargetA && this.measureTargetB) {
            const resolvePos = (target: any, out: THREE.Vector3) => {
                target?.ensureTransformUpToDate?.();
                if (target?.mesh) {
                    target.mesh.updateWorldMatrix?.(true, false);
                    target.mesh.getWorldPosition(out);
                } else if (target?.orbitGroup) {
                    target.orbitGroup.updateWorldMatrix?.(true, false);
                    target.orbitGroup.getWorldPosition(out);
                } else {
                    out.set(0, 0, 0);
                }
            };

            resolvePos(this.measureTargetA, SceneManager._vPosA);
            resolvePos(this.measureTargetB, SceneManager._vPosB);

            // Update 6-float BufferAttribute in-place (zero per-frame typed-array allocation)
            const posAttr = this.measureLine.geometry.attributes.position as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            arr[0] = SceneManager._vPosA.x;
            arr[1] = SceneManager._vPosA.y;
            arr[2] = SceneManager._vPosA.z;
            arr[3] = SceneManager._vPosB.x;
            arr[4] = SceneManager._vPosB.y;
            arr[5] = SceneManager._vPosB.z;
            posAttr.needsUpdate = true;

            const distanceScale = SceneManager._vPosA.distanceTo(SceneManager._vPosB);
            const dashMat = this.measureLine.material as THREE.LineDashedMaterial;
            if (dashMat) {
                dashMat.dashSize = Math.max(this.realisticDistances ? 0.0005 : 0.15, distanceScale * 0.025);
                dashMat.gapSize = dashMat.dashSize * 0.5;
            }
            this.measureLine.computeLineDistances();
            this.measureLine.visible = true;

            SceneManager._vMid.copy(SceneManager._vPosA).add(SceneManager._vPosB).multiplyScalar(0.5);

            // Clamp camera offset to 25% of midpoint distance so label never pops behind the camera lens
            SceneManager._vOffset.subVectors(this.camera.position, SceneManager._vMid);
            const distToCam = SceneManager._vOffset.length();
            if (distToCam > 1e-4) {
                SceneManager._vOffset.divideScalar(distToCam).multiplyScalar(Math.min(10, distToCam * 0.25));
            }
            this.measureLabel.position.copy(SceneManager._vMid).add(SceneManager._vOffset);

            this.getAstronomicalPositionAU(this.measureTargetA, SceneManager._vAuA);
            this.getAstronomicalPositionAU(this.measureTargetB, SceneManager._vAuB);
            const distanceAUVal = SceneManager._vAuA.distanceTo(SceneManager._vAuB);
            const auPrecision = distanceAUVal < 0.001 ? 6 : distanceAUVal < 0.01 ? 5 : distanceAUVal < 0.1 ? 4 : 3;
            const mkmPrecision = distanceAUVal < 0.001 ? 4 : distanceAUVal < 0.01 ? 3 : 2;
            const roundedAU = Number(distanceAUVal.toFixed(auPrecision));
            const distanceMkmVal = roundedAU * 149.6;

            if (
                roundedAU === this.lastMeasureRoundedAU &&
                this.measureTargetA === this.lastMeasureTargetA &&
                this.measureTargetB === this.lastMeasureTargetB &&
                this.currentMeasureDistance &&
                (this.measureLabel as any).userData?.lastText
            ) {
                this.currentMeasureDistance.distanceScale = distanceScale;
                this.currentMeasureDistance.distanceAUVal = distanceAUVal;
                this.currentMeasureDistance.distanceMkmVal = distanceMkmVal;
            } else {
                this.lastMeasureRoundedAU = roundedAU;
                this.lastMeasureTargetA = this.measureTargetA;
                this.lastMeasureTargetB = this.measureTargetB;

                const distanceAU = i18n.formatNumber(distanceAUVal, { minimumFractionDigits: auPrecision, maximumFractionDigits: auPrecision });
                const distanceMkm = i18n.formatNumber(distanceMkmVal, { minimumFractionDigits: mkmPrecision, maximumFractionDigits: mkmPrecision });
                const unitAU = i18n.t('measurement.unitAU') || 'AU';
                const unitMkm = i18n.t('measurement.unitMkm') || 'Mkm';
                const labelText = i18n.t('measurement.distLabel', {
                    au: distanceAU,
                    mkm: distanceMkm,
                    unitAU,
                    unitMkm
                }) || `Dist: ${distanceAU} ${unitAU} / ${distanceMkm} ${unitMkm}`;
                this.updateMeasureLabel(labelText);

                this.currentMeasureDistance = {
                    distanceScale,
                    distanceAUVal,
                    distanceMkmVal,
                    distanceAU,
                    distanceMkm,
                    unitAU,
                    unitMkm
                };
            }

            const camDist = this.camera.position.distanceTo(this.measureLabel.position);
            const minLabelScale = this.realisticDistances
                ? 0.0005
                : Math.min(10, Math.max(0.35, distanceScale * 0.2));
            const scaleY = Math.max(camDist * 0.05, minLabelScale);

            const canvas = this.measureLabel.material.map?.image as HTMLCanvasElement;
            if (canvas) {
                const ratio = canvas.width / canvas.height;
                this.measureLabel.scale.set(scaleY * ratio, scaleY, 1);
            } else {
                this.measureLabel.scale.set(scaleY * 4, scaleY, 1);
            }

            this.measureLabel.visible = true;
        } else {
            this.currentMeasureDistance = null;
            this.measureLine.visible = false;
            this.measureLabel.visible = false;
        }
    }

    toggleMeasureMode(visible: boolean) {
        this.measureMode = visible;
        this.renderDirty = true;
        PreferencesManager.set('measureMode', visible);
        if (visible && (!this.measureLine || !this.measureLabel)) {
            this.createMeasureTools();
        }
        if (!visible) {
            this.measureTargetA = null;
            this.measureTargetB = null;
            this.currentMeasureDistance = null;
            if (this.measureLine) this.measureLine.visible = false;
            if (this.measureLabel) {
                this.measureLabel.visible = false;
                (this.measureLabel as any).userData.lastText = null;
            }
        }
        EventBus.emit('measure-mode-changed', {
            active: visible,
            targetA: this.measureTargetA,
            targetB: this.measureTargetB
        });
    }

    clearMeasureTargets() {
        this.measureTargetA = null;
        this.measureTargetB = null;
        this.currentMeasureDistance = null;
        this.renderDirty = true;
        if (this.measureLine) this.measureLine.visible = false;
        if (this.measureLabel) {
            this.measureLabel.visible = false;
            (this.measureLabel as any).userData.lastText = null;
        }
        EventBus.emit('measure-targets-changed', {
            targetA: null,
            targetB: null
        });
    }

    setMeasureTarget(name: string) {
        this.renderDirty = true;
        let target: CelestialBody | Comet | Spacecraft | undefined;

        const findTarget = (body: CelestialBody) => {
            if (body.data?.name === name) {
                target = body;
            }
            body.moons?.forEach(findTarget);
        };

        this.planets.forEach(findTarget);
        target = target || this.comets.find((c: Comet) => c.data?.name === name);
        target = target || this.spacecrafts.find((s: Spacecraft) => s.data?.name === name);

        if (target) {
            if (!this.measureLine || !this.measureLabel) {
                this.createMeasureTools();
            }
            if (!this.measureTargetA) {
                this.measureTargetA = target;
                this.currentMeasureDistance = null;
                if (this.measureLine) this.measureLine.visible = false;
                if (this.measureLabel) {
                    this.measureLabel.visible = false;
                    (this.measureLabel as any).userData.lastText = null;
                }
            } else if (!this.measureTargetB && target !== this.measureTargetA) {
                this.measureTargetB = target;
                if (this.measureLabel) {
                    (this.measureLabel as any).userData.lastText = null;
                }
                this.updateMeasurement();
            } else {
                this.measureTargetA = target;
                this.measureTargetB = null;
                this.currentMeasureDistance = null;
                if (this.measureLine) this.measureLine.visible = false;
                if (this.measureLabel) {
                    this.measureLabel.visible = false;
                    (this.measureLabel as any).userData.lastText = null;
                }
            }
            EventBus.emit('measure-targets-changed', {
                targetA: this.measureTargetA,
                targetB: this.measureTargetB
            });
        }
    }

    detachCamera() {
        if (this.spacecraftJourney) {
            this.stopSpacecraftJourney(true);
        }
        this.clearSpacecraftFocusedPreviews();
        this.focusedBody = null;
        this.surfaceViewBody = null;
        this.isSurfaceDragging = false;
        this.previousBodyPosition = null;
        this.focusedStar = null;
        this.focusedConstellation = null;
        this.camera.up.set(0, 1, 0);
        this.controls.enabled = true;
        this.controls.autoRotate = false;
        this.cameraTransition = null;
        this.renderDirty = true;
        this.spacecrafts.forEach(sc => sc.setShadowCasting?.(false));
        this.updateZoomLimits();
    }

    setSurfaceView(name: string): boolean {
        this.renderDirty = true;
        // Disallow surface landing on the Sun's gaseous photosphere
        if (!name || name === 'Sun') {
            this.surfaceViewBody = null;
            this.camera.up.set(0, 1, 0);
            return false;
        }

        let target: CelestialBody | undefined;

        const findTarget = (body: CelestialBody) => {
            if (body.data.name === name) {
                target = body;
            }
            body.moons.forEach(findTarget);
        };

        this.planets.forEach(findTarget);

        if (target && target.mesh) {
            if (this.spacecraftJourney) {
                this.stopSpacecraftJourney(true);
            }
            TextureGenerator.ensureDeferredLoaded?.(target.data.name, () => {
                this.renderDirty = true;
            });
            if (target.data.name === 'Earth') {
                TextureGenerator.ensureDeferredLoaded?.('EarthClouds', () => {
                    this.renderDirty = true;
                });
            }
            this.clearSpacecraftFocusedPreviews();
            this.surfaceViewBody = target;
            this.surfaceYaw = 0;
            this.surfacePitch = 0.22;
            this.focusedBody = null;
            this.previousBodyPosition = null;
            this.focusedStar = null;
            this.focusedConstellation = null;
            this.cameraTransition = null;
            this.controls.enabled = false;
            this.controls.autoRotate = false;

            this.updateSurfaceCamera(target);
            return true;
        } else {
            this.surfaceViewBody = null;
            this.camera.up.set(0, 1, 0);
            return false;
        }
    }

    captureScreenshot(targetName?: string): void {
        const rawTarget = targetName || (this.focusedBody as any)?.data?.name || 'Solar System';
        void import('./ScreenshotExporter').then(({ exportObservatoryScreenshot }) => {
            exportObservatoryScreenshot(this.renderer, this.composer, rawTarget, this.simDate);
        });
    }

    dispose() {
        if (this.spacecraftJourney) {
            this.spacecraftJourney.spacecraft.setJourneyHighlight?.(false);
            this.spacecraftJourney.spacecraft.setJourneyOrbitalOverride?.(null, null);
            this.spacecraftJourney = null;
        }
        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', this.onResizeBound);
            window.removeEventListener('orientationchange', this.onOrientationChangeBound);
            window.removeEventListener('pointermove', this.onSurfacePointerMoveBound);
            window.removeEventListener('pointerup', this.onSurfacePointerUpBound);
        }
        this.renderer?.domElement?.removeEventListener?.('pointerdown', this.onSurfacePointerDownBound);

        this.comets.forEach(comet => (comet as any).dispose?.());
        this.comets = [];

        this.spacecrafts.forEach(sc => (sc as any).dispose?.());
        this.spacecrafts = [];

        this.planets.forEach(planet => (planet as any).dispose?.());
        this.planets = [];

        this.constellationManager.dispose();

        if (this.starfieldHandle) {
            this.starfieldHandle.dispose();
            this.starfieldHandle = null;
        }
        this.starMeshes = [];

        if (this.envMapHandle) {
            this.envMapHandle.dispose();
            this.envMapHandle = null;
        }

        if (this.lineBatcher) {
            this.lineBatcher.dispose();
            this.lineBatcher = null;
        }

        const disposeMesh = (obj: THREE.Object3D | null) => {
            if (!obj) return;
            const anyObj = obj as any;
            anyObj.geometry?.dispose?.();
            if (Array.isArray(anyObj.material)) {
                anyObj.material.forEach((m: any) => m?.dispose?.());
            } else {
                anyObj.material?.map?.dispose?.();
                anyObj.material?.dispose?.();
            }
            this.scene.remove(obj);
        };

        disposeMesh(this.asteroidBelt);
        this.asteroidBelt = null;

        disposeMesh(this.kuiperBelt);
        this.kuiperBelt = null;

        disposeMesh(this.habitableZoneMesh);
        this.habitableZoneMesh = null;

        disposeMesh(this.eclipticGridMesh);
        this.eclipticGridMesh = null;

        disposeMesh(this.measureLine);
        this.measureLine = null;

        disposeMesh(this.measureLabel);
        this.measureLabel = null;

        this.pointLight?.shadow?.map?.dispose?.();
        this.outputPass?.dispose?.();
        this.bloomPass?.dispose?.();
        this.controls?.dispose?.();
        this.composer?.dispose?.();

        if (this.renderer) {
            this.renderer.dispose();
            if (this.renderer.domElement && this.renderer.domElement.parentElement) {
                this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
            }
        }

        if (this.unregisterI18n) {
            this.unregisterI18n();
            this.unregisterI18n = undefined;
        }

        TextureGenerator.dispose();
    }
}
