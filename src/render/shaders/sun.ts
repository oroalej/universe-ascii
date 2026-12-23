import { noiseGlsl } from '@/render/shaders/common.ts';

/** The face of a star: needs the noise from common.ts. */
export const starSurfaceGlsl = /* glsl */ `
uniform float uTime;
uniform vec3 uCool;
uniform vec3 uHot;
/** Size of the pattern on the surface: 1 as on the Sun, less for the few huge cells of a giant. */
uniform float uGrain;
/** 1 for a surface without a pattern. */
uniform float uSmooth;
/** How much of the surface is covered by dark spots, and by a few huge cells with dark lanes between them. */
uniform float uSpots;
uniform float uCells;

/** Distance to the nearest and to the second nearest of points strewn over space. */
vec2 nearest(vec3 p) {
  vec3 at = floor(p);
  vec2 found = vec2(9.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 cell = at + vec3(x, y, z);
    vec3 seed = vec3(hash3(cell), hash3(cell + 31.7), hash3(cell + 77.1));
    vec3 off = cell + 0.5 + 0.42 * sin(uTime * 0.12 + 6.2832 * seed) - p;
    float d = dot(off, off);
    if (d < found.x) found = vec2(d, found.x);
    else if (d < found.y) found.y = d;
  }
  return sqrt(found);
}

/** Rising gas is bright in the middle of a cell, and sinks in the dark lanes around it. */
float hugeCells(vec3 p) {
  vec3 bent = p + 0.22 * (vec3(valueNoise(p * 3.0), valueNoise(p * 3.0 + 9.0), valueNoise(p * 3.0 + 21.0)) - 0.5);
  vec2 near = nearest(bent * 2.1 + 5.0);
  float lane = smoothstep(0.02, 0.34, near.y - near.x);
  float own = 1.0 - 0.45 * near.x;
  return lane * own;
}

/** Dark spots in groups, in two belts beside the equator. On very active stars they get everywhere. */
float spots(vec3 p) {
  float turned = uTime * 0.02;
  vec3 q = vec3(cos(turned) * p.x - sin(turned) * p.y, sin(turned) * p.x + cos(turned) * p.y, p.z);
  float field = 0.7 * valueNoise(q * 5.0 + 50.0) + 0.3 * valueNoise(q * 14.0 + 3.0);
  float belt = mix(exp(-pow((abs(p.z) - 0.3) / 0.16, 2.0)), 1.0, smoothstep(0.1, 0.45, uSpots));
  float limit = mix(0.92, 0.56, sqrt(uSpots));
  return smoothstep(limit, limit + 0.07, field + 0.12 * (belt - 1.0)) * belt;
}

vec4 starSurface(vec3 p, float facing) {
  float cells = fractalNoise(p * 9.0 * uGrain + vec3(0.0, 0.0, uTime * 0.05));
  float fine = fractalNoise(p * 38.0 * uGrain + vec3(uTime * 0.11));
  float heat = mix(0.1 + 0.9 * cells + 0.6 * fine, 1.0, uSmooth);
  if (uCells > 0.0) heat = mix(heat, 0.3 + 0.62 * hugeCells(p) + 0.42 * fine, uCells);
  if (uSpots > 0.0) heat *= 1.0 - 0.68 * spots(p);
  // Limb darkening: linear law with a coefficient of 0.6, close to the visible-light value.
  float limb = 1.0 - 0.6 * (1.0 - facing);
  float glow = heat * limb;
  vec3 color = mix(uCool, uHot, smoothstep(0.35, 0.95, glow));
  return vec4(color * (0.12 + 0.75 * glow), fine);
}
`;

export const sunFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform bool uHasMap;
uniform float uMapLod;
uniform float uFlat;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;
${noiseGlsl}
${starSurfaceGlsl}

void main() {
  vec3 p = normalize(vSurface);
  float facing = max(dot(normalize(vNormalWorld), normalize(vToCamera)), 0.0);
  vec4 surface = starSurface(p, facing);
  vec3 color = surface.rgb;
  if (uHasMap) {
    vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
    // The poles of the map are smeared, so the drawn texture takes over there.
    vec3 map = textureLod(uMap, uv, uMapLod).rgb;
    color = mix(map * (0.35 + 0.75 * dot(map, vec3(0.3333))) * (0.85 + 0.6 * surface.a) * (0.45 + 0.55 * (1.0 - 0.6 * (1.0 - facing))), color, smoothstep(0.75, 0.92, abs(p.z)));
  }
  // On a disc of a few characters, the dark edge would look like a ring.
  gl_FragColor = vec4(mix(color, uHot, uFlat), 1.0);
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
  // All corners are equally far away. Without this, blending between them breaks down light-months out.
  if (gl_Position.w > 0.0) gl_Position /= gl_Position.w;
}
`;

export const coronaFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime;
uniform float uDisc;
uniform float uStrength;
uniform vec3 uCool;
uniform vec3 uHot;
varying vec2 vOffset;
${noiseGlsl}

void main() {
  float r = length(vOffset);
  if (r >= 1.0) discard;
  float angle = atan(vOffset.y, vOffset.x);
  float streamers = fractalNoise(vec3(cos(angle) * 2.2, sin(angle) * 2.2, uTime * 0.03));
  float above = max(r - uDisc, 0.0) / (1.0 - uDisc);
  float falloff = exp(-above * (5.2 - 3.0 * streamers)) * (1.0 - r) * 1.1;
  vec3 color = mix(uCool, uHot, exp(-above * 9.0));
  gl_FragColor = vec4(color * falloff * 0.85 * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
