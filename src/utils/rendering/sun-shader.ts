export const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
    vPosition = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
}
`

export const fragmentShader = `
#include <logdepthbuf_pars_fragment>
uniform float time;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vViewPosition;

// 3D lattice gradient noise (quintic Hermite interpolation, sine-free float32 hash)
vec3 grad3(vec3 cell) {
    vec3 c = mod(cell, 251.0);
    vec3 h = fract(c * vec3(0.1937, 0.2819, 0.3673) + vec3(0.4123, 0.7319, 0.1753));
    h = fract(h * 13.7 + h.yzx * h.zxy * 17.3);
    h = fract(h * 11.9 + h.zxy * h.yzx * 19.1 + h.yzx);

    vec2 st = h.xy * 2.0 - 1.0;
    vec3 v = vec3(st, 1.0 - abs(st.x) - abs(st.y));
    float neg = max(-v.z, 0.0);
    v.xy += mix(vec2(neg), vec2(-neg), step(vec2(0.0), v.xy));
    return normalize(v);
}

float noise3D(vec3 p) {
    vec3 i = floor(p);
    vec3 f = p - i;
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    float n000 = dot(grad3(i + vec3(0.0, 0.0, 0.0)), f - vec3(0.0, 0.0, 0.0));
    float n100 = dot(grad3(i + vec3(1.0, 0.0, 0.0)), f - vec3(1.0, 0.0, 0.0));
    float n010 = dot(grad3(i + vec3(0.0, 1.0, 0.0)), f - vec3(0.0, 1.0, 0.0));
    float n110 = dot(grad3(i + vec3(1.0, 1.0, 0.0)), f - vec3(1.0, 1.0, 0.0));
    float n001 = dot(grad3(i + vec3(0.0, 0.0, 1.0)), f - vec3(0.0, 0.0, 1.0));
    float n101 = dot(grad3(i + vec3(1.0, 0.0, 1.0)), f - vec3(1.0, 0.0, 1.0));
    float n011 = dot(grad3(i + vec3(0.0, 1.0, 1.0)), f - vec3(0.0, 1.0, 1.0));
    float n111 = dot(grad3(i + vec3(1.0, 1.0, 1.0)), f - vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return clamp(mix(nxy0, nxy1, u.z) * 1.85, -1.0, 1.0);
}

void main() {
    #include <logdepthbuf_fragment>
    vec3 dir = normalize(vPosition);
    float viewDist = length(vViewPosition);

    float n1 = noise3D(dir * 3.2 + vec3(time * 0.11, time * 0.08, -time * 0.05));
    float n2 = noise3D(dir * 7.5 - vec3(time * 0.06, time * 0.16, time * 0.12));
    float n3 = noise3D(dir * 16.0 + vec3(time * 0.22, -time * 0.09, time * 0.19));
    float gran = viewDist < 65.0
        ? noise3D(dir * 34.0 - vec3(time * 0.28, time * 0.21, 0.0)) * (1.0 - smoothstep(45.0, 65.0, viewDist))
        : 0.0;

    float combinedNoise = n1 * 0.45 + n2 * 0.28 + n3 * 0.17 + gran * 0.10;

    vec3 colorUmbra  = vec3(0.72, 0.20, 0.03);
    vec3 colorMid    = vec3(1.22, 0.68, 0.14);
    vec3 colorBright = vec3(1.52, 1.18, 0.48);
    vec3 colorPlage  = vec3(1.78, 1.58, 1.15);

    vec3 photosphere = mix(colorUmbra, colorMid, smoothstep(-0.62, -0.05, combinedNoise));
    photosphere = mix(photosphere, colorBright, smoothstep(-0.05, 0.45, combinedNoise));
    photosphere = mix(photosphere, colorPlage, smoothstep(0.45, 0.92, combinedNoise));

    vec3 normal = normalize(vNormal);
    vec3 viewDir = vViewPosition / max(viewDist, 1e-5);
    float mu = clamp(dot(normal, viewDir), 0.0, 1.0);
    float limbDarkening = 0.42 + 0.58 * pow(mu, 0.62);

    vec3 limbTint = mix(vec3(1.0, 0.58, 0.24), vec3(1.0, 1.0, 1.0), pow(mu, 0.48));
    vec3 finalColor = photosphere * limbDarkening * limbTint;

    float grazing = pow(1.0 - mu, 5.0);
    float spicule = 0.75 + 0.25 * n3;
    finalColor += vec3(1.15, 0.36, 0.08) * grazing * spicule * 0.55;

    gl_FragColor = vec4(finalColor, 1.0);
}
`
