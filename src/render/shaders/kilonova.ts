import { GRID, SCALES, SHAPE } from '@/core/kilonova/film.ts';
import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';
import { ownSkyGlsl } from '@/render/shaders/ownSky.ts';

/** A number as GLSL wants it. */
const float = (value: number): string => (Number.isInteger(value) ? `${value}.0` : `${value}`);

const head = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
#include <common>
${noiseGlsl}
${quickNoiseGlsl}
${ownSkyGlsl}
uniform mat3 uToOrbit;
/** How strongly all of this is drawn, 0 to 1. */
uniform float uStrength;
/** Seconds since the page was opened, for whatever flows without the story. */
uniform float uTime;
/** Length of the steps along a line of sight, 1 or more. */
uniform float uStride;
varying vec3 vRay;
`;

/**
 * Two neutron stars from close by, up to the black hole that they become. Follows light back from the camera,
 * bent by both of them. Lengths are in km, on axes where the orbit lies in the plane z = 0. The gas of the crash
 * comes from the film that tools/kilonova computes.
 */
export const crashFragment = /* glsl */ `
${head}
uniform vec3 uEye;
/** The heavier star, then the lighter one, and G M / c^2 of each. */
uniform vec3 uStars[2];
uniform vec2 uMasses;
uniform float uRadius;
/** How long the stars are for their width, and how far they are broken by the pull, 0 to 1. */
uniform float uStretch;
uniform float uCracks;
/** How far the round stars, the film, its last moment evened out, and the black hole are there, 0 to 1. */
uniform float uRound;
uniform float uFilm;
uniform float uMixed;
uniform float uHole;
uniform sampler3D uBefore;
uniform sampler3D uAfter;
/** Numbers of both moments, and how far it is from one to the other. */
uniform vec2 uMoments;
uniform float uShare;
/** For each ring: how far it has turned since the moment before, and still has to go, and its pace. */
uniform sampler2D uTurns;
uniform sampler2D uMean;
/** Radians that the gas next to the star has gone around since the film ended. */
uniform float uLaps;
/** Length of the jets, km, and their light. */
uniform vec2 uJet;
/** Wind that blows off the disc, 0 to 1. */
uniform float uWind;
/** Cosine of half of the slice that is cut out of the disc towards the camera. Above 1 there is none. */
uniform float uSlice;
/** The net: how strongly it is drawn, the size of its squares, how far it reaches, and how high waves go. */
uniform vec4 uNet;
/** Phase and strength of the waves, from the middle to where the net ends. */
uniform sampler2D uWaves;

const float SOFT = ${float(SHAPE.soft)};
const float WIDE = ${float(Math.asinh(SHAPE.reach / SHAPE.soft))};
const float LOW = ${float(SHAPE.low)};
const float SLOPE = ${float(SHAPE.slope)};
const float REACH = ${float(SHAPE.reach)};
const float RINGS = ${float(GRID.away)};
const float TAU = 6.28318530718;
/** Powers of ten that the bytes stand for. */
const vec2 DENSE = vec2(${SCALES.dense.map((value) => float(Math.log10(value))).join(', ')});

// ---- Space as a net -------------------------------------------------------------------------------

float waveOn(vec2 place) {
  float away = length(place);
  float at = away / uNet.z * 127.0;
  if (at > 126.0 || away < 1.0) return 0.0;
  int i = int(at);
  vec2 wave = mix(texelFetch(uWaves, ivec2(i, 0), 0).xy, texelFetch(uWaves, ivec2(i + 1, 0), 0).xy, fract(at));
  float inner = length(uStars[0].xy - uStars[1].xy) + uRadius;
  return wave.y * cos(2.0 * atan(place.y, place.x) - wave.x) * smoothstep(0.4 * inner, 1.6 * inner, away)
    * pow(60.0 / max(away, 60.0), 0.35);
}
float netHeight(vec2 place) {
  vec2 a = place - uStars[0].xy;
  vec2 b = place - uStars[1].xy;
  float pull = uMasses.x / sqrt(dot(a, a) + 30.0) + uMasses.y / sqrt(dot(b, b) + 30.0);
  return uNet.w * waveOn(place) - 46.0 * pow(pull, 0.8);
}
/** Light of the net at a place, and in alpha how much it hides. */
vec4 netLight(vec2 place, vec3 ray, float way) {
  float edge = 1.0 - smoothstep(0.5 * uNet.z, 0.97 * uNet.z, length(place));
  if (edge <= 0.0) return vec4(0.0);
  float wave = waveOn(place);
  float size = smoothstep(0.02, 0.55, abs(wave));
  float slant = max(0.16, abs(ray.z));
  float wide = (0.0011 * way + 0.02) / slant;
  vec2 to = abs(fract(place / uNet.y + 0.5) - 0.5) * uNet.y;
  float line = 1.0 - smoothstep(0.35 * wide, wide, min(to.x, to.y));
  vec2 half_ = abs(fract(place / (uNet.y * 5.0) + 0.5) - 0.5) * uNet.y * 5.0;
  float strong = 1.0 - smoothstep(0.5 * wide, 1.5 * wide, min(half_.x, half_.y));
  vec3 tint = wave > 0.0 ? vec3(1.0, 0.24, 0.78) : vec3(0.1, 0.5, 1.0);
  vec3 color = mix(vec3(0.05, 0.2, 0.27), tint, size);
  // Lines run out of sight where they would only flicker.
  float fine = 1.0 - smoothstep(0.25, 0.8, wide / uNet.y);
  vec3 light = color * (line * fine * (0.5 + 0.9 * size) + strong * (0.35 + 0.6 * size)) + tint * 0.34 * size * abs(wave);
  return vec4(light, 0.25 * size) * edge * uNet.x;
}
/** Where a straight line meets the net, or a negative number. */
float netMeets(vec3 from, vec3 ray) {
  if (abs(ray.z) < 1e-4) return -1.0;
  float at = -from.z / ray.z;
  for (int i = 0; i < 3; i++) at = (netHeight((from + ray * at).xy) - from.z) / ray.z;
  return at;
}

