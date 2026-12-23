import { noiseGlsl } from '@/render/shaders/common.ts';

/** Seconds after the first touch at which the water is thrown up, and how hard. The capsule bobs, so it comes again. */
export const BURSTS = [
  [0, 1],
  [2.35, 0.34],
  [4.75, 0.17],
] as const;

const burstsGlsl = /* glsl */ `
#define GRAVITY 9.81
const vec2 BURSTS[${BURSTS.length}] = vec2[${BURSTS.length}](${BURSTS.map(([at, push]) => `vec2(${at.toFixed(2)}, ${push.toFixed(2)})`).join(', ')});
`;

/** Light on white water, for all parts of a splash. */
const lightGlsl = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunlight;
uniform vec3 uSkylight;
vec3 whiteWater(float facing) {
  return uSkylight * 1.15 + uSunlight * (0.35 + 0.65 * clamp(facing, 0.0, 1.0));
}
`;

/**
 * The curtain of water that a capsule throws up around itself. `position` holds the way around it from 0 to 1, and from
 * the rim of the curtain, which left first, to its foot. Every part of it flies like a stone. Places are in m: up, east
 * and north.
 */
export const curtainVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uAge;
uniform float uRadius;
uniform int uBurst;
/** The second curtain is lower and flies further out. */
uniform float uLow;
varying vec2 vAlong;
varying float vFlown;
varying vec3 vOut;
varying float vHigh;
${noiseGlsl}
${burstsGlsl}
void main() {
  vec2 burst = BURSTS[uBurst];
  float angle = 6.28318530718 * position.x;
  vec2 way = vec2(cos(angle), sin(angle));
  float own = float(uBurst) * 7.0 + 3.0 * uLow;
  // Fingers of all sizes, because no part of the rim is thrown as hard as the next.
  float wide = valueNoise(vec3(way * 1.7, own));
  float fine = valueNoise(vec3(way * 7.0, own + 2.0));
  float drops = valueNoise(vec3(way * 23.0, own + 5.0));
  float age = uAge - burst.x - 0.5 * position.y;
  float push = burst.y * (1.0 - 0.72 * position.y);
  float up = sqrt(push) * mix(5.2 + 4.6 * wide + 2.6 * fine + 1.6 * drops, 2.8 + 2.2 * wide + 1.8 * fine + drops, uLow);
  float reach = sqrt(push) * mix(1.5 + 1.9 * fine, 4.2 + 3.0 * wide + 1.2 * fine, uLow);
  float flown = max(age, 0.0);
  float height = up * flown - 0.5 * GRAVITY * flown * flown;
  float reach = uRadius * 0.96 + reach * (1.0 - exp(-0.5 * flown)) / 0.5;
  vHigh = height;
  vFlown = flown * GRAVITY / (2.0 * up);
  vAlong = vec2(position.x, position.y);
  vOut = normalize(mat3(modelMatrix) * vec3(0.25, way));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(max(height, -0.4), way * reach, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const curtainFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uAge;
uniform int uBurst;
varying vec2 vAlong;
varying float vFlown;
varying vec3 vOut;
varying float vHigh;
${noiseGlsl}
${lightGlsl}
void main() {
  if (vFlown <= 0.0 || vHigh < -0.35) discard;
  float angle = 6.28318530718 * vAlong.x;
  vec3 around = vec3(cos(angle), sin(angle), 0.0);
  // Threads of water, drawn out along their way, with holes that grow until only drops are left.
  float threads = fractalNoise(around * 11.0 + vec3(0.0, 0.0, 2.2 * vAlong.y + 5.0 * float(uBurst)));
  float beads = fractalNoise(around * 31.0 + vec3(0.0, 0.0, 9.0 * vAlong.y - 1.5 * uAge));
  float cloth = 0.6 * threads + 0.55 * beads;
  float torn = mix(0.3, 0.76, smoothstep(0.0, 1.0, vFlown + 0.35 * (1.0 - vAlong.y)));
  float cover = smoothstep(torn - 0.07, torn + 0.1, cloth);
  cover *= smoothstep(-0.35, 0.0, vHigh) * smoothstep(0.0, 0.05, vFlown);
  if (cover < 0.02) discard;
  float facing = dot(vOut, uSun);
  // Where it is still one sheet, light shines through it, blue and green.
  float solid = smoothstep(torn + 0.02, torn + 0.3, cloth);
  vec3 tone = mix(vec3(1.0), vec3(0.62, 0.84, 0.9), 0.75 * (1.0 - solid) + 0.25 * (1.0 - smoothstep(0.0, 0.5, vFlown)));
  vec3 color = tone * whiteWater(0.35 + 0.65 * facing) * (0.62 + 0.75 * beads);
  gl_FragColor = vec4(color, 0.92 * cover);
  #include <logdepthbuf_fragment>
}
`;

