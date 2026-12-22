import { noiseGlsl } from '@/render/shaders/common.ts';

/**
 * Two black holes that fall together, the light of the stars behind them, and the waves they send out.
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
/** Distance, angle, amplitude and phase, one row per unit of time. */
uniform sampler2D uModel;
uniform float uFirst;
uniform float uTime;
uniform mat3 uToOrbit;
uniform mat3 uToEquatorial;
uniform vec3 uEye;
uniform vec3 uHoles[2];
uniform vec2 uMasses;
uniform sampler2D uSky;
uniform float uSkyThere;
uniform float uStrength;
/** How much of the waves shows, 0 to 1. */
uniform float uWaves;
varying vec3 vRay;

/** Around the middle, light is followed step by step. */
const float ZONE = 40.0;
/** How far out the waves are drawn. */
const float REACH = 620.0;
/** Height of a wave of strength 1, before it thins out. */
const float RELIEF = 18.0;
const float HIGHEST = 7.3;

/** Strength and phase of the wave that is this far out now. */
vec2 waveFrom(float away) {
  // Light that climbs out of the pull needs a little longer.
  float left = uTime - away - 2.0 * log(away / 2.0 - 1.0) - uFirst;
  float rows = float(textureSize(uModel, 0).x);
  left = clamp(left, 0.0, rows - 1.001);
  int row = int(left);
  vec2 here = texelFetch(uModel, ivec2(row, 0), 0).zw;
  vec2 next = texelFetch(uModel, ivec2(row + 1, 0), 0).zw;
  return mix(here, next, left - float(row));
}

/** Stretch of space along this direction, positive or negative. It really fades faster with distance. */
float waveAt(vec2 place) {
  float away = length(place);
  if (away < 13.0 || away > REACH) return 0.0;
  vec2 wave = waveFrom(away);
  float shape = wave.x * cos(2.0 * atan(place.y, place.x) - wave.y);
  return shape * smoothstep(13.0, 34.0, away) * pow(34.0 / max(away, 34.0), 0.3)
    * (1.0 - smoothstep(0.6 * REACH, REACH, away));
}

/** Colour and cover of the sheet. */
vec4 sheetAt(vec2 place) {
  float wave = waveAt(place);
  float size = abs(wave);
  vec3 color = wave > 0.0 ? vec3(1.0, 0.56, 0.16) : vec3(0.2, 0.55, 1.0);
  // The tops are lighter.
  color = mix(color, vec3(1.0, 0.95, 0.85), 0.55 * smoothstep(0.12, 0.36, size));
  // Slopes that face the camera catch more light.
  vec2 towards = uEye.xy - place;
  float rise = waveAt(place + 1.5 * towards / max(1.0, length(towards))) - wave;
  color *= clamp(1.0 - 9.0 * rise, 0.45, 1.8);
  float cover = smoothstep(0.012, 0.17, size);
  return vec4(color * (0.25 + 2.3 * size), 0.88 * cover * uWaves);
}

void lay(vec4 layer, inout vec3 light, inout float clear) {
  light += clear * layer.a * layer.rgb;
  clear *= 1.0 - layer.a;
}

float heightOver(vec3 place) {
  return place.z - RELIEF * uWaves * waveAt(place.xy);
}

/** Looks for the sheet along a straight line. */
void crossSheet(vec3 from, vec3 ray, float start, float end, inout vec3 light, inout float clear) {
  float slope = abs(ray.z) < 1e-4 ? 1e-4 : ray.z;
  float a = (-HIGHEST - from.z) / slope;
  float b = (HIGHEST - from.z) / slope;
  start = max(start, min(a, b));
  end = min(end, max(a, b));
  // Nothing is drawn further out than the reach.
  float along = -dot(from.xy, ray.xy) / max(1e-6, dot(ray.xy, ray.xy));
  float miss = length(from.xy + ray.xy * along);
  if (miss > REACH) return;
  float half_ = sqrt((REACH * REACH - miss * miss) / max(1e-6, dot(ray.xy, ray.xy)));
  start = max(start, along - half_);
  end = min(end, along + half_);
  if (end <= start) return;
  const int STEPS = 28;
  float stride = (end - start) / float(STEPS);
  float before = heightOver(from + ray * start);
  for (int i = 1; i <= STEPS; i++) {
    float at = start + stride * float(i);
    float after = heightOver(from + ray * at);
    if (before * after < 0.0) {
      at -= stride * after / (after - before);
      lay(sheetAt((from + ray * at).xy), light, clear);
      if (clear < 0.03) return;
    }
    before = after;
  }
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
    float spot = 1.0 - smoothstep(0.0, i == 0 ? 0.0045 : 0.0075, length(ray - center));
    vec3 tint = mix(vec3(1.0, 0.72, 0.45), vec3(0.62, 0.8, 1.0), hash3(cell));
    sum += tint * spot * (i == 0 ? 0.7 : 1.5) * (0.3 + (pick - rare) / (1.0 - rare));
  }
  return sum;
}

