import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';
import { ICE_SHEET } from '@/core/earth/maps.ts';

/**
 * A map in public/data/earth, in cells from its lower left corner: heights on top, five small fields side by side below
 * them, and under these the rivers, with two more fields beside them.
 */
const MAP = {
  wide: 1440,
  high: 1224,
  heights: { from: 504, high: 720 },
  rivers: { wide: 720, high: 360 },
  field: { wide: 288, high: 144 },
};
/** Where the small fields begin: across, and from below. */
const FIELDS = {
  warmth: [0, 360],
  moisture: [288, 360],
  ice: [576, 360],
  eastward: [864, 360],
  northward: [1152, 360],
  warmest: [720, 216],
  rain: [1008, 216],
} as const;
const corner = (name: keyof typeof FIELDS): string =>
  `vec2(${FIELDS[name][0]}.0, ${FIELDS[name][1]}.0)`;
/** How many places on the ground can glow at once. */
export const MAX_HOT_SPOTS = 3;

/** Reads the maps and moves the ground between two of them. Expects p to be a unit vector, z to the north pole. */
const mapsGlsl = /* glsl */ `
uniform sampler2D uOlder;
uniform sampler2D uYounger;
/** How far from the older to the younger map. */
uniform float uShare;
/** 0 while the maps of two distant ages turn into each other: then the ground does not move. */
uniform float uMoves;
/** 0 = made-up land, 1 = the maps. */
uniform float uMapped;
uniform float uIslands;
uniform float uDrift;

vec2 placeOn(vec3 p) {
  return vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
}
vec3 eastOf(vec3 p) { return normalize(vec3(-p.y, p.x, 1e-6)); }

/** km above the sea of today. */
float heightOn(sampler2D map, vec3 p) {
  vec2 at = placeOn(p);
  float row = ${MAP.heights.from}.0 + clamp(at.y * ${MAP.heights.high}.0, 0.5, ${MAP.heights.high}.0 - 0.5);
  float code = (textureLod(map, vec2(at.x, row / ${MAP.high}.0), 0.0).r * 255.0 - 127.5) / 127.5;
  return sign(code) * code * code * 6.5;
}
/** One of the small fields, by the corner where it begins. */
float fieldOn(sampler2D map, vec2 begins, vec2 at) {
  const vec2 SIZE = vec2(${MAP.field.wide}.0, ${MAP.field.high}.0);
  const vec2 ALL = vec2(${MAP.wide}.0, ${MAP.high}.0);
  float x = fract(at.x) * SIZE.x;
  float row = (begins.y + clamp(at.y * SIZE.y, 0.5, SIZE.y - 0.5)) / ALL.y;
  float inside = textureLod(map, vec2((begins.x + clamp(x, 0.5, SIZE.x - 0.5)) / ALL.x, row), 0.0).r;
  if (x > 0.5 && x < SIZE.x - 0.5) return inside;
  // They repeat around the Earth, but their neighbours on the picture are other fields.
  float other = textureLod(map, vec2((begins.x + (x < 1.0 ? SIZE.x - 0.5 : 0.5)) / ALL.x, row), 0.0).r;
  return mix(inside, other, x < 1.0 ? 0.5 - x : x - SIZE.x + 0.5);
}
/** Rivers and lakes, by how much water they carry. */
float riverOn(sampler2D map, vec2 at) {
  const vec2 SIZE = vec2(${MAP.rivers.wide}.0, ${MAP.rivers.high}.0);
  vec2 cell = clamp(vec2(fract(at.x), at.y) * SIZE, vec2(0.5), SIZE - 0.5);
  return textureLod(map, cell / vec2(${MAP.wide}.0, ${MAP.high}.0), 0.0).r;
}
/** How the ground at a place moves from the older to the younger map, radians. */
vec3 motionAt(vec3 p) {
  vec2 at = placeOn(p);
  vec2 way = (vec2(fieldOn(uOlder, ${corner('eastward')}, at), fieldOn(uOlder, ${corner('northward')}, at)) * 255.0 - 127.5) / 127.5 * radians(16.0) * uMoves;
  vec3 east = eastOf(p);
  return east * way.x + cross(p, east) * way.y;
}
/** Where the ground that is at p now was on the older map, and will be on the younger one. */
void follow(vec3 p, out vec3 before, out vec3 after) {
  vec3 q = normalize(p + (0.5 - uShare) * motionAt(p));
  q = normalize(p + (0.5 - uShare) * motionAt(q));
  vec3 way = motionAt(q);
  before = normalize(p - uShare * way);
  after = normalize(p + (1.0 - uShare) * way);
}
/** Coasts of an age that nobody has a map of. */
float madeUp(vec3 p) {
  vec3 at = p * 2.1 + vec3(0.0, uDrift, 3.7);
  float broad = fractalNoise(at) + 0.22 * (fractalNoise(p * 7.0 + 5.0) - 0.47);
  float over = broad - mix(0.68, 0.5, uIslands);
  return over > 0.0 ? 5.0 * over + 3.0 * over * valueNoise(p * 22.0) : max(-4.5, 22.0 * over);
}
float heightNow(vec3 p, vec3 before, vec3 after) {
  float height = 0.0;
  if (uMapped > 0.0) height = mix(heightOn(uOlder, before), heightOn(uYounger, after), uShare);
  if (uMapped < 1.0) height = mix(madeUp(p), height, uMapped);
  return height;
}
`;

/** Glowing cracks between plates of dark crust that move slowly, 0 to 1. */
const lavaGlsl = /* glsl */ `
float cracks(vec3 p, float seconds) {
  vec3 bend = vec3(valueNoise(p * 3.0 + seconds * 0.05), valueNoise(p * 3.0 + 9.0), valueNoise(p * 3.0 + 21.0 - seconds * 0.04));
  float wide = 1.0 - abs(2.0 * valueNoise(p * 5.0 + 1.6 * bend + seconds * 0.03) - 1.0);
  float thin = 1.0 - abs(2.0 * valueNoise(p * 13.0 + 3.0 * bend - seconds * 0.02) - 1.0);
  float finest = 1.0 - abs(2.0 * valueNoise(p * 31.0 + 4.0 * bend) - 1.0);
  return pow(wide, 3.0) * 0.6 + pow(thin, 5.0) * 0.4 + pow(finest, 6.0) * 0.22;
}
/** From dark red to yellow. */
vec3 glowOf(float heat) {
  return vec3(1.0, 0.24, 0.04) * heat + vec3(0.55, 0.55, 0.16) * heat * heat;
}
`;

export const earthVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
void main() {
  vSurface = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * position);
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const earthFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
uniform vec3 uSunward;
uniform float uSeconds;
/** How much colour there is. */
uniform float uChroma;

uniform float uMolten;
uniform float uSteam;
uniform float uHaze;
uniform float uWater;
uniform vec3 uSea;
uniform vec3 uAir;
uniform float uAirStrength;
uniform float uIceTo;
uniform float uMapIce;
uniform float uAntarctica;
uniform sampler2D uSheetMap;
uniform float uSheets;
uniform float uSheet;
uniform float uPlants;
uniform float uForest;
uniform float uClouds;
/** How much of the open land is grass. */
uniform float uGrass;
/** 1 when the camera is so close that finer grains of the ground can be seen. */
uniform float uClose;
uniform float uSeaLevel;
uniform float uDried;
uniform float uWarmer;
uniform float uSahara;
uniform sampler2D uTodayMap;
uniform sampler2D uNightMap;
uniform sampler2D uCloudMap;
uniform float uToday;
uniform float uTodayClouds;
uniform float uLights;

/** Lava over parts of the continents: its middle, and how far it reaches, radians. */
uniform vec4 uFlood[2];
/** How much of it glows, and how much is not yet overgrown. */
uniform vec2 uFloodState[2];
/** Places that were hit: the way there and how far they glow, radians; then seconds since. */
uniform vec4 uHotSpots[${MAX_HOT_SPOTS}];
uniform float uHotSince[${MAX_HOT_SPOTS}];

/** The great impact: the way there, and how far the dust has come, radians. */
uniform vec3 uCrater;
uniform float uDust;
/** Hours until the wave arrives at each place, as computed, and hours since the impact. */
uniform sampler2D uWaveMap;
uniform float uHours;
uniform float uWaveHeight;
uniform float uGlow;
uniform float uDark;
uniform float uFires;
uniform float uCraterHeat;
uniform float uFireball;
/** The white light of the first seconds, and of the air in front of it before. */
uniform float uFlash;

${quickNoiseGlsl}
#define valueNoise quickNoise
#define fractalNoise quickFractalNoise
${mapsGlsl}
${lavaGlsl}