/** Drops that fly off, as little streaks. `aDrop`: which one it is, as four random numbers, and `aBurst` when. */
export const dropsVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aDrop;
attribute float aBurst;
uniform float uAge;
uniform float uRadius;
varying vec2 vCorner;
varying float vSeen;
${burstsGlsl}
void main() {
  vec2 burst = BURSTS[int(aBurst)];
  float age = uAge - burst.x - 0.32 * aDrop.w * aDrop.w;
  float angle = 6.28318530718 * aDrop.x;
  vec2 way = vec2(cos(angle), sin(angle));
  float push = sqrt(burst.y);
  float up = push * (3.0 + 9.5 * aDrop.y * (0.5 + 0.5 * aDrop.z));
  float reach = push * (0.9 + 6.5 * aDrop.z * aDrop.z);
  // The air slows them down.
  float slower = exp(-0.35 * age);
  float height = up * age - 0.5 * GRAVITY * age * age;
  vec3 place = vec3(height, way * (uRadius + reach * (1.0 - slower) / 0.35));
  vec3 speed = vec3(up - GRAVITY * age, way * reach * slower);
  vSeen = step(0.0, age) * step(-0.05, height);
  float size = 0.022 + 0.075 * fract(aDrop.w * 17.0) * fract(aDrop.y * 31.0);
  vec4 middle = viewMatrix * modelMatrix * vec4(place, 1.0);
  vec2 along = (viewMatrix * modelMatrix * vec4(speed, 0.0)).xy;
  float fast = length(along);
  vec2 ahead = fast > 0.0 ? along / fast : vec2(0.0, 1.0);
  float scale = length(modelMatrix[0].xyz);
  // Not thinner than a sample of the picture, or it would flicker.
  float least = 0.0011 * -middle.z;
  float half_ = max(size * scale, least);
  vCorner = position.xy;
  float long_ = half_ + 0.017 * fast;
  middle.xy += ahead * position.y * long_ + vec2(-ahead.y, ahead.x) * position.x * half_;
  gl_Position = vSeen > 0.5 ? projectionMatrix * middle : vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const dropsFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vCorner;
varying float vSeen;
${lightGlsl}
void main() {
  float away = dot(vCorner, vCorner);
  if (vSeen < 0.5 || away > 1.0) discard;
  gl_FragColor = vec4(whiteWater(0.75) * 1.05, 0.95 * (1.0 - away * away));
  #include <logdepthbuf_fragment>
}
`;

/** How far out the foam and the spray are drawn, m. */
export const WATER_REACH = 48;

/**
 * Slopes of the waves that a capsule and the wind of helicopters make, for the shader of the sea. Lengths are in m, and
 * `uStir` holds places relative to the camera, km: first that of the capsule, with the seconds since it touched the
 * water, and then those of two helicopters, with how hard they blow.
 */
export const stirGlsl = /* glsl */ `
uniform vec4 uStir[3];
uniform float uStirRadius;
${burstsGlsl}
/**
 * Rings run away from something that falls into deep water. Long waves are faster than short ones, so that they sort
 * themselves out (Cauchy and Poisson).
 */
float rings(float r, float age, float push) {
  if (age <= 0.02) return 0.0;
  float number = GRAVITY * age * age / (4.0 * r * r);
  // A capsule cannot make waves much shorter or longer than itself.
  float size = number * uStirRadius;
  float high = 0.34 * push * size * exp(-0.32 * size * size) * smoothstep(0.0, 0.7, age) * exp(-0.03 * age) / sqrt(1.0 + 0.12 * r);
  return high * number * sin(number * r);
}

/** @param at relative to the camera, km, and span the width of a sample, km */
vec2 stirred(vec3 at, vec3 east, vec3 north, float span) {
  vec2 slope = vec2(0.0);
  if (uStir[0].w > 0.0 && uStir[0].w < 60.0) {
    vec3 off = (at - uStir[0].xyz) * 1000.0;
    vec2 place = vec2(dot(off, east), dot(off, north));
    float r = max(length(place), 0.4);
    vec2 way = place / r;
    // Nothing in the sea is an even circle: other waves push them about, and break them up.
    float uneven = r * (0.94 + 0.12 * valueNoise(vec3(way * 2.4, 0.3 * uStir[0].w)));
    float broken = 0.25 + 1.4 * valueNoise(vec3(place * 0.16, 0.25 * uStir[0].w));
    float sum = 0.0;
    for (int i = 0; i < ${BURSTS.length}; i++) sum += rings(uneven, uStir[0].w - BURSTS[i].x, BURSTS[i].y);
    slope += way * sum * broken * (1.0 - smoothstep(60.0, 140.0, r));
  }
  // The wind presses the water flat, and blows ripples away to all sides.
  for (int i = 1; i < 3; i++) {
    if (uStir[i].w <= 0.0) continue;
    vec3 off = (at - uStir[i].xyz) * 1000.0;
    vec2 place = vec2(dot(off, east), dot(off, north));
    float r = max(length(place), 0.4);
    float where = smoothstep(1.0, 6.0, r) * (1.0 - smoothstep(12.0, 27.0, r)) * uStir[i].w * (1.0 - smoothstep(0.0004, 0.0012, span));
    if (where <= 0.0) continue;
    float bend = valueNoise(vec3(place * 0.35, 0.4 * uTime)) * 5.0;
    slope += place / r * where * (0.26 * sin(3.4 * r - 15.0 * uTime + bend) + 0.16 * sin(7.9 * r - 27.0 * uTime + 1.7 * bend));
  }
  return slope;
}
`;

/** Foam and spray on the water around a capsule: `position` lies on a disc, from its middle to 1. */
export const surfaceVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vPlace;
void main() {
  vPlace = position.yz * ${WATER_REACH.toFixed(1)};
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(0.03, vPlace, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const surfaceFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler3D uNoise;
uniform float uAge;
uniform float uRadius;
uniform float uClock;
/** Where each helicopter blows down on the water, m to the east and north, and how hard. */
uniform vec3 uWash[2];
uniform vec3 uUp;
uniform vec3 uEast;
uniform vec3 uNorth;
varying vec2 vPlace;
${noiseGlsl}
${lightGlsl}

/**
 * Foam: bubbles that lie close together at first and hide the water, and then drift apart into a lace.
 * @param old from 0 for fresh foam to 1 for the last of it
 */
float foam(vec2 at, float old, float slow) {
  vec4 large = textureLod(uNoise, vec3(at / 26.0, 0.021 * slow), 0.0);
  vec2 bent = at + 1.5 * (large.rg - 0.5);
  float wide = textureLod(uNoise, vec3(bent / 13.0, 0.03 * slow + 0.3), 0.0).b;
  float fine = textureLod(uNoise, vec3(bent / 4.6 + 0.4, 0.05 * slow + 0.7), 0.0).b;
  float threads = max(1.0 - smoothstep(0.0, mix(1.1, 0.1, old), wide), 0.8 * (1.0 - smoothstep(0.0, mix(1.0, 0.07, old), fine)));
  // It lasts longer in some places than in others.
  return threads * smoothstep(0.75 * old - 0.05, 0.75 * old + 0.3, 0.2 + large.r);
}

void main() {
  float r = max(length(vPlace), 0.05);
  vec2 way = vPlace / r;

  // Foam spreads quickly while the water comes down, and slowly after that.
  float cover = 0.0;
  float bubbles = 0.0;
  if (uAge > 0.0) {
    float grown = 1.0 - exp(-uAge / 0.9);
    float edge = uRadius * (1.0 + 1.9 * grown) + 0.55 * sqrt(uAge);
    float uneven = 0.6 + 0.62 * valueNoise(vec3(way * 1.6, 3.0)) + 0.5 * (valueNoise(vec3(way * 5.0, 8.0 + 0.04 * uAge)) - 0.35);
    float share = r / (edge * uneven);
    float old = clamp(1.0 - exp(-(uAge - 1.0) / 22.0), 0.0, 1.0);
    float body = 1.0 - smoothstep(0.5, 1.1, share + 0.4 * (valueNoise(vec3(vPlace * 1.1, 0.3 * uAge)) - 0.5));
    // It is carried along as it spreads.
    vec2 carried = vPlace * (1.0 + 0.7 * exp(-uAge / 1.6)) + 0.12 * uAge;
    cover = body * foam(carried, old, uAge) * (1.0 - smoothstep(120.0, 420.0, uAge));
    // Fresh foam is torn into streaks that run outwards, with water between them.
    float fresh = exp(-uAge / 7.0);
    float reach = r * (0.4 + 0.5 * exp(-uAge / 1.6));
    float streaks = textureLod(uNoise, vec3(way * 0.55 + 0.03 * reach, 0.045 * reach - 0.02 * uAge), 0.0).r;
    float churned = textureLod(uNoise, vec3(carried / 5.5, 0.16 * uAge), 0.0).r;
    float froth = mix(churned, 0.5 * (streaks + churned), fresh);
    cover *= mix(1.0, smoothstep(0.36, 0.5, froth + 0.26 * smoothstep(0.75, 0.2, share)), 0.9 - 0.6 * old);
    // Air that was dragged down turns the water around it a pale green.
    bubbles = (1.0 - smoothstep(0.45, 1.5, share)) * exp(-uAge / 9.0) * smoothstep(0.1, 0.8, uAge);
    // Drops strike it further out.
    float rain = smoothstep(0.35, 0.9, uAge) * (1.0 - smoothstep(1.9, 3.2, uAge)) * (1.0 - smoothstep(6.0, 13.0, r));
    if (rain > 0.0) {
      vec3 cell = vec3(floor(vPlace * 3.2), floor(uAge * 9.0));
      vec2 off = fract(vPlace * 3.2) - 0.5;
      cover = max(cover, step(0.86, hash3(cell + 3.1)) * rain * (1.0 - smoothstep(0.1, 0.3, length(off))));
    }
  }

  // The wind of the helicopters blows spray away to all sides.
  for (int i = 0; i < 2; i++) {
    float hard = uWash[i].z;
    if (hard <= 0.0) continue;
    vec2 off = vPlace - uWash[i].xy;
    float away = max(length(off), 0.1);
    vec2 outward = off / away;
    float where = smoothstep(1.0, 6.0, away) * (1.0 - smoothstep(11.0, 24.0, away)) * hard;
    if (where <= 0.0) continue;
    float streaks = fractalNoise(vec3(outward * 9.0, 0.55 * away - 4.2 * uClock));
    cover = max(cover, where * 0.85 * smoothstep(0.5, 0.72, streaks));
  }

  float high = dot(uUp, uSun);
  // It heaps up here and there: the side that faces the sunlight is brighter.
  vec2 lit = vec2(dot(uEast, uSun), dot(uNorth, uSun));
  vec3 lump = vec3(vPlace / 4.2, 0.13 * uAge);
  float here = textureLod(uNoise, lump, 0.0).r;
  float there = textureLod(uNoise, lump + vec3(0.05 * normalize(lit + 1e-4), 0.0), 0.0).r;
  float beads = textureLod(uNoise, vec3(vPlace / 1.3, 0.2 * uAge), 0.0).g;
  float shade = clamp(0.62 + 0.35 * here + 2.6 * (here - there) + 0.6 * (beads - 0.35), 0.34, 1.15);
  vec3 white = whiteWater(high) * vec3(0.86, 0.95, 1.0) * shade;
  vec3 green = (uSkylight + 0.7 * uSunlight * max(0.0, high)) * vec3(0.24, 0.62, 0.66);
  float pale = 0.55 * bubbles;
  float alpha = cover + pale * (1.0 - cover);
  vec3 color = mix(green, white, cover / max(1e-3, alpha));
  alpha *= 1.0 - smoothstep(${(0.72 * WATER_REACH).toFixed(1)}, ${(0.98 * WATER_REACH).toFixed(1)}, r);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(color, alpha);
  #include <logdepthbuf_fragment>
}
`;
