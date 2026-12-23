import { noiseGlsl, quickNoiseGlsl, shadowGlsl } from '@/render/shaders/common.ts';

/** Where a black hole makes something behind it appear, for the usual formula for light that passes at a distance. */
const bentGlsl = /* glsl */ `
/** The hole relative to the camera, km on world axes, and G M / c^2 in km. */
uniform vec4 uHole;
vec3 bent(vec3 world) {
  float toHole = length(uHole.xyz);
  vec3 way = uHole.xyz / toHole;
  float along = dot(world, way);
  float behind = along - toHole;
  if (uHole.w <= 0.0 || behind <= 0.0) return world;
  vec3 aside = world - way * along;
  float off = length(aside);
  float straight = off / along;
  float ring = 4.0 * uHole.w * behind / (toHole * along);
  float seen = 0.5 * (straight + sqrt(straight * straight + 4.0 * ring));
  return way * along + aside / max(off, 1e-6) * seen * along;
}
`;

/**
 * The way of a piece of gas around the hole: core/tides/fall.ts in the language of the graphics card. Lengths are in
 * radii of the star, times in the unit of the simulation.
 */
const fallGlsl = /* glsl */ `
/** Closest distance, one over the half axis, when it is closest, and its turn: see Fall. */
attribute vec4 aFall;
attribute vec3 aAxis;
attribute vec3 aSide;
uniform float uTime;
uniform float uGm;

vec2 stumpff(float square) {
  if (abs(square) < 0.05) {
    return vec2(0.5 - square * (1.0 / 24.0 - square * (1.0 / 720.0 - square / 40320.0)),
      1.0 / 6.0 - square * (1.0 / 120.0 - square * (1.0 / 5040.0 - square / 362880.0)));
  }
  float z = sqrt(abs(square));
  return square > 0.0
    ? vec2((1.0 - cos(z)) / square, (z - sin(z)) / (z * z * z))
    : vec2((1.0 - cosh(z)) / square, (sinh(z) - z) / (z * z * z));
}

/** Where it is, and in w its lap: 0 for the first time that it is closest, and half more once it is past that. */
vec4 fallen() {
  float closest = aFall.x;
  float bound = aFall.y;
  float since = uTime - aFall.z;
  float lap = 0.0;
  if (bound > 0.0) {
    float lapse = 6.28318530718 / sqrt(uGm * bound * bound * bound);
    lap = floor(since / lapse + 0.5);
    since -= lap * lapse;
  }
  float e = 1.0 - closest * bound;
  float wanted = sqrt(uGm) * abs(since);
  float half_ = 1.5 * wanted / e;
  float third = 2.0 * closest / e;
  float cube = pow(half_ * 2.0 + sqrt(4.0 * half_ * half_ + third * third * third), 1.0 / 3.0);
  float along = max(0.0, cube - third / cube);
  if (bound > 0.0) along = min(along, 3.14159265359 / sqrt(bound));
  vec2 cs = stumpff(bound * along * along);
  for (int i = 0; i < 6; i++) {
    float square = along * along;
    along -= (closest * along + e * square * along * cs.y - wanted) / (closest + e * square * cs.x);
    cs = stumpff(bound * along * along);
  }
  float square = along * along;
  float r = closest + e * square * cs.x;
  float x = closest - square * cs.x;
  float y = sqrt(closest * (1.0 + e)) * along * (1.0 - bound * square * cs.y);
  float angle = (since < 0.0 ? -1.0 : 1.0) * atan(y, x) + lap * 6.28318530718;
  return vec4(r * (cos(angle * aFall.w) * aAxis + sin(angle * aFall.w) * aSide), lap + (since > 0.0 ? 0.5 : 0.0));
}
`;

/**
 * Gas of the star. Lengths are in its radii.
 *
 * FALLS: every piece follows its own orbit. Otherwise its place comes with it.
 */
export const gasVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Where in the star it comes from, 0 in the middle and 1 at the surface, and how far its neighbours are. */
attribute vec2 aGrain;
/** Its place in the star while that was whole. */
attribute vec3 aFrom;
#ifdef FALLS
${fallGlsl}
/** How far it was from the hole when it was left alone. */
attribute float aLeft;
#endif
/** Height of the picture in samples. */
uniform float uHeight;
uniform float uSize;
uniform float uLeast;
uniform float uThin;
uniform float uGlow;
/** Seconds. */
uniform float uFlicker;
/** How much dimmer a piece gets that is smaller than a sample. */
uniform float uKeeps;
varying vec3 vColor;
${bentGlsl}
${noiseGlsl}