// ---- Matter -----------------------------------------------------------------------------------------

/** Colour for a heat, 0 for a billion degrees and less, 1 for a million million. */
vec3 heatTint(float heat) {
  vec3 color = mix(vec3(0.1, 0.5, 0.95), vec3(0.72, 0.1, 0.06), smoothstep(0.08, 0.3, heat));
  color = mix(color, vec3(1.0, 0.42, 0.07), smoothstep(0.32, 0.52, heat));
  color = mix(color, vec3(1.0, 0.85, 0.45), smoothstep(0.54, 0.68, heat));
  return mix(color, vec3(0.86, 0.94, 1.0), smoothstep(0.69, 0.82, heat));
}

vec4 roundStar(vec3 to, vec3 along, int which, vec3 ray) {
  vec3 normal = normalize(to - 0.12 * along * dot(to, along));
  // The crust: plates with a few bright cracks, which the pull of the other star tears open.
  vec3 spot = normal * (which == 0 ? 3.4 : 3.9) + (which == 0 ? 11.0 : 47.0);
  float plates = quickFractalNoise(spot * 1.7);
  float crack = 1.0 - abs(2.0 * quickFractalNoise(spot * 1.1 + 5.0) / 0.94 - 1.0);
  crack = pow(crack, mix(26.0, 9.0, uCracks));
  vec3 cool = which == 0 ? vec3(0.3, 0.46, 0.8) : vec3(0.24, 0.6, 0.66);
  vec3 lamp = normalize(vec3(-0.35, 0.5, 0.8));
  vec3 eyeward = -ray;
  float lit = 0.3 + 0.62 * max(0.0, dot(normal, normalize(eyeward + lamp)));
  float rim = pow(1.0 - max(0.0, dot(normal, eyeward)), 2.5);
  vec3 color = cool * lit * (0.55 + 0.9 * plates) + cool * 0.5 * rim;
  color += vec3(1.0, 0.55, 0.2) * crack * (0.12 + 1.6 * uCracks);
  // The side that faces the other star heats up as they come close.
  float facing = max(0.0, dot(normal, which == 0 ? -along : along));
  color += vec3(1.0, 0.5, 0.22) * uCracks * 0.8 * pow(facing, 5.0);
  return vec4(color, 1.0);
}

float ringOf(float round) { return asinh(round / SOFT) / WIDE; }

/** Density as a power of ten and heat from 0 to 1. */
vec2 matterAt(vec3 place, out vec2 turned, out float ring) {
  float round = length(place.xy);
  ring = ringOf(round);
  turned = vec2(0.0);
  if (round > 19.0 * (1.0 - uHole) && dot(place.xy, uEye.xy) > uSlice * round * length(uEye.xy)) return vec2(0.0);
  float high = abs(place.z) / (LOW + SLOPE * round);
  if (ring > 0.995 || high > 0.99) return vec2(0.0);
  float angle = atan(place.y, place.x);
  vec2 film = vec2(0.0);
  if (uMixed < 1.0) {
    float at = clamp(ring * RINGS - 0.5, 0.0, RINGS - 1.001);
    int row = int(at);
    turned = mix(texelFetch(uTurns, ivec2(row, 0), 0).xy, texelFetch(uTurns, ivec2(row + 1, 0), 0).xy, fract(at));
    vec2 before = texture(uBefore, vec3((angle - turned.x) / TAU, ring, high)).rg;
    vec2 after = texture(uAfter, vec3((angle + turned.y) / TAU, ring, high)).rg;
    film = mix(before, after, uShare);
  }
  if (uMixed > 0.0) film = mix(film, texture(uMean, vec2(ring, high)).rg, uMixed);
  return vec2(film.r > 0.004 ? mix(DENSE.x, DENSE.y, film.r) : 0.0, film.g);
}

/**
 * Lumps that go around with the matter, and never wind up into threads. They grow with the distance, are longer along
 * the way around than outwards, and trail behind, as gas does that goes slower further out.
 */
