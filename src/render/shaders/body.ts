import { HORIZON_DIRECTIONS } from '@/core/bodies/shapeModel.ts';
import { crawlerway, crawlerwayB, PAD_B } from '@/core/missions/launchPad.ts';
import { craters as measured, LEVEL } from '@/core/missions/tranquility.ts';
import { RIVER_MAP, shoreGlsl } from '@/core/missions/titanGround.ts';
import { noiseGlsl, shadowGlsl } from '@/render/shaders/common.ts';
import { poleGlsl } from '@/render/shaders/poleGround.ts';
import { marsGroundGlsl } from '@/render/shaders/marsGround.ts';
import { stirGlsl } from '@/render/shaders/splashdown.ts';
import { weatherGlsl } from '@/render/shaders/weather.ts';

export const MAX_OCCLUDERS = 4;
/** The coordinates of the ground close to the camera start again after this many km, which keeps them exact. */
export const GROUND_REPEATS = 64;

/**
 * Axes: the sphere's own geometry is the body-fixed frame, z = north pole, x = prime meridian.
 * With MEASURED_SHAPE the geometry is the ground in km instead of a unit sphere.
 */
export const bodyVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uRadii;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;
/** 1 when the geometry is the ground around the camera, with places relative to that. */
uniform float uClose;
attribute vec3 aLocal;
attribute vec3 aGround;
varying vec3 vGround;
/** East, north and up from a place with a map of its own, km. */
attribute vec3 aSite;
attribute vec2 aWater;
varying vec3 vSite;
/** East and north from the point below the camera, but fixed to the ground, km. */
varying vec2 vWater;

#ifdef MEASURED_SHAPE
uniform vec3 uSunBody;
attribute vec4 aHorizon0;
attribute vec4 aHorizon1;
attribute vec4 aHorizon2;
attribute vec4 aHorizon3;
varying float vSunrise;
varying vec3 vUp;

/** 0 where other parts of the body stand in front of the Sun, 1 where it is well above them. */
float aboveHorizon() {
  // The same axes as in tools/assets/build_shapes.py.
  vec3 east = normalize(vec3(-normal.y, normal.x, 1e-6));
  vec3 north = cross(normal, east);
  float turn = atan(dot(uSunBody, north), dot(uSunBody, east)) / 6.28318530718;
  float at = fract(turn) * ${HORIZON_DIRECTIONS}.0;
  vec4 horizons[4] = vec4[4](aHorizon0, aHorizon1, aHorizon2, aHorizon3);
  int before = int(at) % ${HORIZON_DIRECTIONS};
  int after = (before + 1) % ${HORIZON_DIRECTIONS};
  float horizon = mix(horizons[before / 4][before % 4], horizons[after / 4][after % 4], fract(at));
  // Points are far apart, so the edge of a shadow is softer than the Sun would draw it.
  return smoothstep(-0.05, 0.05, dot(normal, uSunBody) - horizon);
}
#endif

