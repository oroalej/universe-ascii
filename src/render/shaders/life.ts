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
/** How brightly a pulsar in the middle feeds the plasma around it. */
uniform float uPulsar;
uniform float uTime;
varying vec3 vRay;
${noiseGlsl}
const int STEPS = 28;
const int CORE_STEPS = 22;
/** How far the ring and the jets of a pulsar reach. */
const float CORE = 0.36;

/** Electrons and positrons from a pulsar: a ring around its equator, ripples that run out to it, and two jets. */
vec3 pulsarWind(vec3 ray, float along, float gap, float shift) {
  if (gap >= CORE * CORE) return vec3(0.0);
  float reach = sqrt(CORE * CORE - gap);
  float from = max(0.0, along - reach);
  float size = (along + reach - from) / float(CORE_STEPS);
  if (size <= 0.0) return vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < CORE_STEPS; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float wide = length(p.xy);
    float high = abs(p.z);
    float patchy = 0.45 + 1.1 * valueNoise(p * 26.0);
    float ring = exp(-(pow(wide - 0.22, 2.0) + high * high) / 0.0016) * patchy;
    float ripples = exp(-high * high / 0.0005) * smoothstep(0.05, 0.085, wide) * (1.0 - smoothstep(0.2, 0.25, wide))
      * pow(0.5 + 0.5 * sin(wide * 150.0 - uTime * 2.2), 3.0);
    // The jets bend a little, and get wider.
    vec2 bend = 0.05 * vec2(sin(high * 14.0 - uTime * 0.4), cos(high * 11.0)) * high * 4.0;
    float jet = length(p.xy - bend) / (0.012 + 0.07 * high);
    float jets = exp(-jet * jet) * smoothstep(0.0, 0.03, high) * (1.0 - smoothstep(0.14, 0.33, high)) * patchy;
    sum += (1.5 * ring + 1.3 * ripples + 1.7 * jets) * size;
  }
  return vec3(0.5, 0.68, 1.25) * sum * 11.0;
}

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
  if (uPulsar > 0.0) sum += pulsarWind(ray, along, gap, shift) * uPulsar;
  gl_FragColor = vec4(sum * uStrength, 1.0);
}
`;

/**
 * Plasma that streams away from a star. Lengths are in radii of the star, and the light is added up along each
 * line of sight, as in the shell above.
 */
export const windFragment = /* glsl */ `
precision highp float;
/** Middle of the star, relative to the camera. */
uniform vec3 uCenter;
/** How far out it is drawn. */
uniform float uReach;
/** The thin, fast wind of a hot star, and the cool, slow one of a giant. */
uniform float uFast;
uniform float uSlow;
uniform float uTime;
uniform vec3 uTint;
/** Clouds that a supergiant throws out: the way they go, and how much of their time is over, 0 to 1. */
uniform vec4 uClouds[3];
uniform float uThrown;
varying vec3 vRay;
${noiseGlsl}
const int STEPS = 11;

/** Clumps that move outwards without changing their pattern: noise over the sphere, for one shell after another. */
float clumps(vec3 way, float fine, float shell) {
  float at = floor(shell);
  float next = shell - at;
  // Numbers that stay small, however long it runs.
  float seed = mod(at, 97.0);
  return mix(valueNoise(way * fine + 7.3 * seed), valueNoise(way * fine + 7.3 * mod(seed + 1.0, 97.0)),
    next * next * (3.0 - 2.0 * next));
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float gap = dot(uCenter, uCenter) - along * along;
  if (gap >= uReach * uReach) discard;
  float reach = sqrt(uReach * uReach - gap);
  float from = max(0.0, along - reach);
  float to = along + reach;
  // The star hides what is behind it.
  if (gap < 1.0 && along > 0.0) to = min(to, along - sqrt(1.0 - gap));
  float size = (to - from) / float(STEPS);
  if (size <= 0.0) discard;
  float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
  vec3 cool = mix(vec3(0.75, 0.16, 0.05), uTint, 0.35);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = max(length(p), 1.0);
    vec3 way = p / r;
    float ends = 1.0 - smoothstep(0.45 * uReach, uReach, r);
    if (uFast > 0.0) {
      float lump = clumps(way, 11.0, r * 1.5 - uTime * 2.6);
      float streak = valueNoise(way * 24.0 + 3.0);
      float body = 0.03 + 1.5 * smoothstep(0.42, 0.85, 0.7 * lump + 0.4 * streak);
      sum += uTint * uFast * ends * pow(r, -1.6) * body * size;
    }
    if (uSlow > 0.0) {
      // Torn into wisps: noise that is bent by noise.
      vec3 at = p * 1.5 - way * uTime * 0.16;
      float bent = valueNoise(at * 0.8 + 5.0);
      float wisp = valueNoise(at * 1.5 + 2.6 * bent);
      float body = 0.02 + 1.25 * smoothstep(0.42, 0.85, 0.72 * wisp + 0.36 * bent);
      sum += cool * uSlow * ends * pow(r, -1.4) * body * size;
    }
    if (uThrown > 0.0) {
      for (int k = 0; k < 3; k++) {
        float age = uClouds[k].w;
        vec3 off = p - uClouds[k].xyz * (0.95 + 3.2 * age);
        float near = length(off) / (0.32 + 1.15 * age);
        if (near >= 1.0) continue;
        vec3 at = p * (3.2 - 1.6 * age) + 9.0 * float(k) - uClouds[k].xyz * uTime * 0.12;
        float rough = 0.6 * valueNoise(at) + 0.36 * valueNoise(at * 2.3 + 17.1);
        float body = smoothstep(0.1, 0.55, rough * (1.35 - near));
        vec3 glow = mix(vec3(1.3, 0.55, 0.14), vec3(0.7, 0.16, 0.05), smoothstep(0.0, 0.5, age));
        sum += glow * uThrown * body * smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.5) * 1.5 * size;
      }
    }
  }
  gl_FragColor = vec4(sum, 1.0);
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