float lumpsAt(vec3 place, vec2 turned, float round) {
  float size = sqrt(196.0 + round * round);
  float far = log(size / 14.0);
  float level = 7.0 * place.z / size;
  float angle = atan(place.y, place.x);
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float share = i == 0 ? 1.0 - uShare : uShare;
    float back = i == 0 ? angle - turned.x : angle + turned.y;
    float seed = (i == 0 ? uMoments.x : uMoments.y) * 7.3;
    if (uMixed > 0.5) {
      // After the film, each set lasts for some laps, and the gas further out goes slower.
      float pace = pow(max(round, 14.0) / 14.0, -1.5);
      float age = fract(uLaps / 9.0 + 0.5 * float(i));
      share = 1.0 - abs(2.0 * age - 1.0);
      back = angle - age * 9.0 * pace;
      seed = 19.0 * float(i) + 7.0 * floor(uLaps / 9.0 + 0.5 * float(i));
    }
    if (share < 0.01) continue;
    back += 0.8 * far;
    vec2 around = 6.0 * round / size * vec2(cos(back), sin(back));
    sum += share * quickFractalNoise(vec3(around + level * vec2(0.8, 0.6), 11.0 * far + 0.5 * level) + seed);
  }
  return sum / 0.94;
}

/** Adds one step through the matter to the light so far. */
void addMatter(vec3 place, vec3 ray, float stride, float pull, inout vec3 light, inout float left) {
  vec2 turned;
  float ring;
  vec2 matter = matterAt(place, turned, ring);
  if (matter.x < DENSE.x) return;
  float round = length(place.xy);
  float away = length(place);
  float lump = lumpsAt(place, turned, round);
  // Lumps show most in thin gas.
  float dense = matter.x + (lump - 0.5) * mix(3.4, 0.7, smoothstep(12.0, 14.3, matter.x));
  float thick = 1.6 * pow(10.0, (dense - 13.6) * 0.75) * uFilm;
  if (uHole > 0.0) thick *= mix(1.0, smoothstep(18.0, 30.0, away), uHole);
  float hides = 1.0 - exp(-thick * stride);
  if (hides < 0.0004) return;
  float heat = matter.y + (lump - 0.5) * 0.16;
  if (uHole > 0.0) heat += 0.1 * uHole * (1.0 - smoothstep(24.0, 90.0, round));
  // Cold matter from inside the stars: deep blue, with bright lumps.
  vec3 cold = mix(vec3(0.05, 0.3, 0.85), vec3(0.45, 0.95, 1.0), lump * lump);
  vec3 color = mix(cold, heatTint(heat), smoothstep(0.08, 0.26, heat)) * (0.5 + 0.95 * smoothstep(0.2, 0.85, heat)) * (0.2 + 1.5 * lump);
  // Denser matter shines more, or the arms would be lost in the thin gas around them.
  color *= (0.5 + 0.95 * smoothstep(11.2, 14.4, matter.x)) * (1.0 + 0.5 * uMixed);
  if (matter.x > 10.6 && hides > 0.004) {
    // Light and shade, by how fast the gas thins out towards a lamp.
    float e = 1.2 + 0.045 * round;
    vec2 skip;
    float other;
    vec3 lamp = normalize(normalize(-ray) + vec3(-0.35, 0.5, 0.8));
    float beyond = matterAt(place + lamp * e * 2.2, skip, other).x;
    color *= 0.42 + 1.15 * smoothstep(-0.5, 0.9, matter.x - max(beyond, 9.5));
  }
  // Gas that comes towards us is brighter, and light from deep down is weaker.
  float speed = sqrt(clamp((uMasses.x + uMasses.y) / max(away, 14.0), 0.0, 0.3)) * smoothstep(6.0, 26.0, round);
  float shift = sqrt(max(0.05, 1.0 - 2.0 * pull)) / (1.0 + speed * dot(vec2(-place.y, place.x) / max(round, 1.0), ray.xy));
  light += left * hides * color * shift * shift * 1.25;
  left *= 1.0 - hides;
}

/** Hot wind above both poles of the disc, and later the jets. */
vec3 polarLight(vec3 place) {
  float high = abs(place.z);
  float round = length(place.xy);
  vec3 sum = vec3(0.0);
  if (uJet.y > 0.0 && high > 14.0) {
    float wide = 3.0 + 0.105 * high;
    float x = round / wide;
    if (x < 2.2) {
      float flow = quickNoise(vec3(place.xy * 0.16, high * 0.05 - uTime * 7.0)) + 0.6 * quickNoise(vec3(place.xy * 0.4, high * 0.14 - uTime * 13.0));
      float core = exp(-x * x * 1.6) + 0.55 * exp(-14.0 * (x - 1.0) * (x - 1.0));
      sum += mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.92, 1.0), exp(-3.0 * x * x)) * core * (0.25 + 1.1 * flow)
        * uJet.y * 0.6 / wide * smoothstep(14.0, 32.0, high) * (1.0 - smoothstep(0.8 * uJet.x, uJet.x, high));
    }
  }
  if (uWind > 0.0 && high > 12.0) {
    float lean = round / high;
    float edge = exp(-pow((lean - 0.72) / 0.34, 2.0));
    if (edge > 0.02) {
      float flow = quickFractalNoise(vec3(place.xy / high * 4.0, 0.0) + vec3(0.0, 0.0, 1.9 * log(high) - uTime * 0.8));
      sum += vec3(0.2, 0.42, 1.0) * edge * pow(flow, 2.2) * uWind * 0.028 * smoothstep(12.0, 34.0, high)
        * (1.0 - smoothstep(170.0, 430.0, high));
    }
  }
  return sum;
}

