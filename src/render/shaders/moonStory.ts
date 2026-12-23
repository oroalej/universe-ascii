import { noiseGlsl, quickNoiseGlsl, shadowGlsl } from '@/render/shaders/common.ts';
import { glowGlsl, meltGlsl } from '@/render/shaders/melt.ts';

/** How many impact basins the ground of the Moon remembers. */
export const BASIN_COUNT = 18;

/**
 * A ball of rock whose ground may be bent out of shape by a map: x is how far it is from the middle, y how warm
 * it is. Lengths are in thousands of km.
 */
export const worldVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uSurface;
/** How much of the shape comes from the map, and the radius of the ball without it. */
uniform float uBent;
uniform float uRadius;
varying vec3 vWay;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vRelative;

vec2 uvOf(vec3 p) {
  return vec2(atan(p.y, p.x) / 6.28318530718 + 0.5 / 96.0, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
}
float away(vec3 p) {
  return mix(uRadius, textureLod(uSurface, uvOf(p), 0.0).r, uBent);
}
void main() {
  vec3 p = normalize(position);
  vWay = p;
  float r = away(p);
  vec3 normal = p;
  if (uBent > 0.0) {
    vec3 east = normalize(vec3(-p.y, p.x, 1e-5));
    vec3 north = cross(p, east);
    const float BIT = 0.07;
    float alongEast = away(normalize(p + east * BIT)) - away(normalize(p - east * BIT));
    float alongNorth = away(normalize(p + north * BIT)) - away(normalize(p - north * BIT));
    normal = normalize(p - (east * alongEast + north * alongNorth) / (2.0 * BIT * r));
  }
  vec4 world = modelMatrix * vec4(p * r, 1.0);
  mat3 rotation = mat3(modelMatrix);
  vNormalWorld = normalize(rotation * normal);
  vRelative = rotation * (p * r);
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** The Earth, and Theia before it falls apart. */
export const earthFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uSurface;
uniform sampler2D uMap;
uniform sampler2D uCloudMap;
uniform bool uHasMap;
uniform bool uHasCloudMap;
uniform float uMapGain;
/** How much the warmth comes from the computed collision, and what it is without that, thousands of kelvin. */
uniform float uComputed;
uniform float uWarm;
/**
 * What is seen cools by giving off light, which the computation leaves out: 0 as computed, 1 for clouds of rock that
 * hide what is hotter.
 */
uniform float uCooled;
/** Shares: rock that has a crust, hot rock vapour, steam, water, land, and the Earth of today. */
uniform float uCrust;
uniform float uVapour;
uniform float uSteam;
uniform float uSea;
uniform float uLand;
uniform float uToday;
uniform vec3 uRock;
/**
 * Rock keeps the pattern it had at the spot where it was some time ago, and gets a new one from time to time: how far
 * that spot is turned from here for each of two such times, and the share of the second. Then what to add to it.
 */
uniform vec3 uNames;
uniform vec3 uNamedAt;
/** Turns the clouds and stirs the melt, in seconds of the story. */
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uSunPosition;
uniform float uSunRadius;
/** The Moon from here, km, and its radius. */
uniform vec4 uMoon;
uniform vec3 uAir;
uniform float uAirStrength;
varying vec3 vWay;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vRelative;
${noiseGlsl}
${meltGlsl}
${shadowGlsl}

vec3 turned(vec3 p, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

void main() {
  vec3 p = normalize(vWay);
  vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
  vec3 normal = normalize(vNormalWorld);
  vec3 toCamera = normalize(vToCamera);
  float facing = clamp(dot(normal, toCamera), 0.0, 1.0);
  float height = dot(normal, uSun);
  float light = smoothstep(-0.03, 0.08, height) * pow(max(height, 0.0), 0.8);
  light *= sunVisible(vRelative, uSunPosition, uSunRadius, uMoon);

  // Bare rock and melt.
  vec3 surface = vec3(0.0);
  vec3 shine = vec3(0.0);
  float hidden = max(uVapour, uSea);
  if (hidden < 1.0) {
    float warm = mix(uWarm, texture2D(uSurface, uv - vec2(0.5 - 0.5 / 96.0, 0.0)).g, uComputed);
    warm = mix(warm, min(warm, 2.35), uCooled);
    vec3 spot = vWay * length(vRelative) / 1000.0;
    vec4 look = meltAt(turned(spot, uNames.x) + uNamedAt, turned(spot, uNames.y) + uNamedAt, uNames.z, uTime);
    shine = meltShine(look, warm, uCrust, facing);
    surface = crustRock(look, uRock) * smoothstep(3.4, 2.0, warm);
  }

  // Clouds of rock vapour, in bands because the Earth turns so fast.
  if (uVapour > 0.0) {
    // The bands slide past each other, which rolls their edges up into eddies. Two sets of them take turns, or they
    // would be wound up without end.
    float band = 0.0;
    float puff = 0.0;
    float deep = 0.0;
    for (int i = 0; i < 2; i++) {
      float age = fract(uTime / 16.0 + 0.5 * float(i));
      float share = 1.0 - abs(2.0 * age - 1.0);
      if (share < 0.02) continue;
      vec3 r = turned(p, 1.5 * (age - 0.5) * cos(9.0 * p.z)) + 5.0 * float(i);
      vec3 roll = bendOf(r * vec3(2.6, 2.6, 4.0));
      vec3 fine = bendOf(r * vec3(7.0, 7.0, 10.0) + 2.6 * roll);
      vec3 k = r + 0.75 * roll + 0.22 * fine;
      share /= sqrt(share * share + (1.0 - share) * (1.0 - share));
      band += share * (quickFractalNoise(vec3(k.xy * 1.3, k.z * 5.0) + 3.0) - 0.47);
      puff += share * (quickFractalNoise(k * vec3(5.5, 5.5, 8.0) + 11.0) - 0.47);
      deep += share * (quickFractalNoise(k * vec3(3.6, 3.6, 5.5) + 23.0) - 0.47);
    }
    float storm = smoothstep(-0.15, 0.17, 0.6 * band + 0.5 * puff);
    // Gaps between the clouds let the light of deeper, hotter layers out.
    float gap = smoothstep(0.04, 0.17, deep) * (0.3 + 0.7 * storm);
    float t = 0.95 + 1.25 * storm + 1.7 * gap;
    vec3 clouds = glowOf(t) * (0.14 + 0.95 * pow(facing, 0.7)) * (0.25 + 0.75 * storm + 0.6 * gap);
    // Their tops catch the light of the Sun.
    clouds += vec3(0.42, 0.24, 0.16) * light * (0.6 + 1.8 * puff) * (1.0 - 0.6 * gap);
    shine = mix(shine, clouds, uVapour);
    surface *= 1.0 - uVapour;
  }

  if (uSea > 0.0) {
    // No map of this time exists. This sea and its land are an example.
    float ground = fractalNoise(p * 2.3 + 4.7) + 0.35 * fractalNoise(p * 9.0 + 1.3) - 0.17;
    float level = mix(0.72, 0.5, uLand);
    float land = smoothstep(level, level + 0.035, ground);
    vec3 water = mix(vec3(0.03, 0.16, 0.24), vec3(0.05, 0.34, 0.42), smoothstep(level - 0.1, level, ground));
    vec3 earth = mix(vec3(0.42, 0.31, 0.2), vec3(0.5, 0.42, 0.33), fractalNoise(p * 17.0));
    vec3 there = mix(water, earth, land);
    if (uHasMap && uToday > 0.0) {
      vec3 map = textureLod(uMap, uv, 1.0).rgb;
      there = mix(there, map * uMapGain, uToday);
    }
    surface = mix(surface, there, uSea);
    shine *= 1.0 - uSea;
  }

  // Steam, and later clouds of water.
  vec3 c = turned(p, 0.03 * uTime);
  float swirl = fractalNoise(c * 3.0 + 1.5 * fractalNoise(c * vec3(2.0, 2.0, 5.0)));
  float cloud = smoothstep(0.62 - 0.6 * uSteam, 0.8 - 0.45 * uSteam, swirl) * step(0.001, uSteam);
  if (uHasCloudMap && uToday > 0.0) {
    float now = smoothstep(0.12, 0.85, textureLod(uCloudMap, uv, 1.0).r) * 0.85;
    cloud = mix(cloud, now, uToday);
  }
  surface = mix(surface, vec3(0.86, 0.86, 0.87), cloud * 0.92);
  // From below, melt shines through the clouds.
  shine *= 1.0 - 0.8 * cloud;

  vec3 color = surface * (light * 1.1 + 0.022) + shine;
  float limb = pow(1.0 - facing, 3.0);
  color += uAir * limb * uAirStrength * smoothstep(-0.3, 0.35, height);
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The Moon, from a ball of melt to its face of today. */
export const moonFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform sampler2D uReliefMap;
/** x is where lava has covered the ground, and y when that was: see tools/moon/build_past.py. */
uniform sampler2D uPastMap;
uniform bool uHasMaps;
uniform float uMapLod;
/** Billions of years before today. */
uniform float uAgo;
/** Warmth of its melt, thousands of kelvin, how much of it has a dark crust, and how much a pale one. */
uniform float uWarm;
uniform float uSkin;
uniform float uPale;
/** How much of the ground of today is there, apart from its basins. */
uniform float uKnown;
/** Middle of each basin and the angle of its radius, and the seconds since it was struck. */
uniform vec4 uBasins[${BASIN_COUNT}];
uniform float uSince[${BASIN_COUNT}];
/** Rays of Copernicus and Tycho, 0 to 1. */
uniform vec2 uRays;
uniform float uTime;
uniform vec3 uSun;
/** Light from the Earth, which glows for a while, and the way to it. */
uniform vec3 uEarthLight;
uniform vec3 uEarthWay;
/** From the axes of the world to those of the Moon. */
uniform mat3 uToMoon;
varying vec3 vWay;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying vec3 vRelative;
${noiseGlsl}
${meltGlsl}

/**
 * Craters of all sizes on top of each other: few large ones and many small ones. xyz is how steep the ground is, w how
 * high.
 */
vec4 craters(vec3 p) {
  vec4 sum = vec4(0.0);
  float often = 2.3;
  float share = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 at = p * often + 11.7 * float(i);
    vec3 cell = floor(at);
    for (int k = 0; k < 27; k++) {
      vec3 id = cell + vec3(float(k % 3), float((k / 3) % 3), float(k / 9)) - 1.0;
      float luck = cellHash(id + 71.7);
      if (luck < 0.16) continue;
      vec3 way = at - id - vec3(cellHash(id), cellHash(id + 19.19), cellHash(id + 47.53));
      float wide = 0.14 + 0.4 * pow((luck - 0.16) / 0.84, 4.0);
      float x = length(way) / wide;
      if (x > 1.7) continue;
      // A bowl with a flat floor inside a sharp rim that falls off gently on the outside.
      float young = 0.35 + 0.65 * cellHash(id + 5.3);
      float rim = exp(-pow((x - 1.0) / (x < 1.0 ? 0.13 : 0.24), 2.0));
      float bowl = smoothstep(1.0, 0.55, x);
      float steep = -2.0 * (x - 1.0) / (x < 1.0 ? 0.0169 : 0.0576) * rim * 0.42;
      float t = clamp((1.0 - x) / 0.45, 0.0, 1.0);
      steep += 6.0 * t * (1.0 - t) / 0.45;
      sum += share * young * vec4(steep * way / max(1e-4, x * wide), 0.55 * rim - bowl);
    }
    often *= 2.35;
    share *= 0.68;
  }
  return sum;
}

void main() {
  vec3 p = normalize(vWay);
  vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
  vec3 normal = normalize(vNormalWorld);
  float facing = clamp(dot(normal, normalize(vToCamera)), 0.0, 1.0);
  vec3 sun = uToMoon * uSun;
  vec3 east = normalize(vec3(-p.y, p.x, 1e-5));
  vec3 north = cross(p, east);

  vec3 today = vec3(0.5);
  float level = 0.5;
  vec2 past = vec2(0.0);
  vec2 slope = vec2(0.0);
  if (uHasMaps) {
    today = textureLod(uMap, uv, uMapLod).rgb;
    level = textureLod(uMap, uv, 6.0).r;
    past = texture2D(uPastMap, uv).rg;
    slope = textureLod(uReliefMap, uv, uMapLod).rg * 2.0 - 1.0;
  }
  float grain = today.g - level;
  // What the ground is like without lava on it. Nobody knows what lies below the seas.
  vec3 bare = mix(today, vec3(0.6, 0.585, 0.56) + 0.8 * grain, past.x);
  vec3 seas = today;
  float when = 1.1 + 2.95 * past.y;
  // The flood spreads through many eruptions.
  float edge = 0.05 * (fractalNoise(p * 14.0) - 0.5);
  float flooded = past.x * smoothstep(0.012, -0.012, uAgo - when + edge);
  float fresh = flooded * smoothstep(0.075, 0.0, when - edge - uAgo);
  // Bright rays: there is no trace of them before their crater.
  float bright = max(0.0, grain - 0.015);
  float fromTycho = acos(clamp(dot(p, vec3(0.7158, -0.1401, -0.6841)), -1.0, 1.0));
  float fromCopernicus = acos(clamp(dot(p, vec3(0.9263, -0.3386, 0.1656)), -1.0, 1.0));
  float ofTycho = smoothstep(0.95, 0.35, fromTycho);
  float ofCopernicus = smoothstep(0.42, 0.22, fromCopernicus);
  float without = bright * max(ofTycho * (1.0 - uRays.y), ofCopernicus * (1.0 - uRays.x));
  vec3 ground = mix(bare, seas, flooded) - without;
  ground = max(ground + (dot(ground, vec3(0.3333)) - 0.53) * 0.85, ground * 0.5);
  float struck = smoothstep(0.03, 0.0, abs(fromTycho - 0.0247)) * uRays.y;
  ground += 0.15 * struck;

  // Before that, a young crust with craters of its own.
  float known = uKnown;
  float blast = 0.0;
  float fire = 0.0;
  float melt = 0.0;
  float blanket = 0.0;
  float rings = 0.0;
  for (int i = 0; i < ${BASIN_COUNT}; i++) {
    float angle = acos(clamp(dot(p, uBasins[i].xyz), -1.0, 1.0));
    float wide = uBasins[i].w;
    float at = angle / wide;
    if (at > 7.0) continue;
    float since = uSince[i];
    // Until then its ground looks like that around it.
    if (since < 0.0) {
      known *= smoothstep(0.75, 1.3, at);
      continue;
    }
    float ragged = at * (0.86 + 0.3 * valueNoise(p * 9.0 + float(i)));
    known = max(known, smoothstep(1.25, 0.9, ragged));
    // A fireball that boils up, spreads and cools.
    float grown = 0.55 + 0.75 * (1.0 - exp(-4.0 * since));
    float boil = quickFractalNoise(p * 7.0 + vec3(0.0, 0.0, 0.9 * since) + 1.6 * bendOf(p * 4.0 - 0.4 * since));
    float ball_ = at / grown + 1.5 * (0.47 - boil);
    fire = max(fire, 8.5 * exp(-1.15 * since) * (0.35 + 1.3 * boil) * smoothstep(1.15, 0.3, ball_));
    // The curtain of rubble runs outwards.
    float ring = 0.9 + 2.6 * (1.0 - exp(-1.3 * since));
    if (since < 4.0) {
      vec3 out_ = normalize(p - uBasins[i].xyz * dot(p, uBasins[i].xyz) + 1e-5);
      float rays = smoothstep(0.38, 0.75, fractalNoise(out_ * 6.0 + float(i) * 3.1));
      float gap = (at * (0.93 + 0.14 * rays) - ring) * (at > ring ? 14.0 : 5.0);
      blast += 0.6 * exp(-1.5 * since) * exp(-gap * gap) * (0.1 + 1.3 * rays);
    }
    melt = max(melt, exp(-0.5 * since) * smoothstep(0.94, 0.84, ragged));
    // Rings of cliffs.
    rings += exp(-0.3 * since) * smoothstep(1.4, 1.1, at) * (sin(at * 13.0) * 0.5) * smoothstep(0.2, 0.4, at);
    blanket += exp(-0.4 * since) * smoothstep(2.6, 1.0, ragged) * smoothstep(0.75, 0.95, ragged);
  }

  float rough = fractalNoise(p * 7.0);
  if (known < 1.0) {
    vec3 young = vec3(0.6, 0.58, 0.55) * (0.72 + 0.55 * rough);
    ground = mix(young, ground, known);
    vec4 bowl = craters(p);
    slope = mix(-0.42 * vec2(dot(bowl.xyz, east), dot(bowl.xyz, north)) * uPale, slope, known);
    ground *= 1.0 + (1.0 - known) * 0.12 * clamp(bowl.w, -1.0, 1.5) * uPale;
  }
  slope = mix(slope, slope * 0.35, max(fresh, melt));
  ground = ground * (1.0 + 0.35 * rings) + 0.14 * blanket;

  float height = dot(p, sun);
  float relief = 0.95 * (slope.x * dot(east, sun) + slope.y * dot(north, sun));
  float light = smoothstep(-0.02, 0.06, height) * pow(max(height + relief, 0.0), 0.8);

  // Melt with a skin of dark crust, between cracks.
  float t = 0.0;
  vec3 shine = vec3(0.0);
  float bare_ = 1.0 - uPale;
  if (bare_ > 0.0 || uWarm > 0.8) {
    vec4 look = meltAt(p * 4.4 + 3.0, uTime);
    // Pale crust floats together until it covers everything. Melt breaks through it for a long time.
    vec3 raft = plates(p * 3.1 + 1.6 * bendOf(p * 2.2) + 0.5 * bendOf(p * 7.0));
    float grown = 1.25 * uPale - 0.55 * raft.z - 0.35 * look.x;
    float pale = smoothstep(0.0, 0.07, grown) * smoothstep(0.0, 0.05, raft.y - 0.3 * max(0.0, 0.9 - uPale) * (0.4 + look.w));
    float vein = threads(p * 6.5 + 2.0 * bendOf(p * 3.0)) * smoothstep(1.0, 0.7, uPale) * smoothstep(0.45, 0.6, look.w);
    pale *= 1.0 - smoothstep(0.35, 0.7, vein);
    // The edges of the rafts are still warm.
    float edge_ = pale * (1.0 - smoothstep(0.0, 0.22, raft.y)) * smoothstep(1.0, 0.6, uPale);
    shine = meltShine(look, uWarm, uSkin, facing) * (1.0 - pale) + glowOf(1.35) * 0.5 * edge_;
    vec3 skin = crustRock(look, vec3(0.34, 0.29, 0.26));
    ground = mix(skin, ground, pale);
  }
  if (melt > 0.02) {
    // A sea of melt that gets a crust.
    float crack_ = max(threads(p * 9.0 + 2.6 * bendOf(p * 6.0)), 1.0 - smoothstep(0.03, 0.2, plates(p * 9.0 + 2.2 * bendOf(p * 5.0)).y));
    float cover = (1.0 - crack_) * smoothstep(0.95, 0.6, melt);
    float hot = 2.9 * pow(melt, 0.45) * (0.62 + 0.62 * fractalNoise(p * 9.0 + 0.1 * uTime)) - 1.35 * cover;
    ground = mix(ground, vec3(0.24, 0.2, 0.18) * (0.5 + rough) * (1.0 + 0.5 * rings), smoothstep(0.02, 0.3, melt) * 0.85);
    t = max(t, hot * smoothstep(0.02, 0.15, melt));
  }
  t = max(t, fresh * (1.35 + 0.7 * rough));
  shine = max(shine, glowOf(t) * (0.45 + 0.65 * facing)) + vec3(1.0, 0.6, 0.28) * min(blast, 2.0);
  shine = max(shine, glowOf(fire) * smoothstep(0.9, 1.6, fire));

  float fromEarth = max(0.0, dot(normal, uEarthWay));
  vec3 color = ground * (light * 1.12 + 0.02 + uEarthLight * fromEarth) + shine;
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Balls of melt on their orbits, in thousands of km. */
export const ballVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aRadius;
attribute vec3 aColor;
uniform float uHeight;
uniform float uLeast;
uniform float uStrength;
varying vec3 vColor;
varying float vRound;
varying float vSeed;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float size = 1000.0 * aRadius * uHeight * projectionMatrix[1][1] / length(world.xyz) * uStrength;
  vColor = aColor * uStrength;
  vRound = smoothstep(3.0, 6.0, size);
  vSeed = float(gl_VertexID % 977) * 1.37;
  gl_PointSize = clamp(size, uLeast, 400.0);
  gl_Position = aRadius > 0.0 && uStrength > 0.0 ? projectionMatrix * viewMatrix * world : vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const ballFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
/** Towards the Sun, on the axes of the camera. */
uniform vec3 uSunView;
uniform float uWarm;
varying vec3 vColor;
varying float vRound;
varying float vSeed;
${meltGlsl}
void main() {
  vec2 off = 2.0 * vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 1.0;
  float r2 = dot(off, off);
  if (r2 > mix(2.0, 1.0, vRound)) discard;
  vec3 normal = vec3(off, sqrt(max(0.0, 1.0 - r2)));
  float lit = pow(max(0.0, dot(normal, uSunView)), 0.8);
  vec3 glow = glowOf(uWarm);
  if (vRound > 0.0) glow = mix(glow, meltShine(meltAt(normal * 2.6 + vSeed, 0.0), uWarm, 1.0, normal.z), vRound);
  gl_FragColor = vec4(vColor * (glow + vec3(0.2, 0.17, 0.15) * lit), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * What a ball leaves behind on its way: a piece of its lap. The laps are too quick to be followed, and without
 * this the balls would only seem to jump.
 */
export const trailVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aBehind;
attribute float aRadius;
/** Angle that something at one distance covers in the length of a trail, and that distance. */
uniform float uTurn;
uniform float uTurnAt;
uniform float uStrength;
varying float vLight;
void main() {
  float far = length(position.xy);
  float angle = -min(2.6, uTurn * pow(uTurnAt / max(far, 1.0), 1.5)) * aBehind;
  vec3 at = vec3(cos(angle) * position.x - sin(angle) * position.y, sin(angle) * position.x + cos(angle) * position.y, position.z * (1.0 - 0.3 * aBehind));
  vLight = aRadius > 0.0 ? uStrength * (1.0 - aBehind) * (0.05 + 0.6 * smoothstep(0.3, 1.2, aRadius)) * (1.0 - aBehind) : 0.0;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}
`;
export const trailFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vLight;
void main() {
  gl_FragColor = vec4(vec3(1.0, 0.45, 0.14) * vLight, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The flat cloud of melt and vapour between the pieces. position.xy is a direction, position.z from 0 to 1. */
export const cloudDiscVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uEdges;
/** Which of a few layers it is, from -1 to 1. */
uniform float uLayer;
varying vec2 vAt;
varying vec3 vToCamera;
void main() {
  float r = mix(uEdges.x, uEdges.y, position.z);
  vAt = position.xy * r;
  vec4 world = modelMatrix * vec4(vAt, uLayer * 0.055 * r, 1.0);
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const cloudDiscFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
${quickNoiseGlsl}
uniform vec2 uEdges;
uniform float uLayer;
uniform float uStrength;
uniform float uWarm;
/** Angle that the debris at 25 000 km has covered, as it is shown. */
uniform float uLap;
varying vec2 vAt;
varying vec3 vToCamera;
${glowGlsl}
void main() {
  float r = length(vAt);
  float angle = atan(vAt.y, vAt.x);
  float sum = 0.0;
  // The inside goes around faster and winds every lump up. Two sets take turns, or it would end in nothing.
  for (int i = 0; i < 2; i++) {
    float age = fract(uLap / 9.0 + 0.5 * float(i));
    float turned = angle - 9.0 * age * (pow(25.0 / r, 1.5) - 1.0) - uLap;
    vec3 at = vec3(r * vec2(cos(turned), sin(turned)) * 0.3, 5.0 * float(i) + 1.3 * uLayer);
    float streak = quickNoise(vec3(r * 1.1, 1.5 * cos(turned), 1.5 * sin(turned) + 9.0 * float(i)));
    sum += (1.0 - abs(2.0 * age - 1.0)) * (0.62 * quickFractalNoise(at + 1.2 * quickNoise(at * 0.7)) * 1.9 + 0.38 * streak);
  }
  float across = (r - uEdges.x) / (uEdges.y - uEdges.x);
  float edge = smoothstep(0.0, 0.06, across) * pow(1.0 - across, 1.6);
  float slant = abs(normalize(vToCamera).z);
  // Tides wind the melt up into arms.
  float arms = 0.5 + 0.5 * cos(2.0 * (angle - uLap) + 7.5 * log(r) + 5.0 * (sum - 0.5));
  sum += 0.3 * (arms - 0.5);
  float body = edge * (0.02 + 1.3 * smoothstep(0.43, 0.8, sum)) * mix(1.0, 0.6, slant);
  vec3 tone = glowOf(uWarm * (1.5 * pow(1.0 - across, 1.3) + 0.38) * (0.55 + 0.9 * sum));
  gl_FragColor = vec4(tone * body * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Rubble that an impact throws up from the Moon, in its radii. Each piece flies its own arc. */
export const ejectaVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed;
/** Which basin, or a small hit of its own that is due at aDue seconds. */
attribute float aBasin;
uniform vec4 uBasins[${BASIN_COUNT}];
uniform float uSince[${BASIN_COUNT}];
varying vec3 vColor;
varying float vRound;
${glowGlsl}
void main() {
  int which = int(aBasin + 0.5);
  vec4 basin = uBasins[which];
  float since = uSince[which];
  vec3 up = basin.xyz;
  vec3 east = normalize(vec3(-up.y, up.x, 1e-4));
  vec3 north = cross(up, east);
  float turn = 6.28318530718 * aSeed.x;
  vec3 way = cos(turn) * east + sin(turn) * north;
  // Thrown out at the same slope everywhere: the fast ones come from the middle and fly far, so that all together make
  // a curtain that runs outwards. Rays are where more was thrown.
  float ray = 0.5 + 0.5 * sin(5.0 * turn + 3.0 * aBasin) * sin(11.0 * turn + aBasin);
  float fast = 0.35 + (1.3 + 1.6 * ray) * aSeed.y * aSeed.y;
  float flight = 0.5 + 1.25 * fast;
  float t = since / flight;
  if (since <= 0.0 || t >= 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float range = basin.w * (0.95 - 0.35 * aSeed.y + 0.12 * (aSeed.z - 0.5) + 1.9 * fast * t);
  vec3 dir = normalize(cos(range) * up + sin(range) * way);
  float high = basin.w * (2.1 * fast * t * (1.0 - t) * (0.85 + 0.3 * aSeed.w));
  vec4 world = modelMatrix * vec4(dir * (1.0 + high), 1.0);
  vRound = 0.0;
  float warm = mix(4.6, 0.9, pow(t, 0.55)) * (0.7 + 0.5 * aSeed.w);
  vColor = (glowOf(warm) + vec3(0.2, 0.17, 0.15) * smoothstep(1.6, 0.9, warm)) * smoothstep(1.0, 0.8, t);
  gl_PointSize = 1.3 + 1.3 * pow(aSeed.w, 5.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const sparkFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
/** 1 for a rock that is large enough to be round. */
varying float vRound;
void main() {
  vec3 at = vec3(2.0 * gl_PointCoord - 1.0, 0.0);
  float r2 = dot(at, at);
  if (vRound > 0.5 && r2 > 1.0) discard;
  at.z = sqrt(max(0.0, 1.0 - r2));
  // The Sun is always on the left here.
  float lit = 0.25 + 1.1 * max(0.0, dot(at, vec3(-0.8, -0.2, 0.56)));
  gl_FragColor = vec4(vColor * mix(1.0, lit, vRound), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A rock on its last way down to the Moon, with a short line that shows where it comes from. */
export const incomingVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aBasin;
/** How far along its trail, 0 for the rock itself. */
attribute float aBehind;
uniform float uHeight;
uniform vec4 uBasins[${BASIN_COUNT}];
uniform float uSince[${BASIN_COUNT}];
varying vec3 vColor;
varying float vRound;
void main() {
  int which = int(aBasin + 0.5);
  vec4 basin = uBasins[which];
  float before = -uSince[which] + 0.16 * aBehind;
  if (uSince[which] >= 0.0 || before > 1.3) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 up = basin.xyz;
  vec3 east = normalize(vec3(-up.y, up.x, 1e-4));
  vec3 slant = normalize(0.55 * up + 0.75 * sin(aBasin * 2.4) * east + 0.55 * cos(aBasin * 1.7) * cross(up, east));
  vec4 world = modelMatrix * vec4(up * 1.02 + slant * before * 2.6, 1.0);
  // The body that dug a basin was about a tenth as wide as it, more or less.
  float size = 0.12 * basin.w * length(modelMatrix[0].xyz) * uHeight * projectionMatrix[1][1] / length(world.xyz);
  float share = 1.0 - aBehind;
  vColor = mix(vec3(0.55, 0.35, 0.2), vec3(0.95, 0.88, 0.8), share) * (aBehind > 0.0 ? 0.55 * share : 1.0)
    * smoothstep(1.3, 0.9, before);
  gl_PointSize = aBehind > 0.0 ? max(1.6, 0.35 * size * share) : max(4.0, size);
  vRound = aBehind > 0.0 ? 0.0 : 1.0;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** A clear shell that is seen best at its edge, such as the bulge of the seas. */
export const shellVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying float vAlong;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  mat3 m = mat3(modelMatrix);
  // The axes of the ball are stretched by different amounts.
  vec3 stretch = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
  vNormalWorld = m * (position / stretch);
  vToCamera = -world.xyz;
  vAlong = abs(position.x);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const shellFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying float vAlong;
void main() {
  float facing = abs(dot(normalize(vNormalWorld), normalize(vToCamera)));
  float light = 0.1 + 0.75 * pow(1.0 - facing, 2.2);
  gl_FragColor = vec4(uColor * light * (0.45 + 0.75 * vAlong) * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
