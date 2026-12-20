import type * as THREE from 'three'

export const AURORA_VERTEX_SHADER = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
uniform float time;

void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    vec3 pos = position;
    float angle = atan(pos.z, pos.x);
    float wave1 = sin(angle * 5.0 + time * 1.8) * 0.04;
    float wave2 = cos(angle * 9.0 - time * 2.3) * 0.025;
    float displacement = wave1 + wave2;

    vec2 dir = length(pos.xz) > 0.001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.x += dir.x * displacement;
    pos.z += dir.y * displacement;
    pos.y += displacement * 0.5;

    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    #include <logdepthbuf_vertex>
}
`

export const AURORA_FRAGMENT_SHADER = `
#include <logdepthbuf_pars_fragment>
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
uniform float time;
uniform vec3 colorBase;
uniform vec3 colorMid;
uniform vec3 colorTop;
uniform float opacity;

void main() {
    #include <logdepthbuf_fragment>
    float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.65, vUv.y);

    float rays = sin(vUv.x * 45.0 + time * 2.0) * 0.5 + 0.5;
    float raysDetail = sin(vUv.x * 90.0 - time * 1.5) * 0.5 + 0.5;
    float fluting = 0.55 + 0.45 * (rays * 0.65 + raysDetail * 0.35);

    vec3 col = mix(colorBase, colorMid, smoothstep(0.15, 0.6, vUv.y));
    col = mix(col, colorTop, smoothstep(0.6, 0.95, vUv.y));

    // Intensify auroral curtains across Earth's unlit night hemisphere
    vec3 sunDir = length(vWorldPos) > 0.0001 ? normalize(-vWorldPos) : vec3(1.0, 0.0, 0.0);
    float nightFactor = mix(1.18, 0.38, smoothstep(-0.25, 0.45, dot(normalize(vWorldNormal), sunDir)));

    float alpha = verticalFade * fluting * opacity * nightFactor;
    gl_FragColor = vec4(col, alpha);
}
`

export const CORONA_VERTEX_SHADER = `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
    }
`

export const CORONA_FRAGMENT_SHADER = `
    #include <logdepthbuf_pars_fragment>
    uniform vec3 glowColor;
    uniform vec3 innerColor;
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
        #include <logdepthbuf_fragment>
        // BackSide normal faces inward; dot(-vNormal, viewDir) peaks toward center and fades smoothly to 0 at outer corona edge
        vec3 viewDir = normalize(vViewPos);
        float radial = clamp(dot(-normalize(vNormal), viewDir), 0.0, 1.0);
        float halo = pow(radial, 3.6) * 0.58;
        vec3 col = mix(glowColor, innerColor, pow(radial, 2.0));
        gl_FragColor = vec4(col, halo);
    }
`

export const ATMOSPHERE_VERTEX_SHADER = `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    void main() {
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vPosition = mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
    }
`

export const ATMOSPHERE_FRAGMENT_SHADER = `
    #include <logdepthbuf_pars_fragment>
    uniform vec3 glowColor;
    uniform float coefficient;
    uniform float power;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    void main() {
        #include <logdepthbuf_fragment>
        vec3 viewDir = normalize(-vPosition);
        float fresnel = 1.0 - max(0.0, dot(normalize(vNormal), viewDir));

        // Solar direction from world position toward Sun at (0, 0, 0)
        vec3 sunDir = length(vWorldPos) > 0.0001 ? normalize(-vWorldPos) : vec3(0.0, 1.0, 0.0);
        float sunDot = dot(normalize(vWorldNormal), sunDir);

        // Crisp day-side Rayleigh scattering + warm sunset terminator rim, leaving subtle backlit airglow on night limb
        float dayScatter = mix(0.06, 1.0, smoothstep(-0.09, 0.20, sunDot));
        float twilightBand = exp(-pow((sunDot - 0.01) * 9.5, 2.0));
        vec3 scatteredColor = mix(glowColor, vec3(1.0, 0.48, 0.16), twilightBand * 0.72);
        float terminatorBoost = 1.0 + twilightBand * 0.45;

        float intensity = pow(fresnel, power) * coefficient * dayScatter * terminatorBoost;
        gl_FragColor = vec4(scatteredColor, intensity);
    }
