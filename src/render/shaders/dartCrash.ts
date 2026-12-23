import { chanceGlsl, turnedGlsl } from '@/render/shaders/cometCrash.ts';
import { noiseGlsl } from '@/render/shaders/common.ts';

/** Shaders for the spacecraft that hits an asteroid. Lengths are in metres, unless another unit is named. */

/** A craft that flies into the ground: what has reached it, or a boulder, is gone. */
const breaksGlsl = /* glsl */ `
/** 1 while it does. */
uniform float uBreaks;
/** The place: its axes as columns, and where it is from the camera, km. */
uniform mat3 uSiteAxes;
uniform vec3 uSiteAt;
`;

/** Spacecraft: smooth parts, crumpled foil and solar cells. */
export const craftVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aCover;
varying vec3 vColor;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vPart;
varying vec3 vHere;
flat varying float vCover;
${breaksGlsl}
void main() {
  vColor = color;
  vCover = aCover;
  vPart = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vHere = vec3(0.0, 0.0, 1e3);
  if (uBreaks > 0.0) {
    vHere = (world.xyz - uSiteAt) * uSiteAxes * 1000.0;
    // The ground stops its front, and what comes after pushes it aside.
    float low = smoothstep(0.9, -0.5, vHere.z) * uBreaks;
    vec2 aside = vHere.xy * (0.55 + 0.5 * sin(9.0 * position.x + 7.0 * position.y)) + 0.16 * sin(vec2(23.0, 19.0) * position.yx);
    vec3 push = vec3(aside * low * low, 0.35 * low) * exp(-0.12 * dot(vHere.xy, vHere.xy));
    vHere += push;
    world.xyz += uSiteAxes * push * 0.001;
  }
  vNormalWorld = mat3(modelMatrix) * normal;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const craftFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vPart;
flat varying float vCover;
uniform vec3 uSun;
/** Light that the ground or the Earth throws back, and where from. */
uniform vec3 uBackLight;
uniform vec3 uBackFrom;
/** Width of one solar cell, and how far a blanket has unrolled. */
uniform vec2 uCell;
uniform float uOpen;
uniform float uPresence;
varying vec3 vHere;
uniform float uBreaks;
/** Two boulders in its way: the middle and the radius of each, and which way it flies, all on the axes of the place. */
uniform vec4 uBlocks[2];
uniform vec3 uFlight;
${noiseGlsl}
/** How far a part is from what stops it, m: below zero, it has already hit that. */
float untilHit() {
  float torn = 0.34 * (valueNoise(vPart * 2.6) - 0.5) + 0.2 * (valueNoise(vPart * 8.0 + 5.0) - 0.5);
  float left = vHere.z - 0.05 + torn;
  for (int i = 0; i < 2; i++) {
    vec3 off = vHere - uBlocks[i].xyz;
    float past = dot(off, uFlight);
    float near = past > 0.0 ? sqrt(max(0.0, dot(off, off) - past * past)) : length(off);
    left = min(left, near - uBlocks[i].w + torn);
  }
  return left;
}
void main() {
  float left = uBreaks > 0.0 ? untilHit() : 1e3;
  if (left < 0.0) discard;
  vec3 normal = normalize(vNormalWorld);
  vec3 toCamera = normalize(vToCamera);
  vec3 color = vColor;
  float gloss = 18.0;
  float mirror = 0.35;
  // A shoebox of a spacecraft has smaller cells.
  float small = vCover > 2.5 ? 4.0 : 1.0;
  if (vCover > 1.5) {
    // Both faces show. The back of the blanket is plain.
    if (dot(normal, toCamera) < 0.0) normal = -normal;
    vec2 cell = small * vec2(vPart.x, vPart.y * (small > 1.0 ? 1.0 : uOpen)) / uCell;
    vec2 off = abs(fract(cell) - 0.5);
    float pixel = max(length(fwidth(cell)), 1e-4);
    float line = smoothstep(0.47 - 0.5 * pixel, 0.47 + 0.5 * pixel, max(off.x, off.y)) * smoothstep(1.0, 0.35, pixel);
    float own = valueNoise(vec3(floor(cell), 3.0));
    color = gl_FrontFacing ? mix(color * (0.8 + 0.5 * own), vec3(0.62, 0.6, 0.56), line) : vec3(0.4, 0.34, 0.27) * (0.9 + 0.2 * own);
    gloss = 60.0;
    mirror = gl_FrontFacing ? 0.16 : 0.04;
  } else if (vCover > 0.5) {
    vec3 bent = vec3(valueNoise(vPart * 9.0), valueNoise(vPart * 9.0 + 31.0), valueNoise(vPart * 9.0 + 57.0)) - 0.5;
    vec3 fine = vec3(valueNoise(vPart * 23.0 + 7.0), valueNoise(vPart * 23.0 + 71.0), valueNoise(vPart * 23.0 + 13.0)) - 0.5;
    normal = normalize(normal + 0.9 * bent + 0.5 * fine);
    gloss = 9.0;
    mirror = 0.7;
  }
  float sun = max(dot(normal, uSun), 0.0);
  float shine = pow(max(dot(reflect(-uSun, normal), toCamera), 0.0), gloss) * mirror;
  vec3 back = uBackLight * pow(0.5 + 0.5 * dot(normal, uBackFrom), 1.5);
  // Its torn edge is white hot, and the parts next to it glow.
  vec3 hot = vec3(4.0, 2.6, 1.5) * exp(-left / 0.05) + vec3(1.7, 0.55, 0.12) * exp(-left / 0.28);
  gl_FragColor = vec4((color * (0.09 + 0.92 * sun + back) + shine * mix(color, vec3(1.0), 0.5) + hot) * uPresence, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * What the impact did to the ground of Dimorphos. Hera saw a flat side with a raised rim and a long lump in the middle.
 * No sizes are published, so depth, rim and lump are drawn after the pictures.
 */
const craterGlsl = /* glsl */ `
/** The middle of the crater, on the axes of the asteroid, and where the long lump points. */
uniform vec3 uCraterWay;
uniform vec3 uLumpWay;
/** 0 before the impact, 1 for the crater that Hera found. */
uniform float uCrater;
vec3 dug(vec3 p) {
  if (uCrater <= 0.0) return p;
  float up = dot(p, uCraterWay);
  vec3 aside = p - up * uCraterWay;
  float away = length(aside);
  float along = dot(aside, uLumpWay);
  float across = length(aside - along * uLumpWay);
  float rough = valueNoise(p * 0.05 + 9.0) - 0.5 + 0.5 * (valueNoise(p * 0.13 + 4.0) - 0.5);
  // The floor cuts deeper into the round side as the crater grows.
  float floor_ = mix(86.0, 47.0, pow(uCrater, 0.7)) + 5.0 * rough;
  floor_ += 9.0 * smoothstep(46.0, 66.0, away + 9.0 * rough);
  floor_ -= 4.0 * smoothstep(34.0, 0.0, away);
  floor_ += 7.0 * uCrater * smoothstep(10.0, 1.5, across + 5.0 * rough) * smoothstep(31.0, 19.0, abs(along) + 6.0 * rough);
  return up > floor_ ? aside + floor_ * uCraterWay : p;
}
`;

/** Stones that lie on the ground, in the light only: blocks with flat sides that point anywhere, in several sizes. */
const stonesGlsl = /* glsl */ `
vec3 threeOf(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}
/** The slope of the side of a stone that a place on the ground lies on, and how deep in the stone it lies. */
vec4 stones(vec3 p, float share) {
  vec3 cell = floor(p);
  vec4 best = vec4(0.0);
  for (int i = 0; i < 27; i++) {
    vec3 at = cell + vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0;
    vec3 luck = threeOf(at);
    if (luck.x > share) continue;
    vec3 more = threeOf(at + 57.3);
    vec3 off = p - (at + 0.5 + 0.75 * (more - 0.5));
    vec3 half_ = (0.2 + 0.36 * luck.y) * vec3(1.0, 0.62 + 0.3 * more.x, 0.5 + 0.3 * more.y);
    if (dot(off, off) > 3.0 * half_.x * half_.x) continue;
    vec3 x = normalize(more.zxy - 0.5 + 1e-3);
    vec3 y = normalize(cross(x, luck.zyx - 0.41));
    vec3 z = cross(x, y);
    vec3 own = vec3(dot(off, x), dot(off, y), dot(off, z));
    vec3 side = sign(own);
    vec3 in_ = half_ - abs(own);
    // A block with its corners cut off.
    float corner = 0.72 * (half_.x + half_.y + half_.z) * 0.577 - dot(abs(own), vec3(0.577)) + 0.12 * half_.x;
    float deep = min(min(in_.x, min(in_.y, in_.z)), corner);
    if (deep <= best.w) continue;
    vec3 face = deep == corner ? 0.577 * (side.x * x + side.y * y + side.z * z) : deep == in_.x ? side.x * x : deep == in_.y ? side.y * y : side.z * z;
    best = vec4(face, deep);
  }
  return best;
}
`;

/** How much of the Sun reaches a place on an asteroid, or next to it: the other one can hide it. */
const sunFreeGlsl = /* glsl */ `
/** Towards the Sun on the axes of the asteroid. */
uniform vec3 uSunHere;
/** The other asteroid: where it is, and its axes as rows, each over half its length. */
uniform vec3 uOtherAt;
uniform mat3 uOther;
float sunFree(vec3 place) {
  vec3 from = uOther * (place - uOtherAt);
  vec3 way = uOther * uSunHere;
  float along = -dot(from, way) / dot(way, way);
  if (along <= 0.0) return 1.0;
  vec3 nearest = from + along * way;
  // The Sun is half a degree wide, so the edge of the shadow is soft.
  float soft = 0.004 * along * length(way) + 0.02;
  return smoothstep(1.0 - soft, 1.0 + soft, length(nearest));
}
`;

export const asteroidVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vGround;
varying vec3 vBefore;
varying vec3 vUp;
varying vec3 vToCamera;
${noiseGlsl}
#ifdef CRATER
${craterGlsl}
#endif
void main() {
  vec3 at = position;
  vec3 up = normal;
  #ifdef CRATER
    // The slope of the changed ground, from two neighbours.
    vec3 u = normalize(cross(up, vec3(0.31, 0.17, 0.93)));
    vec3 v = cross(up, u);
    at = dug(position);
    if (uCrater > 0.0) up = normalize(cross(dug(position + 1.6 * u) - at, dug(position + 1.6 * v) - at) + 1e-4 * up);
  #endif
  vBefore = position;
  vGround = at;
  vUp = up;
  vec4 world = modelMatrix * vec4(at, 1.0);
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const asteroidFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vGround;
varying vec3 vBefore;
varying vec3 vUp;
varying vec3 vToCamera;
/** Towards the camera on the same axes, km. */
uniform mat3 uToHere;
uniform float uSample;
/** How much ground stones cover away from the equator and at it. */
uniform vec2 uStony;
/** Size of the largest stones that are only drawn as light and shade, m. */
uniform float uLargest;
uniform float uFresh;
/** Light from the other asteroid. */
uniform float uBackLight;
/** Light and colour of the explosion, and where it is. */
uniform vec3 uFlash;
uniform vec3 uFlashAt;
uniform float uPresence;
/** The place that DART hits, and radius of the ground around it that is drawn more finely, m. */
uniform vec3 uSite;
uniform float uCut;
#ifdef PATCH
  /** Radius of the hole, and how much its ground glows. */
  uniform float uHole;
  uniform vec3 uHeat;
#endif
${noiseGlsl}
${stonesGlsl}
${sunFreeGlsl}
void main() {
  #ifdef CRATER
    if (uCut > 0.0 && distance(vBefore, uSite) < uCut) discard;
  #endif
  vec3 up = normalize(vUp);
  vec3 toCamera = normalize(uToHere * vToCamera);
  float away = length(vToCamera) * 1000.0;
  // Size of the smallest thing that the picture can show here.
  float finest = uSample * away / max(0.12, dot(up, toCamera));
  float high = smoothstep(0.1, 0.45, abs(normalize(vBefore).z));
  float share = mix(uStony.y, uStony.x, high);
  vec3 slope = vec3(0.0);
  float raised = 0.0;
  float size = uLargest;
    for (int i = 0; i < 6; i++) {
    float shown = smoothstep(1.2 * finest, 3.5 * finest, size) * smoothstep(400.0 * finest, 120.0 * finest, size);
    if (shown > 0.0) {
      vec4 stone = stones(vBefore / size + float(i) * 7.3, share);
      if (stone.w > 0.0) {
        // Smaller stones on top of larger ones.
        slope = mix(slope, stone.xyz, 0.85 * shown);
        raised = mix(raised, 0.6 * smoothstep(0.0, 0.12, stone.w), shown);
      } else raised -= 0.1 * shown;
    }
    size *= 0.36;
  }
  float grit = valueNoise(vBefore * 0.35) - 0.5 + 0.7 * (valueNoise(vBefore * 1.3) - 0.5);
  float fine = valueNoise(vBefore / max(0.05, 2.5 * finest) + 5.0) - 0.5;
  vec3 normal = normalize(up + 0.95 * (slope - up * dot(slope, up)) + 0.2 * (vec3(grit, fine, valueNoise(vBefore * 0.7 + 31.0) - 0.5)));
  float light = max(dot(normal, uSunHere), 0.0);
  float seen = max(dot(normal, toCamera), 0.12);
  // Dusty dark ground: almost as bright at the edge of the disc as in its middle.
  float sun = (0.86 * light + 0.34 * light / (light + seen)) * smoothstep(-0.12, 0.1, dot(up, uSunHere)) * sunFree(vGround);
  // Dark grey with a touch of red.
  vec3 stone = vec3(0.5, 0.46, 0.425) * (0.8 + 0.24 * grit + 0.32 * raised + 0.14 * fine);
  float changed = length(vGround - vBefore);
  stone *= 1.0 + 0.14 * smoothstep(0.5, 4.0, changed) + 0.1 * uFresh;
  vec3 toFlash = uFlashAt - vGround;
  float flashed = dot(uFlash, uFlash) > 0.0 ? max(0.0, 0.25 + dot(normal, normalize(toFlash))) / (1.0 + 0.1 * dot(toFlash, toFlash)) : 0.0;
  vec3 color = stone * (vec3(1.0, 0.97, 0.93) * sun + 0.03 + uBackLight * (0.5 + 0.5 * dot(normal, normalize(uOtherAt))) + uFlash * flashed);
  #ifdef PATCH
    float inside = distance(vGround, uSite) / max(uHole, 0.01);
    // Ground that was just torn open is brighter, and glows in its cracks.
    color *= 1.0 + 0.35 * smoothstep(1.7, 0.6, inside) * step(0.02, uHole);
    float crack = 1.0 - abs(2.0 * valueNoise(vGround * 5.0 / max(uHole, 0.3)) - 1.0);
    float finer = 1.0 - abs(2.0 * valueNoise(vGround * 13.0 / max(uHole, 0.3)) - 1.0);
    color += uHeat * (smoothstep(1.0, 0.1, inside) * (0.25 + crack * crack) + 1.3 * smoothstep(2.6, 0.9, inside) * (pow(crack, 14.0) + 0.6 * pow(finer, 10.0)));
  #endif
  gl_FragColor = vec4(color * uPresence, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Boulders that stand on the ground, and those that the impact throws out. */
export const boulderVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Where it lies, m on the axes of the asteroid, and its longest side. */
attribute vec4 aRock;
/** How fast it leaves, m/s. */
attribute vec3 aLeaves;
/** Seconds after the impact at which it does, and what it is: 0 lies there, 1 comes out of the ground, 2 breaks. */
attribute vec2 aStarts;
uniform float uSample;
/** Seconds since the impact. */
uniform float uSince;
varying vec3 vPlace;
varying vec3 vView;
varying vec3 vLuck;
varying float vShown;
/** How much of the Sun reaches the place where it lies. */
varying float vSunFree;
/** How much a boulder glows that was hit, and m from the middle of the strip that the solar array has hit. */
varying float vHot;
varying float vAside;
uniform vec3 uSite;
/** Across that strip, and against the flight of the craft, on the axes of the asteroid. */
uniform vec3 uStrip;
uniform vec3 uFront;
${sunFreeGlsl}
${chanceGlsl}
${turnedGlsl}
${noiseGlsl}
${craterGlsl}
void main() {
  int own = gl_InstanceID;
  vec3 luck = chance(vec2(float(own % 512), float(own / 512) + 17.5));
  float age = uSince - aStarts.x;
  bool flies = age > 0.0 && dot(aLeaves, aLeaves) > 0.0;
  vec3 middle = flies ? aRock.xyz + aLeaves * age : dug(aRock.xyz);
  vSunFree = sunFree(middle);
  if (!flies) vSunFree *= smoothstep(-0.12, 0.1, dot(normalize(aRock.xyz), uSunHere));
  float long_ = 0.5 * aRock.w;
  if (aStarts.y > 1.5) long_ *= uCrater > 0.0 ? 0.0 : 1.0 - smoothstep(0.8, 2.2, uSince / aStarts.x);
  else if (aStarts.y > 0.5) long_ *= smoothstep(0.0, 0.5, age / aStarts.x);
  // What lay inside the crater has gone.
  else if (!flies && distance(middle, aRock.xyz) > 3.0) long_ *= luck.y < 0.3 ? 0.6 : 0.0;
  vHot = aStarts.y > 1.5 && uSince > -0.0003 ? exp(-(uSince + 0.0003) / 0.0016) : 0.0;
  vec4 world = modelMatrix * vec4(middle, 1.0);
  float size = long_ * length(modelMatrix[0].xyz);
  float least = 0.55 * uSample * length(world.xyz);
  // Too close to the camera, a rock would fill the picture.
  vShown = flies ? min(1.0, size / least + 0.4) * smoothstep(2.0, 6.0, length(world.xyz) / max(size, 1e-12)) : smoothstep(0.5, 1.0, size / least);
  if (long_ <= 0.0) vShown = 0.0;
  size = flies ? max(size, least) : size;
  vec3 shape = vec3(1.0, 0.78, 0.62) + 0.22 * (luck.zxy - 0.5);
  float bulge = 0.74 + 0.6 * valueNoise(position * 1.2 + 40.0 * luck) - 0.2 * valueNoise(position * 2.7 + 23.0 * luck);
  mat3 axes = turned(luck);
  if (flies) {
    // Pieces turn as fast as they fly for their size. The film slows down and speeds up, so it is shown by powers of ten.
    float a = 11.0 * (luck.x - 0.5) * log(1.0 + age / (0.35 * max(aStarts.x, 1e-4)));
    axes = axes * mat3(cos(a), sin(a), 0.0, -sin(a), cos(a), 0.0, 0.0, 0.0, 1.0);
  }
  vec3 at = axes * (position * shape * bulge) * size * step(0.02, vShown);
  world.xyz += mat3(modelMatrix) * at / length(modelMatrix[0].xyz);
  vHot *= smoothstep(-0.35, 0.5, dot(normalize(at + 1e-9), uFront));
  vAside = dot(aRock.xyz + axes * (position * shape * bulge) * long_ - uSite, uStrip);
  vPlace = position * 1.7 + 11.0 * luck;
  vView = (viewMatrix * world).xyz;
  vLuck = luck;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const boulderFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vPlace;
varying vec3 vView;
varying vec3 vLuck;
varying float vShown;
uniform vec3 uSunView;
varying float vSunFree;
uniform vec3 uFlash;
uniform vec3 uFlashView;
uniform float uPresence;
varying float vHot;
varying float vAside;
${noiseGlsl}
void main() {
  vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
  float grit = valueNoise(vPlace * 3.1) - 0.5 + 0.6 * (valueNoise(vPlace * 7.3) - 0.5);
  normal = normalize(normal + 0.3 * vec3(grit, valueNoise(vPlace * 4.7 + 9.0) - 0.5, 0.0));
  float sun = pow(max(dot(normal, uSunView), 0.0), 0.8) * vSunFree;
  vec3 stone = mix(vec3(0.44, 0.4, 0.37), vec3(0.66, 0.61, 0.56), vLuck.y) * (0.85 + 0.5 * grit);
  vec3 toFlash = uFlashView - vView;
  vec3 flashed = uFlash * max(0.0, 0.2 + dot(normal, normalize(toFlash))) / (1.0 + 0.1e6 * dot(toFlash, toFlash));
  // Cracks that glow where a solar array went into it.
  float crack = 1.0 - abs(2.0 * valueNoise(vPlace * 1.9 + 3.0) - 1.0);
  float finer = 1.0 - abs(2.0 * valueNoise(vPlace * 4.3 + 8.0) - 1.0);
  float struck = smoothstep(1.35, 0.7, abs(vAside + 1.1 * grit));
  vec3 glow = vec3(3.4, 1.5, 0.55) * vHot * (struck * (0.18 + pow(crack, 5.0) + 0.7 * pow(finer, 6.0)) + 0.8 * smoothstep(3.4, 1.0, abs(vAside)) * pow(crack, 30.0));
  gl_FragColor = vec4((stone * (vec3(1.0, 0.97, 0.93) * 1.2 * sun + 0.035 + flashed) + glow) * uPresence * vShown, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Dust in the hours and weeks after it: every grain keeps its speed, and sunlight pushes it, the finest most. */
export const dustVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Its direction, and how fast it leaves, m/s. */
attribute vec4 aFlight;
/** How strongly sunlight pushes it, as a share of the pull of the Sun, and a number of its own. */
attribute vec2 aGrain;
uniform float uSince;
/** Away from the Sun, and the pull of the Sun there, m/s2. */
uniform vec3 uAway;
uniform float uPull;
uniform float uStrength;
varying vec3 vLight;
void main() {
  float t = uSince * (0.985 + 0.015 * aGrain.y);
  vec3 at = aFlight.xyz * aFlight.w * t + uAway * 0.5 * aGrain.x * uPull * t * t;
  vec4 world = modelMatrix * vec4(at, 1.0);
  vec4 view = viewMatrix * world;
  gl_Position = projectionMatrix * view;
  gl_PointSize = 1.5 + 1.4 * aGrain.y * aGrain.y;
  // Thousands of grains lie on top of each other close to the asteroid.
  float near = 0.05 + 0.95 * smoothstep(0.0, 0.09, length(at) / max(1.0, length(world.xyz) * 1000.0));
  vLight = mix(vec3(1.0, 0.84, 0.66), vec3(0.88, 0.92, 1.0), smoothstep(-4.6, -1.0, log(aGrain.x) / 2.302585)) * uStrength * near * (0.5 + aGrain.y);
  #include <logdepthbuf_vertex>
}
`;
export const dustFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vLight;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  float soft = max(0.0, 1.0 - dot(off, off));
  gl_FragColor = vec4(vLight * soft, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Things that are too small to see from here: a glint, as a point of light. */
export const glintVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aGlint;
varying float vLight;
void main() {
  vLight = aGlint.a;
  vec4 world = vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_PointSize = 2.4 + 1.6 * min(1.0, aGlint.a);
  #include <logdepthbuf_vertex>
}
`;
export const glintFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vLight;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  gl_FragColor = vec4(vec3(1.0, 0.95, 0.88) * vLight * max(0.0, 1.0 - dot(off, off)), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Small engines at work: a faint cone of gas. */
export const jetFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vPart;
uniform float uStrength;
void main() {
  float far = clamp(-vPart.y, 0.0, 1.0);
  gl_FragColor = vec4(vec3(0.75, 0.86, 1.0) * uStrength * pow(1.0 - far, 2.5), 1.0);
  #include <logdepthbuf_fragment>
}
`;
