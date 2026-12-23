import { MOST_DUST_CLOUDS } from '@/core/weather/marsDust.ts';
import { POLAR_RINGS } from '@/core/weather/saturnHexagon.ts';

/** Clouds of Jupiter: they stream with the wind of their latitude, and around the Great Red Spot. */
const jupiterGlsl = /* glsl */ `
/** Radians of longitude per day, by planetocentric latitude from pole to pole. */
uniform sampler2D uWinds;
/** Where the spot is: longitude, planetocentric latitude, half its length and half its height. */
uniform vec4 uSpot;
/** The same in the map. */
uniform vec4 uSpotInMap;
/** Radians it turns per day. */
uniform float uSpotTurn;
/** Days after which the streaming clouds start over, how far they are (0 to 1), and how much they move. */
uniform float uFlowDays;
uniform float uFlowPhase;
uniform float uFlow;

/** The map after the clouds moved on for a number of days. */
vec3 streamed(float lon, float lat, float moving, float days) {
  float wind = texture2D(uWinds, vec2(lat / 3.14159265359 + 0.5, 0.5)).r;
  float still = lon - wind * days;
  vec3 far = vec3(0.0);
  if (moving < 1.0) {
    far = textureLod(uMap, vec2(still / 6.28318530718 + 0.5, lat / 3.14159265359 + 0.5), uMapLod).rgb;
    if (moving <= 0.0) return far;
  }
  // The belts next to the spot move along with it.
  vec2 d = vec2(mod(lon - uSpot.x + 3.14159265359, 6.28318530718) - 3.14159265359, lat - uSpot.y);
  float r = length(d / uSpot.zw);
  float turn = -uSpotTurn * days * (1.0 - smoothstep(0.85, 1.45, r));
  vec2 circle = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (d / uSpot.zw);
  vec2 from = mix(circle * uSpot.zw, d - vec2(wind * days, 0.0), smoothstep(1.0, 2.0, r));
  // The spot in the map is as long as it was in 2000. Stretch it, and the clouds around it less and less.
  float x = abs(from.x);
  float reach = 0.8;
  x = x < uSpot.z ? x * uSpotInMap.z / uSpot.z
    : x < reach ? mix(uSpotInMap.z, reach, (x - uSpot.z) / (reach - uSpot.z)) : x;
  float y = from.y * mix(uSpotInMap.w / uSpot.w, 1.0, smoothstep(1.0, 1.6, abs(from.y) / uSpot.w));
  vec2 place = uSpotInMap.xy + vec2(sign(from.x) * x, y);
  vec3 near = textureLod(uMap, place / vec2(6.28318530718, 3.14159265359) + 0.5, uMapLod).rgb;
  return mix(far, near, moving);
}

vec3 surfaceMap(vec3 p, vec2 uv) {
  float lat = atan(p.z * uRadii.z, length(p.xy) * uRadii.x);
  float lon = atan(p.y, p.x);
  float moving = smoothstep(-0.56, -0.47, lat) * (1.0 - smoothstep(-0.17, -0.09, lat));
  // Two pictures take turns, so that the wind never tears the clouds into threads.
  float other = fract(uFlowPhase + 0.5);
  float weight = 1.0 - abs(2.0 * uFlowPhase - 1.0);
  return mix(
    streamed(lon, lat, moving, (other - 0.5) * uFlowDays * uFlow),
    streamed(lon, lat, moving, (uFlowPhase - 0.5) * uFlowDays * uFlow), weight);
}
`;