`

export function applyEarthDayNightShader(
  earthMaterial: THREE.MeshStandardMaterial,
  nightLightsMap: THREE.Texture,
): void {
  earthMaterial.customProgramCacheKey = () => 'earth-day-night-v2'
  earthMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.tNightLights = { value: nightLightsMap }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vEarthUv;
        varying vec3 vEarthWorldPos;
        varying vec3 vEarthWorldNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vEarthUv = uv;
        vEarthWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vEarthWorldNormal = normalize( inverseTransformDirection( transformedNormal, viewMatrix ) );`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D tNightLights;
        varying vec2 vEarthUv;
        varying vec3 vEarthWorldPos;
        varying vec3 vEarthWorldNormal;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 earthSunDir = length( vEarthWorldPos ) > 0.0001 ? normalize( -vEarthWorldPos ) : vec3( 1.0, 0.0, 0.0 );
        float earthSunDot = dot( normalize( vEarthWorldNormal ), earthSunDir );
        float dayMask = smoothstep( -0.02, 0.14, earthSunDot );

        // Minnaert / Rayleigh planetary daylight curve so mid/high-latitude daytime (e.g. winter Europe)
        // and deep-blue oceans stay unmistakably sunlit right up to civil sunset without blowing out snow/ice
        float minnaertGain = earthSunDot > 0.001
            ? ( pow( earthSunDot, 0.56 ) / max( earthSunDot, 0.08 ) )
            : 0.0;
        float iceGuard = 1.0 - smoothstep( 0.36, 0.72, max3( diffuseColor.rgb ) );
        vec3 boostedDayDiffuse = reflectedLight.directDiffuse * mix( 1.0, min( 2.15, minnaertGain * 1.18 ), iceGuard );

        float oceanMask = 1.0 - smoothstep( 0.18, 0.42, roughnessFactor );
        float dayInsolation = pow( max( earthSunDot, 0.0 ), 0.58 );
        vec3 oceanDayScatter = vec3( 0.015, 0.052, 0.135 ) * oceanMask * dayInsolation;
        vec3 skyDayScatter = vec3( 0.008, 0.020, 0.044 ) * dayMask * ( 0.35 + 0.65 * dayInsolation ) * iceGuard;

        // Suppress flat ambient wash on the night hemisphere while preserving subtle moonlit continent/ocean legibility
        // when observed directly from the dark side toward the Sun
        vec3 earthSurfN = normalize( normal );
        vec3 earthViewDir = normalize( vViewPosition );
        float nightAmbientScale = mix( 0.03, 1.0, smoothstep( -0.06, 0.10, earthSunDot ) );
        float earthNightRelief = 0.50 + 0.50 * max( 0.0, dot( earthSurfN, normalize( vec3( 0.42, 0.50, 0.76 ) ) ) );
        float earthDarkRim = pow( 1.0 - clamp( dot( earthSurfN, earthViewDir ), 0.0, 1.0 ), 2.6 );
        vec3 nightAirglow = (
            diffuseColor.rgb * vec3( 0.042, 0.056, 0.084 ) * earthNightRelief
            + vec3( 0.0022, 0.0046, 0.0105 ) * earthNightRelief
            + vec3( 0.024, 0.068, 0.145 ) * earthDarkRim
        ) * ( 1.0 - dayMask );
        float specDayMask = smoothstep( 0.03, 0.26, earthSunDot );

        // Warm golden-amber atmospheric twilight ribbon along the solar terminator (0 deg horizon)
        float terminatorBand = exp( -pow( ( earthSunDot - 0.012 ) / 0.055, 2.0 ) );
        vec3 terminatorGlow = ( diffuseColor.rgb * 0.75 + vec3( 0.038, 0.022, 0.012 ) ) * vec3( 1.32, 0.48, 0.12 ) * terminatorBand * 0.52;

        // Authentic 2048x1024 NASA Black Marble satellite city lights:
        // pinpoint street/highway filaments + mip-scattered warm sodium atmospheric halo
        float cityNightMask = smoothstep( 0.02, -0.09, earthSunDot );
        float limbTransmit = mix( 0.48, 1.0, clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 ) );
        vec3 nightLightsSample = texture2D( tNightLights, vEarthUv ).rgb;
        vec3 nightLightsHalo = texture2D( tNightLights, vEarthUv, 2.4 ).rgb;
        float cityLum = max( nightLightsSample.r, nightLightsSample.g );
        vec3 crispCityLights = mix( vec3( 1.0, 0.48, 0.12 ), vec3( 1.0, 0.86, 0.56 ), smoothstep( 0.10, 0.72, cityLum ) ) * pow( cityLum, 0.85 ) * 1.12;
        vec3 haloCityLights = vec3( 1.0, 0.42, 0.09 ) * nightLightsHalo.r * 0.40;
        vec3 cityEmission = ( crispCityLights + haloCityLights ) * cityNightMask * limbTransmit;

        outgoingLight = boostedDayDiffuse
            + reflectedLight.indirectDiffuse * nightAmbientScale
            + totalSpecular * specDayMask
            + oceanDayScatter
            + skyDayScatter
            + nightAirglow
            + terminatorGlow
            + cityEmission
            + totalEmissiveRadiance;
        #include <opaque_fragment>`,
      )
  }
}

