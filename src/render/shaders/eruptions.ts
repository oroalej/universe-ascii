import { noiseGlsl } from '@/render/shaders/common.ts';

/** From dark red over orange to white-hot, as the pictures of the Sun in ultraviolet are coloured. */
const fireGlsl = /* glsl */ `
vec3 fire(float heat) {
  vec3 color = mix(vec3(0.75, 0.08, 0.02), vec3(1.25, 0.42, 0.06), smoothstep(0.0, 0.5, heat));
  return mix(color, vec3(1.5, 1.2, 0.75), smoothstep(0.5, 1.0, heat));
}
`;

/** Bends a cloud out of its perfect shape. `place` is in distances of its front. */
const kinkGlsl = /* glsl */ `
vec3 kink(vec3 place, float seed) {
  float r = length(place);
  vec3 at = place * 2.6 + vec3(seed, seed * 1.3, seed * 0.7);
  vec3 off = vec3(valueNoise(at), valueNoise(at + 31.7), valueNoise(at + 67.3)) - 0.5;
  // One side usually runs ahead of the other.
  float ahead = 1.0 + 0.2 * sin(seed * 9.0) * place.x;
  return place * ahead + off * vec3(0.4, 0.25, 0.4) * r * smoothstep(0.1, 0.7, r);
}
`;

/**
 * A curtain of plasma that stands on the Sun. `position` is a grid: along it from -1 to 1, up from 0 to
 * 1, and which of a few sheets behind each other it belongs to, from -1 to 1. Lengths are in radii.
 */
