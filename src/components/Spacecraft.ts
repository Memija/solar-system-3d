import * as THREE from 'three';
import { SpacecraftData } from './SolarSystemData';
import { solveKepler } from './MathUtils';
import { markLineBatchable } from './LineBatcher';


export class Spacecraft {
    data: SpacecraftData;
    parent: THREE.Object3D;
    mesh: THREE.Group; // Spacecraft usually composed of multiple parts
    orbitLine: THREE.LineLoop | null;
    escapeLine: THREE.Line | null = null;
    transitLine: THREE.Line | null = null;
    markerSprite: THREE.Sprite | null = null;
    orbitGroup: THREE.Group;
    baseGroup: THREE.Group;
    angle: number;
    realisticDistances: boolean = false;
    isActive: boolean = true;
    spacecraftEnabled: boolean = true;
    isFocusedPreview: boolean = false;
    isOutsideMissionWindow: boolean = false;
    isInTransit: boolean = false;
    isReturning: boolean = false;
    transitProgress: number = 1;
    journeyHighlight: boolean = false;
    journeyAngleOverride: number | null = null;
    journeyLaunchAscent: number | null = null;
    materials: THREE.Material[] = [];
    parentCelestialBody?: { data: { radius: number; displayRadius?: number } };
    readonly launchTimestamp: number | null = null;
    readonly arrivalTimestamp: number | null = null;
    readonly returnStartTimestamp: number | null = null;
    readonly endTimestamp: number | null = null;
    private baseModelScale: number = 1.0;
    private beaconMesh: THREE.Mesh | null = null;
    private beaconMaterial: THREE.MeshBasicMaterial | null = null;
    private beaconTimer: number = 0;
    private beaconInLodRange: boolean = true;
    private subMeshes: THREE.Mesh[] = [];
    private lazyModel: boolean = false;
    private modelBuilt: boolean = false;
    private getEnvironmentMap?: () => THREE.Texture | null;
    private getEarthWorldPosition?: (out: THREE.Vector3) => boolean;
    private getEarthPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean;
    private getTargetBodyWorldPosition?: (out: THREE.Vector3) => boolean;
    private getTargetPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean;
    private getBodyPositionAtDate?: (bodyName: string, dateMs: number, out: THREE.Vector3) => boolean;
    private voyagerWaypointsCache: {
        realistic: boolean;
        points: Array<{ yr: number; r: number; r3: number; theta: number; el: number; y: number }>;
    } | null = null;
    private currentScaleFactor: number = 1.0;
    private shadowCastingEnabled: boolean = false;
    private currentSizeRatio: number = 1.0;
    private orbitEnabled: boolean = true;
    private static _sharedBeaconGeo: THREE.SphereGeometry | null = null;
    private static _sharedActiveMarkerTex: THREE.Texture | null = null;
    private static _sharedInactiveMarkerTex: THREE.Texture | null = null;
    private static readonly _tempWorldPos = new THREE.Vector3();
    private static readonly _vLaunchEarth = new THREE.Vector3();
    private static readonly _vLiveEarth = new THREE.Vector3();
    private static readonly _vTargetWorld = new THREE.Vector3();
    private static readonly _vTransitPoint = new THREE.Vector3();
    private static readonly _vTransitLocal = new THREE.Vector3();
    private static readonly _vTransitCtrl = new THREE.Vector3();
    private static readonly _vTransitEntry = new THREE.Vector3();
    private static readonly _vTransitDir = new THREE.Vector3();

    constructor(
        data: SpacecraftData,
        parent: THREE.Object3D,
        options?: {
            lazyModel?: boolean;
            getEnvironmentMap?: () => THREE.Texture | null;
            getEarthWorldPosition?: (out: THREE.Vector3) => boolean;
            getEarthPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean;
            getTargetBodyWorldPosition?: (out: THREE.Vector3) => boolean;
            getTargetPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean;
            getBodyPositionAtDate?: (bodyName: string, dateMs: number, out: THREE.Vector3) => boolean;
        }
    ) {
        this.data = data;
        this.parent = parent;
        this.orbitLine = null;
        this.lazyModel = Boolean(options?.lazyModel);
        this.getEnvironmentMap = options?.getEnvironmentMap;
        this.getEarthWorldPosition = options?.getEarthWorldPosition;
        this.getEarthPositionAtDate = options?.getEarthPositionAtDate;
        this.getTargetBodyWorldPosition = options?.getTargetBodyWorldPosition;
        this.getTargetPositionAtDate = options?.getTargetPositionAtDate;
        this.getBodyPositionAtDate = options?.getBodyPositionAtDate;

        if (this.data.launchDate) {
            this.launchTimestamp = new Date(this.data.launchDate).getTime();
        }
        if (this.data.endDate) {
            this.endTimestamp = new Date(this.data.endDate).getTime();
        }
        // Historical transit arrival milestones for missions departing Earth to distant destinations
        if (this.data.name.includes('Apollo 11')) {
            this.arrivalTimestamp = Date.UTC(1969, 6, 19, 17, 21, 0); // Lunar Orbit Insertion
            this.returnStartTimestamp = Date.UTC(1969, 6, 22, 4, 55, 42); // Trans-Earth Injection (TEI)
        } else if (this.data.name.includes('Cassini')) {
            this.arrivalTimestamp = Date.UTC(2004, 6, 1, 2, 48, 0); // Saturn Orbit Insertion
        } else if (this.data.name.includes('James Webb')) {
            this.arrivalTimestamp = Date.UTC(2022, 0, 24, 19, 0, 0); // Sun-Earth L2 Halo Insertion
        }

        // Secure random angle
        const randomArray = new Uint32Array(1);
        crypto.getRandomValues(randomArray);
        this.angle = (randomArray[0] / (0xFFFFFFFF + 1)) * Math.PI * 2;

        this.baseGroup = new THREE.Group();
        this.orbitGroup = new THREE.Group();
        this.mesh = new THREE.Group();

        this.init();
    }

    init() {
        this.parent.add(this.baseGroup);

        if (this.data.inclination !== undefined) {
            this.baseGroup.rotation.x = THREE.MathUtils.degToRad(this.data.inclination);
        }

        this.baseGroup.add(this.orbitGroup);

        if (this.lazyModel) {
            this.baseModelScale = this.getDefaultModelScale();
            this.mesh.scale.setScalar(this.baseModelScale);
        } else {
            this.ensureModelBuilt();
        }
        this.orbitGroup.add(this.mesh);
        this.createMarkerSprite();

        if (!this.data.escaping) {
            this.createOrbit();
            if (this.arrivalTimestamp !== null) {
                this.createTransitLine();
            }
        } else {
            // For escaping spacecraft, set initial position
            this.orbitGroup.position.set(this.data.distance, 0, 0);
            this.createEscapeTrajectory();
        }
    }

    private getDefaultModelScale(): number {
        const name = this.data.name;
        if (name.includes('ISS') || name.includes('Hubble')) return 0.5;
        if (name.includes('Voyager')) return 2.0;
        if (name.includes('James Webb') || name.includes('Cassini') || name.includes('Sputnik') || name.includes('Apollo')) return 1.5;
        return 1.0;
    }

    private getRawModelRadius(): number {
        const name = this.data.name;
        if (name.includes('ISS')) return 0.40;
        if (name.includes('Hubble')) return 0.30;
        if (name.includes('Sputnik')) return 0.34;
        if (name.includes('Apollo')) return 0.42;
        if (name.includes('James Webb')) return 0.46;
        if (name.includes('Cassini')) return 0.46;
        if (name.includes('Voyager')) return 0.54;
        return 0.24;
    }

    getVisualRadius(): number {
        return this.getRawModelRadius() * this.currentScaleFactor * this.baseModelScale;
    }

    private getVisualOrbitSemiMajorAxis(): number {
        if (!this.realisticDistances || !this.data.distanceAU) {
            return this.data.distance;
        }
        const rawA = this.data.distanceAU * 130;
        if (!this.parentCelestialBody) {
            return rawA;
        }
        const parentDisplayRadius = this.parentCelestialBody.data.displayRadius ?? this.parentCelestialBody.data.radius;
        const parentRealisticRadius = parentDisplayRadius * 0.005536 * this.currentSizeRatio;
        const ecc = this.data.eccentricity || 0;
        const minPeriapsis = parentRealisticRadius * 1.06 + this.getVisualRadius() * 2.2;
        const minClearanceA = minPeriapsis / Math.max(0.2, 1 - ecc);
        return Math.max(rawA, minClearanceA);
    }

    private static getSharedMarkerTexture(active: boolean): THREE.Texture {
        const cached = active ? Spacecraft._sharedActiveMarkerTex : Spacecraft._sharedInactiveMarkerTex;
        if (cached) return cached;

        const size = 64;
        let tex: THREE.Texture | null = null;

        if (typeof document !== 'undefined') {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (ctx && typeof ctx.beginPath === 'function') {
                ctx.clearRect(0, 0, size, size);
                const c = size / 2;
                const strokeColor = active ? '#38bdf8' : '#f59e0b';
                const glowColor = active ? 'rgba(56, 189, 248, 0.32)' : 'rgba(245, 158, 11, 0.32)';

                // Soft outer telemetry halo
                ctx.fillStyle = glowColor;
                ctx.beginPath();
                ctx.arc(c, c, 20, 0, Math.PI * 2);
                ctx.fill();

                // Dark observatory contrast backing inside diamond
                ctx.fillStyle = 'rgba(4, 10, 24, 0.78)';
                ctx.beginPath();
                ctx.moveTo(c, c - 13);
                ctx.lineTo(c + 13, c);
                ctx.lineTo(c, c + 13);
                ctx.lineTo(c - 13, c);
                ctx.closePath();
                ctx.fill();

                // Crisp diamond reticle border
                ctx.strokeStyle = strokeColor;
                ctx.lineWidth = 2.6;
                ctx.stroke();

                // Bright central spacecraft telemetry core
                ctx.fillStyle = '#f8fafc';
                ctx.beginPath();
                ctx.arc(c, c, 4.2, 0, Math.PI * 2);
                ctx.fill();

                tex = new THREE.CanvasTexture(canvas);
                tex.colorSpace = THREE.SRGBColorSpace;
            }
        }

        if (!tex) {
            const fbSize = 16;
            const data = new Uint8Array(fbSize * fbSize * 4);
            const cr = active ? 56 : 245;
            const cg = active ? 189 : 158;
            const cb = active ? 248 : 11;
            const mid = (fbSize - 1) * 0.5;
            for (let y = 0; y < fbSize; y++) {
                for (let x = 0; x < fbSize; x++) {
                    const manhattan = Math.abs(x - mid) + Math.abs(y - mid);
                    const idx = (y * fbSize + x) * 4;
                    if (manhattan <= 2.2) {
                        data[idx] = 248;
                        data[idx + 1] = 250;
                        data[idx + 2] = 252;
                        data[idx + 3] = 255;
                    } else if (manhattan >= 4.2 && manhattan <= 6.2) {
                        data[idx] = cr;
                        data[idx + 1] = cg;
                        data[idx + 2] = cb;
                        data[idx + 3] = 235;
                    }
                }
            }
            tex = new THREE.DataTexture(data, fbSize, fbSize, THREE.RGBAFormat);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.needsUpdate = true;
        }

        tex.userData.shared = true;
        if (active) {
            Spacecraft._sharedActiveMarkerTex = tex;
        } else {
            Spacecraft._sharedInactiveMarkerTex = tex;
        }
        return tex;
    }

    private createMarkerSprite(): void {
        const spriteMat = new THREE.SpriteMaterial({
            map: Spacecraft.getSharedMarkerTexture(this.isActive),
            transparent: true,
            depthTest: true,
            depthWrite: false,
            sizeAttenuation: false
        });
        this.markerSprite = new THREE.Sprite(spriteMat);
        this.markerSprite.scale.set(0.024, 0.024, 1);
        this.markerSprite.renderOrder = 12;
        this.markerSprite.visible = this.spacecraftEnabled;
        this.orbitGroup.add(this.markerSprite);
    }

    ensureModelBuilt(): void {
        if (this.modelBuilt) return;
        this.modelBuilt = true;
        const prevQuat = this.mesh.quaternion.clone();
        const prevRotY = this.mesh.rotation.y;
        this.mesh.rotation.set(0, 0, 0);
        this.mesh.scale.set(1, 1, 1);

        this.createModel();
        if (this.getEnvironmentMap) {
            const envMap = this.getEnvironmentMap();
            if (envMap) {
                this.applyEnvironmentMap(envMap);
            }
        }
        this.baseModelScale = this.mesh.scale.x || 1.0;
        this.mesh.scale.setScalar(this.currentScaleFactor * this.baseModelScale);

        if (this.data.escaping && (this.data.name.includes('Voyager 1') || this.data.name.includes('Voyager 2'))) {
            this.mesh.quaternion.copy(prevQuat);
        } else {
            this.mesh.rotation.y = prevRotY;
        }

        if (!this.isActive) {
            this.syncMaterialActiveColors();
        }
        if (this.shadowCastingEnabled) {
            this.setShadowCasting(true);
        }
    }

    applyEnvironmentMap(envMap: THREE.Texture | null): void {
        if (!envMap) return;
        for (const mat of this.materials) {
            const stdMat = mat as THREE.MeshStandardMaterial;
            if (stdMat && (stdMat as any).isMeshStandardMaterial) {
                const bucket = stdMat.userData?.pbrBucket as string | undefined;
                stdMat.envMap = envMap;
                stdMat.envMapIntensity =
                    bucket === 'chrome' ? 1.05 :
                    bucket === 'metal' ? 0.65 :
                    bucket === 'foil' ? 0.54 :
                    bucket === 'dark' ? 0.30 :
                    bucket === 'matte' ? 0.24 : 0.65;
                stdMat.needsUpdate = true;
            }
        }
    }

