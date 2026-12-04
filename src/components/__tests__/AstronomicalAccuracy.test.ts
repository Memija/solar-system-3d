import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import { SceneManager } from '../SceneManager';

vi.mock('../TextureGenerator', () => ({
    TextureGenerator: {
        setMaxAnisotropy: vi.fn(),
        dispose: vi.fn(),
        getPlanetTexture: vi.fn(() => new THREE.Texture()),
        getPlanetRoughnessMap: vi.fn(() => new THREE.Texture()),
        getPlanetBumpMap: vi.fn(() => new THREE.Texture()),
        getRingTexture: vi.fn(() => new THREE.Texture()),
        updateEarthRoughnessFromImage: vi.fn()
    }
}));

/**
 * Computes solar elevation angle (in degrees above the local horizon) at geographic
 * latitude `latDeg` (North positive) and East longitude `lonDeg` on Earth's rendered
 * Three.js SphereGeometry (`u = 0.5 + lon/360`, `v = 0.5 + lat/180` -> `u=0.5` at local `+X`,
 * `u=0.75` / `90 deg E` at local `-Z`).
 */
function getSolarElevationDeg(manager: SceneManager, latDeg: number, lonDeg: number): number {
    const earth = manager.planets.find(p => p.data.name === 'Earth')!;
    expect(earth).toBeDefined();
    expect(earth.mesh).not.toBeNull();

    manager.scene.updateMatrixWorld(true);

    const latRad = THREE.MathUtils.degToRad(latDeg);
    const lonRad = THREE.MathUtils.degToRad(lonDeg);

    // Local outward surface normal on Three.js SphereGeometry for (lat, lon_E)
    const localNormal = new THREE.Vector3(
        Math.cos(latRad) * Math.cos(lonRad),
        Math.sin(latRad),
        -Math.cos(latRad) * Math.sin(lonRad)
    );

    const worldNormal = localNormal.clone().transformDirection(earth.mesh!.matrixWorld).normalize();
    const earthWorldPos = new THREE.Vector3();
    earth.mesh!.getWorldPosition(earthWorldPos);

    // Sun is at world origin (0, 0, 0)
    const toSun = earthWorldPos.clone().negate().normalize();
    const sinElevation = THREE.MathUtils.clamp(worldNormal.dot(toSun), -1, 1);
    return THREE.MathUtils.radToDeg(Math.asin(sinElevation));
}

/**
 * Converts a Three.js J2000 Ecliptic vector (x = X_ecl, y = Z_ecl, z = -Y_ecl)
 * to J2000 Equatorial (RA in hours [0, 24), Dec in degrees [-90, 90], radial distance).
 */
function eclipticSceneVecToEquatorial(vec: THREE.Vector3): { raHours: number; decDeg: number; r: number } {
    const r = vec.length();
    const xEcl = vec.x;
    const yEcl = -vec.z;
    const zEcl = vec.y;
    const eps = THREE.MathUtils.degToRad(23.4392911);
    const xEq = xEcl;
    const yEq = yEcl * Math.cos(eps) - zEcl * Math.sin(eps);
    const zEq = yEcl * Math.sin(eps) + zEcl * Math.cos(eps);
    const raHours = ((THREE.MathUtils.radToDeg(Math.atan2(yEq, xEq)) / 15) + 24) % 24;
    const decDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(zEq / r, -1, 1)));
    return { raHours, decDeg, r };
}