float bent(float along, float miss) {
  float r2 = along * along + miss * miss;
  return along / sqrt(r2) * (2.0 + miss * miss / r2) / miss;
}

void main() {
  vec3 ray = normalize(uToOrbit * vRay);
  vec3 place = uEye;
  vec3 light = vec3(0.0);
  float left = 1.0;
  bool caught = false;
  float apart = length(uStars[0] - uStars[1]);
  vec3 between = apart > 0.01 ? (uStars[0] - uStars[1]) / apart : vec3(1.0, 0.0, 0.0);
  float mass = uMasses.x + uMasses.y;
  float zone = max(max(90.0, 0.72 * apart + 60.0), (uFilm > 0.0 ? 1.18 * REACH : 0.0));
  if (uJet.y > 0.0 || uWind > 0.0) zone = max(zone, 560.0);

  float along = -dot(place, ray);
  vec3 closest = place + ray * along;
  float miss = max(1e-3, length(closest));
  vec3 outwards = closest / miss;
  float edge = miss < zone ? sqrt(zone * zone - miss * miss) : 0.0;
  // The net in front of all that.
  float ahead = uNet.x > 0.0 ? netMeets(place, ray) : -1.0;
  bool enters = miss < zone && along > -edge;
  float start = along - edge;
  if (ahead > 0.0 && (!enters || ahead < start)) {
    vec4 net = netLight((place + ray * ahead).xy, ray, ahead);
    light += net.rgb;
    left *= 1.0 - net.a;
  }
  float way = 0.0;
  if (!enters) {
    if (along > 0.0) ray = normalize(ray - outwards * mass * (2.0 / miss - bent(-along, miss)));
  } else {
    if (start > 0.0) {
      place += ray * start;
      way = start;
      ray = normalize(ray - outwards * mass * (bent(-edge, miss) - bent(-along, miss)));
    }
    float above = place.z - netHeight(place.xy);
    for (int i = 0; i < 190; i++) {
      vec3 toA = place - uStars[0];
      vec3 toB = place - uStars[1];
      float a = length(toA);
      float b = length(toB);
      float away = length(place);
      if ((away > zone && dot(place, ray) > 0.0) || left < 0.02) break;
      float pull = uHole > 0.0 ? mass / away : uMasses.x / max(a, 11.0) + uMasses.y / max(b, 11.0);
      if (uHole > 0.5 && pull > 0.49) {
        caught = true;
        break;
      }
      float stride = 0.6 + 0.14 * min(a, b);
      if (uRound > 0.0) {
        // Down to the surface of the stars, which bulge towards each other.
        float bulgeA = length(toA - between * dot(toA, between) * (1.0 - 1.0 / uStretch)) - uRadius;
        float bulgeB = length(toB - between * dot(toB, between) * (1.0 - 1.0 / uStretch)) - uRadius;
        float gap = min(bulgeA, bulgeB);
        if (gap < 0.12) {
          bool first = bulgeA < bulgeB;
          vec4 star = roundStar(first ? toA : toB, between, first ? 0 : 1, ray);
          light += left * star.rgb * uRound;
          left *= 1.0 - uRound;
          if (uRound > 0.98) break;
          // Through the star, to what the film shows of it.
          stride = 1.0;
        } else stride = min(stride, max(0.14, 0.8 * gap));
      }
      if (uFilm > 0.0) {
        float round = length(place.xy);
        float over = abs(place.z) - LOW - SLOPE * round;
        stride = min(stride, (0.8 + 0.045 * away) * uStride);
        if (over > 0.0) stride = max(stride, 0.45 * over);
        else addMatter(place, ray, stride, min(pull, 0.45), light, left);
      }
      if (uJet.y > 0.0 || uWind > 0.0) {
        stride = min(stride, 1.5 + 0.06 * away);
        light += left * polarLight(place) * stride;
      }
      vec3 swingA = cross(toA, ray);
      vec3 swingB = cross(toB, ray);
      float a2 = max(a * a, 121.0);
      float b2 = max(b * b, 121.0);
      if (uHole > 0.5) {
        a2 = max(a * a, 40.0);
        b2 = max(b * b, 40.0);
      }
      ray -= 3.0 * stride * (uMasses.x * dot(swingA, swingA) / (a2 * a2 * sqrt(a2)) * toA
        + uMasses.y * dot(swingB, swingB) / (b2 * b2 * sqrt(b2)) * toB);
      place += ray * stride;
      way += stride;
      if (uNet.x > 0.0) {
        float now = place.z - netHeight(place.xy);
        if (now * above < 0.0) {
          vec2 spot = (place - ray * stride * now / (now - above)).xy;
          vec4 net = netLight(spot, ray, way);
          light += left * net.rgb;
          left *= 1.0 - net.a;
        }
        above = now;
      }
    }
    ray = normalize(ray);
    if (uNet.x > 0.0 && left > 0.02 && !caught) {
      float beyond = netMeets(place, ray);
      if (beyond > 0.0 && length((place + ray * beyond).xy) > 0.9 * zone) {
        vec4 net = netLight((place + ray * beyond).xy, ray, way + beyond);
        light += left * net.rgb;
        left *= 1.0 - net.a;
      }
    }
  }
  vec3 seen = 1.0 - exp(-1.35 * light);
  if (!caught) seen += skyAt(ray) * left * (1.0 - 0.6 * seen);
  gl_FragColor = vec4(seen * uStrength, 1.0);
}
`;

/**
 * The cloud that the crash throws out, the jets that break through it, and what becomes of both. Everything flies
 * straight on, so lengths are shares of the way that light has gone since the crash.
 */
export const cloudFragment = /* glsl */ `
${head}
uniform vec3 uEye;
/** Colour of the light, and how bright it is. */
uniform vec3 uGlow;
uniform float uBright;
/** Speed of the layer that the light comes from, and how much of the cloud can still be seen at all. */
uniform float uSurface;
uniform float uThick;
/** Reach of both jets, along z and against it. */
uniform vec2 uJets;
/** Light of the beams, of their ends, and of the bubble that they blow. */
uniform vec3 uJetLight;
/** Half of the width of the jets, for their length. */
uniform float uWide;
/** Gamma rays: brightness, and how far the shell of them has come. */
uniform vec2 uFlash;
/** How far the camera has left the cloud, 0 to 1. */
uniform float uOutside;
/** Which way the camera lies along the plane of the orbit, and how much of the cloud on that side is left. */
uniform vec3 uCut;
/** Up close, everything has to be finer: 1 from far away. */
uniform float uFiner;