void main() {
  vSurface = position;
  vec4 world = uClose > 0.5 ? vec4(aLocal, 1.0) : modelMatrix * vec4(position, 1.0);
  vGround = aGround;
  vSite = aSite;
  vWater = aWater;
  mat3 rotation = mat3(modelMatrix);
  // On a unit sphere scaled by radii the normal is position / radii. The model matrix holds
  // rotation * radii, so dividing by radii twice cancels its scale and leaves one division.
  #ifdef MEASURED_SHAPE
    vNormalWorld = normalize(rotation * normal);
    vSunrise = aboveHorizon();
    vUp = normal;
  #else
    vNormalWorld = normalize(rotation * (position / (uRadii * uRadii)));
  #endif
  vRelative = rotation * position;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** Declares a function for how far a place is from the middle of a road between these corners, in km. */
const crawlerRoad = (name: string, corners: readonly (readonly [number, number])[]): string => {
  const places = corners.map((corner) => {
    return `vec2(${corner.map((value) => (value / 1000).toFixed(3)).join(', ')})`;
  });
  return /* glsl */ `float ${name}(vec2 at) {
  vec2 corners[${places.length}] = vec2[${places.length}](${places.join(', ')});
  float near = 1e3;
  for (int i = 1; i < ${places.length}; i++) {
    vec2 way = corners[i] - corners[i - 1];
    vec2 from = at - corners[i - 1];
    near = min(near, length(from - way * clamp(dot(from, way) / dot(way, way), 0.0, 1.0)));
  }
  return near;
}`;
};

export const bodyFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform sampler2D uNightMap;
uniform sampler2D uReliefMap;
uniform sampler2D uCloudMap;
uniform sampler2D uRingMap;
uniform sampler2D uSiteMap;
uniform bool uHasMap;
uniform bool uHasNightMap;
uniform float uCityLights;
uniform bool uHasReliefMap;
uniform bool uHasCloudMap;
uniform float uCloudCover;
uniform bool uHasRingMap;
uniform bool uHasSiteMap;
uniform float uMapLod;
uniform float uMapGain;
uniform float uMapMean;
uniform float uMapContrast;
uniform vec3 uMapTint;
uniform float uMapChroma;
uniform int uPattern;
uniform vec3 uColor;
uniform vec3 uSunPosition;
uniform vec3 uSunBody;
uniform float uSunRadius;
uniform vec4 uOccluders[${MAX_OCCLUDERS}];
uniform vec3 uUmbraColor;
uniform float uShadowScale;
uniform vec2 uRingRadii;
uniform vec3 uRadii;
uniform float uGrain;
uniform vec3 uAtmosphere;
uniform float uAtmosphereStrength;
uniform float uPresence;
/** 1 = the light of a whole day at once, for a camera that turns with a body too fast for the eye. */
uniform float uDayMean;
uniform float uClose;
/** A trace of light that keeps the night side readable against space. */
uniform float uNightLight;
uniform float uCraters;
/** 1 for the Moon next to a craft, whose ground then gets craters that are smaller than those on the map. */
uniform float uMoon;
/** How much the map loses its colours, 0 to 1. */
uniform float uPlain;
/** 1 for the ground of a comet, whose measured shape is much coarser than what is seen up close. */
uniform float uRough;
/** 1 for a camera close to the sea, which then has waves and mirrors the sky. Seconds that they have moved. */
uniform float uSea;
uniform float uTime;
varying vec3 vGround;
varying vec3 vSite;
/** East and north from the point below the camera, but fixed to the ground, km. */
varying vec2 vWater;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;
#ifdef MEASURED_SHAPE
varying float vSunrise;
varying vec3 vUp;
#endif
${noiseGlsl}
${shadowGlsl}
${weatherGlsl}

vec3 patternColor(vec3 p) {
  if (uPattern == 1) { // cratered
    float n = fractalNoise(p * 4.0) * 0.7 + fractalNoise(p * 13.0) * 0.5;
    return uColor * (0.45 + 0.9 * n);
  }
  if (uPattern == 2) { // banded
    float n = valueNoise(vec3(0.0, 0.0, p.z * 9.0)) + 0.25 * fractalNoise(p * vec3(3.0, 3.0, 14.0));
    return uColor * (0.65 + 0.5 * n);
  }
  return uColor * (0.85 + 0.25 * fractalNoise(p * 3.0));
}

#ifdef MEASURED_SHAPE
/**
 * Stones that lie on the ground, too small for its plates. Places are in stones, xyz is where the side that is seen
 * faces, and w how far up it is.
 */
vec4 stones(vec3 p, vec3 up, float share) {
  // Uneven, or they would all look round.
  p += 0.22 * (vec3(valueNoise(p * 2.3), valueNoise(p.yzx * 2.3 + 5.0), valueNoise(p.zxy * 2.3 + 9.0)) - 0.5);
  vec3 cell = floor(p - 0.5);
  vec4 best = vec4(up, 0.0);
  for (int i = 0; i < 8; i++) {
    vec3 at = cell + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1);
    float dice = hash3(at + 17.0);
    if (dice > share) continue;
    float size = 0.22 + 0.3 * dice / share;
    vec3 off = p - at - vec3(0.5) - 0.3 * (vec3(hash3(at), hash3(at + 31.0), hash3(at + 57.0)) - 0.5);
    float left = 1.0 - dot(off, off) / (size * size);
    if (left <= 0.0) continue;
    float high = size * sqrt(left) + 0.2 * dot(off, up);
    if (high > best.w) best = vec4(off / size, high);
  }
  if (best.w > 0.0) {
    // A few flat sides, as on broken rock.
    vec3 side = floor(best.xyz * 2.2 + 0.5) / 2.2 + best.xyz * 0.35;
    best.xyz = normalize(side + up * 0.4);
  }
  return best;
}
#endif

float ringShadow(vec3 p, vec3 sun) {
  // Follow the ray towards the Sun to the ring plane, in body-fixed axes.
  float steps = -p.z / sun.z;
  if (steps <= 0.0) return 1.0;
  float radius = length(p.xy + sun.xy * steps);
  float across = (radius - uRingRadii.x) / (uRingRadii.y - uRingRadii.x);
  if (across < 0.0 || across > 1.0) return 1.0;
  return 1.0 - 0.85 * texture2D(uRingMap, vec2(across, 0.5)).a;
}

/** How much more or less a slope faces the Sun than level ground. */
float relief(vec3 p, vec2 uv, vec3 sun) {
  vec2 slope = textureLod(uReliefMap, uv, uMapLod).rg * 2.0 - 1.0;
  vec3 east = normalize(vec3(-p.y, p.x, 1e-6));
  vec3 north = cross(p, east);
  // The maps exaggerate heights. Half of that is still plenty along the terminator.
  return 0.55 * (slope.x * dot(east, sun) + slope.y * dot(north, sun));
}

/** Height of the Sun, as a sine, averaged over a day in which the body turns once. */
float dayMean(vec3 p) {
  float across = length(p.xy) * length(uSunBody.xy);
  float along = p.z * uSunBody.z;
  float noonToSunset = acos(clamp(-along / max(across, 1e-5), -1.0, 1.0));
  return max(0.0, (noonToSunset * along + across * sin(noonToSunset)) / 3.14159265359);
}

/** What hollows do to the ground: its slope to the east and north, how dark their shadows are, and how pale it is. */
struct Ground {
  vec2 slope;
  float shadow;
  float pale;
};

/**
 * One crater. at and depth are in its radii, at to the east and north from its middle. sun is east, north and up, and own
 * a number from 0 to 1 that makes it look different from others.
 */