export const prominenceVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uLength;
uniform float uHeight;
uniform float uLift;
uniform float uSeed;
varying vec2 vPlace;
varying vec3 vWorld;
varying float vSheet;
${noiseGlsl}
void main() {
  float along = position.x;
  // No two arches are alike: the top is ragged, and the foot meanders.
  float ragged = 0.55 + 0.75 * valueNoise(vec3(along * 3.0 + uSeed, uSeed * 1.7, 0.0));
  float arch = pow(max(0.0, 1.0 - along * along), 0.4);
  float height = position.y * uHeight * arch * ragged;
  float meander = 0.22 * uLength * (valueNoise(vec3(along * 1.4 + uSeed * 2.3, 0.0, uSeed)) - 0.5);
  float lean = 0.5 * height * (valueNoise(vec3(along * 2.0, position.y * 1.5, uSeed * 3.1)) - 0.5);
  float across = meander + lean + position.z * (0.008 + 0.1 * height);
  // Once it has come loose, the middle rises first and the feet stay behind.
  height += uLift * arch;
  float angle = along * uLength * 0.5;
  vec3 place = vec3(sin(angle) * (1.0 + height), cos(angle) * (1.0 + height), across);
  vec4 world = modelMatrix * vec4(place, 1.0);
  vPlace = position.xy;
  vSheet = position.z;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const prominenceFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uLength;
uniform float uHeight;
uniform float uSeed;
uniform float uTime;
uniform float uStrength;
uniform vec3 uSun; // middle of the Sun from the camera
uniform float uRadius;
varying vec2 vPlace;
varying vec3 vWorld;
varying float vSheet;
${noiseGlsl}${fireGlsl}
void main() {
  // Hanging threads, with knots of plasma that run along and down them.
  float along = vPlace.x * uLength * 26.0;
  float up = vPlace.y * uHeight * 26.0;
  float threads = valueNoise(vec3(along * 2.6 + up * 0.5, up * 0.7 + uTime * 0.6, uSeed + vSheet));
  float knots = fractalNoise(vec3(along * 0.9 - uTime * 0.35, up * 1.6 + uTime, uSeed * 2.0 + vSheet));
  float body = smoothstep(0.32, 0.72, 0.55 * threads + 0.75 * knots);
  float edge = smoothstep(1.0, 0.6, vPlace.y) * smoothstep(1.0, 0.8, abs(vPlace.x));
  float light = body * edge * uStrength;
  // Whether the hot surface is behind it. It is cooler, and takes light away there.
  vec3 ray = normalize(vWorld);
  float nearest = length(uSun - ray * dot(uSun, ray)) / uRadius;
  float disc = smoothstep(1.0, 0.985, nearest);
  vec3 color = fire(0.25 + 0.6 * body) * light;
  gl_FragColor = vec4(color * mix(1.3, 0.1, disc), light * mix(0.75, 0.62, disc));
  #include <logdepthbuf_fragment>
}
`;

/** A patch on the ground around a flare. `position.xy` runs from -1 to 1. */
export const flareVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uSize; // radii
varying vec2 vPlace;
void main() {
  vPlace = position.xy;
  vec2 ground = position.xy * uSize;
  vec3 place = normalize(vec3(ground.x, 1.0, ground.y)) * 1.003;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const flareFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uLight;
uniform float uSpread; // how far the two ribbons have moved apart, 0 to 1
uniform float uSeed;
varying vec2 vPlace;
${noiseGlsl}
void main() {
  float r = length(vPlace);
  if (r >= 1.0) discard;
  // Two bright ribbons at the feet of the loops, in a glow.
  float bend = 0.16 * (valueNoise(vec3(vPlace.x * 4.0, uSeed, 0.0)) - 0.5);
  float off = abs(vPlace.y - bend) - mix(0.05, 0.22, uSpread);
  float ends = smoothstep(0.75, 0.35, abs(vPlace.x));
  float ribbons = exp(-off * off * 220.0) * ends;
  float glow = pow(1.0 - r, 2.5);
  vec3 color = vec3(1.5, 1.3, 0.95) * (ribbons * 1.6 + glow * 1.5 * uLight);
  gl_FragColor = vec4(color * uLight, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The glare of a flare, facing the camera. `position.xy` runs from -1 to 1. */
export const glareVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uSize; // km
varying vec2 vPlace;
void main() {
  vPlace = position.xy;
  vec4 center = viewMatrix * modelMatrix * vec4(0.0, 1.03, 0.0, 1.0);
  center.xy += position.xy * uSize;
  gl_Position = projectionMatrix * center;
  #include <logdepthbuf_vertex>
}
`;

export const glareFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uLight;
uniform float uSeed;
varying vec2 vPlace;
${noiseGlsl}
void main() {
  float r = length(vPlace);
  if (r >= 1.0) discard;
  vec2 toward = vPlace / max(r, 1e-3);
  // Jets of different length instead of a round ball.
  float jets = valueNoise(vec3(toward * 3.5, uSeed)) * 0.6 + valueNoise(vec3(toward * 9.0, uSeed)) * 0.4;
  float light = exp(-r * mix(11.0, 3.2, jets * jets)) * (1.0 - r);
  vec3 color = mix(vec3(1.2, 0.45, 0.1), vec3(1.6, 1.4, 1.05), smoothstep(0.15, 0.6, light));
  gl_FragColor = vec4(color * light * uLight, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Loops over a flare. `position` holds the way along a loop from 0 to 1, the place of the loop in the
 * row from -1 to 1, and its size next to the largest.
 */
export const loopVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uHeight; // radii
uniform float uSeed;
varying float vAlong;
varying float vRow;
varying float vSize;
void main() {
  float turn = position.x * 3.14159265;
  float row = position.y;
  float uneven = 0.8 + 0.35 * sin(row * 7.0 + uSeed * 5.0) * sin(row * 3.0 + uSeed);
  float size = uHeight * position.z * uneven;
  float slant = 0.35 * cos(turn) * size;
  vec3 ground = vec3(row * uHeight * 1.7 + slant, 1.0, -cos(turn) * size * 0.75 + 0.15 * uHeight * sin(row * 3.0 + uSeed));
  vec3 place = normalize(ground) * (1.0 + sin(turn) * size);
  vAlong = position.x;
  vRow = row;
  vSize = position.z;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const loopFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uLight;
uniform float uHeat;
uniform float uTime;
varying float vAlong;
varying float vRow;
varying float vSize;
void main() {
  // Hot at first and in the highest loops. Cooled plasma rains down to both feet.
  vec3 color = mix(vec3(1.2, 0.45, 0.1), vec3(1.5, 1.2, 0.7), clamp(uHeat + vSize * 0.5 - 0.2, 0.0, 1.0));
  float fall = abs(vAlong - 0.5) * 2.0;
  float rain = smoothstep(0.7, 1.0, fract(fall * 1.3 - uTime * 0.8 + vRow * 5.3 + vSize * 2.1));
  gl_FragColor = vec4(color * uLight * (0.7 + 0.9 * rain), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The skin of a cloud. Positions are in distances of its front from the middle of the Sun. */
export const cloudVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vPlace;
uniform float uSeed;
uniform float uTime;
${noiseGlsl}${kinkGlsl}
float dents(vec3 place) {
  vec3 at = place * 4.5 + vec3(uSeed, uSeed * 1.7, uTime * 0.05);
  return valueNoise(at) + 0.5 * valueNoise(at * 2.3) - 0.75;
}
void main() {
  // The skin is dented and torn by the wind that it runs into.
  float size = 0.17 * smoothstep(0.05, 0.6, length(position));
  float dent = dents(position);
  vec3 place = kink(position, uSeed) + normal * dent * size;
  float aside = 0.03;
  vec3 slope = vec3(dents(position + vec3(aside, 0.0, 0.0)), dents(position + vec3(0.0, aside, 0.0)),
    dents(position + vec3(0.0, 0.0, aside))) - dent;
  slope *= size / aside;
  vPlace = place;
  vec4 world = modelMatrix * vec4(place, 1.0);
  vNormalWorld = mat3(modelMatrix) * normalize(normal - (slope - dot(slope, normal) * normal));
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const cloudFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
uniform float uSeed;
uniform float uTime;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vPlace;
${noiseGlsl}
void main() {
  float facing = abs(dot(normalize(vNormalWorld), normalize(vToCamera)));
  float rim = pow(1.0 - facing, 1.5);
  float r = length(vPlace);
  vec3 toward = vPlace / max(r, 1e-4);
  // Streaks that point away from the Sun, and billows that change on the way.
  float streaks = valueNoise(toward * 34.0 + uSeed) * 0.6 + valueNoise(toward * 71.0 - uSeed) * 0.4;
  float billows = fractalNoise(vPlace * 7.0 + vec3(uSeed, uTime * 0.12, 0.0));
  float plasma = smoothstep(0.38, 0.75, 0.5 * streaks + 0.65 * billows);
  // Gas piles up in front, and the legs are thin.
  float front = smoothstep(0.2, 0.95, r);
  float light = (0.1 + rim * 0.9) * (0.06 + 1.35 * plasma) * (0.05 + 0.95 * front * front);
  vec3 color = mix(vec3(0.7, 0.1, 0.03), vec3(1.2, 0.62, 0.25), plasma * front);
  gl_FragColor = vec4(color * light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The bright core of a cloud, a tube of twisted threads: what used to hang over the ground. */
export const coreVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aThread; // place along the cloud from -1 to 1, and angle around it
uniform float uSeed;
varying vec2 vThread;
varying float vFar;
${noiseGlsl}${kinkGlsl}
void main() {
  vThread = aThread;
  vFar = length(position);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(kink(position, uSeed), 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const coreFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
uniform float uSeed;
uniform float uTime;
uniform float uTwist;
varying vec2 vThread;
varying float vFar;
${noiseGlsl}${fireGlsl}
void main() {
  // Long threads, bent by eddies and torn into clumps that stream along them.
  vec2 eddy = vec2(valueNoise(vec3(vThread * vec2(5.0, 1.2), uSeed)),
    valueNoise(vec3(vThread * vec2(4.0, 1.7), uSeed + 5.0))) - 0.5;
  float turn = vThread.y - vThread.x * uTwist + eddy.x * 2.6;
  float along = vThread.x + eddy.y * 0.35;
  vec2 around = vec2(cos(turn), sin(turn));
  float fine = valueNoise(vec3(around * 7.0, along * 5.0 + uSeed));
  float clumps = fractalNoise(vec3(around * 1.8, along * 6.0 - sign(vThread.x) * uTime * 0.25 + uSeed));
  float body = smoothstep(0.45, 0.85, fine) * smoothstep(0.4, 0.62, clumps);
  // The legs stay bright longest, close to the ground.
  float light = body * smoothstep(0.0, 0.12, vFar) * uStrength;
  gl_FragColor = vec4(fire(0.1 + 0.75 * body) * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;