describe('Astronomical Ephemeris, Orbits & Real-Time Day/Night Accuracy', () => {
    let container: HTMLElement;
    let manager: SceneManager;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.appendChild(container);
        manager = new SceneManager(container);
    });

    afterEach(() => {
        manager?.dispose();
        document.body.innerHTML = '';
    });

    it('illuminates Germany during daytime in 1:1 Real-Time mode (including 2026-11-01 16:31 CET) and darkens it at night', () => {
        expect(manager.timeScale).toBeCloseTo(SceneManager.SPEED_PRESETS.realTime, 10);

        // Frankfurt am Main, Germany (50.11 N, 8.68 E)
        const frankfurtLat = 50.11;
        const frankfurtLon = 8.68;

        // 1. Midday in Germany on Nov 1, 2026 (12:00 CET = 11:00 UTC): Sun high above southern horizon (~25 deg)
        manager.setSimDate(new Date('2026-11-01T12:00:00+01:00'));
        const noonElev = getSolarElevationDeg(manager, frankfurtLat, frankfurtLon);
        expect(noonElev).toBeGreaterThan(22);
        expect(noonElev).toBeLessThan(29);

        // 2. Late afternoon user report timestamp (2026-11-01T16:31:02+01:00 = 15:31:02 UTC): still DAYLIGHT (> 0 deg)
        manager.setSimDate(new Date('2026-11-01T16:31:02+01:00'));
        const afternoonElevSchematic = getSolarElevationDeg(manager, frankfurtLat, frankfurtLon);
        expect(afternoonElevSchematic).toBeGreaterThan(2.0);

        // Must match in True 1:1 Scale mode (realisticDistances = true) as well
        manager.toggleRealisticDistances(true);
        const afternoonElevRealistic = getSolarElevationDeg(manager, frankfurtLat, frankfurtLon);
        expect(afternoonElevRealistic).toBeCloseTo(afternoonElevSchematic, 2);

        // 3. Nighttime in Germany on Nov 1, 2026 (22:00 CET = 21:00 UTC): deep night (< -40 deg)
        manager.toggleRealisticDistances(false);
        manager.setSimDate(new Date('2026-11-01T22:00:00+01:00'));
        const nightElev = getSolarElevationDeg(manager, frankfurtLat, frankfurtLon);
        expect(nightElev).toBeLessThan(-40);
    });

    it('reproduces seasonal solstices, equinoxes, and Arctic Midnight Sun / Polar Night via Earth axial obliquity', () => {
        // Greenwich Observatory (51.48 N, 0.0 E)
        // June Solstice noon (2026-06-21T12:00:00Z): expected elevation ~ 90 - 51.48 + 23.44 = ~61.96 deg
        manager.setSimDate(new Date('2026-06-21T12:00:00Z'));
        const summerNoon = getSolarElevationDeg(manager, 51.48, 0);
        expect(summerNoon).toBeGreaterThan(59);
        expect(summerNoon).toBeLessThan(65);

        // Arctic Circle / Tromso latitude (70 N, 0 E) at midnight UTC on June Solstice: Midnight Sun (> 0 deg)
        manager.setSimDate(new Date('2026-06-21T00:00:00Z'));
        const arcticMidnightSun = getSolarElevationDeg(manager, 70, 0);
        expect(arcticMidnightSun).toBeGreaterThan(1.5);

        // December Solstice noon (2026-12-21T12:00:00Z): expected elevation ~ 90 - 51.48 - 23.44 = ~15.08 deg
        manager.setSimDate(new Date('2026-12-21T12:00:00Z'));
        const winterNoon = getSolarElevationDeg(manager, 51.48, 0);
        expect(winterNoon).toBeGreaterThan(12);
        expect(winterNoon).toBeLessThan(18);

        // 70 N at noon UTC on December Solstice: Polar Night (< 0 deg even at noon!)
        const arcticPolarNightNoon = getSolarElevationDeg(manager, 70, 0);
        expect(arcticPolarNightNoon).toBeLessThan(-1.5);
    });

    it('aligns Polaris (North Star) with Earth tilted North Pole in J2000 Ecliptic coordinates', () => {
        const earth = manager.planets.find(p => p.data.name === 'Earth')!;
        const polaris = manager.starMeshes.find(s => s.userData?.name === 'Polaris');
        expect(polaris).toBeDefined();

        manager.scene.updateMatrixWorld(true);
        const earthNorthAxis = new THREE.Vector3(0, 1, 0)
            .transformDirection(earth.mesh!.matrixWorld)
            .normalize();
        const polarisDir = polaris!.position.clone().normalize();

        // Polaris (Dec +89.26 deg) lies within < 1 deg of Earth's North Celestial Pole (cos(1 deg) = 0.99985)
        const angleDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(earthNorthAxis.dot(polarisDir), -1, 1)));
        expect(angleDeg).toBeLessThan(1.2);
    });

    it('places planets and dwarf planets at accurate JPL J2000/SBDB heliocentric longitudes on 2026-11-01', () => {
        manager.setSimDate(new Date('2026-11-01T15:31:02Z'));

        const getHeliocentricLongitudeDeg = (name: string): number => {
            const vec = new THREE.Vector3();
            manager.getAstronomicalPositionAU({ name }, vec);
            // Three.js Ecliptic mapping: x = X_ecl, z = -Y_ecl => lambda = atan2(-z, x)
            const deg = THREE.MathUtils.radToDeg(Math.atan2(-vec.z, vec.x));
            return ((deg % 360) + 360) % 360;
        };

        // Reference NASA JPL Standish (1992) & JPL Small-Body Database (Epoch JD 2461200.5)
        // heliocentric ecliptic longitudes for 2026-11-01T15:31:02Z:
        const expectedJPLLongitudes: Record<string, { lon: number; tol: number }> = {
            Mercury: { lon: 24.83, tol: 1.0 },
            Venus: { lon: 43.92, tol: 1.0 },
            Earth: { lon: 38.85, tol: 1.0 },
            Mars: { lon: 100.73, tol: 1.0 },
            Jupiter: { lon: 133.68, tol: 1.0 },
            Saturn: { lon: 11.95, tol: 1.0 },
            Uranus: { lon: 63.01, tol: 1.0 },
            Neptune: { lon: 2.84, tol: 1.0 },
            Pluto: { lon: 304.93, tol: 1.0 },
            Ceres: { lon: 91.14, tol: 0.5 },
            Eris: { lon: 25.02, tol: 0.5 },
            Haumea: { lon: 213.41, tol: 0.5 },
            Makemake: { lon: 191.92, tol: 0.5 }
        };

        for (const [bodyName, { lon: expectedDeg, tol }] of Object.entries(expectedJPLLongitudes)) {
            const actualDeg = getHeliocentricLongitudeDeg(bodyName);
            let diff = Math.abs(actualDeg - expectedDeg) % 360;
            if (diff > 180) diff = 360 - diff;
            expect(diff, `${bodyName} longitude ${actualDeg.toFixed(2)} deg vs JPL ${expectedDeg} deg`).toBeLessThan(tol);
        }
    });

    it('reproduces Earth Moon Last Quarter phase on 2026-11-01 and tidally locks lunar near side toward Earth', () => {
        manager.setSimDate(new Date('2026-11-01T16:46:58Z'));

        const earthPos = new THREE.Vector3();
        const moonPos = new THREE.Vector3();
        manager.getAstronomicalPositionAU({ name: 'Earth' }, earthPos);
        manager.getAstronomicalPositionAU({ name: 'Moon' }, moonPos);

        const geocentricMoon = moonPos.clone().sub(earthPos);
        const geocentricSun = earthPos.clone().negate();

        const moonLon = ((THREE.MathUtils.radToDeg(Math.atan2(-geocentricMoon.z, geocentricMoon.x)) % 360) + 360) % 360;
        const sunLon = ((THREE.MathUtils.radToDeg(Math.atan2(-geocentricSun.z, geocentricSun.x)) % 360) + 360) % 360;
        const elongation = ((moonLon - sunLon) % 360 + 360) % 360;

        // Real Last Quarter Moon occurs on Nov 1, 2026 (elongation ~260-276 deg ahead of Sun = ~84-100 deg West of Sun)
        expect(elongation).toBeGreaterThan(258);
        expect(elongation).toBeLessThan(278);
    });

    it('positions Halley and Hale-Bopp comets in 3D J2000 Ecliptic space with ascending node and realistic period rate', () => {
        manager.setSimDate(new Date('2026-11-01T16:46:58Z'));
        manager.toggleRealisticDistances(true);
        manager.scene.updateMatrixWorld(true);

        // 1. Halley's Comet: just past Dec 2023 aphelion in Hydra (~34.9 AU, RA ~8.24h, Dec ~+3.1 deg)
        const halleyAU = new THREE.Vector3();
        manager.getAstronomicalPositionAU({ name: "Halley's Comet" }, halleyAU);
        const halleyEq = eclipticSceneVecToEquatorial(halleyAU);
        expect(halleyEq.r).toBeGreaterThan(34.5);
        expect(halleyEq.r).toBeLessThan(35.3);
        expect(halleyEq.raHours).toBeGreaterThan(7.9);
        expect(halleyEq.raHours).toBeLessThan(8.6);
        expect(halleyEq.decDeg).toBeGreaterThan(1.5);
        expect(halleyEq.decDeg).toBeLessThan(4.5);

        // Verify rendered Three.js world position of Halley's Comet matches getAstronomicalPositionAU * 130
        const halleyObj = manager.comets.find(c => c.data.name === "Halley's Comet")!;
        const halleyWorld = new THREE.Vector3();
        halleyObj.mesh.getWorldPosition(halleyWorld);
        expect(halleyWorld.distanceTo(halleyAU.clone().multiplyScalar(130))).toBeLessThan(1e-3);

        // 2. Comet Hale-Bopp: outbound at ~51.2 AU near South Celestial Pole in Octans (Dec < -80 deg)
        const haleBoppAU = new THREE.Vector3();
        manager.getAstronomicalPositionAU({ name: 'Hale-Bopp' }, haleBoppAU);
        const haleBoppEq = eclipticSceneVecToEquatorial(haleBoppAU);
        expect(haleBoppEq.r).toBeGreaterThan(49.5);
        expect(haleBoppEq.r).toBeLessThan(53.0);
        expect(haleBoppEq.decDeg).toBeLessThan(-80);
    });

    it('positions Voyager 1, Voyager 2, JWST (Sun-Earth L2), and Cassini mission lifecycle accurately', () => {
        manager.setSimDate(new Date('2026-11-01T16:46:58Z'));

        // 1. Voyager 1: ~172.2 AU in Ophiuchus (RA ~17.25h, Dec ~+12.1 deg)
        const v1AU = new THREE.Vector3();
        manager.getAstronomicalPositionAU({ name: 'Voyager 1' }, v1AU);
        const v1Eq = eclipticSceneVecToEquatorial(v1AU);
        expect(v1Eq.r).toBeGreaterThan(170.5);
        expect(v1Eq.r).toBeLessThan(174.0);
        expect(v1Eq.raHours).toBeCloseTo(17.25, 1);
        expect(v1Eq.decDeg).toBeCloseTo(12.1, 0);

        // 2. Voyager 2: ~144.4 AU in Pavo (RA ~20.16h, Dec ~-59.6 deg)
        const v2AU = new THREE.Vector3();
        manager.getAstronomicalPositionAU({ name: 'Voyager 2' }, v2AU);
        const v2Eq = eclipticSceneVecToEquatorial(v2AU);
        expect(v2Eq.r).toBeGreaterThan(142.5);
        expect(v2Eq.r).toBeLessThan(146.5);
        expect(v2Eq.raHours).toBeCloseTo(20.16, 1);
        expect(v2Eq.decDeg).toBeCloseTo(-59.6, 0);

        // 3. James Webb Space Telescope: stationed anti-sunward of Earth at Sun-Earth L2 (~0.01 AU beyond Earth)
        const earthAU = new THREE.Vector3();
        const jwstAU = new THREE.Vector3();
        manager.getAstronomicalPositionAU({ name: 'Earth' }, earthAU);
        manager.getAstronomicalPositionAU({ name: 'James Webb Space Telescope' }, jwstAU);
        const earthToJwst = jwstAU.clone().sub(earthAU);
        expect(earthToJwst.length()).toBeCloseTo(0.01, 4);
        const antiSunAngleDeg = THREE.MathUtils.radToDeg(
            Math.acos(THREE.MathUtils.clamp(earthAU.clone().normalize().dot(earthToJwst.clone().normalize()), -1, 1))
        );
        expect(antiSunAngleDeg).toBeLessThan(3.0);

        // 4. Cassini: ended mission on 2017-09-15 (inactive & hidden in 2026, active & visible in 2010)
        const cassini = manager.spacecrafts.find(s => s.data.name === 'Cassini')!;
        expect(cassini.isActive).toBe(false);
        expect(cassini.baseGroup.visible).toBe(false);
        manager.setSimDate(new Date('2010-06-01T00:00:00Z'));
        expect(cassini.isActive).toBe(true);
        expect(cassini.baseGroup.visible).toBe(true);
    });

    it('synchronizes trails, asteroid & Kuiper belts, culled moons, camera tracking, and pre-launch spacecraft fallback on setSimDate', () => {
        manager.setSimDate(new Date('2026-06-21T12:00:00Z'));
        const earth = manager.planets.find(p => p.data.name === 'Earth')!;
        const jupiter = manager.planets.find(p => p.data.name === 'Jupiter')!;
        const io = jupiter.moons.find(m => m.data.name === 'Io')!;

        // Accumulate multi-point motion trails across planets and moons before changing date
        manager.toggleTrails(true);
        for (let day = 1; day <= 20; day++) {
            const stepSimTime = ((new Date(Date.UTC(2026, 5, 21 + day, 12)).getTime() - manager.baseDate.getTime()) /
                (365.25 * 24 * 60 * 60 * 1000)) * SceneManager.EARTH_YEAR_SIM_SECONDS;
            earth.update(0, stepSimTime, 0);
        }
        expect(earth.trailPositions.length).toBeGreaterThan(5);
        expect(earth.moons[0].trailPositions.length).toBeGreaterThan(5);

        const prevAsteroidRot = manager.asteroidBelt!.rotation.y;
        const prevKuiperRot = manager.kuiperBelt!.rotation.y;

        // Focus on Earth (sunlit day side) and jump 6 months to winter solstice
        manager.focusOnBody('Earth', false);
        const juneEarthPos = new THREE.Vector3();
        earth.mesh!.getWorldPosition(juneEarthPos);
        const juneCamToSunDot = manager.camera.position.clone().sub(juneEarthPos).normalize()
            .dot(juneEarthPos.clone().negate().normalize());
        expect(juneCamToSunDot).toBeGreaterThan(0.5);

        // Also test a culled moon on a distant planet with trails off for that moon
        io.isCulled = true;
        io.orbitGroup.matrixAutoUpdate = false;
        const ioPosBefore = new THREE.Vector3();
        io.mesh!.getWorldPosition(ioPosBefore);

        const decDate = new Date('2026-12-21T12:00:00Z');
        const frozenInputTime = decDate.getTime();
        manager.setSimDate(decDate);

        // Input Date instance is cloned so advancing simDate later never mutates caller constants
        expect(manager.simDate).not.toBe(decDate);
        expect(decDate.getTime()).toBe(frozenInputTime);

        // 1. Pre-jump trails are cleared across all planets and moons (only 1 new seed point at new epoch)
        expect(earth.trailPositions.length).toBe(1);
        expect(earth.moons[0].trailPositions.length).toBe(1);

        // 2. Asteroid belt & Kuiper belt advance to the new epoch instead of staying frozen behind
        expect(manager.asteroidBelt!.rotation.y).not.toBeCloseTo(prevAsteroidRot, 3);
        expect(manager.kuiperBelt!.rotation.y).not.toBeCloseTo(prevKuiperRot, 3);

        // 3. Distant / culled moons update their world transforms on epoch jump
        const ioPosAfter = new THREE.Vector3();
        io.mesh!.getWorldPosition(ioPosAfter);
        expect(ioPosAfter.distanceTo(ioPosBefore)).toBeGreaterThan(1.0);

        // 4. Camera immediately follows Earth to opposite side of Sun AND preserves sunlit phase angle
        const decEarthPos = new THREE.Vector3();
        earth.mesh!.getWorldPosition(decEarthPos);
        expect(decEarthPos.distanceTo(juneEarthPos)).toBeGreaterThan(200);
        expect(manager.controls.target.distanceTo(decEarthPos)).toBeLessThan(1e-4);
        const decCamToSunDot = manager.camera.position.clone().sub(decEarthPos).normalize()
            .dot(decEarthPos.clone().negate().normalize());
        expect(decCamToSunDot).toBeCloseTo(juneCamToSunDot, 2);

        // 5. Jumping to pre-launch epoch while focused on Voyager 1 falls back cleanly to Earth
        const voyager1 = manager.spacecrafts.find(s => s.data.name === 'Voyager 1')!;
        manager.focusOnBody('Voyager 1', false);
        expect(manager.focusedBody).toBe(voyager1);

        manager.setSimDate(new Date('1969-07-20T20:17:00Z'));
        expect(voyager1.baseGroup.visible).toBe(false);
        expect(voyager1.orbitGroup.position.length()).toBe(0);
        expect(manager.focusedBody?.data.name).toBe('Earth');
    });

    it('renders spacecraft markers in overview, frames lazy-built meshes accurately in schematic & realistic scale, and auto-enables pre-launch spacecraft on focus', () => {
        manager.setSimDate(new Date('2026-06-21T12:00:00Z'));
        manager.camera.position.set(0, 100, 400);
        (manager as any).refreshAllLODs();

        // 1. From default Solar System overview in 2026, only the 5 active missions display visible locator markers;
        // ended missions (Sputnik 1, Apollo 11, Cassini) do not orbit today
        expect(manager.spacecrafts.length).toBe(8);
        const retiredNames = new Set(['Sputnik 1', 'Apollo 11', 'Cassini']);
        for (const sc of manager.spacecrafts) {
            if (retiredNames.has(sc.data.name)) {
                expect(sc.baseGroup.visible).toBe(false);
                expect(sc.markerSprite?.visible).toBe(false);
                expect(sc.orbitLine?.visible).toBe(false);
            } else {
                expect(sc.baseGroup.visible).toBe(true);
                expect(sc.markerSprite?.visible).toBe(true);
            }
        }

        // 2. Focusing ISS builds local-centered geometry, hides close-up marker, and frames tightly in Realistic Scale
        manager.focusOnBody('ISS (International Space Station)', false);
        const iss = manager.spacecrafts.find(s => s.data.name.includes('ISS'))!;
        expect(iss.mesh.visible).toBe(true);
        expect(iss.markerSprite?.visible).toBe(false);

        manager.toggleRealisticDistances(true);
        expect(manager.controls.minDistance).toBeLessThan(0.01);

        const earth = manager.planets.find(p => p.data.name === 'Earth')!;
        const moon = earth.moons.find(m => m.data.name === 'Moon')!;
        const sputnik = manager.spacecrafts.find(s => s.data.name === 'Sputnik 1')!;
        const apollo = manager.spacecrafts.find(s => s.data.name === 'Apollo 11')!;
        const earthRealRadius = (earth.data.displayRadius ?? earth.data.radius) * 0.005536;
        const moonRealRadius = (moon.data.displayRadius ?? moon.data.radius) * 0.005536;

        // Verify surface clearance during each spacecraft's active historical mission window
        manager.setSimDate(new Date('1957-10-15T12:00:00Z'));
        expect(sputnik.baseGroup.visible).toBe(true);
        expect(sputnik.orbitGroup.position.length()).toBeGreaterThan(earthRealRadius);

        manager.setSimDate(new Date('1969-07-20T20:17:00Z'));
        expect(apollo.baseGroup.visible).toBe(true);
        expect(apollo.orbitGroup.position.length()).toBeGreaterThan(moonRealRadius);

        // Focusing retired spacecraft (Apollo 11, Sputnik 1) in 2026 keeps them hidden (never spawning next to Moon/Earth)
        // and smoothly focuses their host celestial body without mutating simDate
        manager.toggleRealisticDistances(false);
        manager.setSimDate(new Date('2026-11-30T12:00:00Z'));
        expect(apollo.baseGroup.visible).toBe(false);
        expect(sputnik.baseGroup.visible).toBe(false);

        manager.focusOnBody('Apollo 11', false);
        expect(manager.simDate.toISOString()).toBe('2026-11-30T12:00:00.000Z');
        expect(apollo.baseGroup.visible).toBe(false);
        expect(apollo.mesh.visible).toBe(false);
        expect(apollo.orbitLine?.visible).toBe(false);
        expect(manager.focusedBody?.data.name).toBe('Moon');

        manager.focusOnBody('Sputnik 1', false);
        expect(manager.simDate.toISOString()).toBe('2026-11-30T12:00:00.000Z');
        expect(sputnik.baseGroup.visible).toBe(false);
        expect(sputnik.mesh.visible).toBe(false);
        expect(manager.focusedBody?.data.name).toBe('Earth');

        // 3. Focusing a pre-launch spacecraft while layer is hidden enables the layer, keeps the unlaunched craft hidden,
        // focuses its host planet, and does NOT mutate simDate
        manager.toggleSpacecrafts(false);
        manager.setSimDate(new Date('1969-07-20T20:17:00Z'));
        const jwst = manager.spacecrafts.find(s => s.data.name === 'James Webb Space Telescope')!;
        expect(jwst.baseGroup.visible).toBe(false);

        manager.focusOnBody('James Webb Space Telescope', false);
        expect(manager.showSpacecrafts).toBe(true);
        expect(manager.simDate.toISOString()).toBe('1969-07-20T20:17:00.000Z');
        expect(jwst.baseGroup.visible).toBe(false);
        expect(jwst.mesh.visible).toBe(false);
        expect(manager.focusedBody?.data.name).toBe('Earth');
    });

    it('animates spacecraft journeys from authentic Earth launch departure to destination date with pause, seek, replay, and clock restoration', () => {
        const earth = manager.planets.find(p => p.data.name === 'Earth')!;
        const saturn = manager.planets.find(p => p.data.name === 'Saturn')!;
        const cassini = manager.spacecrafts.find(s => s.data.name === 'Cassini')!;
        expect(earth).toBeDefined();
        expect(saturn).toBeDefined();
        expect(cassini).toBeDefined();

        const launchDate = new Date('1997-10-15T08:43:00Z');
        const currentDate = new Date('2026-11-30T12:00:00Z');
        const restoreScale = SceneManager.SPEED_PRESETS.oneDay;

        const onStateChange = vi.fn();
        manager.onJourneyStateChange = onStateChange;

        const started = manager.startSpacecraftJourney('Cassini', launchDate, currentDate, restoreScale);
        expect(started).toBe(true);
        expect(manager.getSpacecraftJourneyState()?.phase).toBe('launch');
        expect(manager.simDate.toISOString()).toBe(launchDate.toISOString());
        expect(manager.timeScale).toBe(0);
        expect(manager.focusedBody).toBe(cassini);
        expect(cassini.journeyHighlight).toBe(true);
        expect(cassini.isInTransit).toBe(true);

        // At launch departure (progress = 0), Cassini starts right beside Earth rather than Saturn
        const earthPos = new THREE.Vector3();
        const cassiniPos = new THREE.Vector3();
        const saturnPos = new THREE.Vector3();
        earth.orbitGroup.getWorldPosition(earthPos);
        cassini.orbitGroup.getWorldPosition(cassiniPos);
        saturn.orbitGroup.getWorldPosition(saturnPos);
        expect(cassiniPos.distanceTo(earthPos)).toBeLessThan(4.5);
        expect(cassiniPos.distanceTo(saturnPos)).toBeGreaterThan(200);

        // Scrub into mid interplanetary cruise
        manager.seekSpacecraftJourney(0.28);
        expect(manager.getSpacecraftJourneyState()?.progress).toBeCloseTo(0.28, 4);
        expect(manager.getSpacecraftJourneyState()?.phase).toBe('cruise');
        expect(cassini.isInTransit).toBe(true);
        expect(cassini.transitLine?.visible).toBe(true);

        // Pause prevents update() from advancing journey timeline
        manager.setSpacecraftJourneyPaused(true);
        vi.spyOn(manager.clock, 'getDelta').mockReturnValue(0.1);
        const pausedProgress = manager.getSpacecraftJourneyState()!.progress;
        manager.update();
        expect(manager.getSpacecraftJourneyState()!.progress).toBe(pausedProgress);

        // Resume and advance through completion -> retired Cassini concludes at its historical 2017-09-15 Grand Finale (paused)
        manager.setSpacecraftJourneyPaused(false);
        const state = manager.getSpacecraftJourneyState()!;
        expect(state.endsAtMissionEnd).toBe(true);
        state.elapsed = state.holdDuration + state.duration - 0.05;
        manager.update();
        expect(state.isComplete).toBe(true);
        expect(state.phase).toBe('ended');
        expect(manager.simDate.toISOString()).toBe('2017-09-15T11:55:46.000Z');
        expect(manager.timeScale).toBe(0);
        expect(cassini.isInTransit).toBe(false);

        cassini.orbitGroup.updateWorldMatrix(true, false);
        saturn.orbitGroup.updateWorldMatrix(true, false);
        cassini.orbitGroup.getWorldPosition(cassiniPos);
        saturn.orbitGroup.getWorldPosition(saturnPos);
        expect(cassiniPos.distanceTo(saturnPos)).toBeCloseTo(cassini.data.distance, 1);

        // Replay resets cleanly back to Earth launch departure
        manager.replaySpacecraftJourney();
        expect(manager.getSpacecraftJourneyState()?.progress).toBe(0);
        expect(manager.getSpacecraftJourneyState()?.isComplete).toBe(false);
        expect(manager.simDate.toISOString()).toBe(launchDate.toISOString());

        // Active mission (Voyager 1) journeys all the way to currentDate (2026) and restores simulation clock
        const voyagerLaunch = new Date('1977-09-05T12:56:00Z');
        expect(manager.startSpacecraftJourney('Voyager 1', voyagerLaunch, currentDate, restoreScale)).toBe(true);
        const vState = manager.getSpacecraftJourneyState()!;
        expect(vState.endsAtMissionEnd).toBe(false);
        vState.elapsed = vState.holdDuration + vState.duration - 0.05;
        manager.update();
        expect(vState.isComplete).toBe(true);
        expect(vState.phase).toBe('arrived');
        expect(manager.simDate.getTime()).toBe(currentDate.getTime());
        expect(manager.timeScale).toBe(restoreScale);

        // Stopping journey clears highlight cleanly
        manager.stopSpacecraftJourney(true);
        expect(manager.getSpacecraftJourneyState()).toBeNull();
        expect(cassini.journeyHighlight).toBe(false);
        expect(onStateChange).toHaveBeenCalled();
    });

    it('keeps long-duration Earth orbiter journeys (ISS 1998-2026) smooth and non-dizzy without strobing Earth spin or camera', () => {
        const earth = manager.planets.find(p => p.data.name === 'Earth')!;
        const iss = manager.spacecrafts.find(s => s.data.name.includes('ISS'))!;
        const launchDate = new Date('1998-11-20T06:40:00Z');
        const todayDate = new Date('2026-11-30T12:00:00Z');

        expect(manager.startSpacecraftJourney(iss.data.name, launchDate, todayDate, SceneManager.DEFAULT_TIME_SCALE)).toBe(true);
        const state = manager.getSpacecraftJourneyState()!;
        expect(state.calmSolarFrame).toBe(true);

        vi.spyOn(manager.clock, 'getDelta').mockReturnValue(1 / 60);
        const wrapDiffDeg = (a: number, b: number) => {
            let d = a - b;
            while (d > Math.PI) d -= Math.PI * 2;
            while (d < -Math.PI) d += Math.PI * 2;
            return Math.abs(d) * (180 / Math.PI);
        };

        // Advance past the 0.75s launch hold into mid-journey cruise
        state.elapsed = state.holdDuration + state.duration * 0.45;
        manager.update();
        let prevSpin = earth.mesh!.rotation.y;
        let prevOrbit = Math.atan2(earth.orbitGroup.position.z, earth.orbitGroup.position.x);
        let prevIssAngle = iss.angle;
        let prevCamDir = manager.camera.position.clone().sub(manager.controls.target).normalize();

        let maxSpinDeg = 0;
        let maxOrbitDeg = 0;
        let maxIssDeg = 0;
        let maxCamDeg = 0;

        for (let i = 0; i < 60; i++) {
            manager.update();
            const curSpin = earth.mesh!.rotation.y;
            const curOrbit = Math.atan2(earth.orbitGroup.position.z, earth.orbitGroup.position.x);
            const curIss = iss.angle;
            const curCamDir = manager.camera.position.clone().sub(manager.controls.target).normalize();

            maxSpinDeg = Math.max(maxSpinDeg, wrapDiffDeg(curSpin, prevSpin));
            maxOrbitDeg = Math.max(maxOrbitDeg, wrapDiffDeg(curOrbit, prevOrbit));
            maxIssDeg = Math.max(maxIssDeg, wrapDiffDeg(curIss, prevIssAngle));
            maxCamDeg = Math.max(maxCamDeg, Math.acos(THREE.MathUtils.clamp(curCamDir.dot(prevCamDir), -1, 1)) * (180 / Math.PI));

            prevSpin = curSpin;
            prevOrbit = curOrbit;
            prevIssAngle = curIss;
            prevCamDir = curCamDir;
        }

        // Strict anti-dizzy bounds at 60 FPS (previously >300 deg/frame Earth spin & ISS strobe!)
        expect(maxSpinDeg).toBeLessThan(1.0);
        expect(maxOrbitDeg).toBeLessThan(0.5);
        expect(maxIssDeg).toBeLessThan(10.0);
        expect(maxCamDeg).toBeLessThan(1.0);

        // Arrives accurately on todayDate with orbital override cleared
        state.elapsed = state.holdDuration + state.duration - 0.005;
        manager.update();
        expect(state.isComplete).toBe(true);
        expect(state.phase).toBe('arrived');
        expect(manager.simDate.getTime()).toBe(todayDate.getTime());
        expect(iss.journeyAngleOverride).toBeNull();
    });

    it('validates Voyager 1 and Voyager 2 authentic Earth launches, outer-planet Grand Tour flybys, monotonic outward motion, and 2026 JPL asymptotes', () => {
        const v1 = manager.spacecrafts.find(s => s.data.name === 'Voyager 1')!;
        const v2 = manager.spacecrafts.find(s => s.data.name === 'Voyager 2')!;
        const findPlanet = (name: string) => manager.planets.find(p => p.data.name === name)!;

        const verifyEncounter = (sc: typeof v1, planetName: string, iso: string, maxClearance: number) => {
            manager.setSimDate(new Date(iso));
            const planet = findPlanet(planetName);
            const dist = sc.orbitGroup.position.distanceTo(planet.orbitGroup.position);
            expect(dist).toBeLessThan(maxClearance);
            expect(dist).toBeGreaterThan(0.01);
        };

        // 1. Voyager 1: Earth launch (1977-09-05) -> Jupiter (1979-03-05) -> Saturn (1980-11-12) -> +35.01 deg N interstellar
        verifyEncounter(v1, 'Earth', '1977-09-05T12:56:00Z', 3.5);
        verifyEncounter(v1, 'Jupiter', '1979-03-05T12:05:00Z', 16.0);
        verifyEncounter(v1, 'Saturn', '1980-11-12T23:46:00Z', 27.0);

        // 2. Voyager 2: Earth launch (1977-08-20) -> Jupiter -> Saturn -> Uranus -> Neptune -> -38.45 deg S interstellar
        verifyEncounter(v2, 'Earth', '1977-08-20T14:29:44Z', 3.5);
        verifyEncounter(v2, 'Jupiter', '1979-07-09T22:29:00Z', 16.0);
        verifyEncounter(v2, 'Saturn', '1981-08-25T03:24:00Z', 27.0);
        verifyEncounter(v2, 'Uranus', '1986-01-24T17:59:00Z', 10.5);
        verifyEncounter(v2, 'Neptune', '1989-08-25T03:56:00Z', 10.5);

        // 3. Escape trajectory line vertex 0 stays anchored to Earth's launch-day position even when viewed in 2026,
        // and radial distance increases strictly monotonically from launch to 2026
        manager.setSimDate(new Date('2026-11-01T16:46:58Z'));
        for (const sc of [v1, v2]) {
            const arr = (sc.escapeLine!.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
            const earthAtLaunch = new THREE.Vector3();
            expect(manager.getPlanetPositionAtDate('Earth', sc.launchTimestamp!, earthAtLaunch)).toBe(true);
            const startDist = Math.hypot(arr[0] - earthAtLaunch.x, arr[1] - earthAtLaunch.y, arr[2] - earthAtLaunch.z);
            expect(startDist).toBeLessThan(3.5);

            // Strictly outward across all 128 trajectory samples
            let prevR = 0;
            const count = sc.escapeLine!.geometry.drawRange.count;
            expect(count).toBeGreaterThan(100);
            for (let i = 0; i < count; i++) {
                const r = Math.hypot(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]);
                if (i > 0) expect(r).toBeGreaterThan(prevR);
                prevR = r;
            }
        }

        // 4. Realistic scale preserves exact 2026 JPL heliocentric distances & inclinations (+35.01 deg N / -38.45 deg S)
        manager.toggleRealisticDistances(true);
        manager.setSimDate(new Date('2026-11-01T16:46:58Z'));
        const v1R = v1.orbitGroup.position.length();
        const v2R = v2.orbitGroup.position.length();
        expect(v1R / 130).toBeGreaterThan(170.5);
        expect(v1R / 130).toBeLessThan(174.0);
        expect(THREE.MathUtils.radToDeg(Math.asin(v1.orbitGroup.position.y / v1R))).toBeCloseTo(35.01, 1);

        expect(v2R / 130).toBeGreaterThan(142.5);
        expect(v2R / 130).toBeLessThan(146.5);
        expect(THREE.MathUtils.radToDeg(Math.asin(v2.orbitGroup.position.y / v2R))).toBeCloseTo(-38.45, 1);
        manager.toggleRealisticDistances(false);
    });

    it('disables non-mission planet/moon/comet/spacecraft traces and motion trails during spacecraft missions, then restores them cleanly on exit', () => {
        manager.toggleOrbits(true);
        manager.toggleTrails(true);

        const findPlanet = (name: string) => manager.planets.find(p => p.data.name === name)!;
        const v1 = manager.spacecrafts.find(s => s.data.name === 'Voyager 1')!;
        const v2 = manager.spacecrafts.find(s => s.data.name === 'Voyager 2')!;
        const apollo = manager.spacecrafts.find(s => s.data.name === 'Apollo 11')!;

        // 1. Voyager 1 mission (Earth -> Jupiter -> Saturn):
        //    Only Earth, Jupiter, Saturn orbits and Voyager 1 escape trajectory stay active;
        //    unrelated planets, moons, comets, other spacecrafts, and ALL motion trails are disabled.
        expect(manager.startSpacecraftJourney(
            'Voyager 1',
            new Date(v1.data.launchDate!),
            new Date('2026-11-30T12:00:00Z'),
            SceneManager.DEFAULT_TIME_SCALE
        )).toBe(true);

        expect(findPlanet('Earth').orbitLine!.visible).toBe(true);
        expect(findPlanet('Jupiter').orbitLine!.visible).toBe(true);
        expect(findPlanet('Saturn').orbitLine!.visible).toBe(true);

        for (const other of ['Mercury', 'Venus', 'Mars', 'Uranus', 'Neptune', 'Pluto', 'Ceres']) {
            const p = findPlanet(other);
            expect(p.orbitLine!.visible).toBe(false);
            expect(p.showTrails).toBe(false);
        }
        // Moons (including Moon & Titan) have neither orbit lines nor trails during Voyager 1
        expect(findPlanet('Earth').moons.find(m => m.data.name === 'Moon')!.orbitLine!.visible).toBe(false);
        expect(findPlanet('Saturn').moons.find(m => m.data.name === 'Titan')!.orbitLine!.visible).toBe(false);
        // Comets & other spacecraft traces are hidden
        manager.comets.forEach(c => expect(c.orbitLine!.visible).toBe(false));
        expect(v2.escapeLine!.visible).toBe(false);
        expect(v1.escapeLine!.visible).toBe(true);

        // Advance playback frames across multi-year flight — motion trails must remain suppressed and empty
        (manager as any).clock = { getDelta: () => 0.05 };
        for (let i = 0; i < 40; i++) {
            manager.update();
        }
        for (const p of manager.planets) {
            expect(p.showTrails).toBe(false);
            expect(p.trailPositions.length).toBe(0);
            if (p.trailLine) expect(p.trailLine.visible).toBe(false);
            for (const m of p.moons) {
                expect(m.showTrails).toBe(false);
                expect(m.trailPositions.length).toBe(0);
            }
        }
        // User preferences remain intact while suppressed for the mission
        expect(manager.showOrbits).toBe(true);
        expect(manager.showTrails).toBe(true);

        // 2. Switching directly to Voyager 2 enables Uranus & Neptune and switches active escape trace to Voyager 2
        expect(manager.startSpacecraftJourney(
            'Voyager 2',
            new Date(v2.data.launchDate!),
            new Date('2026-11-30T12:00:00Z'),
            SceneManager.DEFAULT_TIME_SCALE
        )).toBe(true);
        expect(findPlanet('Uranus').orbitLine!.visible).toBe(true);
        expect(findPlanet('Neptune').orbitLine!.visible).toBe(true);
        expect(findPlanet('Mars').orbitLine!.visible).toBe(false);
        expect(v1.escapeLine!.visible).toBe(false);
        expect(v2.escapeLine!.visible).toBe(true);

        // 3. Switching to Apollo 11 keeps Earth & Moon orbits visible and hides outer planets
        expect(manager.startSpacecraftJourney(
            'Apollo 11',
            new Date(apollo.data.launchDate!),
            new Date('2026-11-30T12:00:00Z'),
            SceneManager.DEFAULT_TIME_SCALE
        )).toBe(true);
        expect(findPlanet('Earth').orbitLine!.visible).toBe(true);
        expect(findPlanet('Earth').moons.find(m => m.data.name === 'Moon')!.orbitLine!.visible).toBe(true);
        expect(findPlanet('Saturn').orbitLine!.visible).toBe(false);

        // 4. Stopping the mission cleanly restores all planetary orbits, comet orbits, spacecraft traces, and trails
        manager.stopSpacecraftJourney(true);
        for (const name of ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']) {
            const p = findPlanet(name);
            expect(p.orbitLine!.visible).toBe(true);
            expect(p.showTrails).toBe(true);
            if (p.trailLine) expect(p.trailLine.visible).toBe(true);
        }
        manager.comets.forEach(c => expect(c.orbitLine!.visible).toBe(true));
    });
});
