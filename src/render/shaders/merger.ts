import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * Two black holes that fall together. From close by: their light-bending, and the gas that would glow
 * around them. From further out: space itself as a sheet, with the pull of the holes as funnels and the
 * waves as ripples.
 *
 * Follows light back from the camera. Lengths are in G M / c^2 for the mass of both holes together, on
 * axes where the orbit lies in the plane z = 0. Each hole bends light exactly as it would alone, and the
 * two effects are added up. The scene stands still while the light crosses it.
 */
export const mergerFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
#include <common>
${noiseGlsl}
${quickNoiseGlsl}
/** Distance, angle, amplitude and phase, one row per unit of time. */
uniform sampler2D uModel;
uniform float uFirst;
uniform float uTime;
uniform mat3 uToOrbit;
uniform mat3 uToEquatorial;
uniform vec3 uEye;
/** The heavier hole, then the lighter one. */
uniform vec3 uHoles[2];
uniform vec2 uMasses;
/** Between the holes, and the direction from the lighter to the heavier. */
uniform float uApart;
uniform float uAngle;
uniform sampler2D uSky;
uniform float uSkyThere;
uniform float uStrength;
/** How much of the sheet shows instead of the real view, 0 to 1. */
uniform float uSheet;
/** Length of the steps along a line of sight, 1 or more. */
uniform float uStride;
/** Whether there is gas, 0 to 1. */
uniform float uGas;
varying vec3 vRay;

/** Around the middle, light is followed step by step. */
const float ZONE = 40.0;
/** How far out the sheet goes. */
const float REACH = 620.0;
/** Height of a wave of strength 1, before it thins out, and depth of a funnel at full pull. */
const float RELIEF = 26.0;
const float DEPTH = 70.0;
const float HIGHEST = 14.0;

vec4 rowAt(float time) {
  float rows = float(textureSize(uModel, 0).x);
  float at = clamp(time - uFirst, 0.0, rows - 1.001);
  int row = int(at);
  return mix(texelFetch(uModel, ivec2(row, 0), 0), texelFetch(uModel, ivec2(row + 1, 0), 0), at - float(row));
}

/** Stretch of space along this direction, positive or negative. It really fades faster with distance. */
float waveAt(vec2 place) {
  float away = length(place);
  if (away < 13.0 || away > REACH) return 0.0;
  // Light that climbs out of the pull needs a little longer.
  vec2 wave = rowAt(uTime - away - 2.0 * log(away / 2.0 - 1.0)).zw;
  float shape = wave.x * cos(2.0 * atan(place.y, place.x) - wave.y);
  return shape * smoothstep(13.0, 40.0, away) * pow(34.0 / max(away, 34.0), 0.3)
    * (1.0 - smoothstep(0.6 * REACH, REACH, away));
}

/** Strength of the pull: mass over distance, 1/2 at the edge of a hole. */
float pullAt(vec2 place) {
  return min(0.5, uMasses.x / length(place - uHoles[0].xy) + uMasses.y / length(place - uHoles[1].xy));
}

float sheetHeight(vec2 place) {
  return RELIEF * waveAt(place) - DEPTH * pow(pullAt(place), 0.8);
}

/** Thin lines of a square net, wider with distance so that they do not break up. */
float netAt(vec2 place, float spacing, float width) {
  vec2 to = abs(fract(place / spacing + 0.5) - 0.5) * spacing;
  return 1.0 - smoothstep(0.4 * width, width, min(to.x, to.y));
}