void main() {
  float spacing = aGrain.y;
  float light = uGlow;
  vec3 at = position;
  #ifdef FALLS
    vec4 now = fallen();
    at = now.xyz;
    spacing *= max(1.0, length(at) / aLeft);
    // Back from the hole, gas runs into gas that is still on its way there. Soon it belongs to the disc and the cloud.
    if (now.w > 1.4) light *= now.w > 1.9 ? 0.0 : 1.0 - smoothstep(200.0, 6000.0, length(at));
    if (light <= 0.001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  #endif
  vec4 world = modelMatrix * vec4(at, 1.0);
  world.xyz = bent(world.xyz);
  // The light of all gas along a line of sight adds up: red where there is little, then yellow, then white. Gas
  // from deep inside the star is hotter.
  float deep = 1.0 - aGrain.x;
  vec3 tone = mix(vec3(1.0, 0.27, 0.05), vec3(1.0, 0.46, 0.11), smoothstep(0.05, 0.6, deep));
  tone = mix(tone, vec3(1.0, 0.62, 0.13), smoothstep(0.6, 0.95, deep));
  // Some pieces are brighter than others, and that changes slowly, so that it does not look like fog.
  float luck = hash3(aFrom * 91.7);
  float turn = 0.5 + 0.5 * sin(6.2831853 * luck * 7.0 + uFlicker * (0.5 + luck));
  light *= 0.3 + 1.9 * turn * turn * turn;
  // Brighter and dimmer patches of the whole star are drawn out into streaks together with its gas.
  float patches = 0.55 * valueNoise(aFrom * 2.1 + 20.0) + 0.45 * valueNoise(aFrom * 5.3 + 50.0);
  light *= 0.08 + 2.4 * smoothstep(0.4, 0.68, patches);
  // Thin gas gathers in threads that are narrower than the gaps between the pieces.
  float reach = spacing * pow(min(1.0, 0.07 / spacing), uThin);
  float size = uSize * reach * length(modelMatrix[0].xyz) * 0.5 * uHeight * projectionMatrix[1][1] / length(world.xyz);
  // Smaller than a sample it covers less than one, but a thread of gas must not vanish.
  light *= mix(1.0, clamp(size / uLeast, 0.0, 1.0), uKeeps);
  vColor = tone * light;
  gl_PointSize = clamp(size, uLeast, 220.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const gasFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  float r2 = dot(off, off);
  gl_FragColor = vec4(vColor * exp(-4.5 * r2) * (1.0 - smoothstep(0.7, 1.0, r2)), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * The disc of gas around the hole, seen through the space that the hole bends, as in blackHole.ts. Lengths are in
 * gravitational radii: the horizon is at 2, and light on a circle at 3.
 */
export const tornDiscFragment = /* glsl */ `
precision highp float;
${quickNoiseGlsl}
uniform vec3 uEye;
/** From the axes of the world to those of the disc. */
uniform mat3 uToOrbit;
/** Where the disc begins and ends, and how strongly it shines. */
uniform vec2 uEnds;
uniform float uStrength;
/** How lumpy it is: gas that just arrived has not spread out evenly. */
uniform float uLumps;
uniform float uTime;
uniform float uStride;
/** Where something falls through the disc, and how bright that spot is. */
uniform vec4 uHit;
varying vec3 vRay;

vec3 heat(float t) {
  vec3 tone = mix(vec3(0.75, 0.13, 0.03), vec3(1.0, 0.5, 0.16), smoothstep(0.0, 0.35, t));
  tone = mix(tone, vec3(1.0, 0.86, 0.62), smoothstep(0.3, 0.62, t));
  return mix(tone, vec3(0.66, 0.82, 1.0), smoothstep(0.6, 1.0, t));
}

/** Streaks that the orbit winds up: two sets take turns, so that they never wind up into nothing. */
float streaks(float angle, float r) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float age = fract(uTime / 40.0 + 0.5 * float(i));
    // Further in it goes around faster, but not by as much as in reality, or it would be a blur.
    float turned = angle - age * 14.0 * pow(r / 6.0, -0.5) - 2.6 * log(r);
    // Drawn out along the orbit, and many of them from the inside to the outside.
    vec3 at = vec3(1.9 * vec2(cos(turned), sin(turned)), 7.0 * float(i) + 9.0 * log(r));
    float n = 0.5 * quickNoise(at) + 0.32 * quickNoise(at * vec3(2.6, 2.6, 2.3) + 9.1) + 0.18 * quickNoise(at * vec3(6.0, 6.0, 5.2));
    sum += (1.0 - abs(2.0 * age - 1.0)) * n;
  }
  return sum;
}

void main() {
  vec3 ray = normalize(uToOrbit * vRay);
  vec3 place = uEye;
  float far = uEnds.y * 1.05;
  float along = -dot(place, ray);
  float miss = length(place + ray * along);
  if (miss >= far || along <= -far) discard;
  float start = along - sqrt(far * far - miss * miss);
  if (start > 0.0) place += ray * start;
  vec3 light = vec3(0.0);
  float clear = 1.0;
  vec3 swing = cross(place, ray);
  float h2 = dot(swing, swing);
  for (int i = 0; i < 170; i++) {
    float r = length(place);
    if (r < 2.03) {
      clear = 0.0;
      break;
    }
    if (clear < 0.02 || (r > far + 1.0 && dot(place, ray) > 0.0)) break;
    float stride = (r < 40.0 ? 0.1 : 0.2) * r * uStride;
    float r2 = r * r;
    ray -= 3.0 * h2 * place / (r2 * r2 * r) * stride;
    vec3 last = place;
    place += ray * stride;
    if (last.z * place.z >= 0.0) continue;
    vec3 cut = mix(last, place, last.z / (last.z - place.z));
    float round_ = length(cut.xy);
    if (round_ < uEnds.x || round_ > uEnds.y) continue;
    float angle = atan(cut.y, cut.x);
    float streak = streaks(angle, round_);
    // Colder outwards: Shakura & Sunyaev 1973, told by the logarithm so that all of it can be seen.
    float t = 1.0 - log(round_ / uEnds.x) / log(600.0 / uEnds.x);
    float speed = inversesqrt(max(2.5, round_ - 2.0));
    vec3 heading = vec3(-cut.y, cut.x, 0.0) / round_;
    // Gas that comes towards the camera looks brighter, and light loses energy on its way out.
    float shift = sqrt(max(0.0, 1.0 - 2.0 / round_)) * sqrt(1.0 - speed * speed)
      / (1.0 + speed * dot(heading, normalize(ray)));
    float edge = smoothstep(uEnds.x, 1.25 * uEnds.x, round_) * (1.0 - smoothstep(0.55 * uEnds.y, uEnds.y, round_));
    float body = mix(0.42 + 0.9 * streak, 2.4 * smoothstep(0.34, 0.74, streak), uLumps);
    vec3 tone = heat(clamp(t + 0.3 * (shift - 1.0) + 0.22 * (streak - 0.5), 0.0, 1.0));
    float bright = (0.3 + 1.05 * pow(max(t, 0.0), 1.5)) * body * edge * shift * shift * shift;
    if (uHit.w > 0.0) {
      float near = length(cut.xy - uHit.xy) / uHit.z;
      bright += uHit.w * exp(-near * near);
      tone = mix(tone, vec3(0.8, 0.9, 1.0), min(1.0, uHit.w * exp(-near * near)));
    }
    light += clear * tone * bright * 1.5;
    clear *= 1.0 - clamp(0.9 * edge * (0.35 + body), 0.0, 0.92) * uStrength;
  }
  gl_FragColor = vec4((1.0 - exp(-light)) * uStrength, 1.0 - clear);
}
`;

/** The glowing cloud around the hole, which telescopes saw. Lengths are in its radii. */
export const cloudFragment = /* glsl */ `
precision highp float;
${noiseGlsl}
uniform vec3 uCenter;
uniform float uTime;
uniform float uStrength;
uniform vec3 uTint;
varying vec3 vRay;
const int STEPS = 12;
void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float gap = dot(uCenter, uCenter) - along * along;
  const float REACH = 1.35;
  if (gap >= REACH * REACH) discard;
  float reach = sqrt(REACH * REACH - gap);
  float from = max(0.0, along - reach);
  float size = (along + reach - from) / float(STEPS);
  if (size <= 0.0) discard;
  float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = max(length(p), 0.02);
    vec3 way = p / r;
    // Moves outwards without changing its pattern: noise over the sphere, for one shell after another.
    float shell = 3.0 * r - uTime * 0.4;
    float at = floor(shell);
    float next = shell - at;
    float seed = mod(at, 97.0);
    float lump = mix(valueNoise(way * 5.0 + 7.3 * seed), valueNoise(way * 5.0 + 7.3 * mod(seed + 1.0, 97.0)),
      next * next * (3.0 - 2.0 * next));
    float wisp = valueNoise(p * 7.0 + 2.5 * lump);
    float skin = exp(-pow((r - 0.86 - 0.18 * (lump - 0.5)) / 0.12, 2.0));
    float inside = 0.1 * (1.0 - smoothstep(0.7, 1.05, r));
    float thread = 1.0 - abs(2.0 * valueNoise(p * 4.3 + 3.0 * lump + 11.0) - 1.0);
    float body = skin * (0.1 + 2.2 * smoothstep(0.38, 0.8, 0.55 * lump + 0.5 * wisp) + 1.6 * pow(thread, 6.0)) + inside;
    // Fast gas streams off the edge.
    float streak = 0.35 * smoothstep(0.5, 0.8, valueNoise(way * 17.0 + 3.0)) * smoothstep(0.9, 1.0, r)
      * (1.0 - smoothstep(1.0, REACH, r));
    // Hottest next to the hole, and bluer in the thin skin.
    vec3 tone = mix(vec3(1.0, 0.86, 0.74), uTint * vec3(0.72, 0.9, 1.1), smoothstep(0.1, 0.75, r));
    float core = 0.03 / (0.05 + r * r) * (0.25 + 1.1 * wisp);
    sum += tone * (body + streak + core) * size;
  }
  gl_FragColor = vec4(sum * uStrength, 1.0);
}
`;

/**
 * Light that faces the camera: a point with a wide glow, or with uPuff a cloud of hot gas that spreads.
 */
export const flashFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
${noiseGlsl}
uniform vec3 uColor;
uniform float uStrength;
uniform float uPuff;
/** Changes from one cloud to the next. */
uniform float uSeed;
varying vec2 vOffset;
void main() {
  float r = length(vOffset);
  // A billowing cloud: noise eats into a round one, most at its edge.
  vec3 p = vec3(vOffset, uSeed);
  float coarse = valueNoise(p * vec3(2.6, 2.6, 1.0));
  float fine = valueNoise(p * vec3(6.0, 6.0, 1.7) + 1.8 * coarse);
  float finest = valueNoise(p * vec3(14.0, 14.0, 2.3) + 2.0 * fine);
  float lumps = 0.5 * coarse + 0.32 * fine + 0.18 * finest;
  float puff = smoothstep(0.0, 0.8, 1.05 - r - 0.75 * (1.0 - lumps)) * (0.45 + 0.9 * smoothstep(0.3, 0.75, 0.6 * fine + 0.4 * finest));
  float point = 0.5 * exp(-60.0 * r * r) + 0.012 / (0.012 + r * r) * 0.5 * pow(max(0.0, 1.0 - r), 2.0);
  vec3 tone = mix(uColor, vec3(1.0), exp(-30.0 * r * r));
  gl_FragColor = vec4(mix(tone * 2.2 * point, mix(uColor, vec3(1.0, 0.96, 0.9), exp(-7.0 * r * r)) * puff, uPuff) * uStrength * (1.0 - smoothstep(0.85, 1.0, r)), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Boulders in sunlight, in km.
 *
 * FINE: smaller pieces around each of them, one for each copy of it.
 */
export const rubbleVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aColor;
attribute float aRadius;
uniform float uHeight;
uniform float uLeast;
#ifdef FINE
/** How far they have drifted from their boulder: away from Mars, along the way and out of its plane, km. */
uniform vec3 uSpread;
vec3 chance(vec2 seed) {
  vec3 p = fract(vec3(seed.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}
#endif
varying vec3 vColor;
varying vec3 vRelative;
varying float vRound;
varying float vSeed;
void main() {
  vec3 at = position;
  float radius = aRadius;
  vColor = aColor;
  vSeed = fract(float(gl_VertexID) * 0.61803399);
  #ifdef FINE
    vec3 luck = chance(vec2(float(gl_VertexID % 4096), float(gl_InstanceID) * 37.0 + float(gl_VertexID / 4096)));
    // Most stay close, a few get far.
    vec3 off = (luck - 0.5) * 2.0;
    off *= 0.35 + abs(off) * abs(off);
    vec2 out_ = normalize(at.xy);
    at += vec3(uSpread.x * off.x * out_ + uSpread.y * off.y * vec2(-out_.y, out_.x), uSpread.z * off.z);
    radius *= 0.07 + 0.25 * luck.x * luck.y;
    vColor *= 0.65 + 0.7 * luck.z;
    vSeed = luck.y;
  #endif
  vec4 world = modelMatrix * vec4(at, 1.0);
  vRelative = mat3(modelMatrix) * at;
  float size = 2.0 * radius * 0.5 * uHeight * projectionMatrix[1][1] / length(world.xyz);
  vRound = smoothstep(2.5, 5.0, size);
  // Smaller than a sample, it covers only a part of one.
  vColor *= mix(1.0, clamp(size / uLeast, 0.0, 1.0), 0.6);
  gl_PointSize = clamp(size * mix(1.0, 1.3, vRound), uLeast, 400.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const rubbleFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
/** Towards the Sun, on the axes of the camera. */
uniform vec3 uSunView;
uniform vec3 uSunPosition;
uniform float uSunRadius;
uniform vec4 uPlanet;
uniform float uStrength;
varying vec3 vColor;
varying vec3 vRelative;
varying float vRound;
varying float vSeed;
${shadowGlsl}
void main() {
  vec2 off = 2.0 * vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 1.0;
  // A rock with corners: a ball that a few flat cuts have made smaller, each boulder in its own way.
  vec3 facet = vec3(0.0);
  float cut = 0.0;
  if (vRound > 0.0) {
    for (int i = 0; i < 6; i++) {
      float turn = 6.2831853 * (vSeed * (3.0 + float(i)) + float(i) / 6.0);
      vec2 way = vec2(cos(turn), sin(turn));
      float side = dot(off, way) - (0.62 + 0.3 * fract(vSeed * 17.0 * float(i + 1)));
      if (side > cut - 0.22) {
        cut = max(cut, side);
        facet += vec3(way, 0.35) * smoothstep(-0.22, 0.05, side);
      }
    }
  }
  float r2 = dot(off, off);
  if (r2 > mix(2.0, 1.0, vRound) || cut * vRound > 0.0) discard;
  vec3 normal = normalize(vec3(off, sqrt(max(0.0, 1.0 - r2))) + 0.8 * facet);
  // Too small for a shape of its own, it shows the light of its whole near side.
  float lit = mix(0.35 + 0.65 * max(0.0, 0.5 + 0.5 * uSunView.z), pow(max(0.0, dot(normal, uSunView)), 0.8), vRound);
  float sun = sunVisible(vRelative, uSunPosition, uSunRadius, uPlanet);
  gl_FragColor = vec4(vColor * (lit * sun * 1.1 + 0.03) * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The way of a piece of the ring, in km around Mars. */
const ringPieceGlsl = /* glsl */ `
/** Angle at the start, where between the edges of the ring, height out of it, and one more number. All 0 to 1. */
attribute vec4 aSeed;
uniform float uLap;
/** The distance that goes around with the lap. Closer in it goes faster, as Kepler found. */
uniform float uLapAt;
float angleAt(float away) {
  return 6.28318530718 * aSeed.x + uLap * pow(uLapAt / away, 1.5);
}
`;

/** Single pieces of the ring that catch the light. */
export const ringPieceVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${ringPieceGlsl}
uniform sampler2D uBands;
uniform vec2 uEdges;
/** How much of the width of the ring they have moved inwards. */
uniform float uInwards;
uniform float uHeight;
uniform float uStrength;
uniform vec3 uColor;
uniform vec3 uSunPosition;
uniform float uSunRadius;
uniform vec4 uPlanet;
varying vec3 vColor;
${shadowGlsl}
void main() {
  float across = fract(aSeed.y - uInwards);
  float dense = textureLod(uBands, vec2(across, 0.5), 0.0).a;
  float away = mix(uEdges.x, uEdges.y, across);
  float angle = angleAt(away);
  vec3 at = vec3(away * cos(angle), away * sin(angle), 6.0 * (aSeed.z - 0.5));
  vec4 world = modelMatrix * vec4(at, 1.0);
  float glint = 0.35 + 2.6 * pow(aSeed.w, 14.0);
  float sun = sunVisible(mat3(modelMatrix) * at, uSunPosition, uSunRadius, uPlanet);
  vColor = uColor * glint * (sun + 0.02) * smoothstep(0.02, 0.5, dense) * uStrength;
  float size = 3.5 * (0.5 + aSeed.w) * uHeight * projectionMatrix[1][1] / length(world.xyz);
  vColor *= clamp(size / 1.2, 0.35, 1.0);
  gl_PointSize = clamp(size, 1.2, 4.0);
  // Dark ones would only be holes in what is behind them.
  bool seen = max(vColor.r, vColor.g) > 0.05;
  gl_Position = seen ? projectionMatrix * viewMatrix * world : vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const ringPieceFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Rubble that falls through the air of Mars, as streaks. It comes in almost level, from the lowest orbit, so it
 * travels a long way around while it falls.
 */
export const fallingVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${ringPieceGlsl}
/** 0 at the head of a streak and 1 at the end of its tail. */
attribute float aBehind;
uniform float uSeconds;
uniform float uStrength;
/** Radius of Mars, and how high its air reaches here, km. */
uniform vec2 uAir;
uniform vec3 uSun;
varying vec3 vColor;
void main() {
  float lasts = 2.2 + 2.6 * aSeed.z;
  float life = uSeconds / lasts + aSeed.w * 7.0;
  // Each time it is another piece, from another place.
  float round_ = floor(life);
  float now = fract(life) * 1.25;
  float along = now - (0.1 + 0.16 * aSeed.y) * aBehind;
  float start = 6.28318530718 * fract(aSeed.x + round_ * 0.61803399);
  float angle = start + uLap * pow(uLapAt / uAir.x, 1.5) * 0.25 + along * (0.34 + 0.3 * aSeed.z);
  float ends = 0.12 + 0.5 * aSeed.w * aSeed.y;
  float high = mix(1.0, ends, pow(clamp(along, 0.0, 1.0), 1.7));
  float away = uAir.x + uAir.y * high;
  float aside = (fract(aSeed.w * 91.7 + round_ * 0.37) - 0.5);
  vec3 at = vec3(away * cos(angle), away * sin(angle), 110.0 * aside * abs(aside) * 2.0);
  // It heats up as the air gets denser, and burns out.
  float hot = smoothstep(0.12, 0.55, along) * (1.0 - smoothstep(0.8, 1.0, along)) * step(0.0, along);
  float night = 1.0 - 0.6 * smoothstep(-0.1, 0.4, dot(vec3(cos(angle), sin(angle), 0.0), uSun));
  float tail = pow(1.0 - aBehind, 1.8);
  vec3 tone = mix(vec3(1.0, 0.26, 0.05), vec3(1.0, 0.82, 0.52), tail * (0.35 + 0.65 * hot));
  vColor = tone * hot * tail * night * uStrength * (0.35 + 2.2 * pow(aSeed.y, 5.0));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}
`;

/** The air over the equator that glows from all the grains too small to see. */
export const airGlowVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uAir;
varying vec3 vPlace;
void main() {
  vPlace = position;
  vec3 at = vec3(position.xy * (uAir.x + uAir.y * position.z), 0.0);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const airGlowFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
${noiseGlsl}
uniform float uSeconds;
uniform float uStrength;
uniform vec3 uSun;
varying vec3 vPlace;
void main() {
  float high = vPlace.z;
  float angle = atan(vPlace.y, vPlace.x);
  // Long, slanted wisps, as everything falls while it goes around.
  float along = angle * 34.0 + high * 5.0 - uSeconds * 0.9;
  float wisp = 0.6 * valueNoise(vec3(along, high * 5.0, 1.0)) + 0.4 * valueNoise(vec3(along * 3.1, high * 9.0, 7.0));
  float layer = smoothstep(0.02, 0.28, high) * pow(1.0 - high, 1.4) * 2.2;
  float night = 1.0 - 0.6 * smoothstep(-0.1, 0.4, dot(normalize(vPlace.xy), uSun.xy));
  vec3 tone = mix(vec3(1.0, 0.3, 0.07), vec3(1.0, 0.6, 0.28), smoothstep(0.1, 0.5, high));
  gl_FragColor = vec4(tone * layer * (0.15 + 1.1 * smoothstep(0.35, 0.8, wisp)) * night * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