void crater(inout Ground ground, vec2 at, float depth, float seen, vec3 sun, float own) {
  float r = length(at);
  if (r > 2.4) return;
  vec2 away = at / max(r, 1e-6);
  // No rim is a perfect circle, and close up it is a crumbling edge.
  r *= 0.84 + 0.32 * valueNoise(vec3(away * 1.5, own * 97.0)) + 0.1 * (valueNoise(vec3(at * 6.0, own * 41.0)) - 0.5);
  float inside = 1.0 - smoothstep(0.9, 1.05, r);
  // The floor is level, then the wall gets steeper up to the rim, and outside it goes down again.
  float wall = depth * 2.6 * smoothstep(0.1, 0.75, r) * r;
  float steep = mix(-0.75 * depth * exp(-3.0 * (r - 1.0)) * (1.0 - smoothstep(1.5, 2.2, r)), wall, inside);
  ground.slope += away * steep * seen;
  float low = sun.z / max(length(sun.xy), 1e-4);
  vec2 way = sun.xy / max(length(sun.xy), 1e-4);
  // How far it is to the rim on the side of the Sun, and how high that stands above this place.
  float along = r * dot(away, way);
  float far = sqrt(max(along * along + 1.0 - r * r, 0.0)) - along;
  float over = depth * 1.15 * (far + 2.0 * along) - max(low, 0.0);
  ground.shadow = max(ground.shadow, smoothstep(-0.05, 0.05, over) * inside * seen);
  // Those that are young are deep, and lie on paler ground that they threw out in rays.
  float young = smoothstep(0.27, 0.4, depth);
  float rays = 0.35 + 0.65 * smoothstep(0.35, 0.7, valueNoise(vec3(away * 4.0, own * 53.0)));
  ground.pale += young * seen * (r < 1.0 ? 0.4 : rays * exp(-1.3 * (r - 1.0)) * (1.0 - smoothstep(1.6, 2.3, r)));
}

/**
 * Craters of one size that no map shows. They are made up. at is a place on the axes of the body, where the pattern
 * repeats after so many cells. span is the width of a sample, and all are in km.
 */
void craters(inout Ground ground, vec3 at, float size, float period, float key, float span, float dense, mat3 axes, vec3 sun) {
  // Neither those that are smaller than a sample, nor those that are larger than the view.
  float seen = (1.0 - smoothstep(0.1, 0.3, span / size)) * smoothstep(0.0012, 0.0035, span / size);
  if (seen <= 0.0) return;
  vec3 cell = floor(at / size);
  vec3 nearer = step(fract(at / size), vec3(0.5));
  for (int k = 0; k < 8; k++) {
    vec3 corner = cell + vec3(k & 1, (k >> 1) & 1, k >> 2) - nearer;
    vec3 seed = mod(corner, period) + key * 17.0;
    vec3 chance = vec3(hash3(seed), hash3(seed + 40.0), hash3(seed + 80.0));
    if (fract(chance.x * 7.31 + chance.z * 3.7) > dense) continue;
    vec3 middle = (corner + 0.25 + 0.5 * chance) * size;
    float radius = size * (0.1 + 0.27 * chance.x * chance.y);
    vec3 away = (at - middle) * axes;
    // Dust has filled up most of them.
    float age = fract(chance.y * 5.13 + chance.z);
    crater(ground, away.xy / radius, 0.07 + 0.36 * age * age * age, seen * smoothstep(1.0, 0.6, abs(away.z) / radius), sun, chance.z);
  }
}

#ifdef MEASURED_SHAPE
/** One boulder with its shadow, like crater. tall is its height in its radii. */
void boulder(inout Ground ground, vec2 at, float tall, float seen, vec3 sun, float own) {
  float r = length(at);
  if (r > 6.0) return;
  vec2 away = at / max(r, 1e-6);
  float edge = 0.72 + 0.56 * valueNoise(vec3(away * 1.8, own * 61.0));
  float inside = (1.0 - smoothstep(0.92, 1.05, r / edge)) * seen;
  vec2 way = sun.xy / max(length(sun.xy), 1e-4);
  float along = -dot(at, way);
  float aside = dot(at, vec2(-way.y, way.x));
  float over = tall * (1.0 - aside * aside) - along * max(sun.z / max(length(sun.xy), 1e-4), 0.22);
  float shadow = smoothstep(-0.05, 0.12, over) * smoothstep(0.0, 0.2, along) * (1.0 - inside);
  ground.shadow = max(ground.shadow * (1.0 - inside), shadow * seen * smoothstep(1.0, 0.8, abs(aside)));
  // Broken sides rather than a ball.
  vec2 facet = vec2(valueNoise(vec3(at * 2.3, own * 31.0)), valueNoise(vec3(at * 2.3, own * 31.0 + 9.0))) - 0.5;
  ground.slope = mix(ground.slope, -away * tall * 1.7 * smoothstep(0.25, 0.9, r) + 1.6 * facet, inside);
  ground.pale = mix(ground.pale, 0.35 + 0.5 * (own - 0.5), inside);
}

/** Height of the rocky ground of a comet, km: ridges of all sizes between that of a sample and that of the view. */
float ruggedness(vec3 at, float span, float dusty) {
  float sum = 0.0;
  float size = 0.62;
  for (int i = 0; i < 13; i++) {
    float seen = (1.0 - smoothstep(0.2, 0.5, span / size)) * smoothstep(0.0006, 0.002, span / size);
    if (seen > 0.0) {
      float level = valueNoise(at / size + float(i) * 13.7);
      float ridge = 1.0 - abs(2.0 * level - 1.0);
      sum += size * seen * mix(0.4 * ridge + 0.22 * level, 0.13 * level, dusty);
    }
    size *= 0.44;
  }
  return sum;
}

/**
 * The ground of a comet: dust on level places, and rock with layers and ridges where it is steep, with boulders on both.
 * All of it is made up, after the pictures of Rosetta. The numbers of boulders fall with their size as those that were
 * counted.
 */
