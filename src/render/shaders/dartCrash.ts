import { chanceGlsl, turnedGlsl } from '@/render/shaders/cometCrash.ts';
import { noiseGlsl } from '@/render/shaders/common.ts';

/** Shaders for the spacecraft that hits an asteroid. Lengths are in metres, unless another unit is named. */

/** Spacecraft: smooth parts, crumpled foil and solar cells. */
export const craftVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aCover;
varying vec3 vColor;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vPart;
flat varying float vCover;
void main() {
  vColor = color;
  vCover = aCover;
  vPart = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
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
${noiseGlsl}
void main() {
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
  gl_FragColor = vec4((color * (0.09 + 0.92 * sun + back) + shine * mix(color, vec3(1.0), 0.5)) * uPresence, 1.0);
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
${noiseGlsl}
${stonesGlsl}
${sunFreeGlsl}
void main() {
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
/** How fast it leaves after the impact, m/s. */
attribute vec3 aLeaves;
uniform float uSample;
/** Seconds since the impact. */
uniform float uSince;
varying vec3 vPlace;
varying vec3 vView;
varying vec3 vLuck;
varying float vShown;
/** How much of the Sun reaches the place where it lies. */
varying float vSunFree;
${sunFreeGlsl}
${chanceGlsl}
${turnedGlsl}
${noiseGlsl}
${craterGlsl}
void main() {
  int own = gl_InstanceID;
  vec3 luck = chance(vec2(float(own % 512), float(own / 512) + 17.5));
  bool flies = dot(aLeaves, aLeaves) > 0.0 && uSince > 0.0;
  vec3 middle = flies ? aRock.xyz + aLeaves * uSince : dug(aRock.xyz);
  vSunFree = sunFree(middle);
  if (!flies) vSunFree *= smoothstep(-0.12, 0.1, dot(normalize(aRock.xyz), uSunHere));
  float long_ = 0.5 * aRock.w;
  // What lay inside the crater has gone.
  if (!flies && distance(middle, aRock.xyz) > 3.0) long_ *= luck.y < 0.3 ? 0.6 : 0.0;
  vec4 world = modelMatrix * vec4(middle, 1.0);
  float size = long_ * length(modelMatrix[0].xyz);
  float least = 0.55 * uSample * length(world.xyz);
  vShown = flies ? min(1.0, size / least + 0.25) * smoothstep(2.0, 6.0, length(world.xyz) / size) : smoothstep(0.5, 1.0, size / least);
  size = flies ? max(size, least) : size;
  vec3 shape = vec3(1.0, 0.78, 0.62) + 0.22 * (luck.zxy - 0.5);
  float bulge = 0.74 + 0.6 * valueNoise(position * 1.2 + 40.0 * luck) - 0.2 * valueNoise(position * 2.7 + 23.0 * luck);
  mat3 axes = turned(luck);
  if (flies) {
    float a = uSince * (luck.x - 0.5) * 3.0;
    axes = axes * mat3(cos(a), sin(a), 0.0, -sin(a), cos(a), 0.0, 0.0, 0.0, 1.0);
  }
  vec3 at = axes * (position * shape * bulge) * size * step(0.02, vShown);
  world.xyz += mat3(modelMatrix) * at / length(modelMatrix[0].xyz);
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
${noiseGlsl}
void main() {
  vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
  float grit = valueNoise(vPlace * 3.1) - 0.5 + 0.6 * (valueNoise(vPlace * 7.3) - 0.5);
  normal = normalize(normal + 0.3 * vec3(grit, valueNoise(vPlace * 4.7 + 9.0) - 0.5, 0.0));
  float sun = pow(max(dot(normal, uSunView), 0.0), 0.8) * vSunFree;
  vec3 stone = mix(vec3(0.44, 0.4, 0.37), vec3(0.66, 0.61, 0.56), vLuck.y) * (0.85 + 0.5 * grit);
  vec3 toFlash = uFlashView - vView;
  vec3 flashed = uFlash * max(0.0, 0.2 + dot(normal, normalize(toFlash))) / (1.0 + 0.1e6 * dot(toFlash, toFlash));
  gl_FragColor = vec4(stone * (vec3(1.0, 0.97, 0.93) * 1.2 * sun + 0.035 + flashed) * uPresence * vShown, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Debris that leaves in a wide hollow cone. Every parcel keeps its speed, so the pattern only grows. Places on the axes
 * of the cone: x to where it is widest, z along its middle.
 */
export const coneVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Around the cone and outwards, from 0 to 1, and which of the layers. */
attribute vec3 aSpot;
/** Reach of the picture of it, from the slowest to the fastest, m. */
uniform vec2 uReach;
/** Half the opening at its widest and its narrowest, radians. */
uniform vec2 uHalf;
uniform float uRagged;
uniform float uSeed;
/** Radius of the ring of ground that it rises from, m. */
uniform float uBase;
/** Seconds since the impact. */
uniform float uSince;
varying vec3 vWorld;
varying vec3 vWay;
varying float vFast;
varying float vFar;
varying float vOut;
flat varying float vLayer;
${noiseGlsl}
void main() {
  float turn = 6.2831853 * aSpot.x;
  float layer = aSpot.z;
  float far = uReach.x * pow(uReach.y / uReach.x, aSpot.y);
  // The pattern belongs to speeds, not to places.
  float fast = log(far / max(uSince, 1e-5));
  turn += 0.3 * (valueNoise(vec3(fast * 0.6, layer * 3.0, uSeed)) - 0.5);
  vec2 way = vec2(cos(turn), sin(turn));
  float half_ = mix(uHalf.y, uHalf.x, way.x * way.x);
  float bent = valueNoise(vec3(way * 2.6, fast * 0.8 + 5.0 * layer + uSeed)) - 0.5 + 0.6 * (valueNoise(vec3(way * 7.0, fast * 1.6 + 9.0 * layer)) - 0.5);
  half_ += (layer - 1.0) * 0.13 + uRagged * bent;
  vec3 at = vec3(way * (sin(half_) * far + uBase), cos(half_) * far);
  vWay = vec3(way, layer);
  vFast = fast;
  vFar = far;
  vOut = aSpot.y;
  vLayer = layer;
  vec4 world = modelMatrix * vec4(at, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const coneFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vWorld;
varying vec3 vWay;
varying float vFast;
varying float vFar;
varying float vOut;
flat varying float vLayer;
uniform vec2 uReach;
uniform float uSeed;
uniform float uStrength;
/** How fast it thins out on the way. */
uniform float uThins;
uniform vec3 uColor;
/** Light of its own while it is hot. */
uniform vec3 uGlow;
/** Towards the Sun, across the cone. */
uniform vec2 uSunAside;
${noiseGlsl}
void main() {
  vec3 around = vec3(normalize(vWay.xy), 0.0);
  vec3 seed = vec3(0.0, 0.0, uSeed + 11.0 * vLayer);
  // About eighteen bright streams, with gaps, forks and clumps on the way.
  float bend = 0.35 * (valueNoise(vec3(around.xy * 2.0, vFast * 0.7) + seed) - 0.5);
  vec2 swung = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * around.xy;
  float wide = valueNoise(vec3(swung * 5.2, vFast * 0.35) + seed);
  float narrow = valueNoise(vec3(swung * 14.0, vFast * 0.6 + 4.0) + seed);
  float fine = valueNoise(vec3(swung * 34.0, vFast * 1.3 + 8.0) + seed);
  float streams = 0.05 + 3.2 * pow(wide, 5.0) + 2.6 * pow(narrow, 6.0) + 0.55 * pow(fine, 4.0);
  float clumps = 0.35 + 1.5 * pow(valueNoise(vec3(swung * 11.0, vFast * 5.0) + seed), 2.0);
  // A thin sheet looks brighter where the eye meets it at a low angle.
  vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float slant = 1.0 / max(0.16, abs(dot(normal, normalize(vWorld))));
  float front = smoothstep(1.0, 0.8, vOut + 0.22 * (wide - 0.5) + 0.12 * (fine - 0.5));
  float thick = uStrength * pow(vFar / uReach.y, -uThins) * streams * clumps * min(slant, 5.0) * 0.4 * front;
  float cover = 1.0 - exp(-thick);
  // Near the ground the cloud is so thick that it throws a shadow on itself.
  float dark = exp(-vFar / 90.0) * smoothstep(0.3, -0.6, dot(around.xy, uSunAside)) * 0.75;
  gl_FragColor = vec4((uColor * (1.0 - dark) + uGlow * (0.4 + wide)) * cover, 0.72 * cover);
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