/** One of the maps of the ice ages: how thick the ice is in the upper half of the sheet, the lakes in the lower. */
float onSheet(float index, vec2 at, float lakes) {
  const vec2 TILES = vec2(${ICE_SHEET.across}.0, ${2 * ICE_SHEET.down}.0);
  float row = ${ICE_SHEET.down}.0 * (2.0 - lakes) - 1.0 - floor(index / TILES.x);
  vec2 inside = clamp(at, vec2(0.5 / 360.0, 0.5 / 180.0), vec2(1.0 - 0.5 / 360.0, 1.0 - 0.5 / 180.0));
  return textureLod(uSheetMap, (vec2(mod(index, TILES.x), row) + inside) / TILES, 0.0).r;
}
/** Thickness of the ice on land at the moment, km. */
float sheetNow(vec2 at) {
  float slice = floor(uSheet);
  float next = min(slice + 1.0, ${ICE_SHEET.count - 1}.0);
  float code = mix(onSheet(slice, at, 0.0), onSheet(next, at, 0.0), uSheet - slice);
  return 4.0 * code * code;
}

/** Noise that stays with the ground while that drifts. */
float groundNoise(vec3 before, vec3 after, float fine, float aside) {
  return mix(fractalNoise(before * fine + aside), fractalNoise(after * fine + aside), uShare);
}

/** Clouds of today at a place whose longitude was moved by a part of a turn. */
float cloudsMoved(vec2 at, float turn) {
  return textureLod(uCloudMap, vec2(at.x + turn, at.y), 0.0).r;
}

/** 1 in the basin of the Mediterranean as it lies today. */
float mediterranean(vec2 at) {
  float lon = at.x * 360.0 - 180.0;
  float lat = at.y * 180.0 - 90.0;
  float inside = step(-5.4, lon) * step(lon, 36.4) * step(30.0, lat) * step(lat, 45.9);
  inside *= 1.0 - step(26.7, lon) * step(40.2, lat);
  return inside * (1.0 - step(lon, 0.0) * step(41.5, lat));
}

/** Noise in rays that leave a place on the ground, and that move outwards. */
float raysFrom(vec3 middle, vec3 p, float away, float fine, float drawnOut, float moved) {
  vec3 side = normalize(cross(middle, vec3(0.31, 0.2, 0.93)));
  vec2 way = normalize(vec2(dot(p, side), dot(p, cross(middle, side))) + 1e-6);
  return valueNoise(vec3(way * fine, away * drawnOut - moved));
}

