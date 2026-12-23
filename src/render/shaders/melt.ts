import { quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * Molten rock. The same look for a planet, for the Moon and for the streams that a collision throws out, so that they
 * run into each other without a seam. Lengths are in thousands of km, warmth in thousands of kelvin.
 */
export const glowGlsl = /* glsl */ `
/** Light of glowing rock, by its warmth in thousands of kelvin. */
vec3 glowOf(float t) {
  vec3 c = vec3(0.2, 0.012, 0.005) * smoothstep(0.7, 1.1, t);
  c = mix(c, vec3(0.62, 0.085, 0.015), smoothstep(1.05, 1.65, t));
  c = mix(c, vec3(1.0, 0.3, 0.045), smoothstep(1.6, 2.5, t));
  c = mix(c, vec3(1.12, 0.6, 0.16), smoothstep(2.5, 3.9, t));
  c = mix(c, vec3(1.2, 0.93, 0.55), smoothstep(3.9, 5.6, t));
  return mix(c, vec3(1.3, 1.2, 1.05), smoothstep(5.4, 8.5, t));
}
`;

export const meltGlsl = /* glsl */ `
${quickNoiseGlsl}
${glowGlsl}
float cellHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
/** Cells of random shapes: x is the distance to the middle of one, y is small where two meet, z a number for each. */
vec3 plates(vec3 p) {
  vec3 cell = floor(p);
  vec3 at = fract(p);
  float near = 9.0;
  float next = 9.0;
  float mine = 0.0;
  for (int i = 0; i < 27; i++) {
    vec3 step_ = vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0;
    vec3 id = cell + step_;
    vec3 way = step_ + vec3(cellHash(id), cellHash(id + 19.19), cellHash(id + 47.53)) - at;
    float d = dot(way, way);
    if (d < near) {
      next = near;
      near = d;
      mine = cellHash(id + 71.7);
    } else if (d < next) next = d;
  }
  return vec3(sqrt(near), sqrt(next) - sqrt(near), mine);
}
vec3 bendOf(vec3 p) {
  return vec3(quickFractalNoise(p), quickFractalNoise(p.yzx + 7.3), quickFractalNoise(p.zxy + 13.9)) - 0.47;
}
/** Thin bright threads. */
float threads(vec3 p) {
  float n = 1.0 - abs(2.0 * quickNoise(p) - 1.0);
  return n * n * n;
}

/**
 * What melt looks like at a spot, all from 0 to 1: x how hot it wells up, y cracks in the crust, z the shade of the
 * plate, w fine grain. The spot moves with the rock, so that all of it is drawn out along with it.
 */
vec4 meltAt(vec3 p, float time) {
  vec3 q = p + 2.7 * bendOf(p * 0.3);
  vec3 curl = bendOf(q * 0.62 + vec3(0.0, 0.0, 0.03 * time));
  float swell = quickFractalNoise(q * 0.42 + 1.9 * curl);
  float grain = quickFractalNoise(q * 1.9 + 2.4 * curl);
  float well = clamp((0.66 * swell + 0.34 * grain - 0.3) / 0.34, 0.0, 1.0);
  vec3 cell = plates(q * 0.62 + 0.9 * curl);
  // Some seams gape, most are thin, and many are closed.
  float gape = smoothstep(0.42, 0.68, quickNoise(p * 0.4 + 5.0));
  float crack = 1.0 - smoothstep(0.015, 0.05 + 0.32 * gape * gape, cell.y);
  crack *= mix(smoothstep(0.3, 0.55, quickNoise(q * 0.9 + 21.0)), 1.0, gape);
  crack = max(crack, 0.75 * threads(q * 1.15 + 1.2 * curl) * smoothstep(0.35, 0.6, grain));
  return vec4(well, crack, cell.z, grain);
}
/** The same at a spot that has two names, because it gets a new one from time to time. */
vec4 meltAt(vec3 one, vec3 two, float share, float time) {
  if (share <= 0.01) return meltAt(one, time);
  if (share >= 0.99) return meltAt(two, time);
  vec4 a = meltAt(one, time);
  vec4 b = meltAt(two, time);
  float full = inversesqrt(share * share + (1.0 - share) * (1.0 - share));
  vec4 both = 0.5 + ((a - 0.5) * (1.0 - share) + (b - 0.5) * share) * full;
  both.y = max(a.y * (1.0 - share), b.y * share);
  return clamp(both, 0.0, 1.0);
}

/**
 * Its light. A thin crust grows on whatever is not too hot, and glows in its cracks. x of facing is 1 where one looks
 * straight at it.
 */
vec3 meltShine(vec4 look, float warm, float crust, float facing) {
  float t = warm * (0.66 + 0.62 * look.x);
  // The hottest melt hides behind its own vapour, which glows less brightly than what is below.
  float boil = smoothstep(2.7, 4.2, t);
  t -= 0.6 * max(0.0, t - 3.1);
  float cover = crust * smoothstep(3.6, 2.1, t);
  float cold = 0.5 + 0.75 * look.x * look.w + 0.42 * look.z;
  float shut = cover * (1.0 - look.y);
  vec3 open_ = glowOf(t) * mix(0.34 + 0.95 * look.x, 1.1, 0.5 * look.y * cover);
  // Dark smoke wells up between the brightest spots and drifts apart.
  float smoke = boil * smoothstep(0.56, 0.36, 0.6 * look.w + 0.4 * look.x);
  open_ = mix(open_, glowOf(0.62 * t) * 0.8, 0.85 * smoke);
  vec3 closed = glowOf(min(t, cold)) * 0.85;
  return mix(open_, closed, smoothstep(0.25, 0.8, shut)) * (0.3 + 0.8 * facing);
}
/** The bare crust between the cracks, for the light of the Sun. */
vec3 crustRock(vec4 look, vec3 rock) {
  return rock * (0.25 + 0.55 * look.z + 0.9 * look.w) * (1.0 - 0.85 * look.y);
}
`;

/*
 * The streams are known as grains only. Drawn as they are they would be a heap of balls. So each is a soft blob, blobs
 * that touch are added up, and what comes out is one surface with its depth, its warmth and the names of its spots.
 *
 * First pass, FRONT: how far away the nearest matter is. Second pass: adds up all that is not far behind that.
 */
export const blobVertex = /* glsl */ `
#include <common>
/** Warmth and the distance to the next grain. */
attribute vec2 aState;
attribute float aMatter;
/** Where it goes: a stream is drawn out along its way. */
attribute vec3 aGoing;
/** Where it was at two moments before: the names of the spot. */
attribute vec3 aOne;
attribute vec3 aTwo;
uniform float uHeight;
/** Of the middle of the scene from the camera, and the farthest there is, km. */
uniform float uAway;
uniform float uDeepest;
/** How far clouds hide what is close to the Earth. */
uniform float uVeil;
varying float vDeep;
varying float vWide;
/** The way on the screen, and by how much it is longer than wide. */
varying vec3 vAlong;
varying float vShare;
varying vec4 vWhat;
varying vec3 vOne;
varying vec3 vTwo;
void main() {
  float apart = min(aState.y, 1.5);
  // Where grains are far from each other they are spray and not a surface.
  vShare = 1.0 - smoothstep(0.42, 1.1, aState.y);
  vShare *= 1.0 - uVeil * smoothstep(9.2, 7.8, length(position));
  vWide = 1.45 * apart;
  vec4 at = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  float size = 1000.0 * vWide * uHeight * projectionMatrix[1][1] / at.w;
  bool out_ = aState.x <= 0.0 || at.w <= 1.0 || vShare <= 0.0;
  vec2 way = (viewMatrix * modelMatrix * vec4(aGoing, 0.0)).xy / 1000.0;
  float pace = length(way);
  float longer = 1.0 + 0.9 * smoothstep(2.0, 12.0, pace);
  vAlong = vec3(way / max(pace, 1e-3), longer);
  size *= longer;
  float behind = 0.0;
  #ifdef FRONT
    out_ = out_ || vShare < 0.6;
    size *= 0.55;
    behind = 1.1 * vWide * 1000.0;
  #endif
  vDeep = (at.w - uAway) / 1000.0;
  vWhat = vec4(aState.x, aMatter > 1.5 ? 1.0 : 0.0, mod(aMatter, 2.0), apart);
  vOne = aOne;
  vTwo = aTwo;
  gl_PointSize = clamp(size, 1.0, 512.0);
  at.z = (2.0 * clamp((at.w + behind) / uDeepest, 0.0, 1.0) - 1.0) * at.w;
  gl_Position = out_ ? vec4(2.0, 2.0, 2.0, 1.0) : at;
}
`;
export const blobFragment = /* glsl */ `
precision highp float;
/** To the right, up and towards the camera, on the axes of the grains. */
uniform mat3 uLook;
varying float vDeep;
varying float vWide;
/** The way on the screen, and by how much it is longer than wide. */
varying vec3 vAlong;
varying float vShare;
varying vec4 vWhat;
varying vec3 vOne;
varying vec3 vTwo;
layout(location = 0) out vec4 oShape;
layout(location = 1) out vec4 oOne;
layout(location = 2) out vec4 oTwo;
void main() {
  vec2 off = (2.0 * gl_PointCoord - 1.0) * vec2(1.0, -1.0) * vAlong.z;
  vec2 own = vec2(dot(off, vAlong.xy) / vAlong.z, dot(off, vec2(-vAlong.y, vAlong.x)));
  float r2 = dot(own, own);
  if (r2 >= 1.0) discard;
  float weight = (1.0 - r2) * (1.0 - r2) * vShare;
  float high = 0.7 * sqrt(1.0 - r2);
  // What is next to a grain has the name next to that of the grain.
  vec3 aside = uLook * (vWide * vec3(off, high));
  oShape = weight * vec4(1.0, vDeep - vWide * high, vWhat.xy);
  oOne = weight * vec4(vOne + aside, vWhat.z);
  oTwo = weight * vec4(vTwo + aside, vWhat.w);
}
`;

export const streamVertex = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
/** Draws the surface that the blobs make up. */
export const streamFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uShape;
uniform sampler2D uOne;
uniform sampler2D uTwo;
uniform float uAway;
/** Share of the second name of each spot. */
uniform float uShare;
uniform float uTime;
/**
 * What is seen cools by giving off light, which the computation leaves out: 0 as computed, 1 for clouds of rock that
 * hide what is hotter.
 */
uniform float uCooled;

uniform float uStrength;
uniform float uOrigins;
/** Towards the Sun, and the lens, on the axes of the camera. */
uniform vec3 uSunView;
uniform vec2 uLens;
${meltGlsl}
vec2 size_;
vec3 spotAt(ivec2 at, float deep) {
  float away = uAway + 1000.0 * deep;
  vec2 screen = 2.0 * (vec2(at) + 0.5) / size_ - 1.0;
  return vec3(screen * away / uLens, -away);
}
/** From a neighbour to here, or from here to the one on the other side if that one is closer in depth. */
vec3 slopeOf(ivec2 at, ivec2 step_, vec3 here, float deep) {
  vec4 a = texelFetch(uShape, at + step_, 0);
  vec4 b = texelFetch(uShape, at - step_, 0);
  float far = 1e6;
  float da = a.x > 0.05 ? a.y / a.x : far;
  float db = b.x > 0.05 ? b.y / b.x : far;
  if (da == far && db == far) return vec3(vec2(step_), 0.0);
  if (da < far && db < far && abs(da - db) < 1.6) return spotAt(at + step_, da) - spotAt(at - step_, db);
  return abs(da - deep) < abs(db - deep) ? spotAt(at + step_, da) - here : here - spotAt(at - step_, db);
}
void main() {
  size_ = vec2(textureSize(uShape, 0));
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 shape = texelFetch(uShape, at, 0);
  if (shape.x < 0.06) discard;
  vec4 one = texelFetch(uOne, at, 0) / shape.x;
  vec4 two = texelFetch(uTwo, at, 0) / shape.x;
  float deep = shape.y / shape.x;
  vec4 look = meltAt(one.xyz, two.xyz, uShare, uTime);
  // Its edge is torn, and thin sheets have holes.
  float body = shape.x * mix(0.3 + 1.0 * look.x + 0.5 * look.w, 1.0, smoothstep(0.7, 1.8, shape.x));
  float whole = smoothstep(0.3, 0.55, body - 1.4 * (1.0 - uStrength));
  if (whole < 0.03) discard;
  vec3 here = spotAt(at, deep);
  vec3 normal = normalize(cross(slopeOf(at, ivec2(1, 0), here, deep), slopeOf(at, ivec2(0, 1), here, deep)));
  vec3 toCamera = normalize(-here);
  // Swells and cracks have a shape of their own.
  float facing = clamp(dot(normal, toCamera), 0.0, 1.0);
  float thin = smoothstep(2.2, 0.5, shape.x);
  float warm = shape.z / shape.x * (1.0 - 0.22 * thin);
  warm = mix(warm, min(warm, 2.35), uCooled);
  vec3 color = meltShine(look, warm, 1.0, facing);
  float light = pow(max(0.0, dot(normal, uSunView)), 0.8);
  color += crustRock(look, vec3(0.4, 0.33, 0.29)) * light * smoothstep(3.4, 2.0, warm);
  if (uOrigins > 0.0) {
    float theia = shape.w / shape.x;
    vec3 origin = mix(vec3(1.0, 0.42, 0.12), vec3(0.2, 0.6, 1.0), smoothstep(0.3, 0.7, theia));
    origin = mix(origin, vec3(0.95), 0.5 * one.w);
    color = mix(color, origin * (0.2 + 0.55 * facing + 0.35 * light) * (0.45 + 0.85 * look.x), uOrigins);
  }
  gl_FragColor = vec4(color, whole);
  gl_FragDepth = log2(1.0 + uAway + 1000.0 * deep) * logDepthBufFC * 0.5;
}
`;

/**
 * Spray: what has come off, as many small drops for each grain, strung out along its way. HAZE is the light of the
 * vapour between them.
 */
export const sprayVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aState;
attribute float aMatter;
/** Where it goes, thousands of km an hour. */
attribute vec3 aGoing;
uniform float uHeight;
uniform float uStrength;
uniform float uLeast;
uniform float uOrigins;
/** How much vapour there still is. */
uniform float uThick;
/**
 * What is seen cools by giving off light, which the computation leaves out: 0 as computed, 1 for clouds of rock that
 * hide what is hotter.
 */
uniform float uCooled;

uniform vec3 uSun;
varying vec3 vColor;
${glowGlsl}
float chance(float n) {
  return fract(sin(n * 91.3458 + float(gl_InstanceID) * 47.853) * 47453.5453);
}
void main() {
  float warm = mix(aState.x, min(aState.x, 3.0), uCooled);
  float apart = aState.y;
  float n = float(gl_VertexID % 4096);
  float loose = smoothstep(0.3, 0.85, apart);
  float pace = length(aGoing);
  vec3 along = pace > 0.01 ? aGoing / pace : vec3(1.0, 0.0, 0.0);
  #ifdef HAZE
    vec3 off = vec3(0.0);
    float there = smoothstep(2.6, 4.6, warm) * smoothstep(0.2, 0.5, apart) * (1.0 - 0.6 * smoothstep(1.2, 3.0, apart));
  #else
    vec3 side = vec3(chance(n), chance(n + 0.37), chance(n + 0.71)) - 0.5;
    // Most drops keep close to the middle of the thread.
    side *= 1.5 * abs(side) + 0.35;
    float reach = min(apart, 2.2);
    vec3 off = side * reach * 1.25 + along * (chance(n + 0.19) - 0.5) * reach * 2.6;
    float there = loose;
  #endif
  if (warm <= 0.0 || there <= 0.0 || chance(n + 0.59) >= uStrength) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 at = position + off;
  vec4 world = modelMatrix * vec4(at, 1.0);
  float scale = 1000.0 * uHeight * projectionMatrix[1][1] / length(world.xyz);
  #ifdef HAZE
    vColor = mix(glowOf(min(warm, 4.0) * 0.8), vec3(1.0, 0.34, 0.1), 0.5) * there * uStrength * uThick * 0.034 * (1.0 - 0.8 * uOrigins);
    gl_PointSize = clamp(3.4 * min(apart, 1.4) * scale, 3.0, 220.0);
  #else
    // A few drops are large, most are fine.
    float large = pow(chance(n + 0.93), 6.0);
    // Fine drops cool quickly.
    float t = min(warm, 5.0) * (0.42 + 0.5 * chance(n + 0.11) + 0.25 * large) * (1.0 - 0.3 * smoothstep(0.8, 2.5, apart));
    vec3 rock = vec3(0.3, 0.24, 0.21) * (0.25 + 0.75 * max(0.0, dot(normalize(at), uSun)));
    vec3 color = glowOf(t) + rock * smoothstep(1.8, 1.1, t);
    vec3 origin = aMatter > 1.5 ? vec3(0.2, 0.6, 1.0) : vec3(1.0, 0.42, 0.12);
    color = mix(color, origin * (0.4 + 0.8 * chance(n + 0.11)), uOrigins);
    float size = (0.04 + 0.1 * large) * scale;
    vColor = color * there * mix(0.2, 1.0, clamp(size / uLeast + large, 0.0, 1.0));
    gl_PointSize = clamp(size, uLeast, 3.2);
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const sprayFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  #ifdef HAZE
    vec2 off = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(off, off);
    gl_FragColor = vec4(vColor * exp(-3.2 * r2) * (1.0 - smoothstep(0.6, 1.0, r2)), 1.0);
  #else
    gl_FragColor = vec4(vColor, 1.0);
  #endif
  #include <logdepthbuf_fragment>
}
`;

/** Dust and small rocks between the balls, each on an orbit of its own. */
export const dustVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** x is the distance and y the angle at the start, z the height above the plane, w a random number. */
attribute vec4 aOrbit;
uniform float uHeight;
uniform float uLeast;
uniform float uStrength;
uniform float uWarm;
/** Angle that something at uLapAt thousand km has covered. */
uniform float uLap;
uniform float uLapAt;
/** Beyond this it has been swept up, thousands of km. */
uniform float uSwept;
varying vec3 vColor;
${glowGlsl}
void main() {
  float r = aOrbit.x;
  float angle = aOrbit.y + uLap * pow(uLapAt / r, 1.5);
  float there = uStrength * smoothstep(uSwept * 1.25, uSwept * 0.8, r);
  if (fract(aOrbit.w * 7.31) >= there) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec4 world = modelMatrix * vec4(r * cos(angle), r * sin(angle), aOrbit.z, 1.0);
  float large = pow(aOrbit.w, 12.0);
  float t = uWarm * (0.55 + 0.6 * fract(aOrbit.w * 13.7) + 0.3 * large) * mix(1.15, 0.8, smoothstep(9.0, 45.0, r));
  float size = (0.03 + 0.13 * large) * 1000.0 * uHeight * projectionMatrix[1][1] / length(world.xyz);
  vColor = glowOf(t) * (0.08 + 0.9 * large + 0.3 * fract(aOrbit.w * 29.3)) * mix(0.55, 1.1, smoothstep(9.0, 24.0, r));
  gl_PointSize = clamp(size, uLeast, 3.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