Ground cometGround(vec3 at, float level, mat3 axes, vec3 sun, float span, out float dusty) {
  Ground ground = Ground(vec2(0.0), 0.0, 0.0);
  dusty = smoothstep(0.72, 0.92, level) * smoothstep(0.38, 0.52, fractalNoise(at * 1.7 + 4.0));
  float here = ruggedness(at, span, dusty);
  float along = max(span, 1e-5);
  ground.slope = vec2(ruggedness(at + axes[0] * along, span, dusty), ruggedness(at + axes[1] * along, span, dusty)) - here;
  ground.slope /= along;
  // Layers, as around the shells of an onion.
  float warp = 0.09 * fractalNoise(at * 5.0);
  float shell = (length(at) + warp) / 0.055;
  float band = abs(fract(shell) - 0.5) * 2.0;
  float bare = (1.0 - dusty) * (1.0 - smoothstep(0.1, 0.4, span / 0.055));
  ground.pale = bare * (0.45 * smoothstep(0.55, 0.95, band) - 0.4 * smoothstep(0.4, 0.05, band)) + 0.25 * dusty;
  float size = 0.4;
  for (int i = 0; i < 11; i++) {
    float seen = (1.0 - smoothstep(0.05, 0.14, span / size)) * smoothstep(0.0008, 0.0025, span / size);
    if (seen > 0.0) {
      vec3 cell = floor(at / size);
      vec3 nearer = vec3(lessThan(fract(at / size), vec3(0.5)));
      for (int k = 0; k < 8; k++) {
        vec3 corner = cell + vec3(k & 1, (k >> 1) & 1, k >> 2) - nearer;
        vec3 seed = corner + float(i) * 19.0 + 300.0;
        vec3 chance = vec3(hash3(seed), hash3(seed + 40.0), hash3(seed + 80.0));
        vec3 away = (at - (corner + 0.25 + 0.5 * chance) * size) * axes;
        float radius = size * (0.045 + 0.11 * chance.x * chance.y);
        // Those that touch the ground here.
        if (abs(away.z) > radius * 1.6) continue;
        boulder(ground, away.xy / radius, 0.55 + 0.7 * chance.y, seen, sun, chance.z);
      }
    }
    size *= 0.45;
  }
  return ground;
}
#endif

/** The craters around Eagle that were measured: middle, radius and depth, km. */
const vec4 MEASURED[${measured.length}] = vec4[${measured.length}](${measured.map(({ place, radius, depth }) => `vec4(${[...place, radius, depth].map((metres) => (metres * 1e-3).toFixed(5)).join(', ')})`).join(', ')});

/** The ground of the Moon next to a craft, down to a few decimetres. sun is east, north and up. */
Ground moonGround(vec3 p, float dense, mat3 axes, vec3 sun, float span) {
  Ground ground = Ground(vec2(0.0), 0.0, 0.0);
  float sizes[7] = float[7](46.0, 26.0, 14.5, 8.1, 4.3, 2.3, 1.2);
  vec3 at = p * uRadii;
  for (int i = 0; i < 7; i++) craters(ground, at, sizes[i], 1e5, float(i), span, dense, axes, sun);
  if (uClose < 0.5) return ground;
  float away = length(vSite.xy);
  // How many of each size fit into the stretch after which the coordinates of the ground start again, and after how
  // many of them the pattern does. That way nothing changes where they do.
  int fit[7] = int[7](150, 420, 1280, 3840, 11200, 32000, 90000);
  for (int i = 0; i < 7; i++) {
    float size = ${GROUND_REPEATS}.0 / float(fit[i]);
    // Eagle stands on level ground.
    float level = size > 0.012 ? smoothstep(${(LEVEL * 1e-3).toFixed(3)}, ${(LEVEL * 2e-3).toFixed(3)}, away) : 1.0;
    if (level > 0.0) craters(ground, vGround, size, float(min(fit[i], 640)), 7.0 + float(i), span, 0.35 + 0.55 * level, axes, sun);
  }
  for (int i = 0; i < ${measured.length}; i++) {
    vec4 one = MEASURED[i];
    crater(ground, (vSite.xy - one.xy) / one.z, one.w / one.z, 1.0, sun, float(i) * 0.137 + 0.05);
  }
  return ground;
}

/** Stains on the ground, so many per km. They too go on where its coordinates start again. */
float stains(vec3 at, float perKm) {
  float sum = 0.0;
  float weight = 0.5;
  for (int octave = 0; octave < 4; octave++) {
    float period = perKm * ${GROUND_REPEATS}.0;
    vec3 f = fract(at * perKm);
    f = f * f * (3.0 - 2.0 * f);
    vec3 low = mod(floor(at * perKm), period);
    vec3 high = mod(low + 1.0, period);
    vec4 near = vec4(hash3(low), hash3(vec3(high.x, low.yz)), hash3(vec3(low.x, high.y, low.z)), hash3(vec3(high.xy, low.z)));
    vec4 far = vec4(hash3(vec3(low.xy, high.z)), hash3(vec3(high.x, low.y, high.z)), hash3(vec3(low.x, high.yz)), hash3(high));
    vec4 level = mix(near, far, f.z);
    vec2 row = mix(level.xz, level.yw, f.x);
    sum += weight * mix(row.x, row.y, f.y);
    perKm *= 2.0;
    weight *= 0.5;
  }
  return sum;
}

${crawlerRoad('crawlerRoadA', crawlerway)}
${crawlerRoad('crawlerRoadB', crawlerwayB)}

