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
/** 1 for the wreckage of a supernova, which is torn into threads. */
uniform float uWreck;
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
    vec3 seen = mix(dusty, glowing, uGlow) * (gas + haze);
    if (uWreck > 0.5) {
      // Threads: where noise crosses its middle value. They reach further in than the rim.
      vec3 bent = p * 5.5 + 2.2 * valueNoise(p * 2.3);
      float web = 1.0 - smoothstep(0.0, 0.07, abs(valueNoise(bent + 11.0) - 0.5));
      float knots = 0.35 + 1.3 * valueNoise(p * 9.0);
      float bulk = smoothstep(0.3, 0.72, edge) * (1.0 - smoothstep(0.86, 0.95, edge));
      vec3 hues = mix(vec3(0.25, 0.9, 0.62), vec3(1.0, 0.36, 0.13), smoothstep(0.38, 0.62, valueNoise(p * 2.0 + 5.0)));
      vec3 inner = vec3(0.24, 0.42, 1.0) * 0.3 * (1.0 - smoothstep(0.1, 0.75, edge));
      seen = hues * web * knots * bulk * 2.1 + inner + hues * 0.1 * bulk;
    }
    sum += seen * size;
  }
  gl_FragColor = vec4(sum * uStrength, 1.0);
}
`;

/** A cone of radio waves, which nobody could really see from the side. */
export const beamVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying float vAlong;
varying vec3 vNormalWorld;
varying vec3 vRelative;
void main() {
  vAlong = position.y;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = mat3(modelMatrix) * normal;
  vRelative = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const beamFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uLength;
uniform float uStrength;
varying float vAlong;
varying vec3 vNormalWorld;
varying vec3 vRelative;
void main() {
  // Soft at the edges of the cone, and fading outwards.
  float facing = pow(abs(dot(normalize(vNormalWorld), normalize(vRelative))), 1.7);
  float fade = pow(1.0 - vAlong / uLength, 1.4);
  gl_FragColor = vec4(vec3(0.45, 0.62, 1.0) * facing * fade * 0.75 * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