/** Follows a straight line down to the sheet. */
vec3 sheetView(vec3 from, vec3 ray, vec3 behind) {
  float at = 0.0;
  if (from.z > HIGHEST) at = ray.z < 0.0 ? (HIGHEST - from.z) / ray.z : 1e6;
  float last = at;
  vec3 light = behind;
  for (int i = 0; i < 110; i++) {
    vec3 place = from + ray * at;
    float away = length(place.xy);
    if (at > 4000.0 || place.z < -DEPTH || (away > REACH && dot(place.xy, ray.xy) > 0.0)) break;
    float gap = away > REACH ? place.z + 2.0 : place.z - sheetHeight(place.xy);
    if (gap < 0.02 + 0.0006 * at) {
      if (away > REACH) break;
      for (int k = 0; k < 4; k++) {
        float middle = 0.5 * (last + at);
        vec3 probe = from + ray * middle;
        if (probe.z > sheetHeight(probe.xy)) last = middle; else at = middle;
      }
      vec2 spot = (from + ray * at).xy;
      float pull = pullAt(spot);
      float wave = waveAt(spot);
      float size = abs(wave);
      // The way the surface leans.
      float e = 0.6 + 0.002 * at;
      float h = sheetHeight(spot);
      vec3 normal = normalize(vec3(h - sheetHeight(spot + vec2(e, 0.0)), h - sheetHeight(spot + vec2(0.0, e)), e));
      float lit = 0.16 + 1.15 * max(0.0, dot(normal, normalize(vec3(0.5, -0.35, 0.6))));
      float shine = pow(max(0.0, dot(reflect(ray, normal), normalize(vec3(0.5, -0.35, 0.6)))), 12.0);
      float edge = 1.0 - smoothstep(0.55 * REACH, 0.98 * REACH, length(spot));
      // How slowly time goes there: 1 far away, 0 at the edge of a hole.
      float pace = sqrt(max(0.0, 1.0 - 2.0 * pull));
      vec3 calm = vec3(0.03, 0.1, 0.16);
      vec3 deep = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.72, 0.15), smoothstep(0.62, 0.95, pace));
      vec3 tint = wave > 0.0 ? vec3(0.92, 0.2, 0.72) : vec3(0.06, 0.46, 1.0);
      vec3 color = mix(calm, tint, smoothstep(0.015, 0.2, size));
      color *= lit * (0.55 + 2.2 * size);
      float well = 1.0 - smoothstep(0.84, 0.965, pace);
      color = mix(color, deep * (0.45 + 0.6 * lit), well);
      color += tint * shine * smoothstep(0.03, 0.2, size) * 0.9;
      float line = max(netAt(spot, 20.0, 0.5 + 0.0042 * at) * (1.0 - smoothstep(500.0, 1100.0, at)),
        0.0);
      color += line * mix(vec3(0.1, 0.34, 0.42), color * 1.6 + 0.08, smoothstep(0.02, 0.15, size + pull));
      color *= smoothstep(0.02, 0.3, pace);
      return mix(behind, color, edge);
    }
    last = at;
    // Never further than the steepest slope allows.
    at += max(0.3 + 0.0012 * at, gap * 0.42);
  }
  return light;
}

/** Bending of a light ray that passes at a distance, over its way up to a point, from -1 / miss to 1 / miss. */
float bent(float along, float miss) {
  float r2 = along * along + miss * miss;
  return along / sqrt(r2) * (2.0 + miss * miss / r2) / miss;
}

vec3 starlight(vec3 ray) {
  vec3 sum = vec3(0.0);
  // Many faint stars and a few bright ones.
  for (int i = 0; i < 2; i++) {
    float cells = i == 0 ? 90.0 : 38.0;
    vec3 cell = floor(ray * cells);
    float pick = hash3(cell + 100.0 + 31.0 * float(i));
    float rare = i == 0 ? 0.93 : 0.955;
    if (pick < rare) continue;
    vec3 center = normalize(cell + 0.5);
    float spot = 1.0 - smoothstep(0.0, i == 0 ? 0.0036 : 0.0062, length(ray - center));
    vec3 tint = mix(vec3(1.0, 0.72, 0.45), vec3(0.62, 0.8, 1.0), hash3(cell));
    sum += tint * spot * (i == 0 ? 0.7 : 1.5) * (0.3 + (pick - rare) / (1.0 - rare));
  }
  return sum;
}

vec3 skyAt(vec3 ray) {
  // Stars too faint to tell apart: without them the dark discs would not stand out.
  vec3 seen = 1.3 * starlight(ray) + vec3(0.03, 0.045, 0.085) * (0.4 + fractalNoise(ray * 5.0));
  if (uSkyThere < 0.5) return seen;
  vec3 d = normalize(uToEquatorial * ray);
  float ra = atan(d.y, d.x) / 6.28318530718;
  vec2 uv = vec2(fract(0.5 + 0.74 - ra), 0.5 + asin(clamp(d.z, -1.0, 1.0)) / 3.14159265359);
  vec3 color = textureLod(uSky, uv, 0.0).rgb;
  float glow = dot(color, vec3(0.33));
  return seen + color * smoothstep(0.06, 0.6, glow) * 0.42;
}

/** Lumps that go around with the gas. Two sets take turns, so that they never wind up into threads. */
float lumps(vec2 place, float mass, float seed) {
  float r = length(place);
  float angle = atan(place.y, place.x);
  float pace = sqrt(mass) * pow(r, -1.5);
  float turns = 14.0 / max(pace, 0.02);
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float age = fract(uTime / turns + 0.5 * float(i) + seed);
    float turned = angle - age * turns * pace;
    // Drawn out along the way that the gas goes.
    vec3 at = vec3(0.42 * r * vec2(cos(turned), sin(turned)), 1.5 * r) / mass + seed * 40.0 + 9.0 * float(i);
    sum += (1.0 - abs(2.0 * age - 1.0)) * quickFractalNoise(at);
  }
  return sum;
}