const RINGS = POLAR_RINGS.length;
/** The six-sided jet stream around Saturn's north pole, and the storm in its middle. */
const saturnGlsl = /* glsl */ `
/** Longitude of one corner, radians. */
uniform float uCorner;
/** Degrees from the pole to a corner and to the middle of a side. */
uniform vec2 uHexagon;
/** Degrees from the pole, and how far each ring of clouds has turned, radians. */
uniform vec2 uRings[${RINGS}];
/** 0 = blue, as after the winter; 1 = golden, after years of sunlight. */
uniform float uHaze;

vec3 surfaceMap(vec3 p, vec2 uv) {
  // The picture has no hexagon. From its edge on the pole is drawn below.
  uv.y = min(uv.y, 0.9);
  return textureLod(uMap, uv, uMapLod).rgb;
}

vec3 polarStorm(vec3 p, vec3 surface) {
  float off = degrees(atan(length(p.xy) * uRadii.x, p.z * uRadii.z));
  if (off > 21.0) return surface;
  float lon = atan(p.y, p.x);
  float side = abs(mod(lon - uCorner, 1.0471975512) - 0.5235987756);
  // A straight side is this power of the cosine at 1; less gives it round corners.
  float bend = log(uHexagon.x / uHexagon.y) / log(cos(0.5235987756));
  float edge = uHexagon.y * pow(cos(side), bend);
  // Degrees from the pole along lines that follow the hexagon, and circles near the middle.
  float s = off * mix(1.0, uHexagon.y / edge, smoothstep(5.0, 11.0, off));

  float clouds = 0.0;
  float ovals = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    float before = i == 0 ? 99.0 : uRings[i - 1].x;
    float after = i == ${RINGS - 1} ? -99.0 : uRings[i + 1].x;
    float share = s > uRings[i].x
      ? 1.0 - clamp((s - uRings[i].x) / (before - uRings[i].x), 0.0, 1.0)
      : 1.0 - clamp((uRings[i].x - s) / (uRings[i].x - after), 0.0, 1.0);
    if (share <= 0.0) continue;
    float a = lon - uRings[i].y;
    vec3 q = vec3(vec2(cos(a), sin(a)) * (0.8 + 0.28 * uRings[i].x), s * 1.5 + 0.35 * sin(a));
    clouds += share * (fractalNoise(q + float(i) * 7.0) - 0.47);
    // Small storms drift along, as ovals.
    ovals += share * smoothstep(0.8, 0.9, valueNoise(vec3(vec2(cos(a), sin(a)) * uRings[i].x * 0.75, s * 0.8 + float(i) * 5.0)));
  }

  float level = dot(surface, vec3(0.3333));
  float inside = 1.0 - smoothstep(uHexagon.y - 0.35, uHexagon.y + 0.15, s);
  vec3 tint = mix(vec3(0.62, 0.98, 1.3), vec3(1.32, 1.03, 0.55), uHaze);
  // Darker towards the pole, in steps.
  float depth = 0.86 - 0.16 * smoothstep(11.0, 6.0, s) - 0.14 * smoothstep(5.0, 2.0, s);
  vec3 polar = mix(surface, level * tint * depth, inside);
  polar *= 1.0 + 2.1 * clouds * mix(0.45, 1.0, inside);
  polar *= 1.0 + 0.55 * ovals * inside;
  // The jet: a bright and a dark line side by side along the six edges.
  polar *= 1.0 + 0.55 * exp(-pow((s - uHexagon.y - 0.45) / 0.32, 2.0));
  polar *= 1.0 - 0.5 * exp(-pow((s - uHexagon.y + 0.35) / 0.34, 2.0));
  // The eye of the storm, dark, with a bright wall of cloud around it.
  polar *= 1.0 + 0.6 * exp(-pow((s - 1.75) / 0.3, 2.0)) - 0.6 * (1.0 - smoothstep(0.9, 1.5, s));
  return mix(polar, surface, smoothstep(17.0, 21.0, off));
}
`;

