import { noiseGlsl } from '@/render/shaders/common.ts';

/** The orbit of a planet whose place on it nobody knows: evenly bright, unlike in lines.ts. */
export const ringFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
void main() {
  gl_FragColor = vec4(uColor * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A ball around the whole shell. Its far side is drawn, so that it works from inside too. */
export const shellVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRay = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/**
 * Gas thrown off by a dying star. Lengths are in radii of the shell. The light is added up along each line of
 * sight, so the rim is brighter than the middle.
 */
export const shellFragment = /* glsl */ `
precision highp float;
/** Centre of the shell, relative to the camera. */
uniform vec3 uCenter;
uniform float uStrength;
/** 0 = lit from inside, 1 = glows by itself. */
uniform float uGlow;
varying vec3 vRay;
${noiseGlsl}
const int STEPS = 28;

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float gap = dot(uCenter, uCenter) - along * along;
  if (gap >= 1.0) discard;
  float reach = sqrt(1.0 - gap);
  float from = max(0.0, along - reach);
  float size = (along + reach - from) / float(STEPS);
  if (size <= 0.0) discard;
  // Starting each line of sight elsewhere hides the steps.
  float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = length(p);
    vec3 way = p / max(r, 1e-4);
    float lumps = valueNoise(way * 3.1 + 4.0) * 0.6 + valueNoise(way * 8.3 + r * 3.0) * 0.4;
    // No shell is perfectly round.
    float edge = r + 0.16 * (valueNoise(way * 1.7 + 9.0) - 0.5);
    float gas = smoothstep(0.52, 0.74, edge) * (1.0 - smoothstep(0.8, 0.93, edge));
    gas *= smoothstep(0.22, 0.85, lumps);
    float haze = 0.06 * (1.0 - smoothstep(0.3, 0.9, r));
    // Oxygen glows green further in, hydrogen red further out.
    vec3 glowing = mix(vec3(0.16, 0.85, 0.66), vec3(0.95, 0.24, 0.27), smoothstep(0.66, 0.84, edge));
    vec3 dusty = vec3(0.6, 0.34, 0.18) * 0.55;
    sum += mix(dusty, glowing, uGlow) * (gas + haze) * size;
  }
  gl_FragColor = vec4(sum * uStrength, 1.0);
}
`;
