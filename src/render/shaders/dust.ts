import { noiseGlsl } from '@/render/shaders/common.ts';

/** Dust that an engine blows away over the ground. `position` is on a flat ring, with its radius from 0 to 1. */
export const dustVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uReach;
uniform float uSlope;
varying vec2 vPlace;
void main() {
  float r = length(position.yz);
  vPlace = position.yz;
  // A sheet that rises slowly on its way out.
  vec4 world = modelMatrix * vec4(position.x + uReach * r * uSlope, position.yz * uReach, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const dustFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uFlown;
uniform float uPower;
uniform float uSunlight;
varying vec2 vPlace;
${noiseGlsl}
void main() {
  float r = length(vPlace);
  vec2 way = vPlace / max(r, 1e-4);
  // Long streaks that race outwards, some of them denser than others.
  float streaks = fractalNoise(vec3(way * 17.0, 3.4 * r - uFlown));
  float fine = valueNoise(vec3(way * 60.0, 9.0 * r - 2.7 * uFlown));
  float gusts = valueNoise(vec3(way * 2.5, 1.3 * r - 0.6 * uFlown));
  float dense = smoothstep(0.3, 0.95, streaks + 0.35 * fine) * (0.35 + 0.8 * gusts);
  float shape = smoothstep(0.015, 0.09, r) * pow(1.0 - r, 1.8);
  float hidden = clamp(1.25 * dense * shape * uPower, 0.0, 0.6);
  gl_FragColor = vec4(vec3(0.47, 0.455, 0.435) * (0.12 + uSunlight), hidden);
  #include <logdepthbuf_fragment>
}
`;