export function applyEarthCloudsShader(cloudMat: THREE.MeshStandardMaterial): void {
  cloudMat.customProgramCacheKey = () => 'earth-clouds-day-night-v1'
  cloudMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCloudWorldPos;
        varying vec3 vCloudWorldNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vCloudWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vCloudWorldNormal = normalize( inverseTransformDirection( transformedNormal, viewMatrix ) );`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCloudWorldPos;
        varying vec3 vCloudWorldNormal;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 cloudSunDir = length( vCloudWorldPos ) > 0.0001 ? normalize( -vCloudWorldPos ) : vec3( 1.0, 0.0, 0.0 );
        float cloudSunDot = dot( normalize( vCloudWorldNormal ), cloudSunDir );
        float cloudDayMask = smoothstep( -0.05, 0.10, cloudSunDot );
        float cloudGain = cloudSunDot > 0.001
            ? min( 1.55, pow( cloudSunDot, 0.62 ) / max( cloudSunDot, 0.12 ) )
            : 0.0;
        float cloudTwilight = exp( -pow( ( cloudSunDot - 0.008 ) / 0.068, 2.0 ) );
        vec3 cloudSunsetTint = vec3( 1.0, 0.56, 0.24 ) * cloudTwilight * 0.46;

        // Keep sunlit clouds crisp white up to sunset, tint warm coral along the terminator,
        // and prevent ambient light from turning night-side clouds into a grey blanket
        outgoingLight = reflectedLight.directDiffuse * cloudGain
            + reflectedLight.indirectDiffuse * mix( 0.04, 1.0, cloudDayMask )
            + totalSpecular * cloudDayMask
            + cloudSunsetTint
            + totalEmissiveRadiance;
        diffuseColor.a *= mix( 0.16, 1.0, smoothstep( -0.08, 0.06, cloudSunDot ) );
        #include <opaque_fragment>`,
      )
  }
}