const float EDGE = 0.42;

/** Bright threads between dark hollows, from 0 to 1. */
float threads(vec3 at) {
  float first = 1.0 - abs(2.0 * quickNoise(at) - 1.0);
  float second = 1.0 - abs(2.0 * quickNoise(at * 2.1 + 13.0) - 1.0);
  return first * first * (0.55 + 0.45 * second);
}

/** What a cut through the cloud shows. The pattern looks the same at every size, like the cloud itself. */
vec4 cutFace(float fast, vec3 out_, float up, float lump) {
  float deep = log(fast);
  vec3 at = vec3(out_.xy * 5.0, out_.z * 6.0) + vec3(1.7, -0.6, 2.4) * deep;
  float fine = threads(at * 1.5 + 0.8 * lump);
  float rays = threads(out_ * 9.0 + 0.35 * deep);
  float ring = 1.0 - smoothstep(0.2, 0.58, up + 0.1 * (lump - 0.5));
  float pole = smoothstep(0.55, 0.9, up);
  vec3 tint = mix(mix(vec3(0.72, 0.24, 0.62), vec3(0.95, 0.24, 0.05), ring), vec3(0.2, 0.46, 1.0), pole);
  // Hotter further in, and thin at the front.
  float hot = clamp(-0.17 * deep, 0.0, 1.0);
  tint = mix(tint, vec3(1.0, 0.8, 0.52), 0.6 * hot * hot * (1.0 - 0.8 * pole));
  // The jets push the matter aside: a bright wall around a channel.
  float lean = sqrt(max(0.0, 1.0 - up * up));
  float wall = exp(-pow((lean - 0.17 - 0.05 * (lump - 0.5)) / 0.035, 2.0)) * uJetLight.z * 3.0
    * (1.0 - smoothstep(0.9, 1.0, fast * up / max(uJets.x, 1e-3)));
  float rim = 1.0 - smoothstep(0.26, 0.36, fast + 0.05 * (lump - 0.5));
  vec3 color = tint * (0.05 + 0.85 * fine + 0.5 * rays * (0.2 + fine) + 0.4 * lump * lump) * rim * 0.5 + vec3(0.85, 0.75, 1.0) * wall;
  return vec4(color, (90.0 * rim + 8.0) * uThick);
}