/** Dust storms on Mars. */
const marsGlsl = /* glsl */ `
/** Direction of the middle of each cloud of dust, and its radius in radians. */
uniform vec4 uDustClouds[${MOST_DUST_CLOUDS}];
uniform float uDustDepths[${MOST_DUST_CLOUDS}];
uniform int uDustCount;
/** Dust over the whole planet, as optical depth. */
uniform float uDustVeil;
/** Changes with time, for the billows. */
uniform float uDustChurn;

/** Tops of Olympus, Ascraeus, Pavonis and Arsia Mons, which stand above the dust. */
const vec3 SUMMITS[4] = vec3[4](
  vec3(-0.6558, -0.6838, 0.3197), vec3(-0.2384, -0.9489, 0.2065),
  vec3(-0.3900, -0.9205, 0.0258), vec3(-0.4962, -0.8560, -0.1452));

vec3 surfaceMap(vec3 p, vec2 uv) {
  return textureLod(uMap, uv, uMapLod).rgb;
}

/** Share of the ground that dust hides in w, and the light and dark of its billows in x. */
vec2 dustAt(vec3 p) {
  if (uDustCount == 0 && uDustVeil < 0.05) return vec2(0.0);
  float turn = 0.08 * uDustChurn;
  vec3 q = vec3(p.x * cos(turn) + p.y * sin(turn), p.y * cos(turn) - p.x * sin(turn), p.z);
  float wide = fractalNoise(q * 3.4 + vec3(0.0, 0.0, 0.05 * uDustChurn)) - 0.47;
  float fine = fractalNoise(q * 11.0 + wide * 2.5 + vec3(0.11 * uDustChurn, 0.0, 5.0)) - 0.47;
  float depth = 0.0;
  for (int i = 0; i < uDustCount; i++) {
    float off = acos(clamp(dot(p, uDustClouds[i].xyz), -1.0, 1.0)) / uDustClouds[i].w;
    // Ragged at the edge.
    depth += uDustDepths[i] * (1.0 - smoothstep(0.55, 1.1, off - 1.1 * wide - 0.5 * fine));
  }
  // The storm of 2018 did not get past 46 degrees north, nor far onto the southern polar cap.
  depth += uDustVeil * (1.0 - smoothstep(0.66, 0.84, p.z + 0.2 * wide))
    * smoothstep(-0.99, -0.9, p.z + 0.1 * wide);
  for (int i = 0; i < 4; i++) depth *= 0.12 + 0.88 * smoothstep(0.035, 0.075, distance(p, SUMMITS[i]));
  return vec2(1.7 * fine + 0.8 * wide, 1.0 - exp(-0.6 * max(depth, 0.0) * (1.0 + 0.9 * fine)));
}
`;

const plainGlsl = /* glsl */ `
vec3 surfaceMap(vec3 p, vec2 uv) {
  return textureLod(uMap, uv, uMapLod).rgb;
}
`;

/** Each planet's shader only holds its own weather. */
export const weatherGlsl = /* glsl */ `
#if defined(WEATHER_JUPITER)
${jupiterGlsl}
#elif defined(WEATHER_SATURN)

/** Streaks and small storms between the winds of Saturn, which no map shows. Made up, and only seen from close by. */
float smallClouds(vec3 p) {
  float span = length(fwidth(p));
  float seen = 1.0 - smoothstep(0.002, 0.01, span);
  if (seen <= 0.0) return 1.0;
  // The winds of each latitude pull them along at another speed.
  float shear = 0.35 * valueNoise(vec3(0.0, 0.0, p.z * 60.0));
  vec3 at = vec3(cos(shear) * p.x - sin(shear) * p.y, sin(shear) * p.x + cos(shear) * p.y, p.z);
  vec3 bent = at + 0.006 * (vec3(valueNoise(at * 90.0), valueNoise(at * 90.0 + 31.0), 0.45 * valueNoise(at * 90.0 + 67.0)) - 0.4);
  float bands = fractalNoise(bent * vec3(14.0, 14.0, 230.0));
  float puffs = fractalNoise(bent * vec3(210.0, 210.0, 620.0));
  float fine = 1.0 - smoothstep(0.0004, 0.002, span);
  return 1.0 + seen * (0.75 * (bands - 0.47) + fine * 0.6 * (puffs - 0.47)) - 0.1 * seen;
}
${saturnGlsl}
#elif defined(WEATHER_MARS)
${marsGlsl}
#else
${plainGlsl}
#endif
`;