/** Land, water and roads around launch pads 39A and 39B. The coast is measured, the rest is a sketch. */
vec3 launchSite(vec3 surface, float span, inout float water) {
  // Seen from the nearer of the two pads, which look alike.
  vec2 fromB = vSite.xy - vec2(${PAD_B.map((value) => (value / 1000).toFixed(3)).join(', ')});
  vec2 at = length(fromB) < length(vSite.xy) ? fromB : vSite.xy;
  float away = length(vec3(at, vSite.z));
  float known = 1.0 - smoothstep(80.0, 112.0, length(vSite));
  if (known <= 0.0) return surface;
  float inland = (texture2D(uSiteMap, vSite.xy / 240.0 + 0.5).g - 0.502) * 8.0;
  float rough = fractalNoise(vec3(vSite.xy * 1.7, 3.0));
  float fine = fractalNoise(vec3(vSite.xy * 11.0, 7.0));
  inland += (rough - 0.5) * 0.5 * smoothstep(0.7, 2.5, away);
  // Shallow water is paler.
  vec3 sea = mix(vec3(0.07, 0.26, 0.54), vec3(0.12, 0.42, 0.56), smoothstep(-3.0, 0.0, inland));
  vec3 scrub = mix(vec3(0.1, 0.17, 0.08), vec3(0.33, 0.35, 0.2), 0.55 * rough + 0.6 * fine);
  // Marsh with ponds.
  scrub = mix(scrub, vec3(0.08, 0.2, 0.26), smoothstep(0.6, 0.66, fractalNoise(vec3(vSite.xy * 0.9, 11.0))) * smoothstep(1.0, 1.6, away));
  vec3 land = mix(vec3(0.78, 0.7, 0.52), scrub, smoothstep(0.05, 0.2, inland));
  // Two lanes for the crawler, with grass in between, from the Vehicle Assembly Building up to the pad.
  float road = min(crawlerRoadA(vSite.xy), crawlerRoadB(fromB));
  float gravel = 1.0 - smoothstep(0.0195, 0.0205 + span, road);
  float between = 1.0 - smoothstep(0.0065, 0.0075 + span, road);
  vec3 stones = vec3(0.68, 0.61, 0.47) * (0.85 + 0.3 * fine);
  vec2 corner = abs(at);
  float fence = max(max(corner.x, corner.y), (corner.x + corner.y) * 0.7071);
  // Mown grass inside the fence, a road along that, roads to the tanks, and paved ground around the pad.
  land = mix(land, vec3(0.25, 0.28, 0.15) * (0.7 + 0.6 * fine), 1.0 - smoothstep(0.45, 0.455 + span, fence));
  vec3 tar = vec3(0.43, 0.41, 0.36) * (0.9 + 0.2 * fine);
  float path = min(abs(fence - 0.4), min(abs(at.y - 0.25), abs(corner.x - 0.235)) + step(0.4, fence));
  path = min(path, abs(length(at) - 0.14));
  land = mix(land, tar, 1.0 - smoothstep(0.003, 0.004 + span, path));
  land = mix(land, vec3(0.62, 0.59, 0.51) * (0.85 + 0.3 * fine), 1.0 - smoothstep(0.115, 0.12 + span, fence));
  land = mix(land, mix(stones, scrub * 1.15, between), gravel);
  water = mix(water, 1.0 - smoothstep(-0.04, 0.04, inland), known);
  return mix(surface, mix(sea, land, smoothstep(-0.04, 0.04, inland)), known);
}

#ifdef SITE_RIVERS
/** The land around Huygens. Returns its colour, and its slope to the east and north. */
vec3 riverLand(vec3 surface, float span, out vec2 slope) {
  slope = vec2(0.0);
  vec2 at = vSite.xy;
  float known = (1.0 - smoothstep(45.0, 90.0, length(at))) * (1.0 - smoothstep(25.0, 65.0, length(vToCamera)));
  if (known <= 0.0) return surface;
  float east = at.x;
  float rough = fractalNoise(vec3(at * 1.3, 2.0));
  float fine = fractalNoise(vec3(at * 9.0, 5.0));
  float hills = at.y - ${shoreGlsl} + 0.7 * (rough - 0.5) + 0.12 * (fine - 0.5);
  float bright = smoothstep(-0.06, 0.16, hills);
  // Islands of the same bright ground in the plain, drawn out by what once flowed around them.
  float islands = smoothstep(0.6, 0.68, fractalNoise(vec3(at * vec2(0.45, 1.5) + 0.3 * rough, 9.0))) * smoothstep(1.2, 2.6, length(at));
  bright = max(bright, 0.8 * islands);
  float bed = texture2D(uSiteMap, at / ${RIVER_MAP.across.toFixed(1)} + 0.5).r * step(max(abs(at.x), abs(at.y)), ${(RIVER_MAP.across / 2 - 0.05).toFixed(2)});
  vec3 dark = vec3(0.36, 0.235, 0.115) * (0.72 + 0.4 * rough + 0.25 * fine);
  dark *= 0.88 + 0.24 * fractalNoise(vec3(at * vec2(0.8, 5.0), 1.0));
  vec3 pale = vec3(0.92, 0.66, 0.36) * (0.62 + 0.45 * rough + 0.25 * fine);
  vec3 land = mix(dark, pale, bright);
  land = mix(land, dark * 0.62, bed * mix(0.35, 1.0, bright));
  // Long dunes, further to the north.
  float dune = smoothstep(0.72, 0.9, 1.0 - abs(2.0 * fract((at.y + 0.6 * sin(at.x * 0.3)) / 2.8) - 1.0)) * smoothstep(26.0, 29.0, at.y) * (1.0 - smoothstep(33.0, 36.0, at.y));
  land = mix(land, dark * 0.7, 0.8 * dune);
  // Ridges of 100 to 200 m between the rivers.
  float along = max(span, 0.01);
  vec3 place = vec3(at * 1.9, 4.0);
  float here = fractalNoise(place);
  vec2 rise = vec2(fractalNoise(place + vec3(along * 1.9, 0.0, 0.0)), fractalNoise(place + vec3(0.0, along * 1.9, 0.0))) - here;
  slope = rise / along * 0.5 * bright * known;
  // Sand and small stones, close up.
  float near = 1.0 - smoothstep(0.00004, 0.0002, span);
  if (near > 0.0) land *= 1.0 + near * (0.9 * stains(vGround, 1500.0) - 0.42);
  return mix(surface, land, known);
}
#endif