/** Light from gas that moves: brighter and bluer when it comes closer, weaker from deep in the pull. */
float shiftOf(vec2 flow, vec3 ray, float pull) {
  float speed2 = min(0.8, dot(flow, flow));
  return sqrt(max(0.0, 1.0 - 2.0 * pull)) * sqrt(1.0 - speed2) / (1.0 + dot(flow, ray.xy));
}

/** The small disc of one hole. */
vec3 discAt(vec3 place, vec3 ray, int which, float pull, vec3 cool, vec3 hot) {
  vec3 to = place - uHoles[which];
  float mass = which == 0 ? uMasses.x : uMasses.y;
  float round = length(to.xy);
  float x = round / mass;
  float edge = max(0.47 * uApart, 2.4);
  float puff = to.z / (0.16 * round + 0.05);
  if (abs(puff) > 2.4 || x < 2.0 || round > edge) return vec3(0.0);
  float gas = exp(-0.5 * puff * puff) * smoothstep(2.0, 4.2, x) * pow(max(x, 4.0) / 4.0, -1.7)
    * (1.0 - smoothstep(0.62 * edge, edge, round));
  if (gas < 0.004) return vec3(0.0);
  gas *= 0.12 + 3.4 * pow(lumps(to.xy, mass, which == 0 ? 0.13 : 0.61), 2.4);
  vec2 around = vec2(-to.y, to.x) / round;
  float shift = shiftOf(around * sqrt(1.0 / max(x, 3.0)) * 0.9, ray, pull);
  vec3 color = mix(cool, hot, clamp(1.5 * shift - 0.55, 0.0, 1.0));
  return color * gas * shift * shift * shift * 1.5 / mass;
}

/** Gas around both: a wide ring with a hollow, and two streams that fall in from its edge. */
vec3 ringAt(vec3 place, vec3 ray, float pull) {
  float round = length(place.xy);
  float puff = place.z / (0.1 * round + 0.15);
  if (abs(puff) > 2.4 || round < 2.0 || round > 36.0) return vec3(0.0);
  float one = 1.0 - smoothstep(1.0, 5.0, uApart);
  // The hollow fills up once the holes are one.
  float hollow = mix(max(1.75 * uApart, 13.0), 2.2, one * smoothstep(0.0, 60.0, uTime));
  float gas = smoothstep(0.8 * hollow, 1.15 * hollow, round) * pow(round / 13.0, -1.6)
    * (1.0 - smoothstep(20.0, 36.0, round));
  float angle = atan(place.y, place.x);
  float arm = cos(2.0 * (angle - uAngle + 1.9 * log(round / max(0.5 * uApart, 1.0))));
  float stream = pow(0.5 + 0.5 * arm, 7.0) * smoothstep(0.55 * uApart, 0.9 * uApart, round)
    * (1.0 - smoothstep(0.9 * hollow, 1.3 * hollow, round)) * (1.0 - one);
  // What is left of the two small discs, shaken and hot.
  float core = smoothstep(2.0, 3.6, round) * pow(max(round, 3.2) / 3.2, -2.6) * one;
  float thin = exp(-0.5 * puff * puff);
  // The lumps take the most work, so only where they show.
  if (thin * (gas + stream) > 0.004) {
    float grain = lumps(place.xy, 1.0, 0.37);
    gas *= 0.02 + 7.0 * pow(grain, 4.2);
    stream *= 0.4 + 1.2 * grain;
  }
  if (thin * core > 0.004) core *= 0.4 + 2.0 * pow(lumps(place.xy, 1.0, 0.83), 1.5);
  vec2 around = vec2(-place.y, place.x) / round;
  float shift = shiftOf(around * inversesqrt(max(round, 3.0)) * 0.9, ray, pull);
  vec3 cool = mix(vec3(0.75, 0.13, 0.04), vec3(1.0, 0.5, 0.18), clamp(shift, 0.0, 1.0));
  vec3 color = cool * (0.17 * gas + 0.3 * stream)
    + mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.93, 0.8), clamp(1.6 * shift - 0.5, 0.0, 1.0)) * 0.8 * core;
  return color * thin * shift * shift * shift;
}