    createModel() {
        const baseColor = this.data.color;
        const material = new THREE.MeshStandardMaterial({
            color: baseColor,
            roughness: 0.35,
            metalness: 0.5
        });

        const goldFoil = new THREE.MeshStandardMaterial({
            color: 0xffd700,
            roughness: 0.25,
            metalness: 0.65
        });

        const silverFoil = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            roughness: 0.28,
            metalness: 0.55
        });

        const panelMat = new THREE.MeshStandardMaterial({
            color: 0x2563eb,
            metalness: 0.45,
            roughness: 0.25
        });

        this.materials.push(material, goldFoil, silverFoil, panelMat);

        const name = this.data.name;
        if (name.includes("ISS")) {
            this.createISSModel(silverFoil, panelMat);
        } else if (name.includes("Hubble")) {
            this.createHubbleModel(silverFoil, panelMat);
        } else if (name.includes("Voyager")) {
            this.createVoyagerModel(material, goldFoil);
        } else if (name.includes("James Webb")) {
            this.createJWSTModel(silverFoil, goldFoil);
        } else if (name.includes("Cassini")) {
            this.createCassiniModel(material, goldFoil);
        } else if (name.includes("Sputnik")) {
            this.createSputnikModel(silverFoil);
        } else if (name.includes("Apollo")) {
            this.createApolloModel(silverFoil, material, goldFoil);
        } else {
            const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
            const mesh = new THREE.Mesh(geo, material);
            this.mesh.add(mesh);
        }

        this.mergeStaticSubMeshes();

        // Active telemetry beacon / navigation strobe indicator
        if (!Spacecraft._sharedBeaconGeo) {
            Spacecraft._sharedBeaconGeo = new THREE.SphereGeometry(0.04, 8, 8);
            Spacecraft._sharedBeaconGeo.userData.shared = true;
        }
        this.beaconMaterial = new THREE.MeshBasicMaterial({
            color: this.isActive ? 0x38bdf8 : 0xf59e0b,
            transparent: true,
            opacity: 0.85
        });
        this.materials.push(this.beaconMaterial);
        this.beaconMesh = new THREE.Mesh(Spacecraft._sharedBeaconGeo, this.beaconMaterial);
        if (name.includes("Apollo")) {
            this.beaconMesh.position.set(-0.08, 0.22, 0);
            this.beaconMesh.scale.setScalar(0.55);
        } else if (name.includes("Sputnik")) {
            this.beaconMesh.position.set(0.06, 0.17, 0);
            this.beaconMesh.scale.setScalar(0.42);
        } else if (name.includes("ISS")) {
            this.beaconMesh.position.set(0, 0.15, 0);
            this.beaconMesh.scale.setScalar(0.45);
        } else if (name.includes("Hubble")) {
            this.beaconMesh.position.set(0, 0.29, 0);
            this.beaconMesh.scale.setScalar(0.42);
        } else if (name.includes("James Webb")) {
            this.beaconMesh.position.set(0, 0.34, 0);
            this.beaconMesh.scale.setScalar(0.45);
        } else if (name.includes("Cassini")) {
            this.beaconMesh.position.set(0, 0.34, 0);
            this.beaconMesh.scale.setScalar(0.45);
        } else if (name.includes("Voyager")) {
            this.beaconMesh.position.set(0, 0.28, 0.06);
            this.beaconMesh.scale.setScalar(0.40);
        } else {
            this.beaconMesh.position.set(0, 0.25, 0);
        }
        this.mesh.add(this.beaconMesh);

        this.subMeshes = [];
        this.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                // Disable shadow cubemap casting by default on tiny (<0.5 unit) spacecraft parts;
                // enabled dynamically when the camera focuses on this spacecraft.
                child.castShadow = false;
                child.receiveShadow = false;
                this.subMeshes.push(child);
            }
        });
    }

    setShadowCasting(enabled: boolean) {
        this.shadowCastingEnabled = enabled;
        if (enabled && !this.modelBuilt) {
            this.ensureModelBuilt();
        }
        for (let i = 0; i < this.subMeshes.length; i++) {
            const m = this.subMeshes[i];
            if (m !== this.beaconMesh) {
                m.castShadow = enabled;
                m.receiveShadow = enabled;
            }
        }
    }

    private syncMaterialActiveColors() {
        for (let i = 0; i < this.materials.length; i++) {
            const mat = this.materials[i];
            if (mat instanceof THREE.MeshStandardMaterial) {
                if (mat.userData.originalColor === undefined) {
                    mat.userData.originalColor = mat.color.getHex();
                }
                const isDarkBucket = mat.userData.pbrBucket === 'dark';
                if (!this.isActive) {
                    // Subtle archival warm tint that preserves authentic foil/hull/window contrast
                    // (avoid washing historical spacecraft like Apollo 11 into an orange glowing silhouette)
                    mat.color.setHex(isDarkBucket ? 0xffffff : 0xf4ede2);
                    mat.emissive.setHex(isDarkBucket ? 0x0b0d12 : 0x1e1b16);
                } else {
                    mat.color.setHex(mat.userData.originalColor);
                    mat.emissive.setHex(isDarkBucket ? 0x0b0f18 : 0x1e2a3d);
                }
            } else if (mat instanceof THREE.MeshBasicMaterial) {
                if (mat.userData.originalColor === undefined) {
                    mat.userData.originalColor = mat.color.getHex();
                }
                if (!this.isActive) {
                    mat.color.setHex(0xf59e0b);
                } else {
                    mat.color.setHex(0x38bdf8);
                }
            }
        }
        if (this.markerSprite) {
            const nextTex = Spacecraft.getSharedMarkerTexture(this.isActive);
            if (this.markerSprite.material.map !== nextTex) {
                this.markerSprite.material.map = nextTex;
                this.markerSprite.material.needsUpdate = true;
            }
        }
    }

    private mergeStaticSubMeshes() {
        const savedRot = this.mesh.rotation.clone();
        const savedScale = this.mesh.scale.clone();
        this.mesh.position.set(0, 0, 0);
        this.mesh.rotation.set(0, 0, 0);
        this.mesh.scale.set(1, 1, 1);

        // Accumulate transforms strictly relative to `this.mesh` (NEVER `m.matrixWorld`),
        // otherwise lazy model builds bake the host planet's heliocentric world offset into vertices!
        const meshEntries: { mesh: THREE.Mesh; relMatrix: THREE.Matrix4 }[] = [];
        const accumulate = (node: THREE.Object3D, parentRelMatrix: THREE.Matrix4) => {
            for (let i = 0; i < node.children.length; i++) {
                const child = node.children[i];
                child.updateMatrix();
                const childRelMatrix = parentRelMatrix.clone().multiply(child.matrix);
                if (child instanceof THREE.Mesh && child.material && !Array.isArray(child.material)) {
                    meshEntries.push({ mesh: child, relMatrix: childRelMatrix });
                }
                if (child.children.length > 0) {
                    accumulate(child, childRelMatrix);
                }
            }
        };
        accumulate(this.mesh, new THREE.Matrix4());

        if (meshEntries.length > 0) {
            type BucketKey = 'chrome' | 'metal' | 'foil' | 'matte' | 'dark';
            const buckets = new Map<BucketKey, { g: THREE.BufferGeometry; r: number; gr: number; b: number }[]>();

            const classifyBucket = (mat: THREE.MeshStandardMaterial): BucketKey => {
                const explicit = mat.userData?.pbrBucket as BucketKey | undefined;
                if (explicit) return explicit;
                const col = mat.color;
                const lum = col ? (0.299 * col.r + 0.587 * col.g + 0.114 * col.b) : 1;
                if (lum < 0.08) return 'dark';
                if (mat.metalness >= 0.62 && mat.roughness <= 0.30) return 'foil';
                if (mat.metalness < 0.32) return 'matte';
                return 'metal';
            };

            for (let i = 0; i < meshEntries.length; i++) {
                const { mesh: m, relMatrix } = meshEntries[i];
                const g = m.geometry.clone();
                g.applyMatrix4(relMatrix);
                const stdMat = m.material as THREE.MeshStandardMaterial;
                const matColor = stdMat?.color;
                const r = matColor ? matColor.r : 1;
                const gr = matColor ? matColor.g : 1;
                const b = matColor ? matColor.b : 1;
                const key = classifyBucket(stdMat);
                let arr = buckets.get(key);
                if (!arr) {
                    arr = [];
                    buckets.set(key, arr);
                }
                arr.push({ g, r, gr, b });
            }

            for (let i = 0; i < meshEntries.length; i++) {
                const m = meshEntries[i].mesh;
                m.geometry.dispose();
                if (m.parent) m.parent.remove(m);
            }

            // Dispose temporary per-part materials and replace with up to 5 batched PBR materials
            this.materials.forEach(mat => mat.dispose());
            this.materials = [];

            const bucketMaterialConfig: Record<BucketKey, { roughness: number; metalness: number; emissive: number; emissiveIntensity: number }> = {
                chrome: { roughness: 0.16, metalness: 0.69, emissive: 0x1a2434, emissiveIntensity: 0.21 },
                metal: { roughness: 0.38, metalness: 0.56, emissive: 0x1a2434, emissiveIntensity: 0.22 },
                foil: { roughness: 0.36, metalness: 0.62, emissive: 0x1f1910, emissiveIntensity: 0.21 },
                matte: { roughness: 0.84, metalness: 0.04, emissive: 0x141c28, emissiveIntensity: 0.16 },
                dark: { roughness: 0.58, metalness: 0.26, emissive: 0x0b0f18, emissiveIntensity: 0.16 }
            };

            const bucketOrder: BucketKey[] = ['chrome', 'metal', 'foil', 'matte', 'dark'];
            for (const key of bucketOrder) {
                const bakedGeoms = buckets.get(key);
                if (!bakedGeoms || bakedGeoms.length === 0) continue;

                let totalVerts = 0;
                let totalIndices = 0;
                for (let i = 0; i < bakedGeoms.length; i++) {
                    const pos = bakedGeoms[i].g.getAttribute('position');
                    if (!pos) continue;
                    totalVerts += pos.count;
                    const idx = bakedGeoms[i].g.getIndex();
                    totalIndices += idx ? idx.count : pos.count;
                }
                if (totalVerts === 0) {
                    bakedGeoms.forEach(item => item.g.dispose());
                    continue;
                }

                const mergedPos = new Float32Array(totalVerts * 3);
                const mergedNorm = new Float32Array(totalVerts * 3);
                const mergedColors = new Float32Array(totalVerts * 3);
                const mergedIndices = new Uint32Array(totalIndices);

                let vertOffset = 0;
                let idxOffset = 0;

                for (let i = 0; i < bakedGeoms.length; i++) {
                    const { g, r, gr, b } = bakedGeoms[i];
                    const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
                    if (!pos) {
                        g.dispose();
                        continue;
                    }
                    const norm = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
                    const vCol = g.getAttribute('color') as THREE.BufferAttribute | undefined;

                    for (let v = 0; v < pos.count; v++) {
                        const base = (vertOffset + v) * 3;
                        mergedPos[base] = pos.getX(v);
                        mergedPos[base + 1] = pos.getY(v);
                        mergedPos[base + 2] = pos.getZ(v);
                        if (norm) {
                            mergedNorm[base] = norm.getX(v);
                            mergedNorm[base + 1] = norm.getY(v);
                            mergedNorm[base + 2] = norm.getZ(v);
                        }
                        if (vCol) {
                            mergedColors[base] = r * vCol.getX(v);
                            mergedColors[base + 1] = gr * vCol.getY(v);
                            mergedColors[base + 2] = b * vCol.getZ(v);
                        } else {
                            mergedColors[base] = r;
                            mergedColors[base + 1] = gr;
                            mergedColors[base + 2] = b;
                        }
                    }

                    const idx = g.getIndex();
                    if (idx) {
                        for (let k = 0; k < idx.count; k++) {
                            mergedIndices[idxOffset + k] = idx.getX(k) + vertOffset;
                        }
                        idxOffset += idx.count;
                    } else {
                        for (let k = 0; k < pos.count; k++) {
                            mergedIndices[idxOffset + k] = vertOffset + k;
                        }
                        idxOffset += pos.count;
                    }

                    vertOffset += pos.count;
                    g.dispose();
                }

                const cfg = bucketMaterialConfig[key];
                const bodyMat = new THREE.MeshStandardMaterial({
                    color: 0xffffff,
                    vertexColors: true,
                    roughness: cfg.roughness,
                    metalness: cfg.metalness,
                    emissive: new THREE.Color(cfg.emissive),
                    emissiveIntensity: cfg.emissiveIntensity,
                    side: THREE.DoubleSide
                });
                bodyMat.userData.pbrBucket = key;
                this.materials.push(bodyMat);

                const mergedGeo = new THREE.BufferGeometry();
                mergedGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
                mergedGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
                mergedGeo.setAttribute('color', new THREE.BufferAttribute(mergedColors, 3));
                mergedGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1));
                this.mesh.add(new THREE.Mesh(mergedGeo, bodyMat));
            }
        }

        // Remove any now-empty pivot groups
        for (let i = this.mesh.children.length - 1; i >= 0; i--) {
            const child = this.mesh.children[i];
            if (!(child as THREE.Mesh).isMesh && child.children.length === 0) {
                this.mesh.remove(child);
            }
        }

        this.mesh.rotation.copy(savedRot);
        this.mesh.scale.copy(savedScale);
    }

    private createSputnikModel(silverFoil: THREE.MeshStandardMaterial) {
        // Authentic Sputnik 1 (PS-1, 1957):
        // Mirror-polished 58 cm AMG6T aluminum-magnesium-titanium pressurized sphere oriented nose-forward (+X),
        // with bolted equatorial hemisphere seam, sensor/charging ports, aft separation flange, and four
        // symmetrically swept-back (35 deg) whip antennas (two 2.9 m & two 2.4 m) mounted on streamlined
        // fairing saddles, dark Bakelite dielectric insulator cones, and machined spring-hinge collars.
        const makeMat = (hex: number, bucket: 'chrome' | 'metal' | 'dark', roughness: number, metalness: number) => {
            const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
            m.userData.pbrBucket = bucket;
            this.materials.push(m);
            return m;
        };

        const polishedShell = makeMat(0xe6ecf2, 'chrome', 0.14, 0.69);
        const satinAlloy = makeMat(0xbcc6d1, 'metal', 0.30, 0.60);
        const machinedSteel = makeMat(0x94a0ad, 'metal', 0.34, 0.58);
        const antennaWhipMat = makeMat(0xd5dde6, 'chrome', 0.18, 0.68);
        const bakeliteInsulator = makeMat(0x3a2b24, 'dark', 0.42, 0.22);
        const darkRecess = makeMat(0x181c22, 'dark', 0.50, 0.30);
        silverFoil.userData.pbrBucket = 'metal';

        const R = 0.115; // Sphere radius (~29 cm scaled cleanly)
        const sphereCenterX = 0.085; // Shift sphere slightly forward (+X) so center of mass sits nicely with swept antennas

        // 1. High-resolution mirror-polished pressurized aluminum sphere (forward & aft hemispheres)
        const sphereGeo = new THREE.SphereGeometry(R, 44, 32);
        const sphere = new THREE.Mesh(sphereGeo, polishedShell);
        sphere.position.set(sphereCenterX, 0, 0);
        this.mesh.add(sphere);

        // 2. Equatorial hemisphere-joining seam groove, stepped flange band & 36 circumferential rivet bolts
        const seamPlaneX = sphereCenterX - 0.012;
        const seamR = Math.sqrt(Math.max(0.001, R * R - 0.012 * 0.012));

        // Subtle dark recessed join line between the two hemispheres
        const seamGroove = new THREE.Mesh(new THREE.TorusGeometry(seamR + 0.0004, 0.0014, 8, 48), darkRecess);
        seamGroove.rotation.y = Math.PI / 2;
        seamGroove.position.set(seamPlaneX, 0, 0);
        this.mesh.add(seamGroove);

        // Stepped brushed-aluminum sealing lip flanking the seam
        const seamCollar = new THREE.Mesh(new THREE.CylinderGeometry(seamR + 0.0012, seamR + 0.0012, 0.007, 44, 1, true), satinAlloy);
        seamCollar.rotation.z = -Math.PI / 2;
        seamCollar.position.set(seamPlaneX, 0, 0);
        this.mesh.add(seamCollar);

        // 36 tiny bolted fasteners circling the equatorial seam flange (as seen on Sputnik 1 museum replica)
        const boltGeo = new THREE.CylinderGeometry(0.0016, 0.0016, 0.0024, 6);
        for (let b = 0; b < 36; b++) {
            const ang = (b / 36) * Math.PI * 2;
            const bolt = new THREE.Mesh(boltGeo, machinedSteel);
            const cy = Math.cos(ang);
            const cz = Math.sin(ang);
            bolt.position.set(seamPlaneX + 0.0042, cy * (seamR - 0.0005), cz * (seamR - 0.0005));
            bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, cy, cz));
            this.mesh.add(bolt);
        }

        // Small nitrogen-pressurization & thermal-sensor ports just ahead of the equatorial seam
        for (const [pAng, pRad] of [[0.18, 0.0028], [0.27, 0.0018], [0.09, 0.0018], [-0.42, 0.0034]] as const) {
            const cy = Math.cos(pAng);
            const cz = Math.sin(pAng);
            const port = new THREE.Mesh(new THREE.CylinderGeometry(pRad, pRad, 0.0025, 10), darkRecess);
            port.position.set(seamPlaneX + 0.011, cy * (seamR - 0.0008), cz * (seamR - 0.0008));
            port.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.08, cy, cz).normalize());
            this.mesh.add(port);
        }

        // Aft R-7 Block-A launch separation adapter ring on the rear (-X) pole (forward dome stays mirror-smooth)
        const aftAdapter = new THREE.Mesh(new THREE.TorusGeometry(R * 0.36, 0.0028, 8, 32), machinedSteel);
        aftAdapter.rotation.y = Math.PI / 2;
        aftAdapter.position.set(sphereCenterX - R * 0.93, 0, 0);
        this.mesh.add(aftAdapter);

        // 3. Four Symmetrically Swept-Back Whip Antennas (35 deg half-angle from aft -X axis)
        // Real PS-1 featured alternating dipole pairs: two 2.9 m (20 MHz) & two 2.4 m (40 MHz) tapered whips
        const sweepAngle = THREE.MathUtils.degToRad(35);
        const mountPolarAngle = THREE.MathUtils.degToRad(58); // Mounted ~32 deg ahead of equator on upper hemisphere
        const upY = new THREE.Vector3(0, 1, 0);

        const addOrientedPart = (
            geo: THREE.BufferGeometry,
            mat: THREE.Material,
            origin: THREE.Vector3,
            dir: THREE.Vector3,
            offsetAlongDir: number
        ) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.copy(origin).addScaledVector(dir, offsetAlongDir);
            m.quaternion.setFromUnitVectors(upY, dir);
            this.mesh.add(m);
            return m;
        };

        for (let i = 0; i < 4; i++) {
            const azimuth = (i / 4) * Math.PI * 2 + Math.PI / 4; // 45, 135, 225, 315 deg -> clean X-silhouette
            const cosAz = Math.cos(azimuth);
            const sinAz = Math.sin(azimuth);

            // Surface normal at the antenna mounting bracket on the sphere
            const radialDir = new THREE.Vector3(
                Math.cos(mountPolarAngle),
                Math.sin(mountPolarAngle) * cosAz,
                Math.sin(mountPolarAngle) * sinAz
            ).normalize();

            // Exact symmetric swept-back whip direction (35 deg outward from -X axis)
            const sweepDir = new THREE.Vector3(
                -Math.cos(sweepAngle),
                Math.sin(sweepAngle) * cosAz,
                Math.sin(sweepAngle) * sinAz
            ).normalize();

            // Seat mounting bracket directly onto the sphere surface using exact sphere meridian tangent
            const saddlePos = new THREE.Vector3(sphereCenterX, 0, 0).addScaledVector(radialDir, R);
            const tangentAft = new THREE.Vector3(
                -Math.sin(mountPolarAngle),
                Math.cos(mountPolarAngle) * cosAz,
                Math.cos(mountPolarAngle) * sinAz
            ).normalize();
            const tangentSide = new THREE.Vector3().crossVectors(radialDir, tangentAft).normalize();
            const saddleBasis = new THREE.Matrix4().makeBasis(tangentSide, tangentAft, radialDir);

            // (a) Sculpted streamlined aluminum fairing saddle pitched flush into the forward dome
            // so its leading nose melts cleanly into the sphere while its rear houses the Bakelite cone
            const saddleGeo = new THREE.CylinderGeometry(0.0104, 0.0046, 0.036, 6);
            saddleGeo.scale(1.18, 1.0, 0.90);
            const saddle = new THREE.Mesh(saddleGeo, machinedSteel);
            const pitchDown = new THREE.Matrix4().makeRotationX(0.22); // pitches -tangentAft tip cleanly into the sphere
            saddle.quaternion.setFromRotationMatrix(saddleBasis.clone().multiply(pitchDown));
            saddle.position.copy(saddlePos).addScaledVector(radialDir, 0.0018).addScaledVector(tangentAft, -0.008);
            this.mesh.add(saddle);

            // Raised machined collar flange where the Bakelite cone exits the aluminum saddle
            const mountRoot = saddlePos.clone().addScaledVector(radialDir, 0.0055).addScaledVector(tangentAft, 0.006);
            addOrientedPart(new THREE.CylinderGeometry(0.0094, 0.0100, 0.006, 12), satinAlloy, mountRoot, sweepDir, 0.001);

            // (b) Tapered dark brown Bakelite dielectric insulator cone emerging cleanly out of the saddle
            addOrientedPart(new THREE.CylinderGeometry(0.0056, 0.0088, 0.028, 12), bakeliteInsulator, mountRoot, sweepDir, 0.016);

            // (c) Machined stainless-steel spring-hinge collar & ribbed clevis deployment joint
            addOrientedPart(new THREE.CylinderGeometry(0.0066, 0.0066, 0.007, 12), machinedSteel, mountRoot, sweepDir, 0.033);
            addOrientedPart(new THREE.CylinderGeometry(0.0052, 0.0060, 0.014, 12), satinAlloy, mountRoot, sweepDir, 0.043);
            addOrientedPart(new THREE.CylinderGeometry(0.0064, 0.0064, 0.005, 12), machinedSteel, mountRoot, sweepDir, 0.052);

            // (d) Spring-loaded folding knuckle shroud transitioning cleanly into the whip rod
            addOrientedPart(new THREE.CylinderGeometry(0.0042, 0.0058, 0.022, 10), satinAlloy, mountRoot, sweepDir, 0.065);

            // (e) Slender tapered polished aluminum whip rod (alternating 2.9 m and 2.4 m lengths!)
            const whipLen = (i % 2 === 0) ? 0.48 : 0.40;
            addOrientedPart(new THREE.CylinderGeometry(0.0017, 0.0038, whipLen, 10), antennaWhipMat, mountRoot, sweepDir, 0.076 + whipLen * 0.5);

            // Tiny rounded metallic tip cap
            const tipPos = mountRoot.clone().addScaledVector(sweepDir, 0.076 + whipLen);
            const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), machinedSteel);
            tipCap.position.copy(tipPos);
            this.mesh.add(tipCap);
        }

        this.mesh.scale.set(1.5, 1.5, 1.5);
    }

    private createApolloModel(
        silverFoil: THREE.MeshStandardMaterial,
        _greyMat: THREE.MeshStandardMaterial,
        goldFoil: THREE.MeshStandardMaterial
    ) {
        // Authentic Apollo 11 Command & Service Module (Columbia) docked nose-to-nose with Lunar Module (Eagle),
        // oriented along the horizontal +X axis (SPS engine at -X -> SM -> CM -> Docking Tunnel -> LM Ascent -> LM Descent at +X).
        const makeMat = (hex: number, bucket: 'metal' | 'foil' | 'matte' | 'dark', roughness = 0.34, metalness = 0.55) => {
            const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
            m.userData.pbrBucket = bucket;
            this.materials.push(m);
            return m;
        };

        const cmAluminum = makeMat(0xd4dce6, 'metal', 0.28, 0.60);
        const smHullMat = makeMat(0xb8c2ce, 'metal', 0.34, 0.56);
        const smTrimMat = makeMat(0x6e7885, 'metal', 0.40, 0.52);
        const radiatorWhite = makeMat(0xeef2f6, 'matte', 0.72, 0.08);
        const darkAlloy = makeMat(0x3a414c, 'dark', 0.40, 0.48);
        const nozzleMetal = makeMat(0x2c3038, 'dark', 0.42, 0.50);
        const nozzleInner = makeMat(0x13151a, 'dark', 0.60, 0.20);
        const heatShieldMat = makeMat(0x3b332c, 'dark', 0.55, 0.20);
        const windowGlass = makeMat(0x121923, 'dark', 0.16, 0.65);
        const lmCabinMat = makeMat(0xcbd2da, 'matte', 0.62, 0.18);
        const lmDarkBlanket = makeMat(0x2f333a, 'dark', 0.54, 0.28);
        const kaptonGold = makeMat(0xdfa628, 'foil', 0.24, 0.68);
        const kaptonAmber = makeMat(0xc47e1c, 'foil', 0.26, 0.66);
        const kaptonBright = makeMat(0xf2c54a, 'foil', 0.22, 0.70);
        goldFoil.userData.pbrBucket = 'foil';
        silverFoil.userData.pbrBucket = 'metal';

        // Helper: place a cylinder or cone oriented cleanly along +X axis
        const addAlongX = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y = 0, z = 0) => {
            const m = new THREE.Mesh(geo, mat);
            m.rotation.z = -Math.PI / 2;
            m.position.set(x, y, z);
            this.mesh.add(m);
            return m;
        };

        // Helper: create a 3D cylindrical strut connecting two points cleanly
        const addStrut = (p1: THREE.Vector3, p2: THREE.Vector3, radius: number, mat: THREE.Material) => {
            const dir = new THREE.Vector3().subVectors(p2, p1);
            const len = dir.length();
            if (len < 1e-5) return;
            const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
            const m = new THREE.Mesh(geo, mat);
            m.position.copy(p1).addScaledVector(dir, 0.5);
            m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
            this.mesh.add(m);
        };

        // =========================================================================
        // 1. SERVICE PROPULSION SYSTEM (SPS) FLARED PARABOLIC ROCKET ENGINE BELL (-X)
        // =========================================================================
        const bellPoints: THREE.Vector2[] = [];
        for (let i = 0; i <= 10; i++) {
            const t = i / 10; // 0 = throat (at -0.23), 1 = exit lip (at -0.37)
            const r = 0.028 + 0.048 * Math.pow(t, 0.62);
            const y = -t * 0.14;
            bellPoints.push(new THREE.Vector2(r, y));
        }
        const spsBellGeo = new THREE.LatheGeometry(bellPoints, 28);
        const spsBell = new THREE.Mesh(spsBellGeo, nozzleMetal);
        spsBell.rotation.z = -Math.PI / 2; // lathe -Y maps to -X (flaring wide toward -X!)
        spsBell.position.set(-0.23, 0, 0);
        this.mesh.add(spsBell);

        // Dark recessed interior cavity of the SPS engine bell
        const spsCoreGeo = new THREE.CylinderGeometry(0.026, 0.070, 0.132, 24, 1, true);
        addAlongX(spsCoreGeo, nozzleInner, -0.298);
        // External cooling/stiffening rings around the SPS bell
        for (const [rx, rr] of [[-0.265, 0.052], [-0.305, 0.065], [-0.345, 0.074], [-0.368, 0.077]] as const) {
            const ringGeo = new THREE.TorusGeometry(rr, 0.0028, 8, 28);
            const ring = new THREE.Mesh(ringGeo, darkAlloy);
            ring.rotation.y = Math.PI / 2;
            ring.position.set(rx, 0, 0);
            this.mesh.add(ring);
        }

        // =========================================================================
        // 2. SERVICE MODULE (SM) HULL, WHITE RADIATORS, UMBILICAL & 4 RCS QUADS
        // =========================================================================
        // Main brushed-aluminum SM cylinder (x = -0.23 to -0.015)
        addAlongX(new THREE.CylinderGeometry(0.112, 0.112, 0.215, 32), smHullMat, -0.1225);
        // Aft heat bulkhead & forward structural collar flanges
        addAlongX(new THREE.CylinderGeometry(0.116, 0.116, 0.014, 32), smTrimMat, -0.228);
        addAlongX(new THREE.CylinderGeometry(0.116, 0.116, 0.012, 32), smTrimMat, -0.020);
        // Center structural ring divider
        addAlongX(new THREE.CylinderGeometry(0.1145, 0.1145, 0.008, 32), smTrimMat, -0.122);

        // 4 curved white ECS thermal radiator panels wrapping the fore & aft SM bays
        for (let i = 0; i < 4; i++) {
            const thetaStart = i * (Math.PI / 2) + 0.22;
            const thetaLen = Math.PI / 2 - 0.44;
            const foreRadGeo = new THREE.CylinderGeometry(0.114, 0.114, 0.076, 12, 1, true, thetaStart, thetaLen);
            addAlongX(foreRadGeo, radiatorWhite, -0.072);
            const aftRadGeo = new THREE.CylinderGeometry(0.114, 0.114, 0.076, 12, 1, true, thetaStart, thetaLen);
            addAlongX(aftRadGeo, radiatorWhite, -0.174);
        }

        // 6 longitudinal structural bay ribs + prominent dorsal/port CM-SM umbilical fairing
        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.006, 0.006), smTrimMat);
            rib.position.set(-0.122, Math.cos(ang) * 0.112, Math.sin(ang) * 0.112);
            rib.rotation.x = ang;
            this.mesh.add(rib);
        }
        const umbilical = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.016), darkAlloy);
        umbilical.position.set(-0.075, 0.112, 0.012);
        this.mesh.add(umbilical);

        // Iconic 4 Cruciform RCS Thruster Quads mounted 90 deg apart around the upper Service Module
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const podGroup = new THREE.Group();
            podGroup.position.set(-0.068, Math.cos(ang) * 0.114, Math.sin(ang) * 0.114);
            podGroup.rotation.x = ang;

            // Sloped trapezoidal thruster housing
            const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.022), darkAlloy);
            podBody.position.set(0, 0.008, 0);
            podGroup.add(podBody);

            // 4 miniature flared RCS nozzles (+X, -X, +Z, -Z)
            const rcsGeo = new THREE.CylinderGeometry(0.0024, 0.0058, 0.015, 10);
            const nozzleSpecs: [number, number, number, number, number, number][] = [
                [0.022, 0.010, 0, 0, 0, -Math.PI / 2],
                [-0.022, 0.010, 0, 0, 0, Math.PI / 2],
                [0, 0.010, 0.016, Math.PI / 2, 0, 0],
                [0, 0.010, -0.016, -Math.PI / 2, 0, 0]
            ];
            for (const [nx, ny, nz, rx, ry, rz] of nozzleSpecs) {
                const nMesh = new THREE.Mesh(rcsGeo, nozzleMetal);
                nMesh.position.set(nx, ny, nz);
                nMesh.rotation.set(rx, ry, rz);
                podGroup.add(nMesh);
            }
            this.mesh.add(podGroup);
        }

        // Iconic 4-Dish S-Band High-Gain Antenna (HGA) Cluster on Aft Boom
        const hgaAnchor = new THREE.Vector3(-0.228, -0.088, 0.062);
        const hgaElbow = new THREE.Vector3(-0.268, -0.126, 0.092);
        const hgaHub = new THREE.Vector3(-0.282, -0.142, 0.104);
        addStrut(hgaAnchor, hgaElbow, 0.0042, smTrimMat);
        addStrut(hgaElbow, hgaHub, 0.0036, smTrimMat);

        const hgaGroup = new THREE.Group();
        hgaGroup.position.copy(hgaHub);
        hgaGroup.rotation.set(0.35, -0.45, 0.42);
        const hgaDishGeo = new THREE.SphereGeometry(0.024, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.38);
        const dishOffsets: [number, number][] = [[-0.022, -0.022], [0.022, -0.022], [-0.022, 0.022], [0.022, 0.022]];
        for (const [dy, dz] of dishOffsets) {
            const dish = new THREE.Mesh(hgaDishGeo, radiatorWhite);
            dish.rotation.z = Math.PI / 2;
            dish.position.set(0.010, dy, dz);
            hgaGroup.add(dish);
        }
        // Central S-band feed mast & reflector box
        const hgaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.042, 8), smTrimMat);
        hgaMast.rotation.z = Math.PI / 2;
        hgaMast.position.set(-0.012, 0, 0);
        hgaGroup.add(hgaMast);
        this.mesh.add(hgaGroup);

        // =========================================================================
        // 3. COMMAND MODULE (COLUMBIA) - BLUNT 33-DEG CONE, HEAT SHIELD & WINDOWS
        // =========================================================================
        // Dark ablative Avcoat heat-shield shoulder ring where CM meets SM
        addAlongX(new THREE.CylinderGeometry(0.114, 0.117, 0.016, 32), heatShieldMat, -0.006);
        // Truncated conical Command Module pressure hull (blunt top at x = +0.128, NOT a sharp pencil point!)
        addAlongX(new THREE.CylinderGeometry(0.038, 0.114, 0.126, 32), cmAluminum, 0.065);
        // Subtle mid-hull structural ring & docking collar ring
        addAlongX(new THREE.CylinderGeometry(0.078, 0.081, 0.005, 32), smTrimMat, 0.064);
        addAlongX(new THREE.CylinderGeometry(0.036, 0.041, 0.014, 24), darkAlloy, 0.135);

        // Recessed dark crew hatch & cockpit observation / rendezvous windows on the CM cone
        const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.040), smTrimMat);
        hatchFrame.position.set(0.044, 0.085, 0);
        hatchFrame.rotation.z = -0.54;
        this.mesh.add(hatchFrame);
        const hatchWindow = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.009, 0.015), windowGlass);
        hatchWindow.position.set(0.047, 0.086, 0);
        hatchWindow.rotation.z = -0.54;
        this.mesh.add(hatchWindow);

        for (const sideSign of [-1, 1]) {
            // Side observation windows
            const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.010, 0.018), windowGlass);
            sideWin.position.set(0.048, 0.062, sideSign * 0.056);
            sideWin.rotation.set(sideSign * 0.65, 0, -0.50);
            this.mesh.add(sideWin);
            // Forward rendezvous windows near upper shoulder
            const rndzWin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.009, 0.014), windowGlass);
            rndzWin.position.set(0.088, 0.052, sideSign * 0.028);
            rndzWin.rotation.set(sideSign * 0.35, 0, -0.52);
            this.mesh.add(rndzWin);
        }

        // Docking Tunnel & Probe Ring joining CM Columbia to LM Eagle (x = +0.142 to +0.180)
        addAlongX(new THREE.CylinderGeometry(0.030, 0.030, 0.038, 20), smTrimMat, 0.161);
        addAlongX(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 20), darkAlloy, 0.178);

        // =========================================================================
        // 4. DOCKED LUNAR MODULE (EAGLE) - ASCENT STAGE CABIN, RADARS & RCS QUADS
        // =========================================================================
        // Main angular faceted crew cabin (x = +0.182 to +0.285)
        const lmCore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.098, 8), lmCabinMat);
        lmCore.rotation.z = -Math.PI / 2;
        lmCore.rotation.x = Math.PI / 8;
        lmCore.position.set(0.232, 0.008, 0);
        this.mesh.add(lmCore);

        // Forward crew face housing (cantilevered brow with recessed hatch & twin triangular cockpit windows)
        const lmFrontFace = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.054, 0.096), lmCabinMat);
        lmFrontFace.position.set(0.234, 0.052, 0);
        this.mesh.add(lmFrontFace);

        // Dark thermal shroud panels along ascent mid-section & aft equipment bay
        const lmAftBay = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.052, 0.086), lmDarkBlanket);
        lmAftBay.position.set(0.236, -0.054, 0);
        this.mesh.add(lmAftBay);

        // Iconic twin angled triangular cockpit windows on LM Eagle's forward face (+Y)
        for (const sideSign of [-1, 1]) {
            const lmWin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.010, 0.026), windowGlass);
            lmWin.position.set(0.222, 0.079, sideSign * 0.025);
            lmWin.rotation.set(sideSign * 0.22, sideSign * 0.18, 0.14);
            this.mesh.add(lmWin);
        }
        // Forward square EVA egress hatch below the windows
        const lmHatch = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.028), darkAlloy);
        lmHatch.position.set(0.258, 0.080, 0);
        this.mesh.add(lmHatch);

        // Left & right bulging cylindrical/spherical propellant tank blisters wrapped in dark & gold foil
        for (const sideSign of [-1, 1]) {
            const tank = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), sideSign > 0 ? lmDarkBlanket : kaptonAmber);
            tank.scale.set(0.95, 0.90, 0.72);
            tank.position.set(0.236, -0.004, sideSign * 0.068);
            this.mesh.add(tank);

            // Structural side panels framing the blisters
            const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.048, 0.016), lmCabinMat);
            cheek.position.set(0.232, 0.032, sideSign * 0.054);
            this.mesh.add(cheek);
        }

        // LM S-Band Steerable Dish & Rendezvous Radar Dish on top/fore cabin
        const lmDishGeo = new THREE.SphereGeometry(0.022, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
        const sBandDish = new THREE.Mesh(lmDishGeo, radiatorWhite);
        sBandDish.position.set(0.186, 0.068, 0.046);
        sBandDish.rotation.set(0.4, 0, 0.9);
        this.mesh.add(sBandDish);
        addStrut(new THREE.Vector3(0.200, 0.052, 0.034), new THREE.Vector3(0.186, 0.068, 0.046), 0.003, smTrimMat);

        const radarDish = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), smTrimMat);
        radarDish.position.set(0.182, 0.068, -0.032);
        radarDish.rotation.set(-0.3, 0, 1.1);
        this.mesh.add(radarDish);
        addStrut(new THREE.Vector3(0.198, 0.052, -0.024), new THREE.Vector3(0.182, 0.068, -0.032), 0.003, smTrimMat);

        // 4 LM Ascent Corner RCS Thruster Quads on short outrigger booms
        for (const [sy, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
            const qPos = new THREE.Vector3(0.238, sy * 0.078, sz * 0.078);
            addStrut(new THREE.Vector3(0.238, sy * 0.046, sz * 0.046), qPos, 0.0035, darkAlloy);
            const qBox = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.014), darkAlloy);
            qBox.position.copy(qPos);
            this.mesh.add(qBox);
            const tinyNoz = new THREE.CylinderGeometry(0.0018, 0.0042, 0.011, 8);
            const nFore = new THREE.Mesh(tinyNoz, nozzleMetal);
            nFore.rotation.z = -Math.PI / 2;
            nFore.position.set(qPos.x + 0.011, qPos.y, qPos.z);
            this.mesh.add(nFore);
            const nAft = new THREE.Mesh(tinyNoz, nozzleMetal);
            nAft.rotation.z = Math.PI / 2;
            nAft.position.set(qPos.x - 0.011, qPos.y, qPos.z);
            this.mesh.add(nAft);
        }

        // =========================================================================
        // 5. LUNAR MODULE (EAGLE) DESCENT STAGE - CRINKLED GOLD KAPTON & SPIDER LEGS
        // =========================================================================
        // Octagonal descent stage hull wrapped in shimmering crinkled multi-tone gold Kapton foil
        const descentBaseGeo = new THREE.CylinderGeometry(0.106, 0.110, 0.088, 8, 4).toNonIndexed();
        // Add subtle organic faceted crinkle & warm gold-copper-amber Kapton blanket variation per face
        const dPos = descentBaseGeo.getAttribute('position') as THREE.BufferAttribute;
        const dCols = new Float32Array(dPos.count * 3);
        const palette = [
            new THREE.Color(0xebb638),
            new THREE.Color(0xd18e1f),
            new THREE.Color(0xf6cf5b),
            new THREE.Color(0xb86d16)
        ];
        for (let t = 0; t < dPos.count; t += 3) {
            const faceHash = Math.abs(Math.sin(t * 12.9898 + 4.1414) * 43758.5453);
            const c = palette[Math.floor(faceHash * palette.length) % palette.length];
            const jitter = 0.96 + (faceHash - Math.floor(faceHash)) * 0.08;
            for (let k = 0; k < 3; k++) {
                const idx = t + k;
                const vx = dPos.getX(idx);
                const vy = dPos.getY(idx);
                const vz = dPos.getZ(idx);
                const rXZ = Math.hypot(vx, vz);
                if (rXZ > 0.05) {
                    const crinkle = 1.0 + Math.sin(vx * 65 + vy * 80 + vz * 55) * 0.022;
                    dPos.setXYZ(idx, vx * crinkle, vy, vz * crinkle);
                }
                dCols[idx * 3] = Math.min(1, c.r * jitter);
                dCols[idx * 3 + 1] = Math.min(1, c.g * jitter);
                dCols[idx * 3 + 2] = Math.min(1, c.b * jitter);
            }
        }
        descentBaseGeo.setAttribute('color', new THREE.BufferAttribute(dCols, 3));
        descentBaseGeo.computeVertexNormals();
        const descentStage = new THREE.Mesh(descentBaseGeo, kaptonGold);
        descentStage.rotation.z = -Math.PI / 2;
        descentStage.rotation.x = Math.PI / 8;
        descentStage.position.set(0.328, 0, 0);
        this.mesh.add(descentStage);

        // Interstage structural collar & gold/black foil side panels on the 4 flat quadrants
        addAlongX(new THREE.CylinderGeometry(0.095, 0.104, 0.012, 8), darkAlloy, 0.283);
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.012, 0.056), i % 2 === 0 ? kaptonBright : kaptonAmber);
            blanket.position.set(0.328, Math.cos(ang) * 0.104, Math.sin(ang) * 0.104);
            blanket.rotation.x = ang;
            this.mesh.add(blanket);
        }

        // Flared open-ended Descent Engine Nozzle projecting cleanly from the bottom of the Descent Stage (+X)
        addAlongX(new THREE.CylinderGeometry(0.044, 0.020, 0.048, 22, 1, true), nozzleMetal, 0.392);
        addAlongX(new THREE.CylinderGeometry(0.041, 0.018, 0.046, 20, 1, true), nozzleInner, 0.391);
        addAlongX(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 16), nozzleInner, 0.371);
        const lmNozzleLip = new THREE.Mesh(new THREE.TorusGeometry(0.0435, 0.0022, 8, 22), darkAlloy);
        lmNozzleLip.rotation.y = Math.PI / 2;
        lmNozzleLip.position.set(0.415, 0, 0);
        this.mesh.add(lmNozzleLip);

        // 4 Iconic Outstretched Spider Landing Legs with Diagonal Truss Struts & Gold Footpads
        const footPadGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.007, 16);
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2; // +Y (front with ladder), +Z, -Y, -Z
            const cy = Math.cos(ang);
            const cz = Math.sin(ang);
            const ty = -Math.sin(ang);
            const tz = Math.cos(ang);

            const topAnchor = new THREE.Vector3(0.296, cy * 0.102, cz * 0.102);
            const knee = new THREE.Vector3(0.352, cy * 0.168, cz * 0.168);
            const foot = new THREE.Vector3(0.418, cy * 0.194, cz * 0.194);
            const leftLowAnchor = new THREE.Vector3(0.362, cy * 0.098 + ty * 0.046, cz * 0.098 + tz * 0.046);
            const rightLowAnchor = new THREE.Vector3(0.362, cy * 0.098 - ty * 0.046, cz * 0.098 - tz * 0.046);
            const leftMidAnchor = new THREE.Vector3(0.312, cy * 0.098 + ty * 0.048, cz * 0.098 + tz * 0.048);
            const rightMidAnchor = new THREE.Vector3(0.312, cy * 0.098 - ty * 0.048, cz * 0.098 - tz * 0.048);

            // Primary gold-wrapped telescoping shock strut & lower leg
            addStrut(topAnchor, knee, 0.0052, kaptonBright);
            addStrut(knee, foot, 0.0040, smTrimMat);
            // Upper & lower V-shaped diagonal truss struts
            addStrut(leftMidAnchor, knee, 0.0030, smTrimMat);
            addStrut(rightMidAnchor, knee, 0.0030, smTrimMat);
            addStrut(leftLowAnchor, knee, 0.0028, darkAlloy);
            addStrut(rightLowAnchor, knee, 0.0028, darkAlloy);

            // Circular warm gold-anodized landing dish footpad
            const pad = new THREE.Mesh(footPadGeo, kaptonGold);
            pad.rotation.z = -Math.PI / 2;
            pad.position.copy(foot);
            this.mesh.add(pad);

            // Thin lunar-contact feeler probe extending slightly beyond footpad
            addStrut(foot, new THREE.Vector3(0.436, cy * 0.200, cz * 0.200), 0.0014, darkAlloy);

            // Egress porch & ladder rungs on the forward (+Y, i === 0) landing leg!
            if (i === 0) {
                const porch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.036), smTrimMat);
                porch.position.set(0.286, 0.116, 0);
                this.mesh.add(porch);
                for (let rung = 0; rung < 5; rung++) {
                    const rt = 0.25 + rung * 0.15;
                    const rx = 0.296 + (0.410 - 0.296) * rt;
                    const ry = 0.106 + (0.190 - 0.106) * rt;
                    const rungMesh = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.022), radiatorWhite);
                    rungMesh.position.set(rx, ry + 0.005, 0);
                    this.mesh.add(rungMesh);
                }
            }
        }

        // Clean horizontal framing scale (no rotation.z needed; nose faces +X, dorsal faces +Y)
        this.mesh.scale.set(1.5, 1.5, 1.5);
    }

    private createJWSTModel(material: THREE.MeshStandardMaterial, mirrorMat: THREE.MeshStandardMaterial) {
        // Authentic James Webb Space Telescope (JWST):
        // 5-layer fanned kite/diamond Kapton sunshield (silvery-chrome cold side to rose-pink sun side),
        // 18 individual concave gold-coated beryllium hexagonal primary mirror segments, black carbon
        // 3-strut secondary mirror tripod, AOS central baffle, cryogenic ISIM backplane, and sun-facing
        // spacecraft bus with solar panel, Ka-band dish & aft momentum trim flap.
        const mirrorGold = this.makeSpacecraftMat(0xf4be2a, 'foil', 0.16, 0.72);
        const mirrorGoldWarm = this.makeSpacecraftMat(0xe8ad1e, 'foil', 0.18, 0.70);
        const carbonBlack = this.makeSpacecraftMat(0x1b2029, 'dark', 0.44, 0.36);
        const busGold = this.makeSpacecraftMat(0xdca024, 'foil', 0.25, 0.66);
        const strutSilver = this.makeSpacecraftMat(0xbcc6d2, 'metal', 0.34, 0.56);
        const solarDark = this.makeSpacecraftMat(0x1c2b48, 'dark', 0.26, 0.52);
        const whiteDish = this.makeSpacecraftMat(0xedf2f7, 'matte', 0.68, 0.10);
        material.userData.pbrBucket = 'metal';
        mirrorMat.userData.pbrBucket = 'foil';

        // 1. Five-Layer Diamond/Kite Kapton Sunshield (fanned wider at bow/stern/side tips)
        // Layer colors transition authentically from silvery top (cryogenic) to rosy silicon-Kapton bottom (sun-facing)
        const layerConfigs: { yBase: number; edgeDrop: number; scale: number; hex: number; bucket: 'chrome' | 'foil' }[] = [
            { yBase: -0.008, edgeDrop: 0.012, scale: 0.96, hex: 0xd9dfe8, bucket: 'chrome' },
            { yBase: -0.020, edgeDrop: 0.006, scale: 0.98, hex: 0xd2c9d8, bucket: 'foil' },
            { yBase: -0.032, edgeDrop: 0.000, scale: 1.00, hex: 0xccB5c7, bucket: 'foil' },
            { yBase: -0.044, edgeDrop: -0.007, scale: 1.02, hex: 0xc9a0b6, bucket: 'foil' },
            { yBase: -0.056, edgeDrop: -0.015, scale: 1.04, hex: 0xc88fa3, bucket: 'foil' }
        ];

        const bowX = 0.37;
        const sternX = -0.30;
        const wingZ = 0.22;
        const midBowX = 0.14;
        const midSternX = -0.14;

        for (const cfg of layerConfigs) {
            const layerMat = this.makeSpacecraftMat(cfg.hex, cfg.bucket, 0.20, 0.66);
            const s = cfg.scale;
            const yC = cfg.yBase;
            const yE = cfg.yBase + cfg.edgeDrop;
            // 6-vertex kite/diamond perimeter + center hub for subtle tensioned dish & fanned edge separation
            const verts = new Float32Array([
                0, yC, 0,                             // 0: center
                bowX * s, yE + 0.008, 0,              // 1: forward bow tip
                midBowX * s, yE, wingZ * s,           // 2: bow-starboard shoulder
                midSternX * s, yE, wingZ * 0.88 * s,  // 3: stern-starboard shoulder
                sternX * s, yE + 0.006, 0,            // 4: aft stern tip
                midSternX * s, yE, -wingZ * 0.88 * s, // 5: stern-port shoulder
                midBowX * s, yE, -wingZ * s           // 6: bow-port shoulder
            ]);
            const indices = [
                0, 1, 2,
                0, 2, 3,
                0, 3, 4,
                0, 4, 5,
                0, 5, 6,
                0, 6, 1
            ];
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
            geo.setIndex(indices);
            geo.computeVertexNormals();
            this.mesh.add(new THREE.Mesh(geo, layerMat));
        }

        // Sunshield corner spreader bars & telescoping membrane deployment booms
        const cornerTips: [number, number][] = [
            [bowX * 1.03, 0],
            [midBowX * 1.03, wingZ * 1.03],
            [midSternX * 1.03, wingZ * 0.90],
            [sternX * 1.03, 0],
            [midSternX * 1.03, -wingZ * 0.90],
            [midBowX * 1.03, -wingZ * 1.03]
        ];
        for (const [cx, cz] of cornerTips) {
            this.addSpacecraftStrut(new THREE.Vector3(cx, 0.012, cz), new THREE.Vector3(cx, -0.078, cz), 0.0032, strutSilver, 6);
        }
        // Central telescoping sunshield deployment booms under the lower layer
        this.addSpacecraftStrut(new THREE.Vector3(sternX * 1.02, -0.068, 0), new THREE.Vector3(bowX * 1.02, -0.068, 0), 0.0036, strutSilver, 6);
        this.addSpacecraftStrut(new THREE.Vector3(0, -0.068, -wingZ * 1.02), new THREE.Vector3(0, -0.068, wingZ * 1.02), 0.0036, strutSilver, 6);

        // 2. Iconic 18-Segment Gold-Coated Beryllium Hexagonal Primary Mirror (facing +X over the kite bow!)
        const mirrorCenterY = 0.148;
        const mirrorBaseX = -0.015;
        const hexR = 0.0255;
        const hexPitchY = hexR * Math.sqrt(3) * 1.065;
        const hexPitchZ = hexR * 1.5 * 1.065;
        const hexGeo = new THREE.CylinderGeometry(hexR, hexR, 0.009, 6);

        // Exact 2-ring honeycomb (6 inner + 12 outer = 18 hexagonal gold segments; center (0,0) open for AOS baffle)
        let segIdx = 0;
        for (let q = -2; q <= 2; q++) {
            for (let r = -2; r <= 2; r++) {
                const s = -q - r;
                const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
                if (ring < 1 || ring > 2) continue;

                const sy = mirrorCenterY + (r + q * 0.5) * hexPitchY;
                const sz = q * hexPitchZ;
                const dy = sy - mirrorCenterY;
                const dz = sz;
                // Subtle concave parabolic dish curvature so gold tiles glint dynamically at slightly different angles
                const dishOffsetX = (dy * dy + dz * dz) * 1.15;

                const hexMesh = new THREE.Mesh(hexGeo, (segIdx++ % 3 === 0) ? mirrorGoldWarm : mirrorGold);
                hexMesh.rotation.z = -Math.PI / 2;
                hexMesh.position.set(mirrorBaseX + dishOffsetX, sy, sz);
                // Tilt each hexagonal facet gently toward the secondary mirror focus
                hexMesh.rotation.y = -dz * 1.4;
                hexMesh.rotation.z += dy * 1.4;
                this.mesh.add(hexMesh);
            }
        }

        // Dark carbon-composite Primary Mirror Backplane & Cryogenic ISIM Instrument Module behind mirror (-X)
        const backplane = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.012, 6), carbonBlack);
        backplane.rotation.z = -Math.PI / 2;
        backplane.position.set(mirrorBaseX - 0.014, mirrorCenterY, 0);
        this.mesh.add(backplane);

        const isimBox = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.145, 0.115), carbonBlack);
        isimBox.position.set(mirrorBaseX - 0.062, mirrorCenterY - 0.005, 0);
        this.mesh.add(isimBox);
        // Radiative cryogenic louvers on ISIM aft side
        const isimRad = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.105, 0.082), strutSilver);
        isimRad.position.set(mirrorBaseX - 0.108, mirrorCenterY, 0);
        this.mesh.add(isimRad);
        // Deployable Telescope Tower Assembly (DTA) connecting mirror to sunshield/bus
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.12, 12), carbonBlack);
        tower.position.set(mirrorBaseX - 0.028, 0.028, 0);
        this.mesh.add(tower);

        // Central Black Aft Optics Subsystem (AOS) Baffle Snout protruding through the center hex gap
        const aosSnout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.062, 14), carbonBlack);
        aosSnout.rotation.z = -Math.PI / 2;
        aosSnout.position.set(mirrorBaseX + 0.030, mirrorCenterY, 0);
        this.mesh.add(aosSnout);

        // 3. Iconic Black Carbon-Composite 3-Strut Secondary Mirror Tripod
        const secPos = new THREE.Vector3(mirrorBaseX + 0.235, mirrorCenterY + 0.012, 0);
        this.addSpacecraftStrut(new THREE.Vector3(mirrorBaseX + 0.008, mirrorCenterY + 0.118, 0), secPos, 0.0042, carbonBlack, 6);
        this.addSpacecraftStrut(new THREE.Vector3(mirrorBaseX + 0.015, mirrorCenterY - 0.095, 0.072), secPos, 0.0040, carbonBlack, 6);
        this.addSpacecraftStrut(new THREE.Vector3(mirrorBaseX + 0.015, mirrorCenterY - 0.095, -0.072), secPos, 0.0040, carbonBlack, 6);

        // Secondary Mirror Housing & Convex Gold Mirror facing back toward Primary Mirror
        const secHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.018, 16), carbonBlack);
        secHousing.rotation.z = -Math.PI / 2;
        secHousing.position.copy(secPos).add(new THREE.Vector3(0.006, 0, 0));
        this.mesh.add(secHousing);
        const secMirror = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 16), mirrorGold);
        secMirror.rotation.z = -Math.PI / 2;
        secMirror.position.copy(secPos).add(new THREE.Vector3(-0.004, 0, 0));
        this.mesh.add(secMirror);

        // 4. Sun-Facing Spacecraft Bus, Solar Array, Ka-Band Dish & Aft Momentum Flap (underneath shield)
        const bus = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.056, 0.092), busGold);
        bus.position.set(-0.02, -0.096, 0);
        this.mesh.add(bus);
        const busPanel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.096), carbonBlack);
        busPanel.position.set(-0.015, -0.096, 0);
        this.mesh.add(busPanel);

        // Sun-facing deployable solar panel array & Ka-band high-gain dish beneath bus
        const solarWing = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.004, 0.042), solarDark);
        solarWing.position.set(-0.145, -0.102, 0.022);
        solarWing.rotation.z = 0.14;
        this.mesh.add(solarWing);
        const kaDish = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), whiteDish);
        kaDish.position.set(0.055, -0.128, -0.024);
        kaDish.rotation.x = Math.PI;
        this.mesh.add(kaDish);
        // Aft silver momentum trim flap stabilizing solar radiation pressure at L2
        const trimFlap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.003, 0.078), strutSilver);
        trimFlap.position.set(-0.335, -0.072, 0);
        trimFlap.rotation.z = -0.35;
        this.mesh.add(trimFlap);

        this.mesh.scale.set(1.5, 1.5, 1.5);
    }

    private makeSpacecraftMat(
        hex: number,
        bucket: 'chrome' | 'metal' | 'foil' | 'matte' | 'dark',
        roughness = 0.34,
        metalness = 0.55
    ): THREE.MeshStandardMaterial {
        const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
        m.userData.pbrBucket = bucket;
        this.materials.push(m);
        return m;
    }

    private addSpacecraftStrut(p1: THREE.Vector3, p2: THREE.Vector3, radius: number, mat: THREE.Material, radialSegs = 6): void {
        const dir = new THREE.Vector3().subVectors(p2, p1);
        const len = dir.length();
        if (len < 1e-5) return;
        const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs);
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(p1).addScaledVector(dir, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        this.mesh.add(m);
    }

    private createCrinkledFoilCylinder(
        topR: number,
        bottomR: number,
        height: number,
        radialSegs: number,
        heightSegs: number,
        paletteHex: number[],
        crinkleAmp = 0.022
    ): THREE.BufferGeometry {
        const geo = new THREE.CylinderGeometry(topR, bottomR, height, radialSegs, heightSegs).toNonIndexed();
        const pos = geo.getAttribute('position') as THREE.BufferAttribute;
        const cols = new Float32Array(pos.count * 3);
        const palette = paletteHex.map(h => new THREE.Color(h));
        const minR = Math.min(topR, bottomR) * 0.5;
        for (let t = 0; t < pos.count; t += 3) {
            const hash = Math.abs(Math.sin(t * 12.9898 + 4.1414) * 43758.5453);
            const c = palette[Math.floor(hash * palette.length) % palette.length];
            const jitter = 0.95 + (hash - Math.floor(hash)) * 0.10;
            for (let k = 0; k < 3; k++) {
                const idx = t + k;
                const vx = pos.getX(idx);
                const vy = pos.getY(idx);
                const vz = pos.getZ(idx);
                if (Math.hypot(vx, vz) > minR) {
                    const crinkle = 1.0 + Math.sin(vx * 78 + vy * 92 + vz * 68) * crinkleAmp;
                    pos.setXYZ(idx, vx * crinkle, vy, vz * crinkle);
                }
                cols[idx * 3] = Math.min(1, c.r * jitter);
                cols[idx * 3 + 1] = Math.min(1, c.g * jitter);
                cols[idx * 3 + 2] = Math.min(1, c.b * jitter);
            }
        }
        geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        geo.computeVertexNormals();
        return geo;
    }

    private createISSModel(material: THREE.MeshStandardMaterial, panelMat: THREE.MeshStandardMaterial) {
        // Authentic International Space Station (ISS):
        // Integrated Truss Structure along X (-0.48..+0.48), 8 iconic golden-copper Kapton photovoltaic
        // solar wings (4 port + 4 starboard), 6 white TCS radiator panels, US Orbital Segment labs
        // (Destiny, Harmony, Unity, Columbus, Kibo + Exposed Facility), Russian Segment (Zarya, Zvezda
        // + Russian solar wings + docked Soyuz), and Canadarm2.
        const hullWhite = this.makeSpacecraftMat(0xe6ebf0, 'matte', 0.62, 0.14);
        const hullSilver = this.makeSpacecraftMat(0xc4cdd8, 'metal', 0.34, 0.56);
        const trussSteel = this.makeSpacecraftMat(0x9aa5b2, 'metal', 0.38, 0.56);
        const radiatorMat = this.makeSpacecraftMat(0xf4f7fa, 'matte', 0.72, 0.08);
        const darkFrame = this.makeSpacecraftMat(0x28303b, 'dark', 0.45, 0.40);
        const solarCopper = this.makeSpacecraftMat(0xc47b2c, 'foil', 0.24, 0.65);
        const solarAmber = this.makeSpacecraftMat(0xa8611e, 'foil', 0.26, 0.62);
        const russianSolar = this.makeSpacecraftMat(0x2a4570, 'metal', 0.32, 0.52);
        material.userData.pbrBucket = 'metal';
        panelMat.userData.pbrBucket = 'metal';

        // 1. Integrated Truss Structure (ITS) open space-frame spine along X (-0.45 to +0.45)
        const trussLen = 0.88;
        const tH = 0.017;
        for (const [ry, rz] of [[tH, tH], [tH, -tH], [-tH, tH], [-tH, -tH]] as const) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(trussLen, 0.0038, 0.0038), trussSteel);
            rail.position.set(0, ry, rz);
            this.mesh.add(rail);
        }
        // Truss cross-frames and diagonal bracing bays
        const bays = 16;
        for (let i = 0; i <= bays; i++) {
            const x = -trussLen * 0.5 + (i / bays) * trussLen;
            const postTop = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.0032, tH * 2), trussSteel);
            postTop.position.set(x, tH, 0);
            this.mesh.add(postTop);
            const postBot = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.0032, tH * 2), trussSteel);
            postBot.position.set(x, -tH, 0);
            this.mesh.add(postBot);
            const postF = new THREE.Mesh(new THREE.BoxGeometry(0.0032, tH * 2, 0.0032), trussSteel);
            postF.position.set(x, 0, tH);
            this.mesh.add(postF);
            const postB = new THREE.Mesh(new THREE.BoxGeometry(0.0032, tH * 2, 0.0032), trussSteel);
            postB.position.set(x, 0, -tH);
            this.mesh.add(postB);
            if (i < bays) {
                const xNext = -trussLen * 0.5 + ((i + 1) / bays) * trussLen;
                const sgn = i % 2 === 0 ? 1 : -1;
                this.addSpacecraftStrut(new THREE.Vector3(x, tH, sgn * tH), new THREE.Vector3(xNext, tH, -sgn * tH), 0.0014, trussSteel, 4);
                this.addSpacecraftStrut(new THREE.Vector3(x, sgn * tH, tH), new THREE.Vector3(xNext, -sgn * tH, tH), 0.0014, trussSteel, 4);
            }
        }
        // Central S0/S1/P1 truss structural boxes & SARJ rotary alpha-joints
        const s0Box = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.038), hullSilver);
        s0Box.position.set(0, 0.002, 0);
        this.mesh.add(s0Box);
        for (const side of [-1, 1]) {
            const sarj = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.018, 12), hullWhite);
            sarj.rotation.z = Math.PI / 2;
            sarj.position.set(side * 0.255, 0, 0);
            this.mesh.add(sarj);
            const betaBlock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.030, 0.032), hullWhite);
            betaBlock.position.set(side * 0.34, 0, 0);
            this.mesh.add(betaBlock);
        }

        // 2. Eight Iconic Golden-Copper Kapton Solar Array Wings (P6, P4, S4, S6 - twin blankets each)
        const wingXPositions = [-0.425, -0.320, 0.320, 0.425];
        for (const wx of wingXPositions) {
            // Mast canister hub at truss attachment
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.052, 10), hullSilver);
            hub.rotation.x = Math.PI / 2;
            hub.position.set(wx, 0, 0);
            this.mesh.add(hub);

            for (const dirZ of [-1, 1]) {
                const wingGroup = new THREE.Group();
                wingGroup.position.set(wx, 0, dirZ * 0.028);
                // Subtle sun-tracking beta-gimbal tilt matching real ISS photography
                wingGroup.rotation.z = 0.08 * (wx < 0 ? 1 : -1);

                const wingLen = 0.285;
                // Central deployment mast truss running between the twin solar blankets
                const mast = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.006, wingLen), trussSteel);
                mast.position.set(0, 0, dirZ * wingLen * 0.5);
                wingGroup.add(mast);

                // Root & tip tensioning spreader bars
                for (const barZ of [0.012, wingLen]) {
                    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.0045, 0.0045), hullSilver);
                    bar.position.set(0, 0, dirZ * barZ);
                    wingGroup.add(bar);
                }

                // Twin golden-copper photovoltaic blankets flanking the central mast with segmented cross-ribs
                for (const bSide of [-1, 1]) {
                    const blanket = new THREE.Mesh(
                        new THREE.BoxGeometry(0.034, 0.0022, wingLen - 0.016),
                        bSide > 0 ? solarCopper : solarAmber
                    );
                    blanket.position.set(bSide * 0.022, 0, dirZ * (0.010 + (wingLen - 0.016) * 0.5));
                    wingGroup.add(blanket);

                    // Dark tension fold ribs across each solar blanket
                    for (let r = 1; r <= 7; r++) {
                        const rz = dirZ * (0.016 + (r / 8) * (wingLen - 0.024));
                        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.0030, 0.0018), darkFrame);
                        rib.position.set(bSide * 0.022, 0, rz);
                        wingGroup.add(rib);
                    }
                }
                this.mesh.add(wingGroup);
            }
        }

        // 3. Six White Thermal Control System (TCS) Station Radiators + Outboard PV Radiators
        for (const side of [-1, 1]) {
            // Triple-panel main station radiator fan aft of S1/P1 truss
            for (let p = 0; p < 3; p++) {
                const radX = side * (0.115 + p * 0.026);
                const rad = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0025, 0.145), radiatorMat);
                rad.position.set(radX, 0.018, 0.095);
                rad.rotation.x = 0.12;
                this.mesh.add(rad);
            }
            // Outboard P4/S4 photovoltaic radiator
            const pvRad = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0025, 0.095), radiatorMat);
            pvRad.position.set(side * 0.372, -0.014, -0.068);
            this.mesh.add(pvRad);
        }

        // 4. Pressurized Habitation & Laboratory Module Cluster (along Z axis)
        const addModuleZ = (r: number, len: number, x: number, y: number, z: number, mat: THREE.Material) => {
            const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), mat);
            m.rotation.x = Math.PI / 2;
            m.position.set(x, y, z);
            this.mesh.add(m);
            return m;
        };
        const addModuleX = (r: number, len: number, x: number, y: number, z: number, mat: THREE.Material) => {
            const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), mat);
            m.rotation.z = Math.PI / 2;
            m.position.set(x, y, z);
            this.mesh.add(m);
            return m;
        };

        // US Orbital Segment spine (forward -Z): Harmony (Node 2), Destiny Lab, Unity (Node 1)
        addModuleZ(0.024, 0.068, 0, -0.024, -0.105, hullWhite);   // Harmony (Node 2)
        addModuleZ(0.025, 0.088, 0, -0.024, -0.028, hullSilver);  // Destiny Lab
        addModuleZ(0.024, 0.056, 0, -0.024, 0.044, hullWhite);    // Unity (Node 1)
        // Pressurized Mating Adapter (PMA-2) forward docking cone
        const pma = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.022, 14), darkFrame);
        pma.rotation.x = Math.PI / 2;
        pma.position.set(0, -0.024, -0.150);
        this.mesh.add(pma);

        // ESA Columbus Lab (starboard +X off Harmony)
        addModuleX(0.023, 0.068, 0.056, -0.024, -0.102, hullWhite);
        // JAXA Kibo Pressurized Lab (port -X off Harmony) + top ELM-PS storage drum + Exposed Facility porch
        addModuleX(0.025, 0.095, -0.068, -0.024, -0.102, hullSilver);
        const kiboDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.044, 16), hullWhite);
        kiboDrum.position.set(-0.064, 0.016, -0.102);
        this.mesh.add(kiboDrum);
        const kiboPorch = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.010, 0.036), trussSteel);
        kiboPorch.position.set(-0.136, -0.026, -0.102);
        this.mesh.add(kiboPorch);

        // Quest Airlock & Tranquility (Node 3) + Cupola observation dome off Unity
        addModuleX(0.018, 0.048, 0.044, -0.024, 0.044, hullSilver);
        addModuleX(0.022, 0.062, -0.050, -0.024, 0.044, hullWhite);
        const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.015, 0.012, 8), darkFrame);
        cupola.position.set(-0.062, -0.048, 0.044);
        this.mesh.add(cupola);

        // Russian Orbital Segment (aft +Z): Zarya FGB, Zvezda Service Module & docked Soyuz
        addModuleZ(0.022, 0.092, 0, -0.020, 0.120, hullSilver);   // Zarya
        addModuleZ(0.023, 0.098, 0, -0.018, 0.214, hullWhite);    // Zvezda
        // Zvezda twin blue-grey Russian solar arrays
        for (const rSide of [-1, 1]) {
            const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.0022, 0.028), russianSolar);
            rWing.position.set(rSide * 0.082, -0.018, 0.216);
            this.mesh.add(rWing);
        }
        // Docked Soyuz spacecraft at aft Zvezda port
        addModuleZ(0.013, 0.042, 0, -0.018, 0.284, darkFrame);
        const soyuzOrb = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), hullWhite);
        soyuzOrb.position.set(0, -0.018, 0.268);
        this.mesh.add(soyuzOrb);
        for (const sSide of [-1, 1]) {
            const sPanel = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.0018, 0.014), russianSolar);
            sPanel.position.set(sSide * 0.032, -0.018, 0.292);
            this.mesh.add(sPanel);
        }

        // Canadarm2 articulated robotic manipulator on the central truss
        this.addSpacecraftStrut(new THREE.Vector3(-0.02, 0.022, -0.01), new THREE.Vector3(-0.08, 0.062, -0.05), 0.0032, radiatorMat, 6);
        this.addSpacecraftStrut(new THREE.Vector3(-0.08, 0.062, -0.05), new THREE.Vector3(-0.12, 0.032, -0.09), 0.0032, radiatorMat, 6);

        this.mesh.scale.set(0.5, 0.5, 0.5);
    }

    private createHubbleModel(material: THREE.MeshStandardMaterial, panelMat: THREE.MeshStandardMaterial) {
        // Authentic Hubble Space Telescope (HST, post-SM4 configuration):
        // Step-diameter mirror-silver MLI foil forward optical tube + wider aft equipment shroud,
        // angled open rounded aperture door revealing dark recessed telescope baffle, twin rigid
        // aluminum-framed SA-3 dark photovoltaic solar wings, and dual TDRS high-gain dish booms.
        const polishedFoil = this.makeSpacecraftMat(0xdde4ec, 'chrome', 0.16, 0.68);
        const aftAluminum = this.makeSpacecraftMat(0xc8d2dc, 'metal', 0.28, 0.60);
        const trimAlloy = this.makeSpacecraftMat(0x8c97a4, 'metal', 0.36, 0.55);
        const doorWhite = this.makeSpacecraftMat(0xeef2f6, 'matte', 0.64, 0.12);
        const darkBaffle = this.makeSpacecraftMat(0x13171e, 'dark', 0.55, 0.25);
        const solarDarkBlue = this.makeSpacecraftMat(0x1b2942, 'dark', 0.24, 0.56);
        const goldTape = this.makeSpacecraftMat(0xdca228, 'foil', 0.26, 0.66);
        material.userData.pbrBucket = 'metal';
        panelMat.userData.pbrBucket = 'dark';

        // 1. Wider Aft Shroud & Equipment Section (y = -0.215 to -0.035, radius 0.095)
        const aftBody = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.096, 0.180, 32), aftAluminum);
        aftBody.position.set(0, -0.125, 0);
        this.mesh.add(aftBody);

        // Aft instrument bay doors & circumferential reinforcement bands
        for (const ry of [-0.210, -0.130, -0.042]) {
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.0965, 0.0032, 8, 32), trimAlloy);
            band.rotation.x = Math.PI / 2;
            band.position.set(0, ry, 0);
            this.mesh.add(band);
        }
        // Tapered transition shoulder connecting wider Aft Shroud to narrower Forward Optical Tube
        const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.094, 0.026, 32), aftAluminum);
        shoulder.position.set(0, -0.022, 0);
        this.mesh.add(shoulder);

        // 4 raised radial instrument bay radiator/door panels around the Equipment Section
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.092, 0.010), i % 2 === 0 ? polishedFoil : trimAlloy);
            bayDoor.position.set(Math.cos(ang) * 0.093, -0.125, Math.sin(ang) * 0.093);
            bayDoor.rotation.y = -ang + Math.PI / 2;
            this.mesh.add(bayDoor);
        }
        // Aft bulkhead mechanical end-cap & grapple docking ring
        const aftCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.014, 24), trimAlloy);
        aftCap.position.set(0, -0.220, 0);
        this.mesh.add(aftCap);
        const aftRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 8, 20), darkBaffle);
        aftRing.rotation.x = Math.PI / 2;
        aftRing.position.set(0, -0.228, 0);
        this.mesh.add(aftRing);

        // 2. Crinkled Mirror-Silver MLI Foil Forward Light Shield / Optical Tube (y = -0.010 to +0.215)
        const fwdFoilGeo = this.createCrinkledFoilCylinder(0.074, 0.075, 0.224, 28, 8, [0xe6edf4, 0xcad3de, 0xf2f6fa, 0xb8c3d0], 0.024);
        const fwdTube = new THREE.Mesh(fwdFoilGeo, polishedFoil);
        fwdTube.position.set(0, 0.102, 0);
        this.mesh.add(fwdTube);

        // Structural banding rings + iconic gold EVA handrail/grapple accents on the optical tube
        for (const ry of [0.025, 0.098, 0.168, 0.210]) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0765, 0.0028, 8, 28), trimAlloy);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(0, ry, 0);
            this.mesh.add(ring);
        }
        for (const side of [-1, 1]) {
            const goldPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 12), goldTape);
            goldPatch.rotation.z = Math.PI / 2;
            goldPatch.position.set(side * 0.075, 0.178, 0.022);
            this.mesh.add(goldPatch);
        }

        // Open Forward Aperture Baffle Cavity & Iconic Angled Open Rounded Aperture Door
        const openCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 28, 1, true), trimAlloy);
        openCollar.position.set(0, 0.218, 0);
        this.mesh.add(openCollar);
        const darkAperture = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.006, 28), darkBaffle);
        darkAperture.position.set(0, 0.216, 0);
        this.mesh.add(darkAperture);
        // Secondary mirror spider hub visible slightly inside the dark aperture
        const secHub = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 14), trimAlloy);
        secHub.position.set(0, 0.218, 0);
        this.mesh.add(secHub);

        // Hinged open rounded aperture lid (tilted ~118 deg open off the -Z rim!)
        const doorGroup = new THREE.Group();
        doorGroup.position.set(0, 0.224, -0.075);
        doorGroup.rotation.x = -0.44; // Swept wide open upward & slightly back, just like HST-SM4 photo
        const doorRect = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.095, 0.006), doorWhite);
        doorRect.position.set(0, 0.048, 0);
        doorGroup.add(doorRect);
        const doorArc = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.006, 20, 1, false, -Math.PI / 2, Math.PI), doorWhite);
        doorArc.rotation.x = Math.PI / 2;
        doorArc.position.set(0, 0.095, 0);
        doorGroup.add(doorArc);
        const hingeBar = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.010, 0.012), trimAlloy);
        hingeBar.position.set(0, 0.004, 0.002);
        doorGroup.add(hingeBar);
        this.mesh.add(doorGroup);

        // 3. Twin Rigid Aluminum-Framed SA-3 Solar Array Wings (+X and -X)
        for (const side of [-1, 1]) {
            const wingGroup = new THREE.Group();
            wingGroup.position.set(side * 0.082, -0.005, 0);
            wingGroup.rotation.x = 0.28; // Slight realistic orbital sun angle

            // Tubular rotation drive arm from body to solar panel spine
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.265, 10), trimAlloy);
            arm.rotation.z = Math.PI / 2;
            arm.position.set(side * 0.132, 0, 0);
            wingGroup.add(arm);

            // Outer aluminum frame & twin crisp dark-blue photovoltaic cell panels per wing
            for (const subZ of [-0.034, 0.034]) {
                const frame = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.006, 0.056), aftAluminum);
                frame.position.set(side * 0.165, 0, subZ);
                wingGroup.add(frame);
                const cells = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.008, 0.048), solarDarkBlue);
                cells.position.set(side * 0.165, 0, subZ);
                wingGroup.add(cells);
                // Metallic cell-string divider ribs
                for (let r = -2; r <= 2; r++) {
                    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.009, 0.052), trimAlloy);
                    rib.position.set(side * (0.165 + r * 0.042), 0, subZ);
                    wingGroup.add(rib);
                }
            }
            this.mesh.add(wingGroup);
        }

        // 4. Twin High-Gain TDRS Communication Dish Antennas on Long Booms (+Z and -Z)
        const hgaDishGeo = new THREE.SphereGeometry(0.034, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.36);
        for (const sideZ of [-1, 1]) {
            const root = new THREE.Vector3(0, 0.012, sideZ * 0.075);
            const tip = new THREE.Vector3(0, 0.036, sideZ * 0.215);
            this.addSpacecraftStrut(root, tip, 0.0038, trimAlloy, 8);
            const dish = new THREE.Mesh(hgaDishGeo, darkBaffle);
            dish.position.copy(tip);
            dish.rotation.x = sideZ > 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
            this.mesh.add(dish);
            const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.016, 6), aftAluminum);
            feed.position.copy(tip).add(new THREE.Vector3(0, sideZ > 0 ? 0.008 : -0.008, sideZ * 0.006));
            this.mesh.add(feed);
        }

        this.mesh.scale.set(0.5, 0.5, 0.5);
    }

    private createCassiniModel(material: THREE.MeshStandardMaterial, foilMat: THREE.MeshStandardMaterial) {
        // Authentic Cassini-Huygens Orbiter:
        // Large 4 m white parabolic HGA dish with 12 underside structural ribs & feed tripod (+Y),
        // multi-tiered crinkled gold Kapton main bus & Remote Sensing Pallet, iconic attached
        // Huygens Titan lander saucer aeroshell (-Z flank), 3 finned black RTGs, twin main engine
        // bells (-Y), 11 m gold-truss magnetometer boom (+X), and 3 slender RPWS whip antennas.
        const dishWhite = this.makeSpacecraftMat(0xf0f4f8, 'matte', 0.64, 0.12);
        const dishTrim = this.makeSpacecraftMat(0xb6c0cc, 'metal', 0.36, 0.54);
        const kaptonGold = this.makeSpacecraftMat(0xe2a826, 'foil', 0.24, 0.68);
        const kaptonAmber = this.makeSpacecraftMat(0xc4821a, 'foil', 0.26, 0.66);
        const darkAlloy = this.makeSpacecraftMat(0x282e38, 'dark', 0.42, 0.44);
        const rtgBlack = this.makeSpacecraftMat(0x1b1f26, 'dark', 0.46, 0.42);
        const boomGold = this.makeSpacecraftMat(0xd49c2a, 'foil', 0.28, 0.64);
        const whipChrome = this.makeSpacecraftMat(0xdce4ee, 'chrome', 0.18, 0.68);
        material.userData.pbrBucket = 'metal';
        foilMat.userData.pbrBucket = 'foil';

        // 1. Large 4 m White Parabolic High-Gain Antenna (HGA) Dish (+Y)
        const dishPts: THREE.Vector2[] = [];
        const dishR = 0.165;
        for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            const r = t * dishR;
            const y = 0.044 * t * t; // True concave upward parabola facing +Y
            dishPts.push(new THREE.Vector2(r, y));
        }
        const hgaDish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 32), dishWhite);
        hgaDish.position.set(0, 0.165, 0);
        this.mesh.add(hgaDish);

        // Outer rim ring & 12 radial structural stiffening ribs on the underside of the dish
        const dishRim = new THREE.Mesh(new THREE.TorusGeometry(dishR, 0.0038, 8, 32), dishTrim);
        dishRim.rotation.x = Math.PI / 2;
        dishRim.position.set(0, 0.209, 0);
        this.mesh.add(dishRim);
        for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            this.addSpacecraftStrut(
                new THREE.Vector3(Math.cos(ang) * 0.032, 0.160, Math.sin(ang) * 0.032),
                new THREE.Vector3(Math.cos(ang) * (dishR - 0.004), 0.204, Math.sin(ang) * (dishR - 0.004)),
                0.0024,
                dishTrim,
                5
            );
        }

        // HGA Tripod Feed Struts & Central Sub-Reflector / Low-Gain Antenna (LGA-1)
        const feedTop = new THREE.Vector3(0, 0.268, 0);
        for (let i = 0; i < 3; i++) {
            const ang = (i / 3) * Math.PI * 2;
            this.addSpacecraftStrut(
                new THREE.Vector3(Math.cos(ang) * 0.118, 0.190, Math.sin(ang) * 0.118),
                feedTop,
                0.0028,
                dishTrim,
                6
            );
        }
        const subRef = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.026, 16), dishWhite);
        subRef.position.copy(feedTop);
        this.mesh.add(subRef);
        const lgaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.022, 12), darkAlloy);
        lgaCap.position.set(0, 0.290, 0);
        this.mesh.add(lgaCap);

        // 2. Multi-Tiered Crinkled Gold Kapton Bus, Propulsion Stack & Remote Sensing Pallet
        // Upper Equipment Module (connecting HGA to 12-sided electronics bus)
        const upperMod = new THREE.Mesh(
            this.createCrinkledFoilCylinder(0.068, 0.088, 0.072, 12, 3, [0xebb638, 0xd4921e, 0xf3cb58, 0xbc7416], 0.024),
            kaptonGold
        );
        upperMod.position.set(0, 0.118, 0);
        this.mesh.add(upperMod);

        // 12-Sided Electronics Bus with recessed dark thermal louver panels
        const busCore = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.082, 12), darkAlloy);
        busCore.position.set(0, 0.044, 0);
        this.mesh.add(busCore);
        for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            const bay = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.008), i % 3 === 0 ? dishTrim : kaptonAmber);
            bay.position.set(Math.cos(ang) * 0.094, 0.044, Math.sin(ang) * 0.094);
            bay.rotation.y = -ang + Math.PI / 2;
            this.mesh.add(bay);
        }

        // Main Crinkled Gold Propulsion Module & Aft Thermal Blanket Skirt
        const propTank = new THREE.Mesh(
            this.createCrinkledFoilCylinder(0.088, 0.096, 0.165, 16, 6, [0xebb638, 0xd08d1c, 0xf6cf5c, 0xb86e14], 0.028),
            kaptonGold
        );
        propTank.position.set(0, -0.078, 0);
        this.mesh.add(propTank);

        // Remote Sensing Pallet (ISS wide/narrow cameras, VIMS, UVIS) on +Z flank
        const rspBox = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.072, 0.052), darkAlloy);
        rspBox.position.set(0.022, 0.022, 0.112);
        this.mesh.add(rspBox);
        const issCam = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.040, 12), dishTrim);
        issCam.rotation.x = Math.PI / 2;
        issCam.position.set(0.008, 0.034, 0.146);
        this.mesh.add(issCam);
        const vimsCam = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.010, 0.032, 10), kaptonAmber);
        vimsCam.rotation.x = Math.PI / 2;
        vimsCam.position.set(0.038, 0.014, 0.142);
        this.mesh.add(vimsCam);

        // 3. ICONIC ATTACHED HUYGENS TITAN LANDER PROBE (-Z flank saucer aeroshell!)
        const huygensGroup = new THREE.Group();
        huygensGroup.position.set(0, -0.045, -0.118);
        huygensGroup.rotation.x = -Math.PI / 2;
        // Conical front heat shield (2.7 m saucer profile)
        const hShieldPts = [
            new THREE.Vector2(0.0, 0.042),
            new THREE.Vector2(0.026, 0.039),
            new THREE.Vector2(0.088, 0.010),
            new THREE.Vector2(0.092, 0.000),
            new THREE.Vector2(0.072, -0.024),
            new THREE.Vector2(0.0, -0.028)
        ];
        const huygensBody = new THREE.Mesh(new THREE.LatheGeometry(hShieldPts, 24), kaptonAmber);
        huygensGroup.add(huygensBody);
        // Dark charred carbon-phenolic thermal shield rim collar & rear back-cover
        const hRim = new THREE.Mesh(new THREE.TorusGeometry(0.091, 0.0045, 8, 24), darkAlloy);
        hRim.rotation.x = Math.PI / 2;
        hRim.position.set(0, 0.004, 0);
        huygensGroup.add(hRim);
        const hNose = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.056, 0.016, 20), kaptonGold);
        hNose.position.set(0, 0.034, 0);
        huygensGroup.add(hNose);
        this.mesh.add(huygensGroup);
        // Huygens mounting tripod struts anchoring saucer cleanly to Cassini's bus
        for (const [sx, sy] of [[-0.045, 0.02], [0.045, 0.02], [0, -0.05]] as const) {
            this.addSpacecraftStrut(new THREE.Vector3(sx * 0.8, -0.045 + sy, -0.082), new THREE.Vector3(sx, -0.045 + sy, -0.115), 0.0032, dishTrim, 6);
        }

        // 4. Three Finned Black RTGs & Twin Flared Main Engine Bells (-Y)
        const rtgAngles = [-0.55, 0.15, 0.85];
        for (const rAng of rtgAngles) {
            const rtgGroup = new THREE.Group();
            rtgGroup.position.set(Math.cos(rAng) * 0.095, -0.135, Math.sin(rAng) * 0.095);
            rtgGroup.rotation.y = -rAng;
            rtgGroup.rotation.z = -1.18;
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.072, 12), rtgBlack);
            cyl.position.set(0, -0.036, 0);
            rtgGroup.add(cyl);
            for (let f = 0; f < 4; f++) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.064, 0.0025), darkAlloy);
                fin.position.set(0, -0.036, 0);
                fin.rotation.y = (f / 4) * Math.PI;
                rtgGroup.add(fin);
            }
            this.mesh.add(rtgGroup);
        }

        // Aft Engine Bay Skirt + Twin Flared Main Engine Nozzles
        const engineBase = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.064, 0.034, 16), kaptonGold);
        engineBase.position.set(0, -0.172, 0);
        this.mesh.add(engineBase);
        for (const ez of [-0.024, 0.024]) {
            const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.024, 0.038, 16, 1, true), darkAlloy);
            nozzle.position.set(0, -0.204, ez);
            this.mesh.add(nozzle);
            const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.022, 0.034, 14, 1, true), rtgBlack);
            inner.position.set(0, -0.203, ez);
            this.mesh.add(inner);
        }

        // 5. Iconic 11-Meter Gold Open-Truss Magnetometer Boom (+X) & 3 Slender RPWS Whip Antennas
        const magLen = 0.44;
        const magRootX = 0.088;
        const magY = -0.035;
        for (const [my, mz] of [[0.008, 0], [-0.006, 0.007], [-0.006, -0.007]] as const) {
            this.addSpacecraftStrut(new THREE.Vector3(magRootX, magY + my, mz), new THREE.Vector3(magRootX + magLen, magY + my * 0.65, mz * 0.65), 0.0018, boomGold, 4);
        }
        for (let b = 0; b <= 10; b++) {
            const bx = magRootX + (b / 10) * magLen;
            const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.0022, 3), boomGold);
            ring.rotation.z = Math.PI / 2;
            ring.position.set(bx, magY, 0);
            this.mesh.add(ring);
        }
        const magSensor = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.016), kaptonGold);
        magSensor.position.set(magRootX + magLen + 0.008, magY, 0);
        this.mesh.add(magSensor);

        // 3 Iconic Long Slender RPWS Radio & Plasma Wave Whip Antennas (120 deg apart!)
        const rpwsDirs = [
            new THREE.Vector3(-0.78, 0.56, 0.28).normalize(),
            new THREE.Vector3(-0.78, -0.58, 0.24).normalize(),
            new THREE.Vector3(-0.35, 0.12, -0.92).normalize()
        ];
        for (const dir of rpwsDirs) {
            const root = new THREE.Vector3(-0.068, 0.018, 0).addScaledVector(dir, 0.02);
            const tip = root.clone().addScaledVector(dir, 0.36);
            this.addSpacecraftStrut(root, tip, 0.0017, whipChrome, 6);
        }

        this.mesh.scale.set(1.5, 1.5, 1.5);
    }

    private createVoyagerModel(material: THREE.MeshStandardMaterial, goldMat: THREE.MeshStandardMaterial) {
        // Authentic Voyager 1 & Voyager 2 Interstellar Probe:
        // True CONCAVE 3.7 m white parabolic HGA dish facing -Z with 3 tripod feed struts & sub-reflector,
        // 10-sided decagonal electronics bus (+Z) with dark thermal louvers & gleaming Golden Record,
        // connected 3-unit finned black MHW-RTG boom, open-truss science scan platform with twin cameras
        // & IRIS spectrometer, 13 m triangular open-truss magnetometer boom, and twin PRA/PWS whip antennas.
        const dishWhite = this.makeSpacecraftMat(0xc2cad4, 'matte', 0.84, 0.04);
        const dishRearMatte = this.makeSpacecraftMat(0x3a4350, 'matte', 0.86, 0.05);
        const aftBlanket = this.makeSpacecraftMat(0x2a313b, 'matte', 0.86, 0.05);
        const dishBack = this.makeSpacecraftMat(0x262e39, 'dark', 0.58, 0.26);
        const busMetal = this.makeSpacecraftMat(0x4e5966, 'metal', 0.42, 0.50);
        const trussAlloy = this.makeSpacecraftMat(0x8e99a6, 'metal', 0.44, 0.50);
        const kaptonGold = this.makeSpacecraftMat(0xc48f24, 'foil', 0.36, 0.62);
        const recordGold = this.makeSpacecraftMat(0xdba92e, 'foil', 0.32, 0.64);
        const rtgBlack = this.makeSpacecraftMat(0x1a1e26, 'dark', 0.58, 0.28);
        const whipGold = this.makeSpacecraftMat(0xc49532, 'foil', 0.34, 0.62);
        material.userData.pbrBucket = 'metal';
        goldMat.userData.pbrBucket = 'foil';

        // 1. TRUE CONCAVE 3.7 m White Parabolic High-Gain Antenna Dish (facing -Z!)
        //    with dedicated matte dark charcoal rear honeycomb thermal backing & radial stiffening ribs (+Z)
        const dishR = 0.205;
        const dishPts: THREE.Vector2[] = [];
        const rearDishPts: THREE.Vector2[] = [];
        for (let i = 0; i <= 12; i++) {
            const t = i / 12;
            const r = t * dishR;
            // After rotation.x = -PI/2, Lathe +Y maps to -Z, so +y curves CONCAVE toward -Z!
            const y = 0.056 * t * t;
            dishPts.push(new THREE.Vector2(r, y));
            // Offset rear backing shell slightly behind (+Z) inside rim so back of dish is authentic matte dark graphite
            rearDishPts.push(new THREE.Vector2(t * (dishR - 0.002), y - 0.0055));
        }
        const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 36), dishWhite);
        dish.rotation.x = -Math.PI / 2;
        dish.position.set(0, 0, -0.025);
        this.mesh.add(dish);

        const dishRearShell = new THREE.Mesh(new THREE.LatheGeometry(rearDishPts, 36), dishRearMatte);
        dishRearShell.rotation.x = -Math.PI / 2;
        dishRearShell.position.set(0, 0, -0.025);
        this.mesh.add(dishRearShell);

        // 10 two-segment radial structural stiffening ribs hugging the convex rear parabola cleanly
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            const cA = Math.cos(ang);
            const sA = Math.sin(ang);
            const ribR = [0.088, 0.145, 0.198];
            for (let seg = 0; seg < ribR.length - 1; seg++) {
                const r0 = ribR[seg];
                const r1 = ribR[seg + 1];
                const t0 = r0 / dishR;
                const t1 = r1 / dishR;
                const z0 = -0.025 - (0.056 * t0 * t0 - 0.0095);
                const z1 = -0.025 - (0.056 * t1 * t1 - 0.0095);
                this.addSpacecraftStrut(
                    new THREE.Vector3(cA * r0, sA * r0, z0),
                    new THREE.Vector3(cA * r1, sA * r1, z1),
                    0.0024,
                    dishBack,
                    5
                );
            }
        }

        // Dark outer structural collar rim & rear dish support cone connecting cleanly to the decagonal bus
        const dishRim = new THREE.Mesh(new THREE.TorusGeometry(dishR, 0.0044, 8, 36), dishBack);
        dishRim.position.set(0, 0, -0.079);
        this.mesh.add(dishRim);
        const dishCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.105, 0.048, 20), dishBack);
        dishCollar.rotation.x = Math.PI / 2;
        dishCollar.position.set(0, 0, 0.004);
        this.mesh.add(dishCollar);

        // Central S/X-band feed horn & 3 crisp tripod struts supporting the sub-reflector at -Z
        const subRefPos = new THREE.Vector3(0, 0, -0.155);
        const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.036, 16), busMetal);
        feedHorn.rotation.x = Math.PI / 2;
        feedHorn.position.set(0, 0, -0.044);
        this.mesh.add(feedHorn);
        const subRef = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.032, 16), dishWhite);
        subRef.rotation.x = -Math.PI / 2;
        subRef.position.copy(subRefPos);
        this.mesh.add(subRef);
        const subTip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.010, 0.022, 12), trussAlloy);
        subTip.rotation.x = Math.PI / 2;
        subTip.position.set(0, 0, -0.178);
        this.mesh.add(subTip);

        for (let i = 0; i < 3; i++) {
            const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
            const anchor = new THREE.Vector3(Math.cos(ang) * 0.142, Math.sin(ang) * 0.142, -0.053);
            this.addSpacecraftStrut(anchor, new THREE.Vector3(Math.cos(ang) * 0.018, Math.sin(ang) * 0.018, -0.150), 0.0028, trussAlloy, 6);
        }

        // 2. Ten-Sided Decagonal Bus (+Z), Dark Thermal Louvers & Iconic Golden Record
        const busZ = 0.072;
        const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.092, 10), busMetal);
        bus.rotation.x = Math.PI / 2;
        bus.position.set(0, 0, busZ);
        this.mesh.add(bus);

        // 10 distinct bay panels alternating gold thermal blankets & dark louver slats
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            const bay = new THREE.Mesh(
                new THREE.BoxGeometry(0.046, 0.010, 0.078),
                i % 3 === 0 ? kaptonGold : rtgBlack
            );
            bay.position.set(Math.cos(ang) * 0.093, Math.sin(ang) * 0.093, busZ);
            bay.rotation.z = ang + Math.PI / 2;
            this.mesh.add(bay);
        }
        // Aft propulsion propellant sphere housing behind bus (+Z) wrapped in matte charcoal thermal blanket
        const aftTank = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), aftBlanket);
        aftTank.position.set(0, 0, busZ + 0.046);
        this.mesh.add(aftTank);
        const aftFlange = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0045, 8, 20), kaptonGold);
        aftFlange.position.set(0, 0, busZ + 0.048);
        this.mesh.add(aftFlange);
        const aftNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.026, 14), dishBack);
        aftNozzle.rotation.x = Math.PI / 2;
        aftNozzle.position.set(0, 0, busZ + 0.102);
        this.mesh.add(aftNozzle);

        // Iconic Voyager Golden Record mounted prominently on the +X face of the decagonal bus
        const recordCover = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.006, 24), recordGold);
        recordCover.rotation.z = Math.PI / 2;
        recordCover.position.set(0.100, 0, busZ);
        this.mesh.add(recordCover);
        const recordRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0014, 6, 20), dishBack);
        recordRing.rotation.y = Math.PI / 2;
        recordRing.position.set(0.1035, 0, busZ);
        this.mesh.add(recordRing);

        // 3. Connected 3-Unit Finned Black MHW-RTG Power Boom (-X, -Y, +Z)
        const rtgRoot = new THREE.Vector3(-0.068, -0.062, busZ + 0.01);
        const rtgDir = new THREE.Vector3(-0.56, -0.78, 0.28).normalize();
        const rtgEnd = rtgRoot.clone().addScaledVector(rtgDir, 0.255);
        this.addSpacecraftStrut(rtgRoot, rtgEnd, 0.006, trussAlloy, 8);
        // Diagonal brace anchoring RTG boom back to the bus
        this.addSpacecraftStrut(new THREE.Vector3(-0.088, 0.01, busZ), rtgRoot.clone().addScaledVector(rtgDir, 0.11), 0.0032, trussAlloy, 6);

        const rtgQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rtgDir);
        for (let i = 0; i < 3; i++) {
            const center = rtgRoot.clone().addScaledVector(rtgDir, 0.072 + i * 0.068);
            const rtgUnit = new THREE.Group();
            rtgUnit.position.copy(center);
            rtgUnit.quaternion.copy(rtgQuat);
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.058, 14), rtgBlack);
            rtgUnit.add(cyl);
            for (let f = 0; f < 4; f++) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.0028), dishBack);
                fin.rotation.y = (f / 4) * Math.PI;
                rtgUnit.add(fin);
            }
            this.mesh.add(rtgUnit);
        }

        // 4. Connected Open-Truss Science Scan Platform Boom (+X, +Y, +Z)
        const sciRoot = new THREE.Vector3(0.055, 0.075, busZ);
        const sciDir = new THREE.Vector3(0.42, 0.88, 0.22).normalize();
        const sciTip = sciRoot.clone().addScaledVector(sciDir, 0.265);
        const sciSide = new THREE.Vector3().crossVectors(sciDir, new THREE.Vector3(0, 0, 1)).normalize();
        const sciUp = new THREE.Vector3().crossVectors(sciSide, sciDir).normalize();

        // Triangular open-truss science boom
        for (const [a, b] of [[0.010, 0], [-0.008, 0.009], [-0.008, -0.009]] as const) {
            const off = sciSide.clone().multiplyScalar(a).addScaledVector(sciUp, b);
            this.addSpacecraftStrut(sciRoot.clone().add(off), sciTip.clone().add(off), 0.0022, trussAlloy, 5);
        }
        // Mid-boom Cosmic Ray / LECP / Plasma instrument pods
        for (const frac of [0.38, 0.66]) {
            const podPos = sciRoot.clone().addScaledVector(sciDir, 0.265 * frac);
            const pod = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.024), frac < 0.5 ? kaptonGold : busMetal);
            pod.position.copy(podPos).addScaledVector(sciSide, 0.016);
            this.mesh.add(pod);
        }
        // Detailed Voyager Scan Platform (ISS narrow/wide cameras, IRIS infrared drum, UVS)
        const scanBox = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.044, 0.046), kaptonGold);
        scanBox.position.copy(sciTip);
        this.mesh.add(scanBox);
        const issTele = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.054, 14), dishBack);
        issTele.rotation.z = Math.PI / 2;
        issTele.position.copy(sciTip).add(new THREE.Vector3(-0.036, 0.010, -0.012));
        this.mesh.add(issTele);
        const irisDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.032, 14), busMetal);
        irisDrum.rotation.x = Math.PI / 2;
        irisDrum.position.copy(sciTip).add(new THREE.Vector3(0.014, -0.012, -0.028));
        this.mesh.add(irisDrum);

        // 5. Iconic 13-Meter Open-Truss Magnetometer Boom (-X, +Y) & Twin PRA/PWS Whip Antennas
        const magRoot = new THREE.Vector3(-0.072, 0.058, busZ + 0.01);
        const magDir = new THREE.Vector3(-0.82, 0.55, 0.16).normalize();
        const magLen = 0.68;
        const magSide = new THREE.Vector3().crossVectors(magDir, new THREE.Vector3(0, 0, 1)).normalize();
        const magUp = new THREE.Vector3().crossVectors(magSide, magDir).normalize();
        for (const [a, b] of [[0.007, 0], [-0.005, 0.006], [-0.005, -0.006]] as const) {
            const off = magSide.clone().multiplyScalar(a).addScaledVector(magUp, b);
            this.addSpacecraftStrut(magRoot.clone().add(off), magRoot.clone().addScaledVector(magDir, magLen).add(off.clone().multiplyScalar(0.65)), 0.0014, trussAlloy, 4);
        }
        // Cross-batten rings & dual fluxgate magnetometer cubes along the boom
        for (let b = 1; b <= 12; b++) {
            const p = magRoot.clone().addScaledVector(magDir, (b / 12) * magLen);
            const batten = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.0018, 3), trussAlloy);
            batten.position.copy(p);
            batten.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), magDir);
            this.mesh.add(batten);
        }
        for (const frac of [0.58, 1.0]) {
            const mCube = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.012), kaptonGold);
            mCube.position.copy(magRoot).addScaledVector(magDir, magLen * frac);
            this.mesh.add(mCube);
        }

        // Two Iconic Long Slender 10 m PRA / PWS Whip Antennas extending in a clean V opposite the scan boom
        const whip1Dir = new THREE.Vector3(0.45, -0.82, 0.36).normalize();
        const whip2Dir = new THREE.Vector3(-0.18, -0.84, 0.51).normalize();
        const whipRoot = new THREE.Vector3(0.018, -0.072, busZ + 0.025);
        this.addSpacecraftStrut(whipRoot, whipRoot.clone().addScaledVector(whip1Dir, 0.44), 0.0016, whipGold, 6);
        this.addSpacecraftStrut(whipRoot, whipRoot.clone().addScaledVector(whip2Dir, 0.44), 0.0016, whipGold, 6);

        this.mesh.scale.set(2, 2, 2);
    }

    rebuildOrbit(realistic: boolean, sizeRatio: number = 1.0) {
        this.realisticDistances = realistic;
        this.currentSizeRatio = sizeRatio;
        this.voyagerWaypointsCache = null;

        // Preserve each spacecraft's bespoke relative model scale (ISS 0.5, Cassini/JWST 1.5, Voyager 2.0)
        const scaleFactor = realistic ? 0.0015 * sizeRatio : 1.0;
        this.currentScaleFactor = scaleFactor;
        this.mesh.scale.setScalar(scaleFactor * this.baseModelScale);

        if (this.orbitLine) {
            this.baseGroup.remove(this.orbitLine);
            this.orbitLine.geometry.dispose();
            (this.orbitLine.material as THREE.Material).dispose();
            this.orbitLine = null;
        }

        if (!this.data.escaping) {
            this.createOrbit();
        } else {
            this.updateEscapeTrajectory();
        }
    }

    createOrbit() {
        const segments = 64;
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array((segments + 1) * 3);

        const a = this.getVisualOrbitSemiMajorAxis();
        const e = this.realisticDistances && this.data.eccentricity ? this.data.eccentricity : 0;
        const b = a * Math.sqrt(1 - e * e);

        for (let i = 0; i <= segments; i++) {
            const E = (i / segments) * Math.PI * 2;
            positions[i * 3] = a * (Math.cos(E) - e);
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = -b * Math.sin(E);
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const material = new THREE.LineBasicMaterial({
            color: 0x5ea8d6,
            transparent: true,
            opacity: 0.58,
            depthWrite: false
        });

        this.orbitLine = new THREE.LineLoop(geometry, material);
        this.orbitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && !this.isOutsideMissionWindow;
        this.orbitLine.matrixAutoUpdate = false;
        this.orbitLine.updateMatrix?.();
        markLineBatchable(this.orbitLine);
        this.baseGroup.add(this.orbitLine);
    }

    private static readonly ESCAPE_LINE_SAMPLES = 128;
    private static readonly TRANSIT_LINE_SAMPLES = 64;
    private static readonly VOYAGER1_SATURN_MS = Date.UTC(1980, 10, 12, 23, 46, 0);
    private static readonly VOYAGER2_NEPTUNE_MS = Date.UTC(1989, 7, 25, 3, 56, 0);

    private createTransitLine(): void {
        const count = Spacecraft.TRANSIT_LINE_SAMPLES + 1;
        const positions = new Float32Array(count * 3);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setDrawRange(0, 0);
        const material = new THREE.LineBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.78,
            depthWrite: false
        });
        this.transitLine = new THREE.Line(geometry, material);
        this.transitLine.visible = false;
        this.transitLine.frustumCulled = false;
        this.transitLine.matrixAutoUpdate = false;
        this.transitLine.updateMatrix?.();
        markLineBatchable(this.transitLine);
        this.baseGroup.add(this.transitLine);
    }

    private getVoyagerGrandTourWaypoints() {
        if (this.voyagerWaypointsCache && this.voyagerWaypointsCache.realistic === this.realisticDistances) {
            return this.voyagerWaypointsCache.points;
        }
        if (!this.getBodyPositionAtDate || this.launchTimestamp === null) return null;

        const isVoyager1 = this.data.name.includes('Voyager 1');
        const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
        // Exact NASA JPL closest-approach UTC dates for Voyager 1 & Voyager 2 Grand Tour flybys
        const milestones = isVoyager1
            ? [
                { body: 'Earth', ms: this.launchTimestamp, clearSch: 2.8, clearReal: 0.025, side: 'launch' as const },
                { body: 'Jupiter', ms: Date.UTC(1979, 2, 5, 12, 5, 0), clearSch: 14.0, clearReal: 0.12, side: 'flyby' as const },
                { body: 'Saturn', ms: Spacecraft.VOYAGER1_SATURN_MS, clearSch: 25.0, clearReal: 0.18, side: 'flyby' as const }
            ]
            : [
                { body: 'Earth', ms: this.launchTimestamp, clearSch: 2.8, clearReal: 0.025, side: 'launch' as const },
                { body: 'Jupiter', ms: Date.UTC(1979, 6, 9, 22, 29, 0), clearSch: 14.0, clearReal: 0.12, side: 'flyby' as const },
                { body: 'Saturn', ms: Date.UTC(1981, 7, 25, 3, 24, 0), clearSch: 25.0, clearReal: 0.18, side: 'flyby' as const },
                { body: 'Uranus', ms: Date.UTC(1986, 0, 24, 17, 59, 0), clearSch: 8.5, clearReal: 0.08, side: 'flyby' as const },
                { body: 'Neptune', ms: Spacecraft.VOYAGER2_NEPTUNE_MS, clearSch: 8.5, clearReal: 0.08, side: 'flyby' as const }
            ];

        const points: Array<{ yr: number; r: number; r3: number; theta: number; el: number; y: number }> = [];
        for (let i = 0; i < milestones.length; i++) {
            const m = milestones[i];
            if (!this.getBodyPositionAtDate(m.body, m.ms, Spacecraft._vLaunchEarth)) {
                return null;
            }
            const px = Spacecraft._vLaunchEarth.x;
            const py = Spacecraft._vLaunchEarth.y;
            const pz = Spacecraft._vLaunchEarth.z;
            const rPlanar = Math.max(0.01, Math.hypot(px, pz));
            const outX = px / rPlanar;
            const outZ = pz / rPlanar;
            const progX = pz / rPlanar;
            const progZ = -px / rPlanar;
            const clear = this.realisticDistances ? m.clearReal : m.clearSch;

            let wx = px;
            let wz = pz;
            if (m.side === 'launch') {
                // Depart directly from Earth's sunlit prograde-leading limb (unobstructed by Earth)
                wx += (progX * 0.85 - outX * 0.52) * clear;
                wz += (progZ * 0.85 - outZ * 0.52) * clear;
            } else {
                // Outer-trailing gravity-assist slingshot flank around each giant planet
                wx += (outX * 0.70 - progX * 0.71) * clear;
                wz += (outZ * 0.70 - progZ * 0.71) * clear;
            }
            const r = Math.hypot(wx, wz);
            const r3 = Math.hypot(wx, py, wz);
            const el = Math.asin(Math.max(-1, Math.min(1, py / Math.max(1e-6, r3))));
            points.push({
                yr: (m.ms - this.launchTimestamp) / YEAR_MS,
                r,
                r3,
                theta: Math.atan2(wz, wx),
                el,
                y: py
            });
        }

        // Unwrap azimuth monotonically decreasing (prograde counter-clockwise around +Y)
        for (let i = 1; i < points.length; i++) {
            let th = points[i].theta;
            while (th > points[i - 1].theta) th -= Math.PI * 2;
            while (th < points[i - 1].theta - Math.PI * 2) th += Math.PI * 2;
            points[i].theta = th;
        }

        this.voyagerWaypointsCache = { realistic: this.realisticDistances, points };
        return points;
    }

    private computeVoyagerHelioPos(yearsSinceLaunch: number, out: THREE.Vector3): void {
        const isVoyager1 = this.data.name.includes('Voyager 1');
        const auPerYear = isVoyager1 ? 3.483 : 2.914;
        const azimuth = isVoyager1 ? 1.8059 : 1.2175;
        const elevation = THREE.MathUtils.degToRad(isVoyager1 ? 35.01 : -38.45);
        const cosEl = Math.cos(elevation);
        const sinEl = Math.sin(elevation);

        const waypoints = this.getVoyagerGrandTourWaypoints();
        if (waypoints && waypoints.length >= 2) {
            const last = waypoints[waypoints.length - 1];
            if (yearsSinceLaunch <= last.yr) {
                let seg = 0;
                for (let i = 0; i < waypoints.length - 1; i++) {
                    if (yearsSinceLaunch <= waypoints[i + 1].yr) {
                        seg = i;
                        break;
                    }
                }
                const a = waypoints[seg];
                const b = waypoints[seg + 1];
                const u = Math.max(0, Math.min(1, (yearsSinceLaunch - a.yr) / Math.max(1e-6, b.yr - a.yr)));
                const rEase = seg === 0 ? Math.pow(u, 1.15) : u;
                const thEase = seg === 0 ? Math.pow(u, 0.88) : u;
                const r = a.r + (b.r - a.r) * rEase;
                const th = a.theta + (b.theta - a.theta) * thEase;
                const y = a.y + (b.y - a.y) * u;
                out.set(r * Math.cos(th), y, r * Math.sin(th));
                return;
            }

            // Post-final-flyby spherical hyperbolic escape: strictly monotonic outward radius
            // with C1-matched exit slope (zero pinch/S-bend past Saturn/Neptune) smoothly bending
            // onto the exact JPL interstellar asymptote (+35.01 deg N for V1, -38.45 deg S for V2).
            const dy = yearsSinceLaunch - last.yr;
            let azTarget = azimuth;
            while (azTarget > last.theta) azTarget -= Math.PI * 2;
            while (azTarget < last.theta - Math.PI * 2) azTarget += Math.PI * 2;

            const prevPt = waypoints[waypoints.length - 2];
            const legDt = Math.max(0.1, last.yr - prevPt.yr);
            const inDrDt = Math.max(1, (last.r3 - prevPt.r3) / legDt);
            const inDthDt = Math.max(0.05, Math.abs(last.theta - prevPt.theta) / legDt);
            const azSpan = Math.abs(last.theta - azTarget);

            // Match post-flyby angular decay time constant directly to incoming angular speed for a smooth gravity-assist arc
            const tauTheta = Math.max(1.4, Math.min(4.5, azSpan / inDthDt));
            const tauEl = isVoyager1 ? 2.6 : 2.4;
            const decayTh = Math.exp(-dy / tauTheta);
            const decayEl = Math.exp(-dy / tauEl);

            let r3: number;
            if (this.realisticDistances) {
                const rAsym = (1.0 + yearsSinceLaunch * auPerYear) * 130;
                const rAsymAtLast = (1.0 + last.yr * auPerYear) * 130;
                r3 = rAsym + (last.r3 - rAsymAtLast) * Math.exp(-dy / 3.0);
            } else {
                // Smoothly decelerate from compressed schematic planetary crossing speed (inDrDt)
                // to steady schematic interstellar cruise speed (vInf) with zero slope discontinuity
                const vInf = isVoyager1 ? 11.5 : 10.2;
                const vExcess = Math.max(0, inDrDt - vInf);
                const tauR = isVoyager1 ? 2.8 : 2.5;
                r3 = last.r3 + vInf * dy + vExcess * tauR * (1 - Math.exp(-dy / tauR));
            }

            const th = azTarget + (last.theta - azTarget) * decayTh;
            const el = elevation + (last.el - elevation) * decayEl;
            const cEl = Math.cos(el);
            out.set(
                r3 * cEl * Math.cos(th),
                r3 * Math.sin(el),
                r3 * cEl * Math.sin(th)
            );
            return;
        }

        // Fallback when only getEarthPositionAtDate (or no planetary lookup) is provided in isolated unit tests
        const rAsym = (yr: number) => this.realisticDistances
            ? (1.0 + yr * auPerYear) * 130
            : 130 + yr * (isVoyager1 ? 16.5 : 14.2);

        const cruiseYears = this.realisticDistances
            ? (isVoyager1 ? 4.2 : 12.2)
            : (isVoyager1 ? 16.0 : 24.0);
        if (
            yearsSinceLaunch >= cruiseYears ||
            !this.getEarthPositionAtDate ||
            this.launchTimestamp === null ||
            !this.getEarthPositionAtDate(this.launchTimestamp, Spacecraft._vLaunchEarth)
        ) {
            const radialDist = rAsym(yearsSinceLaunch);
            out.set(
                radialDist * cosEl * Math.cos(azimuth),
                radialDist * sinEl,
                radialDist * cosEl * Math.sin(azimuth)
            );
            return;
        }

        const e0x = Spacecraft._vLaunchEarth.x;
        const e0z = Spacecraft._vLaunchEarth.z;
        const r0 = Math.max(0.01, Math.hypot(e0x, e0z));
        const toSunX = -e0x / r0;
        const toSunZ = -e0z / r0;
        const progX = e0z / r0;
        const progZ = -e0x / r0;
        const clear = this.realisticDistances ? 0.04 : 2.8;
        const startX = e0x + (progX * 0.85 + toSunX * 0.52) * clear;
        const startZ = e0z + (progZ * 0.85 + toSunZ * 0.52) * clear;
        const rStart = Math.hypot(startX, startZ);
        const theta0 = Math.atan2(startZ, startX);
        const rEnd = rAsym(cruiseYears);

        let dTheta = azimuth - theta0;
        while (dTheta > 0) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI * 2) dTheta += Math.PI * 2;
        if (Math.abs(dTheta) < 0.45) dTheta -= Math.PI * 2;

        const u = Math.max(0, Math.min(1, yearsSinceLaunch / cruiseYears));
        const s = u * u * (3 - 2 * u);
        const r = rStart + (rEnd - rStart) * u;
        const theta = theta0 + dTheta * s;
        const el = elevation * Math.pow(s, 1.45);
        const cEl = Math.cos(el);
        out.set(
            r * cEl * Math.cos(theta),
            r * Math.sin(el),
            r * cEl * Math.sin(theta)
        );
    }

    private createEscapeTrajectory(): void {
        const isVoyager1 = this.data.name.includes('Voyager 1');
        const isVoyager2 = this.data.name.includes('Voyager 2');
        if (!isVoyager1 && !isVoyager2) return;

        const count = Spacecraft.ESCAPE_LINE_SAMPLES + 1;
        const positions = new Float32Array(count * 3);
        const azimuth = isVoyager1 ? 1.8059 : 1.2175;
        const elevation = THREE.MathUtils.degToRad(isVoyager1 ? 35.01 : -38.45);
        const cosEl = Math.cos(elevation);
        const startDist = 130;
        const sx = startDist * cosEl * Math.cos(azimuth);
        const sy = startDist * Math.sin(elevation);
        const sz = startDist * cosEl * Math.sin(azimuth);
        for (let i = 0; i < count; i++) {
            positions[i * 3] = sx;
            positions[i * 3 + 1] = sy;
            positions[i * 3 + 2] = sz;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setDrawRange(0, 2);
        const material = new THREE.LineBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.56,
            depthWrite: false
        });
        this.escapeLine = new THREE.Line(geometry, material);
        this.escapeLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && !this.isOutsideMissionWindow;
        this.escapeLine.frustumCulled = false;
        this.escapeLine.matrixAutoUpdate = false;
        this.escapeLine.updateMatrix?.();
        markLineBatchable(this.escapeLine);
        this.baseGroup.add(this.escapeLine);
    }

    private updateEscapeTrajectory(yearsSinceLaunch?: number): void {
        if (!this.escapeLine) return;
        const posAttr = this.escapeLine.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!posAttr) return;
        const arr = posAttr.array as Float32Array;
        const samples = Spacecraft.ESCAPE_LINE_SAMPLES;

        if (yearsSinceLaunch === undefined) {
            const px = this.orbitGroup.position.x;
            const py = this.orbitGroup.position.y;
            const pz = this.orbitGroup.position.z;
            if (arr[3] !== px || arr[4] !== py || arr[5] !== pz) {
                arr[3] = px;
                arr[4] = py;
                arr[5] = pz;
                this.escapeLine.geometry.setDrawRange(0, 2);
                posAttr.needsUpdate = true;
            }
            return;
        }

        if (yearsSinceLaunch <= 1e-4) {
            this.escapeLine.geometry.setDrawRange(0, 0);
            posAttr.needsUpdate = true;
            return;
        }

        // Allocate dense vertices across the planetary Grand Tour era (Earth -> Jupiter -> Saturn [-> Uranus -> Neptune])
        // so inner curved flyby arcs remain razor-smooth even when viewing from 2026+
        const isVoyager1 = this.data.name.includes('Voyager 1');
        const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
        const finalFlybyYr = this.launchTimestamp !== null
            ? ((isVoyager1 ? Spacecraft.VOYAGER1_SATURN_MS : Spacecraft.VOYAGER2_NEPTUNE_MS) - this.launchTimestamp) / YEAR_MS
            : (isVoyager1 ? 3.19 : 12.01);

        const grandTourSplit = Math.min(samples - 16, Math.round(samples * 0.62));
        for (let i = 0; i <= samples; i++) {
            let ySample: number;
            if (yearsSinceLaunch <= finalFlybyYr) {
                ySample = (i / samples) * yearsSinceLaunch;
            } else if (i <= grandTourSplit) {
                ySample = (i / grandTourSplit) * finalFlybyYr;
            } else {
                const frac = (i - grandTourSplit) / (samples - grandTourSplit);
                // Denser sampling near the post-flyby hyperbolic deflection bend
                ySample = finalFlybyYr + (yearsSinceLaunch - finalFlybyYr) * Math.pow(frac, 1.45);
            }
            this.computeVoyagerHelioPos(ySample, Spacecraft._vTransitPoint);
            arr[i * 3] = Spacecraft._vTransitPoint.x;
            arr[i * 3 + 1] = Spacecraft._vTransitPoint.y;
            arr[i * 3 + 2] = Spacecraft._vTransitPoint.z;
        }
        this.escapeLine.geometry.setDrawRange(0, samples + 1);
        posAttr.needsUpdate = true;
    }

    private setTransitLinePointWorld(arr: Float32Array, index: number, worldPos: THREE.Vector3): void {
        // Convert world coordinate into this.baseGroup local frame (caller ensures baseGroup world matrix is current)
        Spacecraft._vTransitLocal.copy(worldPos);
        this.baseGroup.worldToLocal(Spacecraft._vTransitLocal);
        arr[index * 3] = Spacecraft._vTransitLocal.x;
        arr[index * 3 + 1] = Spacecraft._vTransitLocal.y;
        arr[index * 3 + 2] = Spacecraft._vTransitLocal.z;
    }

    setJourneyHighlight(active: boolean): void {
        this.journeyHighlight = active;
        if (this.orbitLine) {
            (this.orbitLine.material as THREE.LineBasicMaterial).opacity = active ? 0.85 : 0.58;
        }
        if (this.escapeLine) {
            (this.escapeLine.material as THREE.LineBasicMaterial).opacity = active ? 0.88 : 0.56;
        }
        if (this.transitLine) {
            (this.transitLine.material as THREE.LineBasicMaterial).opacity = active ? 0.90 : 0.72;
        }
    }

    setJourneyOrbitalOverride(angle: number | null, launchAscent: number | null = null): void {
        this.journeyAngleOverride = angle;
        this.journeyLaunchAscent = launchAscent;
    }

    computeAngleAtDate(dateMs: number): number {
        const baseAngle = this.data.baseLongitude || 0;
        if (this.data.period === 0 || this.launchTimestamp === null) return baseAngle;
        const speed = (1 / this.data.period) * 0.5;
        const yearsSinceLaunch = (dateMs - this.launchTimestamp) / (365.25 * 24 * 60 * 60 * 1000);
        const earthYearInSimSeconds = (2 * Math.PI) / 0.5;
        const effectiveSimTimePassed = yearsSinceLaunch * earthYearInSimSeconds;
        return (((baseAngle + speed * effectiveSimTimePassed) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    }

    setSpacecraftVisible(visible: boolean): void {
        this.spacecraftEnabled = visible;
        const isLaunched = this.baseGroup.visible !== false;
        const effective = visible && isLaunched;
        if (!effective) {
            this.mesh.visible = false;
            if (this.markerSprite) this.markerSprite.visible = false;
            if (this.beaconMesh) this.beaconMesh.visible = false;
            if (this.orbitLine) this.orbitLine.visible = false;
            if (this.escapeLine) this.escapeLine.visible = false;
            if (this.transitLine) this.transitLine.visible = false;
        } else {
            this.mesh.visible = true;
            if (this.markerSprite) this.markerSprite.visible = true;
            if (this.beaconMesh) this.beaconMesh.visible = this.beaconInLodRange;
            if (this.orbitLine) this.orbitLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow && (!this.isInTransit || (!this.isReturning && this.transitProgress > 0.88));
            if (this.escapeLine) this.escapeLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow;
            if (this.transitLine) this.transitLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow && this.isInTransit;
        }
    }

    setFocusedPreview(enabled: boolean): void {
        this.isFocusedPreview = enabled;
    }

    update(deltaTime: number, simTimePassed?: number, simDate?: Date, rawDelta?: number) {
        const wasVisible = this.baseGroup.visible;
        const simMs = simDate ? simDate.getTime() : NaN;
        const isBeforeLaunch = this.launchTimestamp !== null && !Number.isNaN(simMs) && simMs < this.launchTimestamp;
        const isAfterEnd = this.endTimestamp !== null && !Number.isNaN(simMs) && simMs > this.endTimestamp;
        this.isOutsideMissionWindow = isBeforeLaunch || isAfterEnd;

        if (this.endTimestamp !== null && !Number.isNaN(simMs)) {
            const currentlyActive = !isAfterEnd;
            if (this.isActive !== currentlyActive) {
                this.isActive = currentlyActive;
                this.syncMaterialActiveColors();
            }
        }

        if (this.isOutsideMissionWindow && !this.isFocusedPreview) {
            this.baseGroup.visible = false;
            this.mesh.visible = false;
            if (this.markerSprite) this.markerSprite.visible = false;
            if (this.orbitLine) this.orbitLine.visible = false;
            if (this.escapeLine) this.escapeLine.visible = false;
            if (this.transitLine) this.transitLine.visible = false;
            if (this.beaconMesh) this.beaconMesh.visible = false;
            this.isInTransit = false;
            this.isReturning = false;
            this.transitProgress = isAfterEnd ? 1 : 0;
            this.orbitGroup.position.set(0, 0, 0);
            return;
        } else {
            this.baseGroup.visible = true;
        }

        if (!wasVisible && this.baseGroup.visible && this.spacecraftEnabled) {
            this.mesh.visible = true;
            if (this.markerSprite) this.markerSprite.visible = true;
            if (this.orbitLine) {
                this.orbitLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow;
            }
            if (this.escapeLine) {
                this.escapeLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow;
            }
        }

        if (this.beaconMesh && this.beaconMaterial) {
            if (this.spacecraftEnabled && this.beaconInLodRange && this.baseGroup.visible) {
                const step = (rawDelta !== undefined && rawDelta > 0) ? rawDelta : deltaTime;
                if (this.isActive) {
                    if (step > 0) {
                        this.beaconTimer += step * 4;
                        this.beaconMaterial.opacity = (Math.sin(this.beaconTimer) > 0.3) ? 0.95 : 0.35;
                    } else {
                        this.beaconMaterial.opacity = 0.85;
                    }
                } else {
                    this.beaconMaterial.opacity = 0.68;
                }
                this.beaconMesh.visible = true;
            } else {
                this.beaconMesh.visible = false;
            }
        }

        if (this.data.escaping) {
            const speedMultiplier = 5;
            const speed = (this.data.speed || 1) * speedMultiplier;

            if (simTimePassed !== undefined && simDate && this.launchTimestamp !== null) {
                const yearsSinceLaunch = Math.max(0, (simDate.getTime() - this.launchTimestamp) / (365.25 * 24 * 60 * 60 * 1000));
                const isVoyager1 = this.data.name.includes('Voyager 1');
                const isVoyager2 = this.data.name.includes('Voyager 2');

                if (isVoyager1 || isVoyager2) {
                    const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
                    const grandTourYears = ((isVoyager1 ? Spacecraft.VOYAGER1_SATURN_MS : Spacecraft.VOYAGER2_NEPTUNE_MS) - this.launchTimestamp) / YEAR_MS;
                    this.isInTransit = yearsSinceLaunch < grandTourYears;
                    this.transitProgress = Math.min(1, yearsSinceLaunch / Math.max(0.1, grandTourYears));
                    this.computeVoyagerHelioPos(yearsSinceLaunch, this.orbitGroup.position);
                    // Orient Voyager's concave high-gain antenna dish (-Z) directly toward the inner Solar System / Earth (0,0,0),
                    // placing the decagonal bus (+Z) authentically behind the dish away from the Sun.
                    // (In Three.js, Object3D.lookAt aligns +Z toward the target, so looking outward at 2*pos points -Z at the origin.)
                    this.orbitGroup.updateMatrix?.();
                    this.orbitGroup.updateMatrixWorld?.(false);
                    const vp = this.orbitGroup.position;
                    this.mesh.lookAt(vp.x * 2, vp.y * 2, vp.z * 2);
                    this.updateEscapeTrajectory(yearsSinceLaunch);
                } else {
                    const earthYearInSimSeconds = 2 * Math.PI / 0.5;
                    const effectiveSimTimePassed = yearsSinceLaunch * earthYearInSimSeconds;
                    this.orbitGroup.position.x = this.data.distance + speed * effectiveSimTimePassed;
                    this.orbitGroup.position.z = (speed * 0.5) * effectiveSimTimePassed;
                    this.mesh.rotation.y = 0.1 * effectiveSimTimePassed;
                }
            } else if (simTimePassed !== undefined) {
                this.orbitGroup.position.x = this.data.distance + speed * simTimePassed;
                this.orbitGroup.position.z = (speed * 0.5) * simTimePassed;
                this.mesh.rotation.y = 0.1 * simTimePassed;
            } else {
                this.orbitGroup.position.x += speed * deltaTime;
                this.orbitGroup.position.z += (speed * 0.5) * deltaTime;
                this.mesh.rotation.y += 0.1 * deltaTime;
            }
        } else {
            const speedMultiplier = 0.5;
            const speed = (1 / this.data.period) * speedMultiplier;

            if (this.journeyAngleOverride !== null && !this.isOutsideMissionWindow) {
                this.angle = this.journeyAngleOverride;
            } else if (simTimePassed !== undefined && simDate && this.launchTimestamp !== null) {
                // Freeze retired or pre-launch focused previews at their mission boundary epoch so they do not actively orbit outside their historical lifespan
                const effectiveMs = isAfterEnd && this.endTimestamp !== null
                    ? this.endTimestamp
                    : (isBeforeLaunch ? this.launchTimestamp : simDate.getTime());
                const yearsSinceLaunch = (effectiveMs - this.launchTimestamp) / (365.25 * 24 * 60 * 60 * 1000);
                const earthYearInSimSeconds = 2 * Math.PI / 0.5;
                const effectiveSimTimePassed = yearsSinceLaunch * earthYearInSimSeconds;

                const baseAngle = this.data.baseLongitude || 0;
                this.angle = (((baseAngle + speed * effectiveSimTimePassed) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            } else if (simTimePassed !== undefined) {
                const baseAngle = this.data.baseLongitude || 0;
                this.angle = (((baseAngle + speed * simTimePassed) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            } else {
                this.angle = (((this.angle + speed * deltaTime) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            }

            let a = this.getVisualOrbitSemiMajorAxis();
            // Smooth low-Earth launch ascent ramp during initial phase of Earth-orbiter journeys (ISS, Hubble, Sputnik 1)
            if (
                this.journeyLaunchAscent !== null &&
                this.journeyLaunchAscent < 1 &&
                !this.isOutsideMissionWindow &&
                this.arrivalTimestamp === null
            ) {
                const tAsc = Math.max(0, Math.min(1, this.journeyLaunchAscent));
                const easeAsc = 1 - Math.pow(1 - tAsc, 2);
                const rLaunch = this.realisticDistances ? a * 0.96 : Math.min(a, 2.24);
                a = rLaunch + (a - rLaunch) * easeAsc;
            }
            // Subtle atmospheric orbital decay for Sputnik 1 during its final 4 days before reentry (1958-01-04)
            if (
                !this.isOutsideMissionWindow &&
                !this.realisticDistances &&
                this.data.name.includes('Sputnik') &&
                this.endTimestamp !== null &&
                !Number.isNaN(simMs)
            ) {
                const decayWindowMs = 4 * 86_400_000;
                const timeLeft = this.endTimestamp - simMs;
                if (timeLeft >= 0 && timeLeft < decayWindowMs) {
                    const decayT = 1 - timeLeft / decayWindowMs;
                    a = a - 0.14 * decayT * decayT;
                }
            }
            const e = this.realisticDistances && this.data.eccentricity ? this.data.eccentricity : 0;
            const b = a * Math.sqrt(1 - e * e);

            let x = 0;
            let z = 0;

            if (e > 0) {
                const M = this.angle;
                const E = solveKepler(M, e);
                x = a * (Math.cos(E) - e);
                z = -b * Math.sin(E);
            } else {
                x = Math.cos(this.angle) * a;
                z = -Math.sin(this.angle) * a;
            }

            // Authentic Earth-to-destination transfer trajectories between Launch Date and Arrival Date
            // (Apollo 11: Earth -> Moon TLI & Moon -> Earth TEI return; Cassini: Earth -> Saturn cruise; JWST: Earth -> L2)
            const hasTransitWindow =
                !this.isOutsideMissionWindow &&
                this.launchTimestamp !== null &&
                this.arrivalTimestamp !== null &&
                !Number.isNaN(simMs) &&
                simMs >= this.launchTimestamp &&
                simMs < this.arrivalTimestamp;

            const hasReturnWindow =
                !this.isOutsideMissionWindow &&
                this.returnStartTimestamp !== null &&
                this.endTimestamp !== null &&
                !Number.isNaN(simMs) &&
                simMs >= this.returnStartTimestamp &&
                simMs <= this.endTimestamp;

            this.isReturning = false;

            if (
                hasReturnWindow &&
                this.returnStartTimestamp !== null &&
                this.endTimestamp !== null &&
                this.data.name.includes('Apollo 11') &&
                this.getEarthWorldPosition &&
                this.getTargetBodyWorldPosition &&
                this.getEarthWorldPosition(Spacecraft._vLiveEarth) &&
                this.getTargetBodyWorldPosition(Spacecraft._vTargetWorld)
            ) {
                // Trans-Earth Injection (TEI): curved figure-8 return leg from Moon orbit back to Earth splashdown (1969-07-24)
                const u = Math.max(0, Math.min(1, (simMs - this.returnStartTimestamp) / Math.max(1, this.endTimestamp - this.returnStartTimestamp)));
                this.isInTransit = true;
                this.isReturning = true;
                this.transitProgress = u;

                const earthPos = Spacecraft._vLiveEarth;
                const moonPos = Spacecraft._vTargetWorld;
                this.baseGroup.updateWorldMatrix?.(true, false);
                const departWorld = Spacecraft._vTransitEntry.set(x, 0, z);
                this.baseGroup.localToWorld(departWorld);

                const toEarth = Spacecraft._vTransitDir.subVectors(earthPos, moonPos);
                const distEM = Math.max(0.01, toEarth.length());
                toEarth.divideScalar(distEM);
                const earthClear = this.realisticDistances ? 0.014 : 2.30;
                const pSplash = Spacecraft._vLaunchEarth.copy(earthPos).addScaledVector(toEarth, -Math.min(earthClear, distEM * 0.35));

                // Opposite-flank cislunar control point forms the classic Apollo figure-8 free-return curve
                const perpX = toEarth.z;
                const perpZ = -toEarth.x;
                const pCtrl = Spacecraft._vTransitCtrl
                    .addVectors(departWorld, pSplash)
                    .multiplyScalar(0.5);
                pCtrl.x += perpX * distEM * 0.32;
                pCtrl.y -= distEM * 0.05;
                pCtrl.z += perpZ * distEM * 0.32;

                const evalReturn = (t: number, out: THREE.Vector3) => {
                    const inv = 1 - t;
                    out.set(
                        inv * inv * departWorld.x + 2 * inv * t * pCtrl.x + t * t * pSplash.x,
                        inv * inv * departWorld.y + 2 * inv * t * pCtrl.y + t * t * pSplash.y,
                        inv * inv * departWorld.z + 2 * inv * t * pCtrl.z + t * t * pSplash.z
                    );
                };

                const smoothU = u * u * (3 - 2 * u);
                evalReturn(smoothU, Spacecraft._vTransitPoint);
                Spacecraft._vTransitLocal.copy(Spacecraft._vTransitPoint);
                this.baseGroup.worldToLocal(Spacecraft._vTransitLocal);
                this.orbitGroup.position.copy(Spacecraft._vTransitLocal);

                const tAhead = Math.min(1, smoothU + 0.02);
                evalReturn(tAhead, Spacecraft._vTransitPoint);
                const curX = this.orbitGroup.position.x;
                const curZ = this.orbitGroup.position.z;
                Spacecraft._vTransitLocal.copy(Spacecraft._vTransitPoint);
                this.baseGroup.worldToLocal(Spacecraft._vTransitLocal);
                const dx = Spacecraft._vTransitLocal.x - curX;
                const dz = Spacecraft._vTransitLocal.z - curZ;
                if (dx * dx + dz * dz > 1e-8) {
                    this.mesh.rotation.y = Math.atan2(-dz, dx);
                }

                if (this.transitLine) {
                    const posAttr = this.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
                    const arr = posAttr.array as Float32Array;
                    const samples = Spacecraft.TRANSIT_LINE_SAMPLES;
                    for (let i = 0; i <= samples; i++) {
                        evalReturn((i / samples) * smoothU, Spacecraft._vTransitPoint);
                        this.setTransitLinePointWorld(arr, i, Spacecraft._vTransitPoint);
                    }
                    this.transitLine.geometry.setDrawRange(0, smoothU > 0.002 ? samples + 1 : 0);
                    posAttr.needsUpdate = true;
                    this.transitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible;
                }
                if (this.orbitLine) {
                    this.orbitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && u < 0.14;
                }
                return;
            }

            if (hasTransitWindow && this.launchTimestamp !== null && this.arrivalTimestamp !== null) {
                const u = Math.max(0, Math.min(1, (simMs - this.launchTimestamp) / (this.arrivalTimestamp - this.launchTimestamp)));
                this.isInTransit = true;
                this.transitProgress = u;

                if (this.data.name.includes('James Webb')) {
                    // 30-day ballistic outward transfer from low Earth orbit out to Sun-Earth L2
                    const rStart = this.realisticDistances ? 0.014 : 2.38;
                    const easeOut = 1 - Math.pow(1 - u, 2.15);
                    const rCur = rStart + (a - rStart) * easeOut;
                    const dirX = Math.cos(this.angle);
                    const dirZ = -Math.sin(this.angle);
                    const haloY = Math.sin(u * Math.PI) * (this.realisticDistances ? 0.004 : 0.22);
                    this.orbitGroup.position.set(dirX * rCur, haloY, dirZ * rCur);
                    this.mesh.rotation.y = this.angle;

                    if (this.transitLine) {
                        const posAttr = this.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
                        const arr = posAttr.array as Float32Array;
                        const samples = Spacecraft.TRANSIT_LINE_SAMPLES;
                        for (let i = 0; i <= samples; i++) {
                            const s = (i / samples) * u;
                            const rs = rStart + (a - rStart) * (1 - Math.pow(1 - s, 2.15));
                            const ys = Math.sin(s * Math.PI) * (this.realisticDistances ? 0.004 : 0.22);
                            arr[i * 3] = dirX * rs;
                            arr[i * 3 + 1] = ys;
                            arr[i * 3 + 2] = dirZ * rs;
                        }
                        this.transitLine.geometry.setDrawRange(0, u > 0.002 ? samples + 1 : 0);
                        posAttr.needsUpdate = true;
                        this.transitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible;
                    }
                    if (this.orbitLine) {
                        this.orbitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && u > 0.85;
                    }
                    return;
                }

                if (
                    this.data.name.includes('Apollo 11') &&
                    this.getEarthWorldPosition &&
                    this.getTargetBodyWorldPosition &&
                    this.getEarthWorldPosition(Spacecraft._vLiveEarth) &&
                    this.getTargetBodyWorldPosition(Spacecraft._vTargetWorld)
                ) {
                    // 75.8-hour Translunar Injection (TLI) curved arc from Earth parking orbit to Moon orbit
                    const earthPos = Spacecraft._vLiveEarth;
                    const moonPos = Spacecraft._vTargetWorld;
                    this.baseGroup.updateWorldMatrix?.(true, false);
                    const entryWorld = Spacecraft._vTransitEntry.set(x, 0, z);
                    this.baseGroup.localToWorld(entryWorld);

                    const toMoon = Spacecraft._vTransitDir.subVectors(moonPos, earthPos);
                    const distEM = Math.max(0.01, toMoon.length());
                    toMoon.divideScalar(distEM);
                    const earthClear = this.realisticDistances ? 0.014 : 2.38;
                    const p0 = Spacecraft._vLaunchEarth.copy(earthPos).addScaledVector(toMoon, Math.min(earthClear, distEM * 0.35));
                    // Prograde curved cislunar control point
                    const perpX = toMoon.z;
                    const perpZ = -toMoon.x;
                    const pCtrl = Spacecraft._vTransitCtrl
                        .addVectors(p0, entryWorld)
                        .multiplyScalar(0.5);
                    pCtrl.x += perpX * distEM * 0.34;
                    pCtrl.y += distEM * 0.06;
                    pCtrl.z += perpZ * distEM * 0.34;

                    const evalBezier = (t: number, out: THREE.Vector3) => {
                        const inv = 1 - t;
                        out.set(
                            inv * inv * p0.x + 2 * inv * t * pCtrl.x + t * t * entryWorld.x,
                            inv * inv * p0.y + 2 * inv * t * pCtrl.y + t * t * entryWorld.y,
                            inv * inv * p0.z + 2 * inv * t * pCtrl.z + t * t * entryWorld.z
                        );
                    };

                    const smoothU = u * u * (3 - 2 * u);
                    evalBezier(smoothU, Spacecraft._vTransitPoint);
                    Spacecraft._vTransitLocal.copy(Spacecraft._vTransitPoint);
                    this.baseGroup.worldToLocal(Spacecraft._vTransitLocal);
                    this.orbitGroup.position.copy(Spacecraft._vTransitLocal);

                    // Orient Apollo 11 along its translunar flight tangent
                    const tAhead = Math.min(1, smoothU + 0.02);
                    evalBezier(tAhead, Spacecraft._vTransitPoint);
                    const curX = this.orbitGroup.position.x;
                    const curZ = this.orbitGroup.position.z;
                    Spacecraft._vTransitLocal.copy(Spacecraft._vTransitPoint);
                    this.baseGroup.worldToLocal(Spacecraft._vTransitLocal);
                    const dx = Spacecraft._vTransitLocal.x - curX;
                    const dz = Spacecraft._vTransitLocal.z - curZ;
                    if (dx * dx + dz * dz > 1e-8) {
                        this.mesh.rotation.y = Math.atan2(-dz, dx);
                    }

                    if (this.transitLine) {
                        const posAttr = this.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
                        const arr = posAttr.array as Float32Array;
                        const samples = Spacecraft.TRANSIT_LINE_SAMPLES;
                        for (let i = 0; i <= samples; i++) {
                            evalBezier((i / samples) * smoothU, Spacecraft._vTransitPoint);
                            this.setTransitLinePointWorld(arr, i, Spacecraft._vTransitPoint);
                        }
                        this.transitLine.geometry.setDrawRange(0, smoothU > 0.002 ? samples + 1 : 0);
                        posAttr.needsUpdate = true;
                        this.transitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible;
                    }
                    if (this.orbitLine) {
                        this.orbitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && u > 0.88;
                    }
                    return;
                }

                if (
                    this.data.name.includes('Cassini') &&
                    this.getEarthPositionAtDate &&
                    this.getEarthPositionAtDate(this.launchTimestamp, Spacecraft._vLaunchEarth) &&
                    (
                        (this.getTargetPositionAtDate && this.getTargetPositionAtDate(this.arrivalTimestamp, Spacecraft._vTargetWorld)) ||
                        (this.getTargetBodyWorldPosition && this.getTargetBodyWorldPosition(Spacecraft._vTargetWorld))
                    )
                ) {
                    // 6.7-year fixed heliocentric Lambert-style intercept spiral from Earth (1997-10-15) to Saturn (2004-07-01)
                    this.baseGroup.updateWorldMatrix?.(true, false);
                    let entryWorld = Spacecraft._vTransitEntry;
                    if (this.getTargetPositionAtDate) {
                        // Compute Cassini's exact Saturn-orbit insertion point at arrivalTimestamp
                        const arrivalYears = (this.arrivalTimestamp - this.launchTimestamp) / (365.25 * 24 * 60 * 60 * 1000);
                        const earthYearInSimSeconds = 2 * Math.PI / 0.5;
                        const arrivalAngle = ((((this.data.baseLongitude || 0) + speed * arrivalYears * earthYearInSimSeconds) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
                        const ax = Math.cos(arrivalAngle) * a;
                        const az = -Math.sin(arrivalAngle) * a;
                        entryWorld.copy(Spacecraft._vTargetWorld).add(Spacecraft._vTransitLocal.set(ax, 0, az));
                    } else {
                        entryWorld.set(x, 0, z);
                        this.baseGroup.localToWorld(entryWorld);
                    }

                    const p0 = Spacecraft._vLaunchEarth;
                    const e0r = Math.max(0.01, Math.hypot(p0.x, p0.z));
                    // Depart from Earth's sunlit prograde-leading flank so Cassini is clearly visible beside Earth on launch day
                    const toSunX = -p0.x / e0r;
                    const toSunZ = -p0.z / e0r;
                    const progX = p0.z / e0r;
                    const progZ = -p0.x / e0r;
                    const clear = this.realisticDistances ? 0.04 : 3.2;
                    const startX = p0.x + (progX * 0.88 + toSunX * 0.47) * clear;
                    const startZ = p0.z + (progZ * 0.88 + toSunZ * 0.47) * clear;
                    const r0 = Math.hypot(startX, startZ);
                    const theta0 = Math.atan2(startZ, startX);
                    const r1 = Math.hypot(entryWorld.x, entryWorld.z);
                    const theta1 = Math.atan2(entryWorld.z, entryWorld.x);

                    // Prograde counter-clockwise interplanetary sweep around the Sun (decreasing atan2)
                    let dTheta = theta1 - theta0;
                    while (dTheta > 0) dTheta -= Math.PI * 2;
                    while (dTheta < -Math.PI * 2) dTheta += Math.PI * 2;
                    if (Math.abs(dTheta) < Math.PI * 0.55) dTheta -= Math.PI * 2;

                    const evalSpiral = (t: number, out: THREE.Vector3) => {
                        const s = t * t * (3 - 2 * t);
                        const r = r0 + (r1 - r0) * s;
                        const th = theta0 + dTheta * t;
                        const y = p0.y + (entryWorld.y - p0.y) * s;
                        out.set(r * Math.cos(th), y, r * Math.sin(th));
                    };

                    evalSpiral(u, Spacecraft._vTransitPoint);
                    Spacecraft._vTransitLocal.copy(Spacecraft._vTransitPoint);
                    this.baseGroup.worldToLocal(Spacecraft._vTransitLocal);
                    this.orbitGroup.position.copy(Spacecraft._vTransitLocal);
                    this.mesh.rotation.y = this.angle;

                    if (this.transitLine) {
                        const posAttr = this.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
                        const arr = posAttr.array as Float32Array;
                        const samples = Spacecraft.TRANSIT_LINE_SAMPLES;
                        for (let i = 0; i <= samples; i++) {
                            evalSpiral((i / samples) * u, Spacecraft._vTransitPoint);
                            this.setTransitLinePointWorld(arr, i, Spacecraft._vTransitPoint);
                        }
                        this.transitLine.geometry.setDrawRange(0, u > 0.002 ? samples + 1 : 0);
                        posAttr.needsUpdate = true;
                        this.transitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible;
                    }
                    if (this.orbitLine) {
                        this.orbitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && u > 0.90;
                    }
                    return;
                }
            }

            this.isInTransit = false;
            this.isReturning = false;
            this.transitProgress = 1;
            this.orbitGroup.position.set(x, 0, z);
            this.mesh.rotation.y = this.angle;
            if (this.transitLine) {
                this.transitLine.visible = false;
            }
            if (this.orbitLine) {
                this.orbitLine.visible = this.spacecraftEnabled && this.orbitEnabled && this.baseGroup.visible && !this.isOutsideMissionWindow;
            }
        }
    }

    updateLOD(cameraWorldPos: THREE.Vector3, isFocused: boolean = false) {
        if (!this.spacecraftEnabled || !this.baseGroup.visible) {
            this.mesh.visible = false;
            if (this.markerSprite) this.markerSprite.visible = false;
            if (this.orbitLine) this.orbitLine.visible = false;
            if (this.escapeLine) this.escapeLine.visible = false;
            if (this.transitLine) this.transitLine.visible = false;
            this.beaconInLodRange = false;
            if (this.beaconMesh) this.beaconMesh.visible = false;
            return;
        }
        this.orbitGroup.getWorldPosition(Spacecraft._tempWorldPos);
        const distSq = cameraWorldPos.distanceToSquared(Spacecraft._tempWorldPos);
        const showMesh = isFocused || distSq <= 650 * 650;
        if (showMesh && !this.modelBuilt) {
            this.ensureModelBuilt();
        }
        this.mesh.visible = showMesh;
        if (this.orbitLine) {
            this.orbitLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow && (!this.isInTransit || (!this.isReturning && this.transitProgress > 0.88));
        }
        if (this.escapeLine) {
            this.escapeLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow;
        }
        if (this.transitLine) {
            this.transitLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow && this.isInTransit;
        }
        const closeFadeDist = this.getVisualRadius() * 12;
        if (this.markerSprite) {
            this.markerSprite.visible = distSq > closeFadeDist * closeFadeDist;
        }
        this.beaconInLodRange = showMesh && (isFocused || distSq <= 160 * 160);
        if (this.beaconMesh) {
            this.beaconMesh.visible = this.beaconInLodRange;
        }
    }

    toggleOrbit(visible: boolean) {
        this.orbitEnabled = visible;
        const canShow = visible && this.spacecraftEnabled && this.baseGroup.visible && !this.isOutsideMissionWindow;
        if (this.orbitLine) {
            this.orbitLine.visible = canShow && (!this.isInTransit || (!this.isReturning && this.transitProgress > 0.88));
        }
        if (this.escapeLine) {
            this.escapeLine.visible = canShow;
        }
        if (this.transitLine) {
            this.transitLine.visible = canShow && this.isInTransit;
        }
    }

    dispose() {
        this.mesh.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                if (mesh.geometry && !mesh.geometry.userData?.shared) {
                    mesh.geometry.dispose();
                }
                if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(m => m.dispose());
                } else {
                    mesh.material?.dispose();
                }
            }
        });

        if (this.markerSprite) {
            if (this.markerSprite.material?.map && !this.markerSprite.material.map.userData?.shared) {
                this.markerSprite.material.map.dispose();
            }
            this.markerSprite.material?.dispose();
            if (this.markerSprite.parent) {
                this.markerSprite.parent.remove(this.markerSprite);
            }
            this.markerSprite = null;
        }

        if (this.orbitLine) {
            this.orbitLine.geometry?.dispose();
            if (Array.isArray(this.orbitLine.material)) {
                this.orbitLine.material.forEach(m => m.dispose());
            } else {
                (this.orbitLine.material as any)?.dispose?.();
            }
        }

        if (this.escapeLine) {
            this.escapeLine.geometry?.dispose();
            if (Array.isArray(this.escapeLine.material)) {
                this.escapeLine.material.forEach(m => m.dispose());
            } else {
                (this.escapeLine.material as any)?.dispose?.();
            }
            this.escapeLine = null;
        }

        if (this.transitLine) {
            this.transitLine.geometry?.dispose();
            if (Array.isArray(this.transitLine.material)) {
                this.transitLine.material.forEach(m => m.dispose());
            } else {
                (this.transitLine.material as any)?.dispose?.();
            }
            this.transitLine = null;
        }

        this.materials.forEach(m => m.dispose());
        this.materials = [];

        if (this.orbitGroup.parent) {
            this.orbitGroup.parent.remove(this.orbitGroup);
        }
        if (this.baseGroup.parent) {
            this.baseGroup.parent.remove(this.baseGroup);
        }
    }
}