void main() {
  vec3 p = normalize(vSurface);
  vec3 normal = normalize(vNormalWorld);
  vec3 toCamera = normalize(vToCamera);
  float sunHeight = dot(normal, uSunward);
  float facing = clamp(dot(normal, toCamera), 0.0, 1.0);
  float latitude = degrees(asin(clamp(p.z, -1.0, 1.0)));
  vec3 east = eastOf(p);
  vec3 north = cross(p, east);
  vec2 here = placeOn(p);

  vec3 before = p;
  vec3 after = p;
  if (uMapped > 0.0) follow(p, before, after);
  // Nobody knows the patterns of the ground: they are made up, and drift with it.
  float rough = groundNoise(before, after, 19.0, 0.0);
  float fine = valueNoise(p * 90.0);
  float grains = 0.0;
  if (uClose > 0.0) {
    vec3 still = uMapped > 0.0 ? after : p;
    grains = fractalNoise(still * 110.0) - 0.47;
    rough += uClose * (0.9 * grains + 0.6 * (fractalNoise(still * 420.0) - 0.47));
    fine = mix(fine, 0.5 + 2.2 * (fractalNoise(still * 900.0) - 0.47), 0.8 * uClose);
  }

  // The lie of the land, and how its slopes face the Sun.
  float height = heightNow(p, before, after);
  // From close by, coasts have more bays than the maps.
  height += uClose * grains * (0.35 * exp(-height * height * 14.0) + 0.5 * smoothstep(0.4, 1.5, height));
  const float STEP = 0.0065;
  float up = heightNow(normalize(p + east * STEP), normalize(before + east * STEP), normalize(after + east * STEP));
  float across = heightNow(normalize(p + north * STEP), normalize(before + north * STEP), normalize(after + north * STEP));
  vec2 slope = vec2(max(up, -0.6) - max(height, -0.6), max(across, -0.6) - max(height, -0.6));
  float relief = -dot(slope, vec2(dot(east, uSunward), dot(north, uSunward))) * 1.5 * smoothstep(-0.05, 0.3, sunHeight);

  // The climate, as if all land lay at the level of the sea. Moisture is 1 where steppe turns into woods.
  float warmth = 15.0 + 34.0 * (0.333 - p.z * p.z);
  float warmest = warmth + 12.0 * abs(p.z);
  float moist = 1.0 + 4.0 * (rough - 0.47);
  float rain = 0.5;
  float ice = 0.0;
  float river = 0.0;
  if (uMapped > 0.0) {
    vec2 a = placeOn(before);
    vec2 b = placeOn(after);
    vec4 older = vec4(fieldOn(uOlder, ${corner('warmth')}, a), fieldOn(uOlder, ${corner('moisture')}, a), fieldOn(uOlder, ${corner('ice')}, a), fieldOn(uOlder, ${corner('warmest')}, a));
    vec4 younger = vec4(fieldOn(uYounger, ${corner('warmth')}, b), fieldOn(uYounger, ${corner('moisture')}, b), fieldOn(uYounger, ${corner('ice')}, b), fieldOn(uYounger, ${corner('warmest')}, b));
    vec4 fields = mix(older, younger, uShare);
    warmth = mix(warmth, fields.x * 105.0 - 60.0, uMapped);
    warmest = mix(warmest, fields.w * 105.0 - 60.0, uMapped);
    moist = mix(moist, 4.0 * fields.y * fields.y, uMapped);
    ice = fields.z;
    rain = mix(rain, mix(fieldOn(uOlder, ${corner('rain')}, a), fieldOn(uYounger, ${corner('rain')}, b), uShare), uMapped);
    river = uMapped * mix(riverOn(uOlder, a), riverOn(uYounger, b), uShare);
  }
  // It gets colder with height.
  float high = 6.0 * max(height, 0.0);
  warmth += uWarmer - high;
  warmest += uWarmer - high;

  float level = uSeaLevel;
  float basin = 0.0;
  if (uDried > 0.0) {
    basin = mediterranean(here);
    level -= basin * uDried * (here.x * 360.0 - 180.0 < 12.5 ? 0.85 : 1.9);
  }
  float depth = level - height;
  bool sea = depth > 0.0;

  // The sea: pale over the shelves, turquoise in the tropics and dull in the cold, dark over the deep.
  vec3 shelf = uSea * 1.7 + mix(vec3(0.05, 0.1, 0.08), vec3(0.02, 0.16, 0.13), smoothstep(12.0, 25.0, warmth));
  vec3 water = mix(shelf, uSea, smoothstep(0.0, 1.0, sqrt(max(depth, 0.0) / 1.1) + 0.5 * (rough - 0.47)));
  // The shallowest water shows its sand.
  water = mix(water, shelf * 1.35 + vec3(0.06, 0.05, 0.02), 1.0 - smoothstep(0.0, 0.05, depth));
  water *= 1.0 + 0.5 * (clamp(1.0 - depth / 5.0, 0.0, 1.0) - 0.3) + 0.25 * (rough - 0.47);

  // The land without plants: rock of several colours, and dust.
  float layers = groundNoise(before, after, 7.0, 60.0);
  float grain = 0.7 + 0.7 * rough;
  vec3 rock = mix(vec3(0.3, 0.22, 0.18), vec3(0.6, 0.45, 0.33), smoothstep(0.25, 0.7, rough));
  rock = mix(rock, vec3(0.45, 0.42, 0.39) * grain, 0.75 * smoothstep(0.45, 0.62, layers));
  rock = mix(rock, vec3(0.55, 0.29, 0.19) * grain, smoothstep(0.42, 0.3, layers));
  rock = mix(vec3(0.17, 0.15, 0.14) * grain, rock, smoothstep(0.1, 0.8, uIslands));
  // Deserts: pale sand in the lowlands, red beds, gravel, and dark bare rock where it is steep or high.
  float kind = groundNoise(before, after, 4.3, 31.0);
  float above = height - level;
  float steep = clamp(length(slope) * 2.2, 0.0, 1.0);
  vec3 sand = mix(vec3(0.62, 0.35, 0.22), vec3(0.83, 0.65, 0.43), smoothstep(0.3, 0.5, kind));
  sand = mix(sand, vec3(0.63, 0.52, 0.4), smoothstep(0.54, 0.68, kind));
  sand = mix(sand, vec3(0.42, 0.31, 0.24), 0.75 * max(steep, smoothstep(0.9, 2.2, above)));
  sand *= 0.78 + 0.48 * rough;
  float unevenly = moist * (0.72 + 0.6 * rough);
  float arid = smoothstep(0.95, 0.45, unevenly);
  vec3 land = mix(rock, sand, arid * (0.45 + 0.55 * uPlants));
  // Plants, by the climate: steppe, open woods, forest. The first ones stay close to the coasts and rivers.
  float reach = 1.0 - smoothstep(0.1, mix(0.25, 4.0, uPlants), above);
  float grows = smoothstep(0.36, 1.0, unevenly) * smoothstep(1.0, 8.0, warmest);
  // Along rivers it is green even in a desert.
  grows = max(grows, smoothstep(0.08, 0.3, river) * smoothstep(3.0, 9.0, warmest));
  grows *= max(reach, 0.8 * smoothstep(0.1, 0.3, river)) * smoothstep(0.0, 0.35, uPlants) * min(1.0, 0.35 + uPlants);
  vec3 steppe = mix(vec3(0.43, 0.42, 0.24), vec3(0.62, 0.53, 0.25), uGrass) * (0.8 + 0.42 * rough);
  vec3 woods = mix(vec3(0.33, 0.39, 0.16), vec3(0.4, 0.44, 0.17), uGrass) * (0.75 + 0.5 * rough);
  // Dark in the cold belts, deep green in the wet tropics.
  vec3 forest = mix(vec3(0.13, 0.24, 0.14), vec3(0.17, 0.33, 0.11), smoothstep(4.0, 15.0, warmth));
  forest = mix(forest, vec3(0.05, 0.27, 0.07), smoothstep(19.0, 25.0, warmth) * smoothstep(1.2, 2.2, moist));
  forest *= 0.72 + 0.6 * rough;
  vec3 plants = mix(steppe, woods, smoothstep(0.6, 1.15, unevenly));
  plants = mix(plants, forest, uForest * smoothstep(1.0, 1.7, unevenly));
  // Beyond the last trees: moss, shrubs and stones.
  vec3 tundra = mix(vec3(0.37, 0.33, 0.23), vec3(0.45, 0.4, 0.34), smoothstep(0.35, 0.6, rough));
  plants = mix(tundra, plants, smoothstep(7.5, 11.5, warmest));
  land = mix(land, plants, grows);
  // Mountains rise above their plants.
  vec3 stone = mix(vec3(0.4, 0.34, 0.3), vec3(0.55, 0.5, 0.45), rough);
  land = mix(land, stone, smoothstep(1.7, 3.4, above) * (0.6 + 0.4 * steep));
  land *= 0.85 + 0.3 * fine;
  // Rivers and lakes. Before plants held their banks, rivers were wide and shallow, with bars of sand.
  float rivers = smoothstep(0.16, 0.5, river) * (1.0 - uToday);
  vec3 stream = mix(vec3(0.4, 0.38, 0.33), uSea * 1.5 + vec3(0.03, 0.09, 0.1), 0.35 + 0.65 * smoothstep(0.1, 0.6, uPlants));
  land = mix(land, stream, 0.92 * rivers);
  // Dry sea floor, white with salt.
  if (height < 0.0) land = mix(vec3(0.5, 0.5, 0.36), vec3(0.9, 0.85, 0.74), basin * uDried);
  relief *= 1.0 - 0.7 * rivers;

  vec3 surface = sea ? water : land;
  float city = 0.0;
  float cooled = 0.0;
  if (uToday > 0.0) {
    vec3 photo = textureLod(uTodayMap, here, 0.0).rgb;
    float grey = dot(photo, vec3(0.3333));
    photo = max(mix(vec3(grey), photo, 1.25), 0.0) * 1.28 + 0.015;
    // Where the sea has fallen, the photograph still shows water.
    bool exposed = !sea && height < 0.0;
    if (!sea && uSheets > 0.0) {
      // In the ice ages, steppe and tundra took the place of many forests.
      cooled = smoothstep(0.4, 2.6, -uWarmer);
      vec3 cold = mix(tundra, steppe, smoothstep(8.0, 15.0, warmest)) * (0.65 + 1.1 * grey);
      photo = mix(photo, cold, cooled * 0.85 * smoothstep(23.0, 15.0, warmest) * smoothstep(0.6, 0.3, grey));
    }
    surface = mix(surface, photo, exposed ? 0.0 : uToday);
    city = textureLod(uNightMap, here, 0.0).r * uLights;
  }
  if (uSahara > 0.0 && !sea) {
    float lon = here.x * 360.0 - 180.0;
    float inside = smoothstep(-19.0, -14.0, lon) * (1.0 - smoothstep(33.0, 47.0, lon));
    inside *= smoothstep(9.0, 14.0, latitude) * (1.0 - smoothstep(25.0, 31.0, latitude + 9.0 * (rough - 0.47)));
    // Grass, and large lakes in the low places.
    surface = mix(surface, vec3(0.37, 0.43, 0.17) * (0.75 + 0.5 * rough), 0.88 * inside * uSahara);
    vec2 chad = (vec2(lon, latitude) - vec2(15.5, 14.2)) / vec2(3.1, 3.4);
    float lakes = max(1.0 - smoothstep(0.75, 1.0, length(chad) + 0.5 * (rough - 0.47)), inside * smoothstep(0.75, 0.8, valueNoise(p * 34.0)));
    surface = mix(surface, vec3(0.06, 0.2, 0.3), lakes * uSahara);
  }

  // Ice: on mountains and cold land, on the sea by how long it is frozen each year, and in the ice ages of all times.
  float snow = smoothstep(2.5, -1.5, warmest + 5.0 * (rough - 0.47)) * (1.0 - 0.75 * uToday);
  float floes = 0.0;
  if (sea) {
    float crowded = ice + 1.5 * (rough - 0.47) + 0.35 * (fine - 0.5);
    floes = smoothstep(0.32, 0.62, crowded) * step(0.02, ice);
    // The sea holds its warmth: after the asteroid it cools by 15 degrees, while the land cools by almost 50.
    float chill = warmth - uWarmer + max(1.5 * uWarmer, -15.0);
    snow = max(floes * uMapIce, smoothstep(-1.0, -7.0, chill + 6.0 * (rough - 0.47)));
    snow *= 1.0 - 0.75 * uToday;
    ice = 0.0;
  } else ice = smoothstep(0.4, 0.6, ice + 0.4 * (rough - 0.47)) * uMapIce;
  if (uToday > 0.0) ice *= 1.0 - uToday;
  if (uAntarctica > 0.0 && height > -0.35) {
    ice = max(ice, uAntarctica * smoothstep(-64.0, -68.0, latitude + 8.0 * (rough - 0.47)) * (1.0 - uToday));
  }
  // The published sheets of the last ice ages rise to domes and break off steeply at their edges.
  float melts = 0.0;
  if (uSheets > 0.0) {
    const float NEXT = 1.0;
    float thick = sheetNow(here);
    float toEast = sheetNow(vec2(fract(here.x + NEXT / 360.0), here.y)) - thick;
    float toNorth = sheetNow(vec2(here.x, here.y + NEXT / 180.0)) - thick;
    float covered = uSheets * smoothstep(0.05, 0.42, thick + 0.35 * (rough - 0.47));
    ice = max(ice, covered);
    vec2 falls = vec2(toEast / max(0.3, cos(radians(latitude))), toNorth);
    float domes = -dot(falls, vec2(dot(east, uSunward), dot(north, uSunward))) * 1.1 * smoothstep(-0.05, 0.3, sunHeight);
    relief = mix(relief, domes + 0.4 * relief, covered);
    // Blue ice shows where it melts, close to the edge.
    melts = covered * smoothstep(1.5, 0.5, thick);
    if (!sea) {
      float slice = floor(uSheet);
      float lake = mix(onSheet(slice, here, 1.0), onSheet(min(slice + 1.0, ${ICE_SHEET.count - 1}.0), here, 1.0), uSheet - slice);
      surface = mix(surface, vec3(0.1, 0.33, 0.45), uSheets * smoothstep(0.22, 0.5, lake + 0.2 * (rough - 0.47)));
    }
  }
  float edge = (rough - 0.47) * 34.0 * smoothstep(0.0, 22.0, uIceTo) + 4.0 * (fine - 0.5);
  float frozen = uIceTo > 94.0 ? 0.0 : smoothstep(-2.5, 2.5, abs(latitude) + edge - uIceTo + 5.0 * (1.0 - smoothstep(0.0, 6.0, uIceTo)));
  float fissure = 0.0;
  float white = max(max(ice, snow), frozen);
  if (white > 0.0) {
    // Drifts of snow, and cracks.
    float web = 1.0 - abs(2.0 * valueNoise(p * 9.0 + 2.2 * rough) - 1.0);
    float crack = pow(web, 11.0);
    vec3 cold = mix(vec3(0.8, 0.87, 0.94), vec3(0.97, 0.98, 1.0), smoothstep(0.3, 0.6, rough));
    cold = mix(cold, vec3(0.45, 0.68, 0.82), (sea ? 0.6 : 0.2) * crack);
    cold = mix(cold, vec3(0.5, 0.7, 0.8), 0.55 * melts * smoothstep(0.35, 0.6, rough));
    if (frozen > 0.0) {
      // 64 cells of noise fit around the Earth, so that nothing tears.
      float away = abs(latitude);
      float flows = valueNoise(vec3(here.x * 128.0, latitude * 0.12, 3.0)) * 0.6 + valueNoise(vec3(here.x * 256.0, latitude * 0.2, 9.0)) * 0.4;
      float wavers = 16.0 * (fractalNoise(p * 4.0 + 80.0) - 0.47) + 7.0 * (flows - 0.5);
      if (sea) {
        // Thick ice creeps to the equator. There more of it turns to vapour than falls as snow, so it lies bare and
        // blue, and the dust of the whole way gathers on it. Two narrow bare belts lie near 25 degrees.
        float bare = 1.0 - smoothstep(6.0, 13.0, away + wavers);
        float belt = 0.5 * exp(-pow((away + 0.7 * wavers - 25.0) / 2.6, 2.0));
        vec3 blue = mix(vec3(0.3, 0.5, 0.62), vec3(0.5, 0.7, 0.79), smoothstep(0.3, 0.7, flows));
        vec3 dirty = mix(blue, vec3(0.36, 0.33, 0.29), 0.85 * smoothstep(0.42, 0.6, fractalNoise(p * 11.0 + 50.0) + 0.25 * (flows - 0.5)));
        cold = mix(cold, blue, max(belt, 0.35 * smoothstep(0.6, 0.8, flows)) * frozen);
        cold = mix(cold, dirty, bare * frozen);
        // It breaks where it is squeezed against a coast.
        cold = mix(cold, vec3(0.24, 0.43, 0.56), 0.8 * frozen * crack * smoothstep(1.6, 0.1, depth));
      } else {
        // Cold desert without snow: at low latitudes some ground stays free of ice, and steep rock stands out of it.
        float free_ = (1.0 - smoothstep(9.0, 17.0, away + 1.2 * wavers)) * smoothstep(0.38, 0.52, layers);
        free_ = max(free_, smoothstep(0.35, 0.8, steep) * smoothstep(0.7, 1.6, height));
        cold = mix(cold, vec3(0.47, 0.38, 0.31) * (0.6 + 0.85 * rough), 0.9 * free_ * frozen);
        // Volcanoes break through, and winds carry their ash away.
        vec3 nearby = p * 13.0 + 40.0;
        fissure = smoothstep(0.93, 0.98, valueNoise(nearby)) * smoothstep(0.4, 0.55, rough) * frozen;
      }
      vec3 upwind = p + east * 0.05 * (away < 28.0 ? -1.0 : 1.0) * valueNoise(p * 5.0);
      float ash = smoothstep(0.72, 0.95, valueNoise(upwind * 13.0 + 40.0)) * smoothstep(0.35, 0.65, fractalNoise(p * vec3(12.0, 12.0, 40.0)));
      cold = mix(cold, vec3(0.33, 0.3, 0.28), 0.6 * ash * frozen);
    }
    cold *= 0.9 + 0.2 * fine;
    surface = mix(surface, cold, white);
    relief *= 1.0 - 0.3 * white;
  }
  if (sea) relief *= 0.35;

  // Molten rock, and lava that covers a part of a continent.
  vec3 shine = glowOf(fissure);
  float liquid = sea ? 1.0 - white : 0.0;
  float bare = sea ? 1.0 - uWater : 0.0;
  surface = mix(surface, vec3(0.13, 0.11, 0.11) * (0.7 + 0.7 * rough), bare);
  liquid *= 1.0 - bare;
  if (uMolten > 0.0) {
    float web = cracks(p, uSeconds);
    // An open sea of magma: dark skins drift on it and tear, and between them it wells up bright.
    float open = smoothstep(0.5, 1.0, uMolten);
    vec3 flow = vec3(valueNoise(p * 2.3 + vec3(0.0, uSeconds * 0.05, 0.0)), valueNoise(p * 2.3 + vec3(8.0, 0.0, uSeconds * 0.04)), valueNoise(p * 2.3 + 17.0));
    vec3 stirred = p * 4.2 + 2.6 * flow;
    float broad = fractalNoise(stirred + vec3(0.0, uSeconds * 0.04, 2.0));
    float skin = smoothstep(0.4, 0.56, broad + 0.22 * (rough - 0.47));
    float seams = pow(1.0 - abs(2.0 * valueNoise(stirred * 3.1 + 2.0 * flow.zxy) - 1.0), 5.0);
    float wrinkles = 0.6 + 0.8 * valueNoise(vec3(stirred.xy * 7.0, stirred.z * 2.5));
    float liquidHeat = 0.7 + 0.5 * smoothstep(0.6, 0.35, broad) + 0.2 * wrinkles;
    float magma = mix(liquidHeat, 0.1 + 0.16 * wrinkles + 0.85 * seams, skin);
    float level = mix(smoothstep(0.12, 0.95, web + 0.3 * (rough - 0.47)), magma, open);
    float solid = smoothstep(0.0, 0.25, uMolten);
    surface = mix(surface, vec3(0.13, 0.09, 0.08) * (0.7 + 0.8 * rough), solid);
    shine += glowOf(level * (0.75 + 0.2 * uMolten)) * solid;
    liquid *= 1.0 - solid;
  }
  for (int i = 0; i < 2; i++) {
    vec4 flood = uFlood[i];
    float bare = uFloodState[i].y;
    if (bare <= 0.0 || (sea && height < -0.5)) continue;
    float away = acos(clamp(dot(p, flood.xyz), -1.0, 1.0)) / flood.w;
    if (away > 1.7) continue;
    float ragged = away + 1.5 * (rough - 0.47);
    // It comes and goes in patches: first along its middle, and plants grow back from its edge.
    float covered = 1.0 - smoothstep(0.86 * bare - 0.14, 0.86 * bare, ragged + 0.25 * (fine - 0.5));
    if (covered <= 0.0) continue;
    float web = cracks(p * 2.4, uSeconds * 2.0);
    float front = smoothstep(0.35, 0.8, ragged / max(bare, 0.2));
    surface = mix(surface, vec3(0.14, 0.12, 0.12), covered * 0.94);
    shine += glowOf((web * 1.15 + 0.35 * front) * uFloodState[i].x) * covered;
    relief *= 1.0 - 0.5 * covered;
  }

  // The clouds of today, as satellites saw them, for all times: no one knows the others. The winds carry them to the
  // west near the equator and to the east further out, and every place gets as many as its rain asks for.
  float cloud = 0.0;
  if (uClouds > 0.0) {
    const float LASTS = 64.0;
    float wind = 0.006 * (abs(latitude) < 28.0 ? -0.6 : 1.0) * smoothstep(0.0, 12.0, abs(abs(latitude) - 28.0));
    float seen = 0.0;
    float shaded = 0.0;
    // Two rounds that take turns, so that the winds never draw them out too far.
    for (int i = 0; i < 2; i++) {
      float round_ = uSeconds / LASTS + 0.5 * float(i);
      float share = fract(round_);
      float turn = 0.37 * floor(round_) + 0.21 * float(i) + wind * LASTS * (0.5 - share) / 6.28;
      vec2 bent = here + 0.006 * vec2(valueNoise(p * 7.0 + uSeconds * 0.05) - 0.5, valueNoise(p * 7.0 + 30.0) - 0.5);
      float weight = 1.0 - abs(2.0 * share - 1.0);
      weight = weight * weight * (3.0 - 2.0 * weight);
      seen += weight * cloudsMoved(bent, turn);
      vec2 sunSide = vec2(dot(east, uSunward), dot(north, uSunward)) * vec2(0.5, 1.0);
      shaded += weight * cloudsMoved(bent + 0.004 * sunSide, turn);
    }
    // Their own edges are finer than the picture that they come from.
    vec3 grown = p + 0.004 * uSeconds * wind * east;
    seen += (0.16 + 0.1 * uClose) * (fractalNoise(grown * 42.0) - 0.47) * smoothstep(0.08, 0.35, seen);
    if (uClose > 0.0) seen += 0.3 * uClose * (fractalNoise(grown * 260.0) - 0.47) * smoothstep(0.1, 0.4, seen);
    float asked = mix(0.62, 0.3, smoothstep(0.25, 0.8, rain)) + 0.55 * (0.62 - uClouds);
    float drawn = smoothstep(asked - 0.16, asked + 0.42, seen);
    if (uTodayClouds > 0.0) {
      float now = smoothstep(0.12, 0.85, textureLod(uCloudMap, here, 0.0).r) * 0.85;
      drawn = mix(drawn, now, uTodayClouds);
    }
    cloud = drawn * 0.92;
    // Thick clouds throw shadows on each other.
    vec3 top = vec3(0.93, 0.94, 0.96) * (1.0 + 0.9 * clamp(seen - shaded, -0.25, 0.12) * (1.0 - uTodayClouds));
    surface = mix(surface, top, cloud);
    shine *= 1.0 - 0.75 * cloud;
    relief *= 1.0 - cloud;
    liquid *= 1.0 - cloud;
  }
  if (uSteam > 0.0) {
    // Bands that storms curl up, with gaps between them until it is all closed.
    vec3 drift = vec3(uSeconds * 0.03, 0.0, 0.0);
    float curl = valueNoise(p * 3.2 - drift);
    float bands = fractalNoise(vec3(p.xy * 2.6, p.z * 7.0) + drift + 1.6 * curl + 0.5 * rough);
    float towers = pow(1.0 - abs(2.0 * valueNoise(p * vec3(9.0, 9.0, 16.0) + 3.0 * curl + drift) - 1.0), 3.0);
    float thick = uSteam * smoothstep(0.34, 0.6, bands + 0.34 * uSteam * uSteam);
    // Lit from below by what still glows.
    vec3 steam = mix(vec3(0.5, 0.38, 0.3), vec3(0.98, 0.9, 0.78), smoothstep(0.3, 0.66, bands + 0.12 * towers));
    surface = mix(surface, steam, thick);
    shine *= 1.0 - 0.8 * thick;
    shine += vec3(1.0, 0.36, 0.1) * thick * uMolten * 0.55 * smoothstep(0.62, 0.32, bands);
    relief *= 1.0 - thick;
    liquid *= 1.0 - thick;
  }
  if (uHaze > 0.0) {
    float layer = uHaze * (0.8 + 0.12 * sin(latitude * 0.12 + 2.0 * rough)) * mix(1.12, 0.9, facing);
    surface = mix(surface, vec3(0.88, 0.5, 0.18) * (0.86 + 0.24 * rough), clamp(layer, 0.0, 0.96));
    relief *= 1.0 - layer;
    liquid *= 1.0 - layer;
  }

  // Bodies that hit: ground that glows in its cracks, and hot rock that splashes outwards.
  for (int i = 0; i < ${MAX_HOT_SPOTS}; i++) {
    float since = uHotSince[i];
    if (uHotSpots[i].w <= 0.0 || since < 0.0) continue;
    float away = acos(clamp(dot(p, uHotSpots[i].xyz), -1.0, 1.0)) / uHotSpots[i].w;
    float thrown = raysFrom(uHotSpots[i].xyz, p, away, 6.0, 1.2, since * 1.4);
    float ragged = away * (0.72 + 0.56 * thrown) + 0.7 * (rough - 0.47);
    float cooled = exp(-since * 0.9);
    float pit = (1.0 - smoothstep(0.15, 0.62, ragged)) * cooled;
    float front = 0.25 + 1.15 * since;
    float splash = exp(-pow((ragged - front) / 0.24, 2.0)) * exp(-since * 1.2);
    splash *= smoothstep(0.35, 0.7, raysFrom(uHotSpots[i].xyz, p, away, 13.0, 2.0, since * 2.5));
    float flash = exp(-since * 7.0) * exp(-ragged * ragged * 2.2) * (0.4 + 1.2 * smoothstep(0.3, 0.65, rough));
    float ash = (1.0 - smoothstep(0.5, 1.6 + since, ragged)) * smoothstep(0.0, 0.7, since) * smoothstep(3.2, 1.6, since);
    surface = mix(surface, vec3(0.32, 0.24, 0.19), 0.7 * ash);
    shine += glowOf(1.3 * pit * (0.35 + 1.2 * cracks(p * 1.6, uSeconds)) + 1.2 * splash);
    shine += vec3(1.0, 0.8, 0.5) * 0.9 * flash;
  }

  // The first days after the great impact.
  if (uDust > 0.0 || uCraterHeat > 0.0 || uDark > 0.0 || uFlash > 0.0) {
    float away = acos(clamp(dot(p, uCrater), -1.0, 1.0));
    // Rock flies out in rays.
    float rays = raysFrom(uCrater, p, away, 5.0, 0.8, 0.0);
    // Once it has closed, no gap is left on the far side.
    float broken = fractalNoise(p * 4.0 + 70.0);
    float front = uDust * mix(0.62 + 0.22 * rays + 0.75 * broken, 1.2, smoothstep(2.3, 3.1, uDust));
    float inside = 1.0 - smoothstep(front - 0.3 * min(1.0, front), front + 0.02, away);
    float smoke = fractalNoise(p * 6.0 + vec3(uSeconds * 0.05, 0.0, 0.0));
    // While the sky glows, land and sea still show through it.
    float veil = inside * max(uDark * (1.0 - 0.45 * uGlow), 0.4 * uGlow) * (0.6 + 0.75 * smoke);
    float burning = 0.0;
    if (!sea) burning = uFires * inside * smoothstep(0.62, 0.85, valueNoise(p * 75.0 + vec3(0.0, 0.0, uSeconds * 0.4)) * (0.55 + valueNoise(p * 9.0))) * smoothstep(0.5, 1.1, moist);
    surface = mix(surface, vec3(0.25, 0.19, 0.145) * (0.62 + 0.9 * smoke), clamp(veil, 0.0, 0.97));
    liquid *= 1.0 - inside;
    shine *= 1.0 - 0.8 * inside;
    // Beads of rock that glow as they fall back into the air: countless streaks that lead away from the crater.
    float streaks = 0.55 * raysFrom(uCrater, p, away, 70.0, 26.0, uSeconds * 1.6) + 0.45 * raysFrom(uCrater, p, away, 31.0, 13.0, uSeconds * 1.1);
    float showers = smoothstep(0.34, 0.64, fractalNoise(p * 5.0 + vec3(0.0, uSeconds * 0.06, 30.0)) + 0.24 * (rays - 0.5));
    float beads = 0.06 + 0.16 * showers + smoothstep(0.45, 0.85, streaks + 0.3 * (showers - 0.45)) * (0.2 + 1.0 * showers);
    // The first to come down glow the most.
    beads *= 0.75 + 0.9 * exp(-pow((away - front + 0.12) / 0.16, 2.0));
    shine += glowOf(inside * uGlow * beads * 0.85);
    shine += vec3(1.0, 0.42, 0.08) * burning * 1.1;
    if (sea && uWaveHeight > 0.0) {
      // Drawn on top of the dust. How far it is past here follows from how much later it gets to the places around.
      const float NEAR = 0.03;
      float arrives = textureLod(uWaveMap, here, 0.0).r;
      vec2 later = vec2(
        textureLod(uWaveMap, placeOn(normalize(p + east * NEAR)), 0.0).r - textureLod(uWaveMap, placeOn(normalize(p - east * NEAR)), 0.0).r,
        textureLod(uWaveMap, placeOn(normalize(p + north * NEAR)), 0.0).r - textureLod(uWaveMap, placeOn(normalize(p - north * NEAR)), 0.0).r
      ) / (2.0 * NEAR * 6371.0);
      float past = (uHours - arrives) / clamp(length(later), 1.0 / 900.0, 1.0 / 60.0) + 110.0 * (rough - 0.47);
      float crest = exp(-pow(past / 62.0, 2.0)) * (0.25 + 1.1 * smoothstep(0.25, 0.7, valueNoise(p * 13.0 + 3.0)));
      // Smaller ones follow the first.
      float trail = step(0.0, past) * exp(-past / 850.0) * smoothstep(0.35, 0.75, valueNoise(p * 24.0 + 9.0));
      crest += 0.6 * trail * pow(0.5 + 0.5 * cos(past / 46.0 + 2.5 * rough), 5.0);
      crest *= uWaveHeight;
      surface = mix(surface, vec3(0.5, 0.82, 0.95), min(0.9, crest));
      shine += vec3(0.05, 0.16, 0.2) * crest;
    }
    // The crater: a hot floor with a ring of peaks inside its rim, and rock thrown out over the land around in rays.
    float wide = away / 0.0155 + 0.35 * (fine - 0.5) + 0.5 * (rough - 0.47);
    float bowl = 1.0 - smoothstep(0.8, 1.05, wide);
    float ringed = exp(-pow((wide - 1.05) / 0.16, 2.0)) + 0.8 * exp(-pow((wide - 0.45) / 0.13, 2.0));
    float blanket = smoothstep(3.6, 1.1, wide * (0.75 + 0.5 * rays)) * (1.0 - bowl);
    surface = mix(surface, vec3(0.36, 0.3, 0.26) * (0.6 + 0.8 * rough), 0.8 * max(bowl, blanket) * uCraterHeat);
    surface += vec3(0.3, 0.24, 0.2) * ringed * uCraterHeat * (1.0 - veil);
    shine += glowOf((0.3 + 1.2 * cracks(p * 9.0, uSeconds)) * bowl * uCraterHeat * uCraterHeat);
    shine += surface * vec3(1.0, 0.5, 0.2) * uFireball * 1.1 * exp(-away / 0.07);
    shine += (surface + 0.1) * vec3(1.0, 0.93, 0.82) * uFlash * 2.2 * exp(-away / 0.014);
  }

  float grey = dot(surface, vec3(0.299, 0.587, 0.114));
  surface = max(mix(vec3(grey), surface, uChroma), 0.0);

  float light = smoothstep(-0.02, 0.06, sunHeight) * pow(max(sunHeight + clamp(relief, -0.55, 0.65), 0.0), 0.8);
  vec3 color = surface * (light * 1.14 + 0.024);
  float mirror = max(dot(reflect(-uSunward, normal), toCamera), 0.0);
  // The Sun on the water: a wide, soft patch, for waves tilt the surface, and uneven, for the wind does not blow evenly.
  float waves = 0.35 + 1.3 * smoothstep(0.3, 0.7, fractalNoise(p * vec3(6.0, 6.0, 11.0) + 90.0)) * (0.7 + 0.6 * fine);
  color += vec3(1.0, 0.92, 0.75) * liquid * (0.17 * pow(mirror, 7.0) + 0.16 * pow(mirror, 40.0)) * waves * light;
  float night = 1.0 - smoothstep(-0.12, 0.05, sunHeight);
  color += surface * vec3(0.045, 0.07, 0.13) * night;
  color += shine * mix(0.72, 1.0, facing);
  color += mix(vec3(1.0, 0.6, 0.24), vec3(1.0, 0.93, 0.76), smoothstep(0.15, 0.6, city)) * city * 2.3 * night * (1.0 - 0.5 * cloud);
  float limb = pow(1.0 - facing, 3.0);
  color += uAir * limb * uAirStrength * smoothstep(-0.25, 0.35, sunHeight);
  // Next to such a light, everything else looks dark.
  color *= 1.0 - 0.8 * uFlash * smoothstep(0.004, 0.05, acos(clamp(dot(p, uCrater), -1.0, 1.0)));
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A thin shell of air around the globe, seen from outside against the dark. */
export const airFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
uniform vec3 uSunward;
uniform vec3 uAir;
uniform float uAirStrength;
uniform vec3 uMiddle;
/** Radius of the ground, and of the shell, km. */
uniform vec2 uRadii;
uniform vec3 uShine;
void main() {
  vec3 ray = -normalize(vToCamera);
  float along = dot(uMiddle, ray);
  vec3 closest = ray * along - uMiddle;
  float over = (length(closest) - uRadii.x) / (uRadii.y - uRadii.x);
  float thick = exp(-4.2 * max(over, 0.0)) * (1.0 - smoothstep(0.7, 1.0, over));
  float day = smoothstep(-0.35, 0.4, dot(normalize(closest), uSunward));
  gl_FragColor = vec4((uAir * uAirStrength * day * 0.8 + uShine) * thick, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Rocks around the young Sun that pass the growing Earth, and some that fall on it. */
export const swarmVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Three numbers from 0 to 1, and one for its size. */
attribute vec4 aLuck;
uniform float uHeight;
uniform float uSeconds;
uniform float uRadius;
uniform float uAmount;
uniform vec3 uSunSide;
varying vec3 vColor;
varying vec3 vHot;
varying vec3 vSunView;
varying vec4 vLuck;
varying float vSize;
void main() {
  float falls = step(aLuck.w, 0.13);
  vec3 at;
  float heat = 0.0;
  // They go around the Sun with the Earth: those closer to it overtake, those further out fall behind.
  vec3 out_ = -normalize(vec3(uSunSide.xy, 0.0));
  vec3 along = vec3(-out_.y, out_.x, 0.0);
  float side = (aLuck.x - 0.5) * 2.0;
  float away = side * (4.0 + 34.0 * abs(side));
  float length_ = 90.0;
  float place = mod(aLuck.y * length_ - away * uSeconds * 0.16, length_) - 0.5 * length_;
  float high = (aLuck.z - 0.5) * (2.2 + 0.09 * abs(away));
  at = (out_ * away + along * place + vec3(0.0, 0.0, high));
  if (falls > 0.0) {
    // Free fall: slow far out, fast at the end.
    float s = fract(aLuck.y + uSeconds * (0.1 + 0.1 * aLuck.z));
    float gone = pow(1.0 - s, 0.6667);
    vec3 from = normalize(vec3(cos(aLuck.x * 6.2832), sin(aLuck.x * 6.2832), (aLuck.z - 0.5) * 1.3));
    vec3 aside = normalize(cross(from, vec3(0.2, 0.1, 1.0)));
    float swing = 1.3 * (1.0 - gone);
    at = (from * cos(swing) + aside * sin(swing)) * (uRadius + 13.0 * gone);
    heat = smoothstep(1.6, 0.0, length(at) - uRadius);
  }
  // Nothing flies through the Earth.
  float gap = length(at);
  if (falls < 1.0 && gap < 1.5 * uRadius) at *= 1.5 * uRadius / max(gap, 1e-3);
  vec4 world = modelMatrix * vec4(at, 1.0);
  float scale = length(modelMatrix[0].xyz);
  float size = scale * (0.02 + 0.075 * pow(fract(aLuck.w * 7.77), 6.0)) * uHeight * projectionMatrix[1][1] / length(world.xyz);
  float shown = step(fract(aLuck.w * 31.7), uAmount);
  vec3 rock = mix(vec3(0.62, 0.53, 0.44), vec3(0.5, 0.52, 0.58), fract(aLuck.w * 13.3));
  vColor = rock * clamp(size / 1.6, 0.28, 1.0) * (0.55 + 0.6 * aLuck.z) * shown;
  vHot = vec3(1.0, 0.4, 0.1) * heat * shown;
  vSunView = normalize(mat3(viewMatrix) * mat3(modelMatrix) * uSunSide);
  vLuck = aLuck;
  // The outline of a lump lies within its square.
  vSize = clamp(1.35 * size, 1.7, 60.0);
  gl_PointSize = shown * vSize;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** Each of them as a rough lump that tumbles, with a lit and a dark side. */
export const lumpFragment = /* glsl */ `
precision highp float;
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying vec3 vHot;
varying vec3 vSunView;
varying vec4 vLuck;
varying float vSize;
uniform float uSeconds;
${noiseGlsl}
void main() {
  vec2 off = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
  float light = 0.7;
  float hot = 1.0;
  if (vSize > 3.0) {
    float turn = 6.28 * vLuck.x + (vLuck.y - 0.5) * 1.6 * uSeconds;
    mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    vec2 own = spin * off;
    // Longer than wide, and with corners.
    vec2 shaped = own * vec2(1.0, 1.15 + 0.8 * vLuck.z);
    vec3 seed = vLuck.xyz * 40.0;
    float edge = 0.6 + 0.75 * (valueNoise(vec3(normalize(shaped + 1e-5) * 1.7, 0.0) + seed) - 0.35);
    float far = length(shaped) / min(edge, 1.0);
    if (far > 1.0) discard;
    vec3 normal = vec3(shaped * 0.9, sqrt(max(1.0 - far * far, 0.0)) + 0.15);
    vec3 at = vec3(own * 2.4, normal.z) + seed;
    normal.xy += 1.1 * vec2(valueNoise(at * 1.3) - 0.5, valueNoise(at * 1.3 + 9.0) - 0.5);
    normal.xy = normal.xy * spin;
    float grain = valueNoise(at * 2.6);
    light = (max(dot(normalize(normal), vSunView), 0.0) * 1.5 + 0.06) * (0.55 + 0.8 * grain);
    hot = 0.35 + 1.1 * grain;
  }
  gl_FragColor = vec4(vColor * light + vHot * hot, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Dust and gravel between the rocks, drawn out into streaks along the way around the Sun. */
export const dustFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vSurface;
uniform float uSeconds;
uniform float uAmount;
uniform vec3 uSunSide;
${noiseGlsl}
void main() {
  vec2 outwards = -normalize(uSunSide.xy);
  float away = dot(vSurface.xy, outwards);
  float along = dot(vSurface.xy, vec2(-outwards.y, outwards.x));
  // Whatever is closer to the Sun is faster.
  float moved = along + away * uSeconds * 0.16;
  float streaks = fractalNoise(vec3(away * 0.42, moved * 0.05, 1.0)) * 0.7 + fractalNoise(vec3(away * 1.7, moved * 0.16, 7.0)) * 0.5;
  float far = length(vSurface.xy);
  float thick = smoothstep(0.36, 0.85, streaks) * exp(-far / 34.0) * smoothstep(1.3, 5.0, far);
  vec3 color = mix(vec3(0.62, 0.4, 0.24), vec3(0.4, 0.42, 0.5), smoothstep(-14.0, 22.0, away));
  gl_FragColor = vec4(color * thick * uAmount * 0.75, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Rock that was thrown up by the impact and falls freely around the Earth: computed, one ellipse for each. */
export const ejectaVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Half the long axis of its ellipse in radii of the Earth, how stretched that is, and where on it it began. */
attribute vec4 aOrbit;
/** The way that it left, along the ground. */
attribute vec3 aWay;
uniform float uHeight;
uniform float uSince;
uniform vec3 uCrater;
uniform float uStrength;
varying vec3 vColor;
/** Its way on the screen, and half its width in parts of the square. */
varying vec3 vStreak;
/** Where it is after some seconds, in radii, and whether it still flies. */
vec4 flown(float since) {
  float a = aOrbit.x;
  float e = aOrbit.y;
  // Seconds for one radian of a lap at the surface of the Earth: the square root of radius^3 / GM.
  float mean = aOrbit.z + since / (${Math.sqrt(6371 ** 3 / 398_600.4).toFixed(2)} * pow(a, 1.5));
  float turn = mean + e * sin(mean);
  for (int i = 0; i < 7; i++) turn -= (turn - e * sin(turn) - mean) / (1.0 - e * cos(turn));
  float away = a * (1.0 - e * cos(turn));
  float angle = 2.0 * atan(sqrt(1.0 + e) * sin(0.5 * turn), sqrt(1.0 - e) * cos(0.5 * turn)) - aOrbit.w;
  bool landed = mean > 6.28318530718 || (away < 1.0 && since > 20.0);
  return vec4((uCrater * cos(angle) + aWay * sin(angle)) * max(away, 1.0), landed ? 0.0 : 1.0);
}
void main() {
  vec4 now = flown(uSince);
  vec4 earlier = flown(max(0.0, uSince - 4.0 - 0.07 * min(uSince, 1500.0)));
  mat4 seen = projectionMatrix * viewMatrix * modelMatrix;
  vec4 front = seen * vec4(now.xyz, 1.0);
  vec4 back = seen * vec4(earlier.xyz, 1.0);
  // In samples of the picture.
  vec2 middle = 0.5 * uHeight * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
  vec2 way = (front.xy / front.w - back.xy / back.w) * middle;
  float luck = fract(float(gl_VertexID) * 0.7548776662);
  float drawn = min(length(way), 5.0 + 24.0 * luck * luck);
  way = drawn > 0.01 ? normalize(way) : vec2(1.0, 0.0);
  float wide = 1.1 + 1.3 * luck * luck * luck;
  vStreak = vec3(way, wide / (drawn + wide));
  float away = length(now.xyz);
  float heat = exp(-uSince / (260.0 + 700.0 * luck)) + 1.6 * (1.0 - smoothstep(1.0, 1.045, away)) * step(300.0, uSince);
  vec3 glow = vec3(1.0, 0.36, 0.08) * heat + vec3(0.1, 0.4, 0.25) * heat * heat * luck;
  vColor = (vec3(0.4, 0.32, 0.27) + glow) * (0.2 + 0.9 * luck * luck) * uStrength;
  gl_PointSize = drawn + wide;
  gl_Position = front;
  gl_Position.xy -= 0.5 * way * drawn / middle * front.w;
  if (now.w < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}
`;

/** A streak that fades towards its tail. */
export const streakFragment = /* glsl */ `
precision highp float;
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying vec3 vStreak;
void main() {
  vec2 off = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
  float along = dot(off, vStreak.xy);
  if (abs(dot(off, vec2(-vStreak.y, vStreak.x))) > vStreak.z || abs(along) > 1.0) discard;
  gl_FragColor = vec4(vColor * (0.55 + 0.45 * along), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Fire, smoke and rock that burst out of the ground, seen along each line of sight. Lengths are in units of how far
 * the cloud has got, so that its billows grow with it.
 */
export const burstVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRay = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const burstFragment = /* glsl */ `
precision highp float;
varying vec3 vRay;
/** From the camera to where it comes out of the ground, and to the middle of the Earth. */
uniform vec3 uFrom;
uniform vec3 uMiddle;
/** Radius of the Earth. */
uniform float uGround;
uniform vec3 uUp;
uniform vec3 uSunward;
uniform float uHeat;
uniform float uStrength;
/** 0 = a fresh ball of fire, 1 = an old cloud. */
uniform float uAge;
uniform float uSeconds;
uniform int uSteps;
/** Beyond this there is nothing of it. */
uniform float uEdge;
${noiseGlsl}
${quickNoiseGlsl}

vec3 fire(float heat) {
  vec3 dim = vec3(0.62, 0.1, 0.015) * smoothstep(0.08, 0.5, heat);
  vec3 bright = vec3(0.6, 0.42, 0.05) * smoothstep(0.4, 0.95, heat);
  return dim + bright + vec3(0.2, 0.45, 0.6) * smoothstep(1.0, 1.7, heat);
}
/** How dense it is at a place, how hot, and how far out of the clefts, which is where sunlight gets to. */
vec3 billows(vec3 p, float high) {
  vec3 level = p - uUp * dot(p, uUp);
  float away = length(level);
  vec3 way = level / max(away, 1e-4);
  // In jets of different length.
  float jets = quickNoise(way * 2.6 + 3.0) * 0.6 + quickNoise(way * 7.0 + p * 2.0 + 8.0) * 0.4 - 0.5;
  float wide = mix(0.2, 0.34, uAge) + mix(0.22, 0.5, uAge) * smoothstep(0.12, 0.85, high) + 0.2 * jets;
  float top = 0.98 + 0.35 * jets;
  float foot = 0.34 + 0.12 * uAge;
  float lean = away - foot - 0.8 * high - 0.3 * jets;
  // Most places are empty, whatever the finer noise adds there: up to 0.4 for a knot, and 0.18 for a ray.
  float most = 0.42 * (0.35 + 0.5 * high);
  bool inColumn = min(wide + 0.28 * uAge - away, 0.8 * (top - high)) + most > 0.0;
  bool inCurtain = uAge < 0.85 && high < 0.74 && abs(lean) < 0.38;
  bool inSurge = high < 0.16 && away < 1.7;
  if (!inColumn && !inCurtain && !inSurge) return vec3(0.0);

  vec3 q = p * 3.4 + vec3(5.0, 9.0, 2.0) - uUp * uSeconds * 0.16;
  vec3 bend = vec3(quickNoise(q * 0.7), quickNoise(q * 0.7 + 11.0), quickNoise(q * 0.7 + 23.0));
  // Billows are round heads with narrow clefts between them.
  vec3 heads = q * 1.5 + 1.2 * bend;
  float puffs = 0.6 * abs(2.0 * quickNoise(heads) - 1.0) + 0.3 * abs(2.0 * quickNoise(heads * 2.3 + 7.0) - 1.0)
    + 0.18 * abs(2.0 * quickNoise(heads * 5.1 + 13.0) - 1.0);
  float knots = 0.6 * (quickFractalNoise(q + 1.7 * bend) - 0.47) + 0.55 * (puffs - 0.42);
  // A column of vapour and fire that rises and opens out at the top. Later its edge is frayed.
  if (uAge > 0.0) wide += 0.5 * uAge * (0.5 * quickNoise(way * 5.0 + 17.0) + 0.5 * quickNoise(way * 15.0 + 4.0) - 0.45);
  float column = min(wide - away, 0.8 * (top - high)) + 1.05 * knots * (0.35 + 0.5 * high);
  // It thins out as it grows old.
  float dense = smoothstep(0.0, 0.13 + 0.4 * uAge, column);
  // Around it the curtain of rock: a cone that leans outwards, drawn out into rays, and falls back at its foot.
  float rays = 0.62 * quickNoise(way * 9.0 + 2.0) + 0.38 * quickNoise(way * 27.0 + high * 1.5 + 5.0);
  lean -= 0.35 * (rays - 0.5) + 0.12 * knots;
  float tall = 0.24 + 0.5 * smoothstep(0.35, 0.75, rays);
  float curtain = exp(-lean * lean * 200.0) * smoothstep(tall, 0.55 * tall, high) * (0.35 + 1.0 * smoothstep(0.32, 0.6, rays));
  curtain *= 1.0 - smoothstep(0.35, 0.85, uAge);
  // Dust that rolls outwards along the ground.
  float surge = smoothstep(0.0, 0.2, 0.16 + 0.1 * uAge - abs(away - 0.72 - 0.1 * jets) * 0.5 + 0.55 * knots - 3.2 * high) * 0.4;
  float all = max(dense, max(0.9 * curtain, surge));
  if (all < 0.004) return vec3(0.0);
  // Hot gas wells up between cooler billows.
  float veins = 1.0 - abs(2.0 * quickNoise(q * 1.9 + 3.0 * bend + 31.0) - 1.0);
  float soot = quickFractalNoise(q * 3.1 + 2.0 * bend + 47.0);
  // The clefts let the heat inside be seen, while the heads have cooled and are dark with soot.
  float hot = 0.7 * max(column - 0.05, 0.0) + 3.2 * (0.36 - puffs) + 4.0 * (soot - 0.5) + 0.9 * veins * veins * veins
    + 0.35 * (1.0 - high);
  // The curtain is molten at its foot and dark above it.
  float glows = mix(hot, 0.85 - 2.6 * high + 1.8 * (rays - 0.5), smoothstep(0.0, 0.3, 0.9 * curtain - dense));
  glows = mix(glows, 0.12, smoothstep(0.0, 0.2, surge - max(dense, 0.9 * curtain)));
  return vec3(all, glows, puffs + 0.5 * (rays - 0.5));
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uFrom, ray);
  float reach = uEdge * uEdge - max(dot(uFrom, uFrom) - along * along, 0.0);
  if (reach <= 0.0) discard;
  float from = max(0.0, along - sqrt(reach));
  float to = along + sqrt(reach);
  // The Earth hides what is behind it.
  float nearest = dot(uMiddle, ray);
  float under = uGround * uGround - max(dot(uMiddle, uMiddle) - nearest * nearest, 0.0);
  if (under > 0.0 && nearest > 0.0) to = min(to, nearest - sqrt(under));
  if (to <= from) discard;

  vec3 light = vec3(0.0);
  float open = 1.0;
  float stride = (to - from) / float(uSteps);
  float t = from + stride * hash3(vec3(gl_FragCoord.xy, 1.0));
  for (int i = 0; i < uSteps; i++) {
    vec3 p = ray * t - uFrom;
    float high = max(length(ray * t - uMiddle) - uGround, 0.0);
    vec3 here = billows(p, high);
    if (here.x > 0.004) {
      // The side of the cloud that faces the Sun is lit, and on it the heads more than the clefts.
      vec3 outwards = normalize(p - uUp * 0.3 + 1e-4);
      float lit = 0.62 + 0.45 * dot(outwards, uSunward);
      lit = clamp(lit * mix(2.6 * (here.z - 0.12), 0.9, 0.45 * uAge), 0.05, 1.15);
      vec3 smoke = mix(vec3(0.3, 0.2, 0.14), vec3(0.42, 0.35, 0.29), uAge) * lit;
      float lets = exp(-here.x * uStrength * 9.0 * stride);
      light += open * (1.0 - lets) * (smoke + fire(uHeat * here.y));
      open *= lets;
      if (open < 0.03) break;
    }
    t += stride;
  }
  gl_FragColor = vec4(light, 1.0 - open);
}
`;

/** The rough shape of a small body, and the pits in it. Expects p on a sphere. */
const bodyGlsl = /* glsl */ `
uniform float uLumps;
float lumps(vec3 p) {
  return uLumps * (fractalNoise(p * 1.7 + 3.0) - 0.47) * 1.5 + 0.3 * uLumps * (fractalNoise(p * 5.0) - 0.47);
}
/** Craters of about one size: a bowl and a raised rim around it. */
float pits(vec3 p, float fine, float seed) {
  vec3 q = p * fine;
  vec3 corner = floor(q - 0.5);
  float height = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 cell = corner + vec3(i & 1, (i >> 1) & 1, i >> 2);
    float luck = hash3(cell + seed);
    if (luck > 0.62) continue;
    vec3 middle = cell + 0.5 + 0.7 * (vec3(luck / 0.62, hash3(cell + seed + 7.0), hash3(cell + seed + 13.0)) - 0.5);
    float size = 0.2 + 0.3 * hash3(cell + seed + 29.0);
    float away = length(q - middle) / size;
    float fresh = 0.5 + 0.5 * hash3(cell + seed + 41.0);
    if (away < 1.6) height += size * fresh * (away < 1.0 ? 0.75 * (away * away - 1.0) + 0.2 : 0.2 * exp(-7.0 * (away - 1.0) * (away - 1.0) - 2.0 * (away - 1.0)));
  }
  return height / fine;
}
`;

/** A body on its way: rough rock, dark or already glowing. */
export const rockVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying mat3 vTurned;
${noiseGlsl}
${bodyGlsl}
/** Longer than wide, as small bodies are. */
const vec3 SHAPE = vec3(1.16, 0.96, 0.86);
void main() {
  vec3 p = normalize(position);
  vec3 a = normalize(cross(p, vec3(0.3, 0.2, 0.9)));
  vec3 b = cross(p, a);
  const float STEP = 0.07;
  vec3 stretched = mix(vec3(1.0), SHAPE, smoothstep(0.1, 0.35, uLumps));
  vec3 here = p * (1.0 + lumps(p)) * stretched;
  vec3 one = normalize(p + a * STEP);
  vec3 two = normalize(p + b * STEP);
  vec3 bent = cross(one * (1.0 + lumps(one)) * stretched - here, two * (1.0 + lumps(two)) * stretched - here);
  vSurface = p;
  vTurned = mat3(modelMatrix) / length(modelMatrix[0].xyz);
  vNormalWorld = normalize(vTurned * bent) * sign(dot(bent, p));
  vec4 world = modelMatrix * vec4(here, 1.0);
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const rockFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying mat3 vTurned;
uniform vec3 uSunward;
uniform vec3 uColor;
uniform float uSeconds;
uniform float uMolten;
/** The way that it flies, how much of the air it has behind it, and the light of the Earth: from where, how much. */
uniform vec3 uFlies;
uniform float uThrough;
uniform vec4 uEarthlight;
${noiseGlsl}
${lavaGlsl}
${bodyGlsl}
float relief(vec3 p) {
  float height = pits(p, 2.1, 3.0) + 0.9 * pits(p, 4.7, 11.0) + 0.8 * pits(p, 10.0, 23.0);
  // Boulders on a field of rubble.
  return height + 0.012 * smoothstep(0.62, 0.85, valueNoise(p * 26.0)) + 0.05 * (fractalNoise(p * 6.0) - 0.47);
}
void main() {
  vec3 p = normalize(vSurface);
  vec3 a = normalize(cross(p, vec3(0.3, 0.2, 0.9)));
  vec3 b = cross(p, a);
  const float STEP = 0.012;
  float here = relief(p);
  vec2 slope = vec2(relief(normalize(p + a * STEP)) - here, relief(normalize(p + b * STEP)) - here) / STEP;
  vec3 normal = normalize(normalize(vNormalWorld) - 1.25 * (vTurned * (a * slope.x + b * slope.y)));
  float light = pow(max(dot(normal, uSunward), 0.0), 0.85);
  float rough = fractalNoise(p * 4.0);
  float dusty = smoothstep(0.38, 0.6, fractalNoise(p * 2.2 + 20.0));
  vec3 color = uColor * mix(vec3(0.85, 0.9, 1.0), vec3(1.2, 1.02, 0.86), dusty) * (0.6 + 0.85 * rough);
  // Dust collects in the pits, and the rims are bare.
  color *= 1.0 + clamp(5.0 * here, -0.3, 0.5);
  color *= light * 1.7 + 0.03 + uEarthlight.w * vec3(0.4, 0.6, 1.0) * max(dot(normal, uEarthlight.xyz), 0.0);
  color += glowOf(cracks(p, uSeconds) * uMolten);
  // In front the air is squeezed until it is hotter than the surface of the Sun.
  float front = 0.5 + 0.5 * dot(normal, uFlies);
  float hot = uThrough * (0.25 + 2.3 * pow(front, 2.5)) * (0.75 + 0.5 * valueNoise(p * 7.0 + uSeconds * 3.0));
  color += vec3(1.0, 0.62, 0.3) * hot + vec3(0.25, 0.4, 0.55) * hot * hot * 0.5;
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Air that glows behind a body on its way down: a band that always faces the camera, from the body to the rear. */
export const trailVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Both ends relative to the camera, km, and half its width there. */
uniform vec3 uHead;
uniform vec3 uTail;
uniform vec2 uWide;
varying vec2 vPlace;
void main() {
  // From a little ahead of the body on.
  float along = position.x + 0.5;
  vec3 way = normalize(uTail - uHead);
  vec3 at = mix(uHead - way * uWide.x, uTail, along);
  vec3 aside = normalize(cross(way, at));
  float wide = mix(uWide.x, uWide.y, sqrt(along));
  vPlace = vec2(along, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(at + aside * position.y * wide, 1.0);
  #include <logdepthbuf_vertex>
}
`;

/** The blinding light of the hit itself: a square that faces the camera. */
export const flashVertex = /* glsl */ `
varying vec2 vPlace;
void main() {
  vec4 middle = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
  vPlace = position.xy;
  middle.xy += position.xy * length(modelMatrix[0].xyz);
  // In front of the ground, which it lights up.
  gl_Position = projectionMatrix * middle;
}
`;
export const flashFragment = /* glsl */ `
precision highp float;
varying vec2 vPlace;
uniform float uStrength;
uniform float uSeconds;
${noiseGlsl}
void main() {
  float away = length(vPlace);
  if (away > 1.0) discard;
  vec2 way = vPlace / max(away, 1e-4);
  float rays = 0.6 + 0.8 * valueNoise(vec3(way * 5.0, uSeconds * 0.7));
  float ends = pow(1.0 - away, 2.0);
  float core = exp(-pow(away / (0.09 + 0.03 * rays), 2.0)) * 3.0;
  float halo = 0.55 * exp(-away / (0.07 * rays + 0.02));
  // Thin beams, as in every lens.
  float beams = 0.5 * exp(-abs(vPlace.y) / 0.012) * exp(-abs(vPlace.x) / 0.3);
  vec3 color = vec3(1.0, 0.97, 0.9) * (core + beams) + vec3(1.0, 0.6, 0.26) * halo;
  gl_FragColor = vec4(color * ends * uStrength, 1.0);
}
`;

export const trailFragment = /* glsl */ `
precision highp float;
#include <logdepthbuf_pars_fragment>
varying vec2 vPlace;
uniform float uSeconds;
uniform float uThrough;
/** How far it has faded, 0 to 1. */
uniform float uGone;
/** Its length in units of its width. */
uniform float uLong;
${noiseGlsl}
void main() {
  float along = vPlace.x;
  // Gusts tear it apart, the more the older it is.
  vec3 q = vec3(along * uLong * 1.3 - uSeconds * 2.2 * (1.0 - uGone), vPlace.y * 1.5, uSeconds * 0.25);
  float torn = fractalNoise(q) - 0.47;
  float side = vPlace.y + (0.5 * along + 0.8 * uGone) * torn * 1.8;
  float nose = smoothstep(0.0, 0.5 / max(uLong, 1.0), along);
  float core = exp(-side * side * mix(26.0, 9.0, along)) * nose;
  float hull = exp(-side * side * 4.5) * nose * (0.55 + 1.5 * torn + 0.4);
  float ends = 1.0 - smoothstep(0.75, 1.0, along);
  float young = exp(-2.2 * along) * (1.0 - uGone);
  vec3 color = vec3(1.0, 0.95, 0.85) * core * (0.35 + 1.3 * young);
  color += vec3(1.0, 0.45, 0.13) * hull * (0.3 + 0.7 * young);
  color += vec3(0.5, 0.2, 0.1) * hull * uGone;
  float fades = 1.0 - uGone;
  gl_FragColor = vec4(color * ends * fades * fades * uThrough, 1.0);
  #include <logdepthbuf_fragment>
}
`;
