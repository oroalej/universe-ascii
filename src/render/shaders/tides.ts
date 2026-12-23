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
 * HALO: large and faint, for the light around the gas.
 */
export const gasVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Where in the star it comes from, 0 in the middle and 1 at the surface, and how far its neighbours are. */
attribute vec2 aGrain;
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
varying vec3 vColor;
varying float vShade;
${bentGlsl}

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
  // Deep gas is hotter. The more it spreads out, the more it cools.
  float deep = 1.0 - aGrain.x;
  float thin = clamp(log2(max(1.0, spacing / 0.08)) / 7.0, 0.0, 1.0);
  float hot = clamp(1.7 * deep + 0.1 - 0.3 * thin, 0.0, 1.0);
  vec3 tone = mix(vec3(0.95, 0.3, 0.06), vec3(1.0, 0.62, 0.22), smoothstep(0.0, 0.35, hot));
  tone = mix(tone, vec3(1.0, 0.9, 0.7), smoothstep(0.3, 0.62, hot));
  tone = mix(tone, vec3(0.78, 0.88, 1.0), smoothstep(0.62, 0.95, hot));
  // Where gas is thin, one sees through it to what lies deeper.
  float reach = spacing * pow(min(1.0, 0.07 / spacing), uThin);
  float size = uSize * reach * length(modelMatrix[0].xyz) * 0.5 * uHeight * projectionMatrix[1][1] / length(world.xyz);
  vShade = smoothstep(2.0, 5.0, size);
  // Smaller than a sample it covers less than one, but a thread of gas must not vanish.
  light *= mix(1.0, clamp(size / uLeast, 0.0, 1.0), 0.55);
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
varying float vShade;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  float r2 = dot(off, off);
  #ifdef HALO
    gl_FragColor = vec4(vColor * exp(-4.5 * r2) * (1.0 - smoothstep(0.7, 1.0, r2)), 1.0);
  #else
    if (r2 > mix(2.0, 1.0, vShade)) discard;
    gl_FragColor = vec4(vColor * mix(1.0, 1.08 - 0.42 * r2, vShade), 1.0);
  #endif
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
    float turned = angle - age * 14.0 * pow(r / 6.0, -0.5) - 0.8 * log(r);
    vec3 at = vec3(3.2 * log(r) * vec2(cos(turned), sin(turned)), 7.0 * float(i) + 2.0 * log(r));
    float n = 0.62 * quickNoise(at * 1.7) + 0.38 * quickNoise(at * 5.3);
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
    float bright = (0.16 + 1.15 * pow(max(t, 0.0), 1.6)) * body * edge * shift * shift * shift;
    if (uHit.w > 0.0) {
      float near = length(cut.xy - uHit.xy) / uHit.z;
      bright += uHit.w * exp(-near * near);
      tone = mix(tone, vec3(0.8, 0.9, 1.0), uHit.w * exp(-near * near));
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
    float body = (skin * (0.12 + 1.7 * smoothstep(0.36, 0.78, 0.6 * lump + 0.45 * wisp)) + inside);
    // Fast gas streams off the edge.
    float streak = 0.35 * smoothstep(0.5, 0.8, valueNoise(way * 17.0 + 3.0)) * smoothstep(0.9, 1.0, r)
      * (1.0 - smoothstep(1.0, REACH, r));
    sum += uTint * (body + streak) * size;
  }
  gl_FragColor = vec4(sum * uStrength, 1.0);
}
`;

/** A round puff of light that faces the camera. */
export const flashFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying vec2 vOffset;
void main() {
  float r = length(vOffset);
  float ball = exp(-7.0 * r * r) + 0.55 * exp(-pow((r - 0.62) / 0.13, 2.0));
  gl_FragColor = vec4(uColor * uStrength * ball * (1.0 - smoothstep(0.85, 1.0, r)), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Boulders: balls in sunlight, in km. */
export const rubbleVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aColor;
attribute float aRadius;
uniform float uHeight;
uniform float uLeast;
varying vec3 vColor;
varying vec3 vRelative;
varying float vRound;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRelative = mat3(modelMatrix) * position;
  float size = aRadius * uHeight * projectionMatrix[1][1] / length(world.xyz);
  vColor = aColor;
  vRound = smoothstep(2.0, 4.0, size);
  gl_PointSize = clamp(size, uLeast, 400.0);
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
${shadowGlsl}
void main() {
  vec2 off = 2.0 * vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 1.0;
  float r2 = dot(off, off);
  if (r2 > mix(2.0, 1.0, vRound)) discard;
  vec3 normal = vec3(off, sqrt(max(0.0, 1.0 - r2)));
  // Too small for a shape of its own, it shows the light of its whole near side.
  float lit = mix(0.35 + 0.65 * max(0.0, 0.5 + 0.5 * uSunView.z), pow(max(0.0, dot(normal, uSunView)), 0.8), vRound);
  float sun = sunVisible(vRelative, uSunPosition, uSunRadius, uPlanet);
  gl_FragColor = vec4(vColor * (lit * sun * 1.08 + 0.03) * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
