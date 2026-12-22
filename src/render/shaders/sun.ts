import { noiseGlsl } from '@/render/shaders/common.ts';

export const sunFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime;
uniform sampler2D uMap;
uniform bool uHasMap;
uniform float uMapLod;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;
${noiseGlsl}

void main() {
  vec3 p = normalize(vSurface);
  float facing = max(dot(normalize(vNormalWorld), normalize(vToCamera)), 0.0);
  float cells = fractalNoise(p * 9.0 + vec3(0.0, 0.0, uTime * 0.05));
  float fine = fractalNoise(p * 38.0 + vec3(uTime * 0.11));
  float heat = 0.1 + 0.9 * cells + 0.6 * fine;
  // Limb darkening: linear law with a coefficient of 0.6, close to the visible-light value.
  float limb = 1.0 - 0.6 * (1.0 - facing);
  float glow = heat * limb;
  vec3 color = mix(vec3(0.95, 0.32, 0.05), vec3(1.0, 0.86, 0.5), smoothstep(0.35, 0.95, glow));
  color *= 0.12 + 0.75 * glow;
  if (uHasMap) {
    vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
    // The poles of the map are smeared, so the drawn texture takes over there.
    vec3 map = textureLod(uMap, uv, uMapLod).rgb;
    color = mix(map * (0.35 + 0.75 * dot(map, vec3(0.3333))) * (0.85 + 0.6 * fine) * (0.45 + 0.55 * limb), color, smoothstep(0.75, 0.92, abs(p.z)));
  }
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Camera-facing quad; `position.xy` runs from -1 to 1. */
export const coronaVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uSize;
varying vec2 vOffset;
void main() {
  vOffset = position.xy;
  vec4 center = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  center.xy += position.xy * uSize;
  gl_Position = projectionMatrix * center;
  #include <logdepthbuf_vertex>
}
`;

export const coronaFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime;
uniform float uDisc;
varying vec2 vOffset;
${noiseGlsl}

void main() {
  float r = length(vOffset);
  if (r >= 1.0) discard;
  float angle = atan(vOffset.y, vOffset.x);
  float streamers = fractalNoise(vec3(cos(angle) * 2.2, sin(angle) * 2.2, uTime * 0.03));
  float above = max(r - uDisc, 0.0) / (1.0 - uDisc);
  float falloff = exp(-above * (5.2 - 3.0 * streamers)) * (1.0 - r) * 1.1;
  vec3 color = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.74, 0.34), exp(-above * 9.0));
  gl_FragColor = vec4(color * falloff * 0.85, 1.0);
  #include <logdepthbuf_fragment>
}
`;