vec3 skyAt(vec3 ray) {
  // Stars too faint to tell apart: without them the dark discs would not stand out.
  vec3 seen = starlight(ray) + vec3(0.075, 0.1, 0.17) * (1.15 - uWaves) * (0.6 + fractalNoise(ray * 5.0));
  if (uSkyThere < 0.5) return seen;
  vec3 d = normalize(uToEquatorial * ray);
  float ra = atan(d.y, d.x) / 6.28318530718;
  vec2 uv = vec2(fract(0.5 + 0.74 - ra), 0.5 + asin(clamp(d.z, -1.0, 1.0)) / 3.14159265359);
  vec3 color = textureLod(uSky, uv, 0.0).rgb;
  float glow = dot(color, vec3(0.33));
  return seen + color * smoothstep(0.03, 0.4, glow) * 1.25;
}

void main() {
  vec3 ray = normalize(uToOrbit * vRay);
  vec3 place = uEye;
  vec3 light = vec3(0.0);
  float clear = 1.0;
  bool caught = false;
  float mass = uMasses.x + uMasses.y;
  float along = -dot(place, ray);
  vec3 closest = place + ray * along;
  float miss = max(1e-4, length(closest));
  vec3 outwards = closest / miss;

  if (miss >= ZONE || along < -ZONE) {
    // Passes by at a distance: one bend, where it is closest.
    float bend = mass * (2.0 / miss - bent(-along, miss));
    if (along > 0.0) {
      crossSheet(place, ray, 0.0, along, light, clear);
      ray = normalize(ray - outwards * bend);
      crossSheet(closest, ray, 0.0, 1e5, light, clear);
    } else {
      crossSheet(place, ray, 0.0, 1e5, light, clear);
      ray = normalize(ray - outwards * bend);
    }
  } else {
    float edge = sqrt(ZONE * ZONE - miss * miss);
    float start = along - edge;
    if (start > 0.0) {
      crossSheet(place, ray, 0.0, start, light, clear);
      place += ray * start;
      ray = normalize(ray - outwards * mass * (bent(-edge, miss) - bent(-along, miss)));
    }
    float before = heightOver(place);
    for (int i = 0; i < 150; i++) {
      vec3 toA = place - uHoles[0];
      vec3 toB = place - uHoles[1];
      float a = length(toA);
      float b = length(toB);
      if (uMasses.x / a + uMasses.y / b > 0.49) {
        caught = true;
        break;
      }
      if (dot(place, place) > ZONE * ZONE && dot(place, ray) > 0.0) break;
      float stride = 0.1 * min(a, b);
      vec3 swingA = cross(toA, ray);
      vec3 swingB = cross(toB, ray);
      ray -= 3.0 * stride * (uMasses.x * dot(swingA, swingA) * toA / pow(a, 5.0)
        + uMasses.y * dot(swingB, swingB) * toB / pow(b, 5.0));
      vec3 last = place;
      place += ray * stride;
      if (min(abs(place.z), abs(last.z)) > HIGHEST && place.z * last.z > 0.0) {
        before = place.z;
        continue;
      }
      float after = heightOver(place);
      if (before * after < 0.0) {
        lay(sheetAt(mix(place, last, after / (after - before)).xy), light, clear);
      }
      before = after;
    }
    // Light that is still going around close to a hole is as good as caught.
    if (dot(place, place) < 0.8 * ZONE * ZONE) caught = true;
    if (!caught) {
      ray = normalize(ray);
      crossSheet(place, ray, 0.0, 1e5, light, clear);
      float onwards = dot(place, ray);
      vec3 side = place - ray * onwards;
      float aside = max(1e-4, length(side));
      ray = normalize(ray - side / aside * mass * (2.0 / aside - bent(onwards, aside)));
    }
  }
  if (!caught) light += clear * skyAt(ray);
  gl_FragColor = vec4(light * uStrength, 1.0);
}
`;