/** Two thin jets, wound around each other because their feet go around, and then a single one. */
vec3 jetsAt(vec3 place) {
  float high = abs(place.z);
  if (high < 2.0 || dot(place.xy, place.xy) > 200.0) return vec3(0.0);
  vec4 row = rowAt(uTime - high / 0.9);
  vec2 arm = row.x * vec2(cos(row.y), sin(row.y));
  float share = uMasses.x / (uMasses.x + uMasses.y);
  float width = 0.55 + 0.07 * high;
  float fade = smoothstep(2.0, 5.0, high) * (1.0 - smoothstep(16.0, 34.0, high)) / width;
  float a = length(place.xy - arm * (1.0 - share)) / width;
  float b = length(place.xy + arm * share) / width;
  if (fade * (exp(-a * a) + exp(-b * b)) < 0.002) return vec3(0.0);
  float flow = 0.55 + 0.9 * quickNoise(vec3(place.xy * 0.4, (high - 0.9 * uTime) * 0.35));
  return (vec3(1.0, 0.62, 0.35) * exp(-a * a) + vec3(0.4, 0.62, 1.0) * exp(-b * b)) * flow * fade * 0.13;
}

vec3 gasAt(vec3 place, vec3 ray, float pull) {
  vec3 way = normalize(ray);
  vec3 sum = jetsAt(place) + ringAt(place, way, pull);
  float two = smoothstep(1.6, 4.5, uApart);
  if (two > 0.0) {
    sum += two * discAt(place, way, 0, pull, vec3(1.0, 0.2, 0.03), vec3(1.0, 0.8, 0.42));
    sum += two * discAt(place, way, 1, pull, vec3(0.08, 0.25, 1.0), vec3(0.62, 0.86, 1.0));
  }
  return sum;
}

vec3 realView(vec3 place, vec3 ray) {
  vec3 light = vec3(0.0);
  bool caught = false;
  float mass = uMasses.x + uMasses.y;
  float along = -dot(place, ray);
  vec3 closest = place + ray * along;
  float miss = max(1e-4, length(closest));
  vec3 outwards = closest / miss;

  if (miss >= ZONE || along < -ZONE) {
    // Passes by at a distance: one bend, where it is closest.
    ray = normalize(ray - outwards * mass * (2.0 / miss - bent(-along, miss)));
  } else {
    float edge = sqrt(ZONE * ZONE - miss * miss);
    float start = along - edge;
    if (start > 0.0) {
      place += ray * start;
      ray = normalize(ray - outwards * mass * (bent(-edge, miss) - bent(-along, miss)));
    }
    for (int i = 0; i < 170; i++) {
      vec3 toA = place - uHoles[0];
      vec3 toB = place - uHoles[1];
      float a = length(toA);
      float b = length(toB);
      float pull = uMasses.x / a + uMasses.y / b;
      if (pull > 0.49) {
        caught = true;
        break;
      }
      if (dot(place, place) > ZONE * ZONE && dot(place, ray) > 0.0) break;
      float stride = 0.1 * min(a, b);
      // Short enough not to step over the thin gas.
      if (uGas > 0.0) stride = min(stride, 0.05 + 0.5 * abs(place.z) + 0.035 * length(place.xy));
      stride *= uStride;
      vec3 swingA = cross(toA, ray);
      vec3 swingB = cross(toB, ray);
      float a2 = a * a;
      float b2 = b * b;
      ray -= 3.0 * stride * (uMasses.x * dot(swingA, swingA) / (a2 * a2 * a) * toA
        + uMasses.y * dot(swingB, swingB) / (b2 * b2 * b) * toB);
      place += ray * stride;
      if (uGas > 0.0) light += gasAt(place, ray, pull) * stride;
    }
    // Light that is still going around close to a hole is as good as caught.
    if (dot(place, place) < 0.8 * ZONE * ZONE) caught = true;
    if (!caught) {
      ray = normalize(ray);
      float onwards = dot(place, ray);
      vec3 side = place - ray * onwards;
      float aside = max(1e-4, length(side));
      ray = normalize(ray - side / aside * mass * (2.0 / aside - bent(onwards, aside)));
    }
  }
  vec3 seen = 1.0 - exp(-1.2 * uGas * light);
  if (!caught) seen += skyAt(ray) * (1.0 - seen);
  return seen;
}

void main() {
  vec3 ray = normalize(uToOrbit * vRay);
  vec3 color = uSheet < 1.0 ? realView(uEye, ray) : vec3(0.0);
  if (uSheet > 0.0) color = mix(color, sheetView(uEye, ray, 0.8 * starlight(ray)), uSheet);
  gl_FragColor = vec4(color * uStrength, 1.0);
}
`;