#ifdef WEATHER_MARS
${marsGroundGlsl}
#endif

/** Slope of the waves at a place: a swell, and smaller ones on top of it, down to the width of a sample. */
vec2 waves(vec2 at, float span) {
  vec2 slope = vec2(0.0);
  float size = 0.045;
  vec2 way = vec2(0.86, 0.5);
  for (int i = 0; i < 8; i++) {
    float seen = 1.0 - smoothstep(0.3, 0.9, span / size);
    if (seen <= 0.0) break;
    // Speed of a wave in deep water.
    float phase = 6.2832 * dot(at, way) / size - sqrt(61.6 / (size * 1000.0)) * uTime;
    vec3 where = vec3(at / size * 0.55 - way * uTime * 0.2, float(i) * 7.0);
    float bend = valueNoise(where) * 6.0;
    slope += way * cos(phase + bend) * (0.08 + 0.13 * valueNoise(where + 31.0)) * seen;
    size *= 0.47;
    way = vec2(way.x * 0.36 - way.y * 0.93, way.x * 0.93 + way.y * 0.36);
  }
  return slope;
}

${stirGlsl}

/** Colour of the sky in a direction, for what the sea mirrors: blue by day, and warm around a low Sun. */
vec3 mirrored(vec3 way, vec3 up, vec3 toSun) {
  float high = dot(up, toSun);
  float day = smoothstep(-0.12, 0.22, high);
  float rise = max(dot(way, up), 0.0);
  vec3 sky = mix(vec3(0.6, 0.74, 0.86), vec3(0.17, 0.36, 0.66), pow(rise, 0.45)) * mix(0.35, 0.9, day);
  float near = max(dot(way, toSun), 0.0);
  vec3 warm = vec3(1.0, 0.52, 0.24) * (0.55 * pow(near, 5.0) + 0.5 * pow(near, 40.0));
  return sky + warm * (1.0 - smoothstep(0.08, 0.35, high)) * smoothstep(-0.16, -0.02, high);
}

vec3 sea(vec3 up, vec3 toSun, vec3 toCamera, float span) {
  // The two axes along the ground that change the least from place to place.
  vec3 east = normalize(cross(vec3(0.0, 0.0, 1.0), up));
  vec3 north = cross(up, east);
  vec2 slope = waves(vWater, span) + stirred(-vToCamera, east, north, span);
  vec3 normal = normalize(up - east * slope.x - north * slope.y);
  float cosine = max(dot(normal, toCamera), 0.03);
  float mirror = 0.02 + 0.98 * pow(1.0 - cosine, 5.0);
  vec3 way = reflect(-toCamera, normal);
  float day = smoothstep(-0.14, 0.25, dot(up, toSun));
  // Light that comes back out of the water is greenest where a wave is thin.
  vec3 deep = mix(vec3(0.012, 0.05, 0.085), vec3(0.03, 0.17, 0.27), day) * (1.0 + 1.6 * max(0.0, dot(slope, vec2(0.7, 0.7))));
  vec3 color = mix(deep, mirrored(way, up, toSun), min(mirror, 0.75));
  float glitter = pow(max(dot(way, toSun), 0.0), 160.0) * smoothstep(-0.02, 0.06, dot(up, toSun));
  color += mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.97, 0.9), smoothstep(0.05, 0.3, dot(up, toSun))) * glitter * 1.5;
  // A few crests break in this wind.
  float foam = smoothstep(0.74, 0.86, valueNoise(vec3(vWater * 55.0 + 0.05 * uTime, 3.0)) * 0.6 + 0.5 * valueNoise(vec3(vWater * 420.0, 0.35 * uTime)));
  // From close by it is a lace of bubbles, drawn out along the crests.
  vec2 crest = vec2(vWater.x + vWater.y, 0.45 * (vWater.x - vWater.y));
  float lace = valueNoise(vec3(crest * 1500.0, 0.5 * uTime)) * 0.6 + valueNoise(vec3(crest * 4200.0, 0.8 * uTime)) * 0.55;
  foam *= mix(1.0, 1.25 * smoothstep(0.46, 0.8, lace), 1.0 - smoothstep(0.0002, 0.0007, span));
  return color + foam * 0.5 * (0.25 + 0.75 * day) * (1.0 - smoothstep(0.004, 0.02, span));
}