export function applyMoonEarthshineShader(moonMat: THREE.MeshStandardMaterial): void {
  moonMat.customProgramCacheKey = () => 'moon-earthshine-v1'
  moonMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMoonWorldPos;
        varying vec3 vMoonWorldNormal;
        varying vec3 vMoonEarthDirView;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vMoonWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vMoonWorldNormal = normalize( inverseTransformDirection( transformedNormal, viewMatrix ) );
        // Moon is tidally locked so local +X always faces Earth (Earthshine source)
        vMoonEarthDirView = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMoonWorldPos;
        varying vec3 vMoonWorldNormal;
        varying vec3 vMoonEarthDirView;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 moonSunDir = length( vMoonWorldPos ) > 0.0001 ? normalize( -vMoonWorldPos ) : vec3( 1.0, 0.0, 0.0 );
        float moonSunDot = dot( normalize( vMoonWorldNormal ), moonSunDir );
        float moonDirectLitRatio = max3( reflectedLight.directDiffuse ) / max( max3( diffuseColor.rgb ), 0.005 );
        float effectiveMoonSunLit = min( max( moonSunDot, 0.0 ), moonDirectLitRatio );
        float moonNightMask = 1.0 - smoothstep( 0.0, 0.18, effectiveMoonSunLit );

        // Cool blue-silver Earthshine (ashen glow) + oblique starlight relief fill using bump-mapped normal
        // so lunar maria, craters, and far-side basins remain legible in 3D on the unlit hemisphere
        vec3 moonN = normalize( normal );
        vec3 moonV = normalize( vViewPosition );
        float earthFacing = max( 0.0, dot( moonN, normalize( vMoonEarthDirView ) ) );
        vec3 starKeyDir = normalize( vec3( 0.42, 0.50, 0.76 ) );
        float starRelief = 0.44 + 0.56 * max( 0.0, dot( moonN, starKeyDir ) );
        float darkRim = pow( 1.0 - clamp( dot( moonN, moonV ), 0.0, 1.0 ), 2.6 );

        vec3 earthshineColor = vec3( 0.68, 0.82, 1.05 ) * ( 0.058 * pow( earthFacing, 0.78 ) );
        vec3 starlightFill = vec3( 0.78, 0.84, 0.96 ) * ( 0.125 * starRelief );
        vec3 darkLimbLift = vec3( 0.028, 0.036, 0.052 ) * darkRim;

        vec3 lunarDarkSideFill = diffuseColor.rgb * ( earthshineColor + starlightFill + darkLimbLift ) * moonNightMask;
        outgoingLight += lunarDarkSideFill;
        #include <opaque_fragment>`,
      )
  }
}

export function applyCelestialDarksideShader(bodyMat: THREE.MeshStandardMaterial): void {
  bodyMat.customProgramCacheKey = () => 'celestial-darkside-v1'
  bodyMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBodyWorldPos;
        varying vec3 vBodyWorldNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vBodyWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vBodyWorldNormal = normalize( inverseTransformDirection( transformedNormal, viewMatrix ) );`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBodyWorldPos;
        varying vec3 vBodyWorldNormal;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 bodySunDir = length( vBodyWorldPos ) > 0.0001 ? normalize( -vBodyWorldPos ) : vec3( 1.0, 0.0, 0.0 );
        float bodySunDot = dot( normalize( vBodyWorldNormal ), bodySunDir );
        // Incorporate real-time PointLight eclipse shadow attenuation from reflectedLight.directDiffuse
        // so eclipsed moons on the dark side of a host planet (e.g. Io behind Jupiter) stay legible too
        float directLitRatio = max3( reflectedLight.directDiffuse ) / max( max3( diffuseColor.rgb ), 0.005 );
        float effectiveBodySunLit = min( max( bodySunDot, 0.0 ), directLitRatio );
        float bodyNightMask = 1.0 - smoothstep( 0.0, 0.18, effectiveBodySunLit );

        // Subtle cosmic starlight & backlit rim relief on the unlit hemisphere so planets,
        // dwarf planets, and moons remain clearly readable in 3D when viewed toward the Sun
        vec3 bodyN = normalize( normal );
        vec3 bodyV = normalize( vViewPosition );
        float bodyRelief = 0.45 + 0.55 * max( 0.0, dot( bodyN, normalize( vec3( 0.42, 0.50, 0.76 ) ) ) );
        float bodyDarkRim = pow( 1.0 - clamp( dot( bodyN, bodyV ), 0.0, 1.0 ), 2.5 );
        float albedoAdapt = mix( 0.155, 0.105, smoothstep( 0.12, 0.50, max3( diffuseColor.rgb ) ) );

        vec3 bodyStarlight = vec3( 0.80, 0.86, 0.98 ) * ( albedoAdapt * bodyRelief );
        vec3 bodyLimbLift = vec3( 0.036, 0.044, 0.062 ) * bodyDarkRim;
        vec3 darkSideFill = ( diffuseColor.rgb * ( bodyStarlight + bodyLimbLift ) + vec3( 0.0014, 0.0018, 0.0028 ) * bodyRelief ) * bodyNightMask;
        outgoingLight += darkSideFill;
        #include <opaque_fragment>`,
      )
  }
}
