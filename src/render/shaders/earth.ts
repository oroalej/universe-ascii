import { noiseGlsl } from '@/render/shaders/common.ts';
import { ICE_SHEET } from '@/core/earth/maps.ts';

/** Size of a map in public/data/earth: the heights on top, and five small fields side by side below them. */
const MAP = { wide: 1440, high: 864, heights: 720, field: { wide: 288, high: 144 } };
const { wide, high, heights, field } = MAP;
/** How many places on the ground can glow at once. */
export const MAX_HOT_SPOTS = 3;

/** Reads the maps and moves the ground between two of them. Expects p to be a unit vector, z to the north pole. */
const mapsGlsl = /* glsl */ `
uniform sampler2D uOlder;
uniform sampler2D uYounger;
/** How far from the older to the younger map. */
uniform float uShare;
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
  float row = ${field.high}.0 + clamp(at.y * ${heights}.0, 0.5, ${heights}.0 - 0.5);
  float code = (textureLod(map, vec2(at.x, row / ${high}.0), 0.0).r * 255.0 - 127.5) / 127.5;
  return sign(code) * code * code * 6.5;
}
float fieldOn(sampler2D map, float index, vec2 at) {
  float x = at.x * ${field.wide}.0 - 0.5;
  float column = floor(x);
  float row = clamp(at.y * ${field.high}.0, 0.5, ${field.high}.0 - 0.5) / ${high}.0;
  // They repeat around the Earth, but their neighbours on the picture are other fields.
  float left = textureLod(map, vec2((index * ${field.wide}.0 + mod(column, ${field.wide}.0) + 0.5) / ${wide}.0, row), 0.0).r;
  float right = textureLod(map, vec2((index * ${field.wide}.0 + mod(column + 1.0, ${field.wide}.0) + 0.5) / ${wide}.0, row), 0.0).r;
  return mix(left, right, x - column);
}
/** How the ground at a place moves from the older to the younger map, radians. */
vec3 motionAt(vec3 p) {
  vec2 at = placeOn(p);
  vec2 way = (vec2(fieldOn(uOlder, 3.0, at), fieldOn(uOlder, 4.0, at)) * 255.0 - 127.5) / 127.5 * radians(16.0);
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

/** Lava over a part of a continent: its middle, and how far it reaches, radians. */
uniform vec4 uFlood;
uniform float uFloodHeat;
/** Places that were hit: the way there and how far they glow, radians; then seconds since. */
uniform vec4 uHotSpots[${MAX_HOT_SPOTS}];
uniform float uHotSince[${MAX_HOT_SPOTS}];

/** The great impact: the way there, and how far dust and wave have come, radians. */
uniform vec3 uCrater;
uniform float uDust;
uniform float uWave;
uniform float uWaveHeight;
uniform float uGlow;
uniform float uDark;
uniform float uFires;
uniform float uCraterHeat;
uniform float uFireball;

${noiseGlsl}
${mapsGlsl}
${lavaGlsl}

/** Thickness of the ice on land, km. */
float sheetAt(float index, vec2 at) {
  vec2 tile = vec2(mod(index, ${ICE_SHEET.across}.0), ${ICE_SHEET.across - 1}.0 - floor(index / ${ICE_SHEET.across}.0));
  vec2 inside = clamp(at, vec2(0.5 / 360.0, 0.5 / 180.0), vec2(1.0 - 0.5 / 360.0, 1.0 - 0.5 / 180.0));
  float code = textureLod(uSheetMap, (tile + inside) / ${ICE_SHEET.across}.0, 0.0).r;
  return 4.0 * code * code;
}

/** 1 in the basin of the Mediterranean as it lies today. */
float mediterranean(vec2 at) {
  float lon = at.x * 360.0 - 180.0;
  float lat = at.y * 180.0 - 90.0;
  float inside = step(-5.4, lon) * step(lon, 36.4) * step(30.0, lat) * step(lat, 45.9);
  inside *= 1.0 - step(26.7, lon) * step(40.2, lat);
  return inside * (1.0 - step(lon, 0.0) * step(41.5, lat));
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
  float rough = fractalNoise(p * 19.0);
  float fine = valueNoise(p * 90.0);

  // The lie of the land, and how its slopes face the Sun.
  float height = heightNow(p, before, after);
  const float STEP = 0.0065;
  float up = heightNow(normalize(p + east * STEP), normalize(before + east * STEP), normalize(after + east * STEP));
  float across = heightNow(normalize(p + north * STEP), normalize(before + north * STEP), normalize(after + north * STEP));
  vec2 slope = vec2(max(up, -0.6) - max(height, -0.6), max(across, -0.6) - max(height, -0.6));
  float relief = -dot(slope, vec2(dot(east, uSunward), dot(north, uSunward))) * 0.8 * smoothstep(-0.05, 0.3, sunHeight);

  float warmth = 15.0 + 34.0 * (0.333 - p.z * p.z) - 6.0 * max(height, 0.0);
  float wet = 0.35 + 0.8 * (rough - 0.47);
  float ice = 0.0;
  if (uMapped > 0.0) {
    vec2 a = placeOn(before);
    vec2 b = placeOn(after);
    vec3 older = vec3(fieldOn(uOlder, 0.0, a), fieldOn(uOlder, 1.0, a), fieldOn(uOlder, 2.0, a));
    vec3 younger = vec3(fieldOn(uYounger, 0.0, b), fieldOn(uYounger, 1.0, b), fieldOn(uYounger, 2.0, b));
    vec3 fields = mix(older, younger, uShare);
    warmth = mix(warmth, fields.x * 105.0 - 60.0, uMapped);
    wet = mix(wet, fields.y, uMapped);
    ice = smoothstep(0.36, 0.62, fields.z + 0.25 * (rough - 0.47)) * uMapIce;
  }
  warmth += uWarmer;

  float level = uSeaLevel;
  float basin = 0.0;
  if (uDried > 0.0) {
    basin = mediterranean(here);
    level -= basin * uDried * (here.x * 360.0 - 180.0 < 12.5 ? 0.85 : 1.9);
  }
  float depth = level - height;
  bool sea = depth > 0.0;

  // The sea: pale and green over the shelves, dark over the deep.
  vec3 shelf = uSea * 1.7 + vec3(0.03, 0.12, 0.09);
  vec3 water = mix(shelf, uSea, smoothstep(0.0, 1.0, sqrt(max(depth, 0.0) / 1.1) + 0.5 * (rough - 0.47)));
  // The shallowest water shows its sand.
  water = mix(water, shelf * 1.35 + vec3(0.06, 0.05, 0.02), 1.0 - smoothstep(0.0, 0.05, depth));
  water *= 1.0 + 0.5 * (clamp(1.0 - depth / 5.0, 0.0, 1.0) - 0.3) + 0.25 * (rough - 0.47);

  // The land: rock and dust, and from the Silurian on plants, first along the coasts.
  float layers = fractalNoise(p * 7.0 + 60.0);
  vec3 rock = mix(vec3(0.3, 0.22, 0.18), vec3(0.6, 0.45, 0.33), smoothstep(0.25, 0.7, rough + 0.4 * (fine - 0.5)));
  rock = mix(rock, vec3(0.42, 0.41, 0.4) * (0.7 + 0.7 * rough), smoothstep(0.45, 0.62, layers));
  rock = mix(rock, vec3(0.55, 0.29, 0.19) * (0.7 + 0.7 * rough), smoothstep(0.42, 0.3, layers));
  rock = mix(vec3(0.17, 0.15, 0.14) * (0.7 + 0.7 * rough), rock, smoothstep(0.1, 0.8, uIslands));
  // Deserts of several colours: pale sand, red beds, gravel.
  float kind = fractalNoise(p * 4.3 + 31.0);
  vec3 sand = mix(vec3(0.6, 0.37, 0.24), vec3(0.8, 0.64, 0.44), smoothstep(0.3, 0.52, kind));
  sand = mix(sand, vec3(0.55, 0.49, 0.42), smoothstep(0.52, 0.68, kind));
  sand *= 0.72 + 0.6 * rough;
  float arid = smoothstep(0.42, 0.12, wet) * smoothstep(-6.0, 12.0, warmth);
  vec3 land = mix(rock, sand, arid * (0.45 + 0.55 * uPlants));
  float low = 1.0 - smoothstep(0.1, mix(0.25, 4.0, uPlants), height - level);
  float green = smoothstep(0.17, 0.5, wet + 0.18 * (rough - 0.47)) * smoothstep(-9.0, 2.0, warmth);
  green *= low * smoothstep(0.0, 0.35, uPlants) * min(1.0, 0.35 + uPlants);
  vec3 meadow = mix(vec3(0.36, 0.4, 0.17), vec3(0.42, 0.45, 0.17), fine);
  vec3 trees = mix(vec3(0.2, 0.29, 0.16), vec3(0.09, 0.27, 0.08), smoothstep(2.0, 23.0, warmth));
  land = mix(land, mix(meadow, trees, uForest * smoothstep(0.3, 0.62, wet)), green);
  land = mix(land, vec3(0.46, 0.4, 0.35), smoothstep(1.6, 4.0, height));
  land *= 0.78 + 0.44 * fine;
  // Dry sea floor, white with salt.
  if (height < 0.0) land = mix(vec3(0.5, 0.5, 0.36), vec3(0.9, 0.85, 0.74), basin * uDried);

  vec3 surface = sea ? water : land;
  float city = 0.0;
  if (uToday > 0.0) {
    vec3 photo = textureLod(uTodayMap, here, 0.0).rgb;
    float grey = dot(photo, vec3(0.3333));
    photo = max(mix(vec3(grey), photo, 1.25), 0.0) * 1.28 + 0.015;
    // Where the sea has fallen, the photograph still shows water.
    bool exposed = !sea && height < 0.0;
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

  // Ice: on mountains, over cold seas, and in the ice ages of all times.
  float snow = smoothstep(-5.0, -13.0, warmth + 9.0 * (rough - 0.47)) * (1.0 - 0.75 * uToday);
  if (sea) snow = smoothstep(-9.0, -15.0, warmth + 8.0 * (rough - 0.47)) * (1.0 - 0.75 * uToday);
  if (uToday > 0.0) ice *= 1.0 - uToday;
  if (uAntarctica > 0.0 && height > -0.35) {
    ice = max(ice, uAntarctica * smoothstep(-64.0, -68.0, latitude + 8.0 * (rough - 0.47)) * (1.0 - uToday));
  }
  if (uSheets > 0.0) {
    float slice = floor(uSheet);
    float thick = mix(sheetAt(slice, here), sheetAt(min(slice + 1.0, ${ICE_SHEET.count - 1}.0), here), uSheet - slice);
    ice = max(ice, uSheets * smoothstep(0.05, 0.42, thick + 0.35 * (rough - 0.47)));
  }
  float edge = (rough - 0.47) * 34.0 * smoothstep(0.0, 22.0, uIceTo) + 4.0 * (fine - 0.5);
  float frozen = uIceTo > 94.0 ? 0.0 : smoothstep(-2.5, 2.5, abs(latitude) + edge - uIceTo + 5.0 * (1.0 - smoothstep(0.0, 6.0, uIceTo)));
  float fissure = 0.0;
  float white = max(max(ice, snow), frozen);
  if (white > 0.0) {
    // Cracks and drifts, and dust where rock is near.
    float crack = pow(1.0 - abs(2.0 * valueNoise(p * 8.0 + 2.2 * rough) - 1.0), 9.0);
    vec3 cold = mix(vec3(0.8, 0.88, 0.95), vec3(0.97, 0.98, 1.0), smoothstep(0.3, 0.65, rough));
    cold = mix(cold, vec3(0.42, 0.66, 0.82), (sea ? 0.75 : 0.25) * crack);
    if (!sea) cold = mix(cold, vec3(0.66, 0.6, 0.55), 0.4 * smoothstep(0.55, 0.8, rough) * frozen);
    // Volcanoes break through, and their ash lies downwind of them.
    float vent = valueNoise(p * 11.0 + 40.0);
    float ash = smoothstep(0.8, 0.95, valueNoise((p + east * 0.02) * vec3(9.0, 9.0, 13.0) + 40.0));
    cold = mix(cold, vec3(0.3, 0.27, 0.26), 0.75 * ash * frozen);
    cold *= 0.86 + 0.3 * fine;
    surface = mix(surface, cold, white);
    fissure = smoothstep(0.93, 0.98, vent) * frozen * (sea ? 0.0 : 1.0);
    relief *= 1.0 - 0.45 * white;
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
    // Open lava glows evenly, with darker skins drifting on it. Later only the cracks do.
    float open = smoothstep(0.5, 1.0, uMolten);
    float skin = smoothstep(0.35, 0.62, fractalNoise(p * 4.0 + vec3(0.0, uSeconds * 0.03, 2.0)) + 0.25 * (rough - 0.47));
    float level = mix(smoothstep(0.12, 0.95, web + 0.3 * (rough - 0.47)), 0.3 + 0.42 * skin + 0.55 * web, open);
    float solid = smoothstep(0.0, 0.25, uMolten);
    surface = mix(surface, vec3(0.13, 0.09, 0.08) * (0.7 + 0.8 * rough), solid);
    shine += glowOf(level * (0.75 + 0.2 * uMolten)) * solid;
    liquid *= 1.0 - solid;
  }
  if (uFlood.w > 0.0) {
    float away = acos(clamp(dot(p, uFlood.xyz), -1.0, 1.0));
    float covered = 1.0 - smoothstep(0.72, 0.86, away / uFlood.w + 1.5 * (rough - 0.47));
    if (sea && height < -0.5) covered = 0.0;
    float web = cracks(p * 2.4, uSeconds * 2.0);
    float front = smoothstep(0.35, 0.8, away / uFlood.w + 1.5 * (rough - 0.47));
    surface = mix(surface, vec3(0.14, 0.12, 0.12), covered * 0.94);
    shine += glowOf((web * 1.15 + 0.35 * front) * uFloodHeat) * covered;
    relief *= 1.0 - 0.5 * covered;
  }

  // Clouds move with the winds: to the west near the equator, to the east further out. Only a sketch.
  float cloud = 0.0;
  if (uClouds > 0.0) {
    float wind = (abs(latitude) < 30.0 ? -1.0 : 1.0) * smoothstep(0.0, 14.0, abs(abs(latitude) - 30.0));
    float turn = uSeconds * 0.006 * wind;
    vec3 moved = vec3(p.x * cos(turn) - p.y * sin(turn), p.x * sin(turn) + p.y * cos(turn), p.z * 1.5);
    vec3 swirl = vec3(valueNoise(moved * 4.0), valueNoise(moved * 4.0 + 7.0), valueNoise(moved * 4.0 + 13.0));
    float wisps = fractalNoise(moved * 5.0 + 1.5 * swirl + vec3(0.0, 0.0, uSeconds * 0.01));
    // More rain at the equator and in the west winds, less over the deserts between them.
    float belt = 0.13 * exp(-pow(latitude / 9.0, 2.0)) + 0.1 * exp(-pow((abs(latitude) - 55.0) / 14.0, 2.0)) - 0.1 * exp(-pow((abs(latitude) - 25.0) / 9.0, 2.0));
    float streaks = 0.16 * (valueNoise(vec3(moved.xy * 11.0, moved.z * 26.0) + 3.0 * swirl) - 0.5);
    float drawn = smoothstep(0.8 - 0.5 * uClouds, 1.12 - 0.5 * uClouds, wisps + belt + streaks) * min(1.0, 1.3 * uClouds + 0.1);
    if (uTodayClouds > 0.0) {
      float seen = smoothstep(0.12, 0.85, textureLod(uCloudMap, here, 0.0).r) * 0.85;
      drawn = mix(drawn, seen, uTodayClouds);
    }
    cloud = drawn * 0.92;
    surface = mix(surface, vec3(0.93, 0.94, 0.96), cloud);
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

  // Bodies that hit: ground that glows, and a ring of hot rock vapour that runs outwards.
  for (int i = 0; i < ${MAX_HOT_SPOTS}; i++) {
    float since = uHotSince[i];
    if (uHotSpots[i].w <= 0.0 || since < 0.0) continue;
    float away = acos(clamp(dot(p, uHotSpots[i].xyz), -1.0, 1.0)) / uHotSpots[i].w;
    float ragged = away + 0.7 * (rough - 0.47);
    float cooled = exp(-since * 0.9);
    float pit = (1.0 - smoothstep(0.15, 0.62, ragged)) * cooled;
    float ring = exp(-pow((ragged - 0.25 - 1.15 * since) / 0.2, 2.0)) * exp(-since * 1.5);
    float flash = exp(-since * 7.0) * exp(-away * away * 1.6);
    float ash = (1.0 - smoothstep(0.5, 1.6 + since, ragged)) * smoothstep(0.0, 0.7, since) * smoothstep(3.2, 1.6, since);
    surface = mix(surface, vec3(0.32, 0.24, 0.19), 0.7 * ash);
    shine += glowOf(1.5 * pit * (0.6 + 0.8 * rough) + 0.9 * ring) + vec3(1.0, 0.93, 0.8) * 1.6 * flash;
  }

  // The first days after the great impact.
  if (uDust > 0.0 || uCraterHeat > 0.0 || uDark > 0.0) {
    float away = acos(clamp(dot(p, uCrater), -1.0, 1.0));
    vec3 aside = normalize(cross(uCrater, p) + 1e-6);
    float around = atan(dot(aside, vec3(0.0, 0.0, 1.0)), dot(aside, normalize(vec3(-uCrater.y, uCrater.x, 0.0))));
    // Rock flies out in rays.
    float rays = valueNoise(vec3(cos(around) * 5.0, sin(around) * 5.0, 2.0 + away * 0.8));
    // Once it has closed, no gap is left on the far side.
    float front = uDust * mix(0.86 + 0.24 * rays, 1.2, smoothstep(2.3, 3.1, uDust));
    float inside = 1.0 - smoothstep(front - 0.3 * min(1.0, front), front + 0.02, away);
    float smoke = fractalNoise(p * 6.0 + vec3(uSeconds * 0.05, 0.0, 0.0));
    float veil = inside * max(uDark, 0.9 * uGlow) * (0.72 + 0.55 * smoke);
    float burning = 0.0;
    if (!sea) burning = uFires * inside * smoothstep(0.62, 0.85, valueNoise(p * 75.0 + vec3(0.0, 0.0, uSeconds * 0.4)) * (0.55 + valueNoise(p * 9.0))) * smoothstep(0.2, 0.5, wet + 0.1);
    surface = mix(surface, vec3(0.25, 0.19, 0.145) * (0.62 + 0.9 * smoke), clamp(veil, 0.0, 0.97));
    liquid *= 1.0 - inside;
    shine *= 1.0 - 0.8 * inside;
    // Beads of rock that glow as they fall back into the air.
    float beads = 0.22 + 0.75 * smoothstep(0.34, 0.78, valueNoise(p * 26.0 + vec3(uSeconds * 0.9)) * 0.5 + 0.55 * rays);
    beads *= 0.45 + 1.15 * smoothstep(0.25, 0.65, smoke);
    shine += vec3(1.0, 0.27, 0.07) * inside * uGlow * beads * 0.85;
    shine += vec3(1.0, 0.42, 0.08) * burning * 1.1;
    if (sea && uWaveHeight > 0.0) {
      // The first crest and those that follow it, drawn on top of the dust.
      // It ran around the land and over uneven sea floor, so it is not a perfect ring.
      float held = fractalNoise(p * 3.1 + 11.0) - 0.47;
      float behind = (uWave * (1.0 + 0.55 * held) - away) * 6371.0 + 260.0 * (rough - 0.47);
      float crest = exp(-pow(behind / 150.0, 2.0)) + 0.55 * exp(-pow((behind - 620.0) / 130.0, 2.0)) + 0.3 * exp(-pow((behind - 1250.0) / 130.0, 2.0));
      crest *= 0.45 + 0.9 * valueNoise(p * 8.0 + 3.0);
      surface = mix(surface, vec3(0.75, 0.95, 1.0), min(1.0, crest * uWaveHeight));
      shine += vec3(0.1, 0.2, 0.24) * crest * uWaveHeight;
    }
    float pit = 1.0 - smoothstep(0.008, 0.02, away + 0.006 * (rough - 0.47));
    shine += glowOf(1.5) * pit * uCraterHeat;
    float ball = exp(-pow(away / 0.075, 2.0)) * uFireball;
    shine += vec3(1.0, 0.8, 0.5) * 1.5 * ball;
  }

  float grey = dot(surface, vec3(0.299, 0.587, 0.114));
  surface = max(mix(vec3(grey), surface, uChroma), 0.0);

  float light = smoothstep(-0.02, 0.06, sunHeight) * pow(max(sunHeight + clamp(relief, -0.5, 0.6), 0.0), 0.8);
  vec3 color = surface * (light * 1.14 + 0.024);
  float mirror = max(dot(reflect(-uSunward, normal), toCamera), 0.0);
  color += vec3(1.0, 0.92, 0.75) * liquid * pow(mirror, 38.0) * 0.55 * light;
  float night = 1.0 - smoothstep(-0.12, 0.05, sunHeight);
  color += surface * vec3(0.045, 0.07, 0.13) * night;
  color += shine * mix(0.72, 1.0, facing);
  color += mix(vec3(1.0, 0.6, 0.24), vec3(1.0, 0.93, 0.76), smoothstep(0.15, 0.6, city)) * city * 2.3 * night * (1.0 - 0.5 * cloud);
  float limb = pow(1.0 - facing, 3.0);
  color += uAir * limb * uAirStrength * smoothstep(-0.25, 0.35, sunHeight);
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
  vColor = rock * clamp(size / 1.6, 0.28, 1.0) * (0.55 + 0.6 * aLuck.z) * shown + vec3(1.0, 0.45, 0.12) * heat * shown;
  gl_PointSize = shown * clamp(size, 1.7, 14.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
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
void main() {
  float a = aOrbit.x;
  float e = aOrbit.y;
  // Seconds for one radian of a lap at the surface of the Earth: the square root of radius^3 / GM.
  float mean = aOrbit.z + uSince / (${Math.sqrt(6371 ** 3 / 398_600.4).toFixed(2)} * pow(a, 1.5));
  float turn = mean + e * sin(mean);
  for (int i = 0; i < 7; i++) turn -= (turn - e * sin(turn) - mean) / (1.0 - e * cos(turn));
  float away = a * (1.0 - e * cos(turn));
  float angle = 2.0 * atan(sqrt(1.0 + e) * sin(0.5 * turn), sqrt(1.0 - e) * cos(0.5 * turn)) - aOrbit.w;
  bool landed = mean > 6.28318530718 || (away < 1.0 && uSince > 20.0);
  vec3 at = (uCrater * cos(angle) + aWay * sin(angle)) * max(away, 1.0);
  vec4 world = modelMatrix * vec4(at, 1.0);
  float heat = exp(-uSince / 700.0) + 1.6 * (1.0 - smoothstep(1.0, 1.045, away)) * step(300.0, uSince);
  float luck = fract(float(gl_VertexID) * 0.7548776662);
  vColor = (vec3(0.42, 0.33, 0.27) + vec3(1.0, 0.42, 0.1) * heat) * (0.25 + 0.9 * luck * luck) * uStrength;
  gl_PointSize = landed ? 0.0 : clamp(0.0022 * length(modelMatrix[0].xyz) * uHeight * projectionMatrix[1][1] / length(world.xyz), 1.3, 5.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  if (landed) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const grainFragment = /* glsl */ `