${poleGlsl}
void main() {
  vec3 p = normalize(vSurface);
#ifdef WEATHER_MARS
  if (uMars.x > 0.0) p = normalize(marsTrue(vSurface));
#endif
  vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
  vec3 surface;
  if (uHasMap) {
    vec3 map = surfaceMap(p, uv);
#ifdef POLE_GROUND
    map = poleMap(map, uv);
#endif
    // Keep the overall colour of the body and spread the differences around it.
    float grey = dot(map, vec3(0.3333));
    vec3 shade = uMapTint * grey;
    map = max(vec3(grey) + shade * min(uMapChroma, 1.0) + (map - grey - shade) * uMapChroma, 0.0);
    // Dark areas such as deep ocean keep some of their light, or the stretch would turn them black.
    vec3 stretched = map + (dot(map, vec3(0.3333)) - uMapMean) * (uMapContrast - 1.0);
    surface = max(stretched, map * 0.6) * uMapGain;
  } else {
    #ifdef MEASURED_SHAPE
      surface = uPattern == 3 ? uColor : patternColor(vSurface * uGrain);
    #else
      surface = patternColor(p);
    #endif
  }
  float smoothed = 0.0;
#if defined(WEATHER_SATURN)
  surface = polarStorm(p, surface);
  surface *= smallClouds(p);
#elif defined(WEATHER_MARS)
  vec2 dust = dustAt(p);
  smoothed = dust.y;
  surface = mix(surface, vec3(0.83, 0.54, 0.31) * max(0.62, 0.86 + 0.7 * dust.x), dust.y);
#endif

  vec3 normal = normalize(vNormalWorld);
  vec3 toSun = normalize(uSunPosition);
  vec3 toCamera = normalize(vToCamera);
  float sunHeight = dot(normal, toSun);
  float facing = clamp(dot(normal, toCamera), 0.0, 1.0);
  vec3 noon = vec3(normalize(p.xy + vec2(1e-6, 0.0)) * length(uSunBody.xy), uSunBody.z);
  vec3 sun = normalize(mix(uSunBody, noon, uDayMean));
  // Up close, the stretched colours of a map would be large stains.
  vec3 plain = uColor / dot(uColor, vec3(0.3333)) * dot(surface, vec3(0.3333));
  surface = mix(surface, plain, uPlain);
  float slopes = uHasReliefMap ? relief(p, uv, sun) * (1.0 - smoothed) : 0.0;
  float water = uSea > 0.0 && uHasCloudMap ? smoothstep(0.35, 0.65, textureLod(uCloudMap, uv, uMapLod).g) : 0.0;
  if (uClose > 0.5) {
    float span = length(fwidth(vGround));
    if (uCraters > 0.5) {
      surface *= 0.8 + 0.25 * stains(vGround, 3.0) + 0.15 * stains(vGround, 90.0);
      // Clods in the dust.
      float fine = 1.0 - smoothstep(0.00004, 0.00016, span);
      if (fine > 0.0) surface *= 1.0 + fine * (0.75 * stains(vGround, 2600.0) - 0.35);
    } else {
#ifdef WEATHER_MARS
      // It has a ground of its own below.
      if (uMars.x <= 0.0)
#endif
      surface *= 0.8 + 0.25 * stains(vGround, 1.0) + 0.15 * stains(vGround, 14.0);
#ifdef SITE_RIVERS
      vec2 rise;
      if (uHasSiteMap) {
        surface = riverLand(surface, span, rise);
        vec3 east = normalize(vec3(-p.y, p.x, 1e-6));
        slopes -= 0.7 * dot(rise, vec2(dot(sun, east), dot(sun, cross(p, east))));
      }
#else
      if (uHasSiteMap) surface = launchSite(surface, span, water);
#endif
    }
  }
  float hidden = 0.0;
#ifdef POLE_GROUND
  vec3 own = surface;
  // Once the hills are up, nothing is left of the ball.
  float hills = poleShare();
  if (hills < 1.0)
#endif
  if (uMoon > 0.5) {
    vec3 east = normalize(vec3(-p.y, p.x, 1e-6));
    mat3 axes = mat3(east, cross(p, east), p);
    vec3 from = sun * axes;
    // The dark plains are younger, and have fewer craters.
    float dense = mix(0.4, 1.0, smoothstep(0.25, 0.5, dot(surface, vec3(0.3333))));
    float span = uClose > 0.5 ? length(fwidth(vGround)) : length(fwidth(p * uRadii));
    Ground ground = moonGround(p, dense, axes, from, span);
    // A high Sun hides most of the relief, and the eye would still make it out.
    slopes -= dot(ground.slope, from.xy) * (1.0 + 1.3 * max(from.z, 0.0));
    if (uClose < 0.5) surface *= 0.74;
    hidden = 0.93 * ground.shadow;
    surface *= 1.0 + (uClose > 0.5 ? 0.5 : 0.75) * min(ground.pale, 1.0);
  }
#ifdef WEATHER_MARS
  if (uMars.x > 0.0) {
    vec3 east = normalize(vec3(-p.y, p.x, 1e-6));
    vec2 marks = marsCloseUp(surface, p, sun * mat3(east, cross(p, east), p));
    slopes += marks.x;
    hidden = 0.62 * marks.y;
  }
#endif
#ifdef MEASURED_SHAPE
  if (uRough > 0.5) {
    vec3 level = normalize(vUp);
    vec3 east = normalize(vec3(-level.y, level.x, 1e-6));
    mat3 axes = mat3(east, cross(level, east), level);
    vec3 from = sun * axes;
    float dusty;
    Ground ground = cometGround(vSurface, dot(level, p), axes, from, length(fwidth(vSurface)), dusty);
    slopes -= dot(ground.slope, from.xy);
    hidden = 0.9 * ground.shadow;
    // Dust is a little paler and bluer than rock.
    surface = uColor * (0.62 + 0.35 * fractalNoise(vSurface * 2.3) + 0.3 * fractalNoise(vSurface * 60.0));
    surface *= (1.0 + 0.6 * ground.pale) * mix(vec3(1.03, 1.0, 0.96), vec3(0.98, 1.0, 1.04), dusty);
  }
#endif
  #ifdef MEASURED_SHAPE
    if (uPattern == 3) {
      vec3 metres = vSurface * 1000.0;
      vec3 up = normalize(vUp);
      // Fields of stones, with plains of gravel between them.
      float field = smoothstep(0.35, 0.65, fractalNoise(metres / 55.0));
      vec4 large = stones(metres / 9.0, up, 0.15 + 0.5 * field);
      vec4 small = stones(metres / 3.7, up, 0.25 + 0.5 * field);
      vec3 side = large.w > 0.05 ? large.xyz : small.xyz;
      float grain = valueNoise(metres * 1.1) - 0.5;
      slopes = 0.95 * (dot(side, uSunBody) - dot(up, uSunBody)) + 0.2 * grain;
      float patches = fractalNoise(metres / 80.0 + 3.0);
      surface *= 0.5 + 0.7 * patches + 0.4 * grain + (large.w > 0.05 ? 0.25 : small.w > 0.0 ? 0.14 : 0.0);
      // Rock that lay in the Sun for long is redder than what has rolled over since.
      surface *= mix(vec3(1.05, 0.99, 0.92), vec3(0.96, 1.0, 1.05), smoothstep(0.4, 0.7, patches));
    }
  #endif
  float lit = sunHeight + slopes;
  float glint = 0.0;
  float cloud = 0.0;
  if (uHasCloudMap) {
    vec2 weather = textureLod(uCloudMap, uv, uMapLod).rg;
    cloud = smoothstep(0.12, 0.85, weather.r) * 0.85 * uCloudCover;
    // Sunlight mirrored by the sea, as photographed from orbit.
    float mirror = max(dot(reflect(-toSun, normal), toCamera), 0.0);
    glint = weather.g * (1.0 - cloud) * pow(mirror, 40.0) * 0.8;
    surface = mix(surface, vec3(0.9, 0.93, 0.98), cloud);
  }
  float light = smoothstep(-0.02, 0.06, sunHeight) * pow(max(lit, 0.0), 0.8);
  #ifdef MEASURED_SHAPE
    light *= vSunrise;
  #endif
  if (uDayMean > 0.0) {
    // Exposed longer than a moment, or it would be a third as bright. Darker towards the edge.
    float mean = dayMean(p);
    float exposed = pow(max(mean * (1.0 + slopes), 0.0) * 2.7, 0.8) * (0.3 + 0.7 * sqrt(facing));
    light = mix(light, exposed, uDayMean);
    sunHeight = mix(sunHeight, 2.0 * mean - 0.25, uDayMean);
  }

  // The eye, or a camera, gets used to the low Sun of a landing site.
  if (uClose > 0.5 && uCraters > 0.5) light = pow(light, 0.55) * 2.1;
  light *= 1.0 - hidden;

  // Eclipse geometry uses true sizes even when the body is drawn enlarged.
  vec3 truePoint = vRelative * uShadowScale;
  vec3 tint = vec3(1.0);
  for (int i = 0; i < ${MAX_OCCLUDERS}; i++) {
    float visible = sunVisible(truePoint, uSunPosition, uSunRadius, uOccluders[i]);
    tint *= mix(uUmbraColor, vec3(1.0), visible);
  }
  // Shadows of moons rush by.
  tint = mix(tint, vec3(1.0), uDayMean);
  if (uHasRingMap) light *= ringShadow(p * uRadii, sun);

  vec3 color = surface * (light * tint * 1.08 + uNightLight);
#ifdef POLE_GROUND
  if (hills > 0.0) color = mix(color, poleGround(own, tint), hills);
#endif
  if (uClose > 0.5 && uSea > 0.0 && water > 0.0) {
    color = mix(color, sea(normal, toSun, toCamera, length(fwidth(vWater))), water * uSea * (1.0 - cloud));
    glint = 0.0;
  }
  color += vec3(1.0, 0.9, 0.7) * glint * light * tint;
  if (uHasNightMap) {
    float night = 1.0 - smoothstep(-0.12, 0.05, sunHeight);
    // Blue as in moonlight, just enough to tell land from sea.
    color += surface * vec3(0.045, 0.07, 0.13) * night;
    // Street lamps are orange, and the middle of a large city burns out to a warm white.
    vec2 city = textureLod(uNightMap, uv, max(uMapLod - 0.7, 0.0)).rg;
    vec3 lamps = mix(vec3(1.0, 0.6, 0.24), vec3(1.0, 0.93, 0.76), smoothstep(0.15, 0.6, city.r));
    vec3 glow = lamps * city.r * 2.3 + vec3(1.0, 0.5, 0.16) * city.g * 0.55;
    // Clouds hide part of it and spread the rest. Towards the edge the light crosses more air.
    color += glow * night * uCityLights * (1.0 - 0.5 * cloud) * (0.45 + 0.55 * smoothstep(0.0, 0.5, facing));
    color += uAtmosphere * pow(1.0 - facing, 5.0) * uAtmosphereStrength * 0.12 * night;
  }
  float limb = pow(1.0 - facing, 3.0);
  color += uAtmosphere * limb * uAtmosphereStrength * smoothstep(-0.25, 0.35, sunHeight) * tint;

#ifdef WEATHER_MARS
  if (uMars.x > 0.0) color = throughDust(color, -vToCamera, normalize(vRelative + vToCamera), toSun);
#endif

  gl_FragColor = vec4(color * uPresence, 1.0);
  #include <logdepthbuf_fragment>
}
`;