/** Glow and how much it hides, at a speed. */
vec4 cloudAt(vec3 speed, vec3 ray) {
  float fast = length(speed);
  if (fast > EDGE) return vec4(0.0);
  vec3 out_ = speed / max(fast, 1e-4);
  float up = abs(out_.z);
  // Lumps and rays keep their place in a cloud where everything flies straight on.
  float lump = quickFractalNoise(speed * 19.0 + 3.0) / 0.94;
  if (uCut.z < 0.41 && dot(speed.xy, uCut.xy) > uCut.z - 0.02 * fast - 0.036 / uFiner) return cutFace(fast, out_, up, lump);
  // Large bulges: neither the front nor the border between both kinds of matter is even.
  float bulge = quickNoise(speed * 7.5 + 41.0) - 0.5;
  up = clamp(up + 0.34 * bulge + 0.3 * (lump - 0.5), 0.0, 1.0);
  vec3 bend = speed + 0.022 * (lump - 0.5);
  float web = threads(bend * 27.0 + 7.0);
  float fine = threads(bend * 66.0 + 17.0);
  float rays = threads(out_ * 8.0 + 31.0);
  float ring = 1.0 - smoothstep(0.12, 0.42, up);
  float pole = smoothstep(0.5, 0.88, up);
  float bumpy = fast + 0.1 * bulge + 0.09 * (lump - 0.5) - 0.022 * web - 0.009 * fine - 0.018 * rays;
  // The hole through which the jet came out.
  float mouth = exp(-(1.0 - out_.z * out_.z) / 0.03);
  bumpy += 0.17 * mouth;
  float inside = 1.0 - smoothstep(0.92 * uSurface, 1.03 * uSurface + 0.004, bumpy);
  float reach = mix(0.29, 0.35, max(ring, pole));
  float veil = smoothstep(reach + 0.02, 0.45 * reach, bumpy) * (0.12 + 1.5 * web * rays + 0.7 * pow(lump, 3.0));
  // Threads of what the tides tore off, flat around the middle.
  float torn = ring * smoothstep(0.08, 0.2, fast) * (1.0 - smoothstep(0.3, 0.385, fast))
    * pow(threads(vec3(speed.xy * 17.0, speed.z * 46.0) + 71.0), 1.6);
  vec3 kinds = mix(mix(vec3(0.8, 0.36, 0.86), vec3(1.0, 0.26, 0.08), ring), vec3(0.3, 0.6, 1.0), pole);
  // Light held back by heavy atoms around the middle, and set free above the poles.
  vec3 glow = uGlow * mix(vec3(1.0), mix(vec3(1.0, 0.58, 0.4), vec3(0.72, 0.94, 1.25), pole), 0.85 * max(ring, pole));
  // Bright where one looks straight down into it, dark in the hollows.
  float limb = 0.32 + 0.68 * max(0.0, dot(out_, -ray));
  vec3 color = glow * uBright * (0.05 + 0.75 * web + 0.6 * fine * (0.4 + web) + 0.75 * lump * lump) * limb * inside * 1.2;
  color += vec3(0.8, 0.6, 1.0) * inside * mouth * (0.1 + 0.7 * fine) * uBright * 0.6;
  color += kinds * (0.5 * veil + 1.5 * torn) * (0.3 + 0.7 * uBright);
  return vec4(color, (inside * 150.0 + 2.6 * veil + 11.0 * torn) * uThick);
}

/** Streaks along the way out. */
float rayLines(vec3 from) { return quickNoise(vec3(normalize(from).xy * 34.0, 5.0)); }