precision highp float;
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  vec2 off = gl_PointCoord * 2.0 - 1.0;
  if (dot(off, off) > 1.0) discard;
  gl_FragColor = vec4(vColor, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A body on its way: rough rock, dark or already glowing. */
export const rockVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
${noiseGlsl}
uniform float uLumps;
float lumps(vec3 p) { return uLumps * (fractalNoise(p * 1.7 + 3.0) - 0.47) * 1.3 + 0.25 * uLumps * (fractalNoise(p * 5.0) - 0.47); }
void main() {
  vec3 p = normalize(position);
  vec3 a = normalize(cross(p, vec3(0.3, 0.2, 0.9)));
  vec3 b = cross(p, a);
  const float STEP = 0.07;
  vec3 here = p * (1.0 + lumps(p));
  vec3 one = normalize(p + a * STEP);
  vec3 two = normalize(p + b * STEP);
  vec3 bent = cross(one * (1.0 + lumps(one)) - here, two * (1.0 + lumps(two)) - here);
  vSurface = p;
  vNormalWorld = normalize(mat3(modelMatrix) * bent) * sign(dot(bent, p));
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
uniform vec3 uSunward;
uniform vec3 uColor;
uniform float uSeconds;
uniform float uMolten;
${noiseGlsl}
${lavaGlsl}
void main() {
  vec3 normal = normalize(vNormalWorld);
  float light = pow(max(dot(normal, uSunward), 0.0), 0.8);
  float rough = fractalNoise(vSurface * 4.0);
  // Craters: round pits of a few sizes.
  float pits = smoothstep(0.62, 0.78, valueNoise(vSurface * 5.0)) + 0.6 * smoothstep(0.66, 0.8, valueNoise(vSurface * 11.0));
  vec3 color = uColor * (0.55 + 0.95 * rough) * (1.0 - 0.45 * pits) * (light * 1.15 + 0.035);
  color += glowOf(cracks(vSurface, uSeconds) * uMolten);
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;