/** One beam, by where the line of sight comes closest to it. */
vec3 beamAt(vec3 ray, float side, float reach, out float at) {
  float flat_ = max(dot(ray.xy, ray.xy), 1e-4);
  at = -dot(uEye.xy, ray.xy) / flat_;
  vec3 near = uEye + ray * at;
  float along = clamp(near.z * side, 0.0, reach);
  // Close to its end, the closest point of the line is that to the end.
  vec3 tip = vec3(0.0, 0.0, side * reach);
  float toTip = dot(tip - uEye, ray);
  float away = length(near.xy);
  float wide = 0.008 * min(reach, 1.0) + uWide * along;
  vec3 light = vec3(0.0);
  if (at > 0.0 && near.z * side > 0.0 && near.z * side < reach) {
    float x = away / wide;
    float share = along / reach;
    float through = 1.0 / sqrt(flat_ + 0.02);
    float flow = quickNoise(vec3(uEye.xy * 0.0 + near.xy / wide * 1.4, share * 26.0 - uTime * 1.6 * side))
      + 0.5 * quickNoise(vec3(near.xy / wide * 2.6, share * 64.0 - uTime * 3.4 * side));
    float beam = exp(-1.9 * x * x) + 0.4 * exp(-16.0 * (x - 1.0) * (x - 1.0));
    light += mix(vec3(0.45, 0.62, 1.0), vec3(1.0, 0.95, 1.0), exp(-4.0 * x * x)) * beam * (0.2 + 0.9 * flow)
      * uJetLight.x * through * smoothstep(0.0, 0.08, share);
    // The bubble of hot gas around it.
    float bubble = 0.42 * reach * sqrt(max(0.0, share * (1.0 - share))) * 1.1;
    float skin = (away - bubble) / (0.1 * bubble + 0.004);
    float grain = quickFractalNoise(near / reach * 14.0 + 9.0) / 0.94;
    // Swirls that keep their size on the screen, or the skin would be a bare wall from close by.
    float swirl = quickFractalNoise(near * vec3(9.0, 9.0, 5.0) / min(reach, 1.0) + vec3(3.0, 0.0, -0.25 * uTime * side)) / 0.94;
    skin += 5.0 * (swirl - 0.5);
    float shine = 0.75 * exp(-0.5 * skin * skin) + 0.3 * (1.0 - smoothstep(-2.0, 2.0, skin));
    light += vec3(0.75, 0.42, 1.0) * uJetLight.z * shine * grain * (0.25 + 1.5 * swirl * swirl);
  }
  // Its end, where it piles up the gas in its way.
  if (toTip > 0.0) {
    vec3 by = uEye + ray * toTip - tip;
    float size = 0.016 * min(reach, 1.0) + 1.35 * uWide * reach;
    float r = length(by) / size;
    vec3 up = by / size;
    float front = up.z * side;
    float cap = exp(-7.0 * pow(length(vec2(length(up.xy), front + 0.55 * dot(up.xy, up.xy))), 2.0) * 0.45);
    float bow = exp(-22.0 * pow(front + 0.62 * dot(up.xy, up.xy) - 0.32, 2.0)) * (1.0 - smoothstep(0.7, 1.7, r));
    float grain = quickFractalNoise(up * 2.6 + vec3(0.0, 0.0, -uTime * 0.5 * side)) / 0.94;
    light += (vec3(0.86, 0.5, 1.0) * bow * (0.35 + 1.4 * grain) + vec3(1.0, 0.9, 1.0) * 0.75 * cap) * uJetLight.y;
    if (uFlash.x > 0.0) {
      // A flash where the jet comes out, and the front of the rays that runs ahead of it.
      float glare = length(by);
      vec3 from = by + vec3(0.0, 0.0, side * uFlash.y);
      float ahead = side * from.z / max(length(from), 1e-4);
      float front_ = (length(from) - 1.12 * uFlash.y - 0.02) / (0.035 + 0.05 * uFlash.y);
      light += vec3(1.0, 0.24, 0.9) * uFlash.x * (1.5 * exp(-glare / 0.06)
        + 1.2 * exp(-front_ * front_) * smoothstep(0.72, 0.97, ahead) * (0.4 + 1.2 * rayLines(from)));
    }
  }
  return light;
}

void main() {
  vec3 ray = normalize(uToOrbit * vRay);
  vec3 behind = skyAt(ray);
  vec3 light = vec3(0.0);
  float left = 1.0;
  float along = -dot(uEye, ray);
  float miss2 = dot(uEye, uEye) - along * along;
  float middle = along;
  if (uThick > 0.0 && uOutside > 0.0 && miss2 < EDGE * EDGE) {
    float half_ = sqrt(EDGE * EDGE - miss2);
    float from = max(0.0, along - half_);
    float to = along + half_;
    // Down to the cut, if there is one.
    float gap = dot(uEye.xy, uCut.xy) - uCut.z;
    float turns = dot(ray.xy, uCut.xy);
    bool onCut = gap > 0.0 && turns < 0.0 && -gap / turns > from;
    if (gap > 0.0) from = turns < 0.0 ? max(from, -gap / turns) : to;
    else if (turns > 0.0) to = min(to, -gap / turns);
    if (to > from) {
      float stride = 0.0125 * uStride / uFiner;
      // Uneven starts hide the steps.
      float at = from + (onCut ? 0.1 : hash3(ray * 911.0)) * stride;
      bool deep = false;
      for (int i = 0; i < 78; i++) {
        if (at > to || left < 0.03) break;
        vec4 gas = cloudAt(uEye + ray * at, ray);
        float hides = 1.0 - exp(-gas.a * uFiner * uOutside * stride);
        light += left * gas.rgb * hides;
        left *= 1.0 - hides;
        if (!deep && left < 0.5) {
          deep = true;
          middle = at;
        }
        at += stride;
      }
    }
  }
  // The thin shine of the whole cloud.
  float aura = exp(-max(0.0, sqrt(max(0.0, miss2)) - uSurface) / 0.09) * step(0.0, along);
  light += uGlow * uBright * 0.13 * aura * uOutside * smoothstep(-0.05, 0.4, uCut.z) * min(1.0, uThick);
  float seen = 0.0;
  if (uJets.x > 0.0) {
    float atNear;
    float atFar;
    vec3 near = beamAt(ray, 1.0, uJets.x, atNear);
    vec3 far = beamAt(ray, -1.0, uJets.y, atFar);
    // While the cloud closes, the jets shine through it for a moment.
    float covered = mix(1.0, left, smoothstep(0.0, 0.25, uCut.z));
    light += near * (atNear > middle ? covered : 1.0) + far * (atFar > middle ? covered : 1.0);
  }
  vec3 color = 1.0 - exp(-1.5 * light);
  color += behind * left * (1.0 - 0.6 * color);
  gl_FragColor = vec4(color * uStrength, 1.0);
}
`;

/**
 * NGC 4993 as telescopes saw it, and the new light in it. A flat picture on the sky, in arcseconds around the middle
 * of the galaxy, that always faces us: what it looks like from elsewhere is not known.
 */
export const hostFragment = /* glsl */ `
${head}
uniform vec3 uEye;
/** To the west and north of the middle, and brightness and colour of the light there. */
uniform vec2 uPlace;
uniform vec4 uLight;
uniform float uPixel;

const float HALF_LIGHT = 16.2;
/** Of the 3.9 that was measured, by Ciotti & Bertin 1999, A&A 352, 447. */
const float SERSIC = 3.9;
const float SLOPE_B = 2.0 * SERSIC - 1.0 / 3.0 + 0.0099 / SERSIC;

float galaxyLight(float r) {
  return exp(-SLOPE_B * (pow(max(r, 0.12) / HALF_LIGHT, 1.0 / SERSIC) - 1.0));
}

/** One edge of an old shell: sharp outwards, soft inwards. Radius, and to which side it is open, radians. */
float shell(float r, float angle, float radius, float side, float wide) {
  float off = abs(atan(sin(angle - side), cos(angle - side)));
  float across = 1.0 - smoothstep(0.55 * wide, wide, off);
  float in_ = (radius - r) / (0.17 * radius);
  return across * (in_ > 0.0 ? exp(-in_ * 1.6) : exp(-in_ * in_ * 90.0));
}

void main() {
  vec3 ray = normalize(uToOrbit * vRay);
  vec3 behind = 0.75 * starlight(ray);
  if (ray.x > -1e-3) {
    gl_FragColor = vec4(behind * uStrength, 1.0);
    return;
  }
  vec3 hit = uEye - ray * uEye.x / ray.x;
  // West to the right, north up.
  vec2 at = hit.yz;
  // The long side of the galaxy lies almost north to south: Kilpatrick et al. 2022, ApJ 926, 49.
  vec2 turned = vec2(at.x * cos(0.17) - at.y * sin(0.17), at.y * cos(0.17) + at.x * sin(0.17));
  float r = length(vec2(turned.x / 0.85, turned.y)) * 0.96;
  float angle = atan(at.y, at.x);
  float glow = galaxyLight(r);
  float north = 1.5708;
  float shells = 0.0;
  // Measured distances of their edges, arcseconds, to the north and to the south.
  shells += 0.8 * shell(r, angle, 12.2, -north, 1.0) + 0.8 * shell(r, angle, 13.75, north, 1.0);
  shells += 0.9 * shell(r, angle, 17.9, north, 0.9) + 0.9 * shell(r, angle, 18.1, -north, 0.8);
  shells += shell(r, angle, 25.2, -north, 0.9) + shell(r, angle, 26.55, north, 0.8);
  shells += 1.2 * shell(r, angle, 35.25, -north, 0.8) + 1.2 * shell(r, angle, 40.65, north, 0.7);
  shells += 1.3 * shell(r, angle, 54.55, -north, 0.6) + 1.3 * shell(r, angle, 65.85, north, 0.6);
  float grain = quickFractalNoise(vec3(at * 0.42, 3.0)) / 0.94;
  float light = pow(glow, 0.62) * 0.2 + 0.085 * shells * exp(-r / 60.0) * (0.75 + 0.5 * grain);
  // Threads of dust in its middle, bent like an S.
  vec2 swirl = at + 1.1 * vec2(sin(at.y * 0.75), 0.0);
  float dust = exp(-pow(swirl.x / 0.75, 2.0)) * exp(-pow(at.y / 5.5, 2.0))
    + 0.7 * exp(-pow((length(at - vec2(0.8, 0.4)) - 2.6) / 0.5, 2.0));
  light *= 1.0 - 0.62 * clamp(dust * (0.5 + 0.8 * grain), 0.0, 1.0) * (1.0 - smoothstep(5.0, 9.0, r));
  vec3 color = mix(vec3(1.0, 0.62, 0.36), vec3(1.0, 0.84, 0.64), smoothstep(0.1, 1.2, light)) * light;
  color += vec3(1.0, 0.8, 0.6) * 0.5 * pow(max(0.0, light - 0.7), 1.3);
  // Its stars, too small to tell apart.
  color *= 0.84 + 0.32 * grain;
  // Our new light, as wide as air or optics make it.
  float gap = length(at - uPlace);
  float spot = exp(-pow(gap / (0.55 + 1.5 * uPixel), 2.0));
  vec2 to = abs(at - uPlace);
  float spikes = (exp(-to.x / (0.1 + 0.8 * uPixel)) * exp(-to.y / 3.6) + exp(-to.y / (0.1 + 0.8 * uPixel)) * exp(-to.x / 3.6)) * 0.55;
  color += uLight.rgb * uLight.a * (1.7 * spot + spikes + 0.24 * exp(-gap / 2.1));
  vec3 seen = 1.0 - exp(-1.6 * color);
  seen += behind * (1.0 - smoothstep(0.05, 0.3, light));
  gl_FragColor = vec4(seen * uStrength, 1.0);
}
`;
