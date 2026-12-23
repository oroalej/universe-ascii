import { noiseGlsl, quickNoiseGlsl, shadowGlsl } from '@/render/shaders/common.ts';

/** How many impact basins the ground of the Moon remembers. */
export const BASIN_COUNT = 18;

const glowGlsl = /* glsl */ `
/** Light of glowing rock, by its warmth in thousands of kelvin. */
vec3 glowOf(float t) {
  vec3 c = vec3(0.34, 0.035, 0.012) * smoothstep(0.75, 1.15, t);
  c = mix(c, vec3(0.86, 0.2, 0.04), smoothstep(1.1, 1.75, t));
  c = mix(c, vec3(1.0, 0.5, 0.13), smoothstep(1.7, 2.7, t));
  c = mix(c, vec3(1.0, 0.8, 0.45), smoothstep(2.7, 4.4, t));
  return mix(c, vec3(1.0, 0.96, 0.9), smoothstep(4.2, 7.5, t));
}
/** The hottest rock hides behind its own vapour, which glows less brightly than what is below. */
float veiled(float t) {
  return t - 0.62 * max(0.0, t - 2.9);
}
`;

const platesGlsl = /* glsl */ `
/** Cells of random shapes: x is the distance to the middle of one, y is small where two meet. */
vec2 plates(vec3 p) {
  vec3 cell = floor(p);
  vec3 at = fract(p);
  float near = 9.0;
  float next = 9.0;
  for (int i = 0; i < 27; i++) {
    vec3 step_ = vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0;
    vec3 id = cell + step_;
    vec3 way = step_ + vec3(hash3(id), hash3(id + 19.19), hash3(id + 47.53)) - at;
    float d = dot(way, way);
    if (d < near) {
      next = near;
      near = d;
    } else if (d < next) next = d;
  }
  return vec2(sqrt(near), sqrt(next) - sqrt(near));
}
`;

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
/** Shares: rock that has a crust, hot rock vapour, steam, water, land, and the Earth of today. */
uniform float uCrust;
uniform float uVapour;
uniform float uSteam;
uniform float uSea;
uniform float uLand;
uniform float uToday;
uniform vec3 uRock;
uniform float uSeed;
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
${glowGlsl}
${platesGlsl}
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
  vec3 q = p + uSeed;

  // Bare rock and melt.
  vec3 surface = vec3(0.0);
  vec3 shine = vec3(0.0);
  float hidden = max(uVapour, uSea);
  if (hidden < 1.0) {
    float warm = veiled(mix(uWarm, texture2D(uSurface, uv - vec2(0.5 - 0.5 / 96.0, 0.0)).g, uComputed));
    float rough = fractalNoise(q * 5.0);
    // Melt slides past itself in streaks.
    vec3 stir = q * 3.2 + 1.3 * vec3(rough, fractalNoise(q.yzx * 4.0 + 0.05 * uTime), 0.0);
    float flow = fractalNoise(stir + vec3(0.0, 0.0, 0.03 * uTime));
    vec2 cell = plates(q * 5.5 + 0.35 * rough);
    float lakes = smoothstep(0.5, 0.72, fractalNoise(q * 2.1 + 3.0));
    float crack = 1.0 - smoothstep(0.02 + 0.05 * lakes, 0.1 + 0.32 * lakes, cell.y);
    // Finer cracks run through the plates.
    crack = max(crack, 0.6 * (1.0 - smoothstep(0.0, 0.09, plates(q * 12.0 + 0.5 * rough).y)));
    float crust = uCrust * clamp((2.75 - warm) / 0.55, 0.0, 1.0);
    // The crust is colder than what is below it.
    float t = warm * (0.72 + 0.62 * flow) - crust * (1.0 - crack) * (0.75 + 0.7 * rough) * 1.15;
    surface = uRock * (0.42 + 1.05 * rough) * mix(0.55, 1.0, cell.x) * (0.35 + 0.65 * crust);
    // Craters, as on any old ground.
    float pit = plates(q * 3.1 + 7.0).x;
    surface *= 1.0 + crust * (0.45 * smoothstep(0.24, 0.3, pit) * (1.0 - smoothstep(0.3, 0.4, pit)) - 0.3 * (1.0 - smoothstep(0.16, 0.28, pit)));
    shine = glowOf(t) * (0.42 + 0.72 * facing) * (0.7 + 0.42 * max(height, 0.0));
    // Where it is hottest, darker clouds of vapour well up and drift apart.
    float boil = smoothstep(2.7, 3.4, warm);
    if (boil > 0.0) {
      float plume = fractalNoise(vec3(q * 4.2 + 1.1 * flow + vec3(0.0, 0.0, 0.12 * uTime)));
      float wisp = fractalNoise(q * 13.0 + 2.0 * plume - 0.1 * uTime);
      float dark = smoothstep(0.42, 0.62, 0.65 * plume + 0.35 * wisp);
      shine *= mix(1.0, 0.36 + 0.85 * dark, boil);
      shine = mix(shine, shine * vec3(1.0, 0.72, 0.42), boil * (1.0 - dark));
    }
  }

  // Clouds of rock vapour, in bands because the Earth turns so fast.
  if (uVapour > 0.0) {
    float sway = fractalNoise(vec3(turned(p, 0.1 * uTime).xy * 2.0, p.z * 5.0));
    vec3 r = turned(p, 0.22 * uTime * (0.4 + p.z * p.z));
    float band = fractalNoise(vec3(r.xy * 1.7, p.z * 13.0 + 2.6 * sway));
    float puff = fractalNoise(r * vec3(5.0, 5.0, 12.0) + sway);
    float storm = smoothstep(0.34, 0.66, 0.55 * band + 0.45 * puff);
    // Gaps between the clouds let the light of deeper, hotter layers out.
    float gap = smoothstep(0.6, 0.7, fractalNoise(r * vec3(3.0, 3.0, 8.0) + 1.5 * sway + 9.0));
    float t = 1.2 + 1.5 * storm + 1.3 * gap;
    shine = mix(shine, glowOf(t) * (0.12 + 1.0 * pow(facing, 0.75)) * (0.55 + 0.6 * storm + 0.4 * gap), uVapour);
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
${glowGlsl}
${platesGlsl}

/** Bowls with rims, all over the ground, in two sizes. */
float bowls(vec3 p) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float r = plates(p * (i == 0 ? 3.7 : 9.0) + 11.0 * float(i)).x;
    sum += (0.5 * smoothstep(0.42, 0.33, r) - smoothstep(0.34, 0.1, r)) / (i == 0 ? 1.0 : 2.2);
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
    blast += exp(-3.2 * since) * exp(-1.6 * at * at) * 5.0;
    // The curtain of rubble runs outwards.
    float ring = 0.9 + 2.6 * (1.0 - exp(-1.3 * since));
    if (since < 4.0) {
      vec3 out_ = normalize(p - uBasins[i].xyz * dot(p, uBasins[i].xyz) + 1e-5);
      float rays = smoothstep(0.38, 0.75, fractalNoise(out_ * 6.0 + float(i) * 3.1));
      float gap = (at * (0.93 + 0.14 * rays) - ring) * (at > ring ? 14.0 : 5.0);
      blast += 0.95 * exp(-1.5 * since) * exp(-gap * gap) * (0.25 + 1.3 * rays);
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
    float own = 0.0;
    vec2 bowl = vec2(0.0);
    const float BIT = 0.012;
    float here = bowls(p);
    bowl = vec2(bowls(normalize(p + east * BIT)) - here, bowls(normalize(p + north * BIT)) - here) / BIT;
    slope = mix(-0.085 * bowl * uPale, slope, known);
  }
  slope = mix(slope, slope * 0.35, max(fresh, melt));
  ground = ground * (1.0 + 0.35 * rings) + 0.14 * blanket;

  float height = dot(p, sun);
  float relief = 0.6 * (slope.x * dot(east, sun) + slope.y * dot(north, sun));
  float light = smoothstep(-0.02, 0.06, height) * pow(max(height + relief, 0.0), 0.8);

  // Melt with a skin of dark crust, between cracks.
  float t = 0.0;
  vec3 skin = vec3(0.0);
  float bare_ = 1.0 - uPale;
  if (bare_ > 0.0 || uWarm > 0.8) {
    float flow = fractalNoise(p * 4.0 + 0.8 * rough + 0.04 * uTime);
    vec3 bent = p * 5.2 + 1.1 * vec3(rough, fractalNoise(p.zxy * 5.0 + 2.0), 0.5 * rough);
    vec2 cell = plates(bent);
    float wide = smoothstep(0.42, 0.7, fractalNoise(p * 2.3 + 8.0));
    float crack = 1.0 - smoothstep(0.01 + 0.06 * wide, 0.09 + 0.3 * wide, cell.y);
    crack = max(crack, 0.55 * (1.0 - smoothstep(0.0, 0.08, plates(bent * 2.4 + 5.0).y)));
    float cover = smoothstep(0.62 - 0.75 * uSkin, 0.75 - 0.6 * uSkin, 0.55 * flow + 0.45 * cell.x + 0.1);
    t = uWarm * (0.7 + 0.62 * flow) - cover * (1.0 - crack) * 1.25;
    // Pale crust floats together until it covers everything. Melt breaks through it for a long time.
    float pale = smoothstep(1.02 - uPale * 1.1, 1.12 - uPale * 1.1, 0.5 * fractalNoise(p * 3.0 + 5.0) + 0.65 * cell.y + 0.25);
    float vein = (1.0 - smoothstep(0.0, 0.05, cell.y)) * smoothstep(1.0, 0.75, uPale);
    pale *= 1.0 - vein;
    skin = vec3(0.2, 0.17, 0.155) * (0.6 + 0.8 * rough);
    ground = mix(skin, ground, pale);
    t *= 1.0 - pale;
  }
  if (melt > 0.02) {
    // A sea of melt that gets a crust.
    vec2 cell = plates(p * 13.0 + 0.6 * rough);
    float cover = smoothstep(0.05, 0.2, cell.y) * smoothstep(0.95, 0.6, melt);
    float hot = 2.9 * pow(melt, 0.45) * (0.62 + 0.62 * fractalNoise(p * 9.0 + 0.1 * uTime)) - 1.35 * cover;
    ground = mix(ground, vec3(0.24, 0.2, 0.18) * (0.5 + rough) * (1.0 + 0.5 * rings), smoothstep(0.02, 0.3, melt) * 0.85);
    t = max(t, hot * smoothstep(0.02, 0.15, melt));
  }
  t = max(t, fresh * (1.35 + 0.7 * rough));
  vec3 shine = glowOf(t) * (0.45 + 0.65 * facing) + vec3(1.0, 0.86, 0.6) * min(blast, 3.0);

  float fromEarth = max(0.0, dot(normal, uEarthWay));
  vec3 color = ground * (light * 1.12 + 0.02 + uEarthLight * fromEarth) + shine;
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Rock and vapour that the collision has thrown out, each piece as a few smaller ones. Places are in thousands of
 * km. HALO is the light of the vapour around them.
 */
export const debrisVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Warmth in thousands of kelvin, how far the next piece is, and what it is made of. */
attribute vec2 aState;
attribute float aMatter;
uniform float uHeight;
uniform float uStrength;
uniform float uLeast;
/** Colours it by where it comes from. */
uniform float uOrigins;
uniform vec3 uSun;
varying vec3 vColor;
varying float vShade;
${glowGlsl}
float chance(float n) {
  return fract(sin(n * 91.3458 + float(gl_InstanceID) * 47.853) * 47453.5453);
}
void main() {
  float warm = aState.x;
  float apart = aState.y;
  float n = float(gl_VertexID % 4096);
  // They thin out one by one when they fade.
  if (warm <= 0.0 || chance(n + 0.59) >= uStrength) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 off = vec3(chance(n), chance(n + 0.37), chance(n + 0.71)) - 0.5;
  #ifdef HALO
    off *= 0.4;
  #endif
  vec3 at = position + off * min(apart, 1.6) * 1.35;
  vec4 world = modelMatrix * vec4(at, 1.0);
  float lumpy = 0.75 + 0.5 * chance(n + 0.11);
  // Thin vapour glows with a cooler light than what is packed closely.
  float thin = smoothstep(0.35, 1.3, apart) * smoothstep(3.6, 6.0, warm);
  float t = warm * lumpy;
  // Thin matter loses its warmth to space, and is seen by the light it still gives.
  vec3 glow = glowOf(veiled(clamp(t * 0.92, 0.0, 9.0)) * (1.0 - 0.42 * thin)) * (0.62 + 0.5 * chance(n + 0.23));
  vec3 rock = (aMatter > 1.5 ? vec3(0.42, 0.33, 0.29) : vec3(0.36, 0.31, 0.3)) * (0.6 + 0.8 * chance(n + 0.53));
  float lit = 0.35 + 0.65 * max(0.0, dot(normalize(at), uSun));
  vec3 color = rock * lit * (1.0 - smoothstep(1.6, 2.6, t)) + glow;
  vec3 origin = aMatter > 1.5 ? vec3(0.35, 0.72, 1.0) : vec3(1.0, 0.5, 0.2);
  if (mod(aMatter, 2.0) > 0.5) origin = mix(origin, vec3(1.0), 0.45);
  color = mix(color, origin * (0.45 + 0.5 * lumpy) * lit * 1.15, uOrigins);
  float scale = 1000.0 * uHeight * projectionMatrix[1][1] / length(world.xyz);
  #ifdef HALO
    float vapour = smoothstep(3.2, 6.5, warm) * smoothstep(0.24, 0.6, apart);
    vColor = mix(color, vec3(1.0, 0.45, 0.16), 0.55) * vapour * uStrength * 0.12;
    if (vapour <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    gl_PointSize = clamp(1.6 * min(apart, 1.3) * scale, 3.0, 150.0);
    vShade = 0.0;
  #else
    // Many small ones instead of a large one where they have spread out.
    float size = (1.0 - 0.5 * thin) * 0.78 * min(apart, 0.34) * (0.7 + 0.6 * chance(n + 0.93)) * scale;
    vShade = smoothstep(2.0, 5.0, size);
    vColor = color * mix(1.0, clamp(size / uLeast, 0.0, 1.0), 0.6);
    gl_PointSize = clamp(size, uLeast, 160.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const debrisFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying float vShade;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  float r2 = dot(off, off);
  #ifdef HALO
    gl_FragColor = vec4(vColor * exp(-3.6 * r2) * (1.0 - smoothstep(0.7, 1.0, r2)), 1.0);
  #else
    if (r2 > mix(2.0, 1.0, vShade)) discard;
    gl_FragColor = vec4(vColor * mix(1.0, 1.1 - 0.5 * r2, vShade), 1.0);
  #endif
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
${noiseGlsl}
${glowGlsl}
void main() {
  vec2 off = 2.0 * vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 1.0;
  float r2 = dot(off, off);
  if (r2 > mix(2.0, 1.0, vRound)) discard;
  vec3 normal = vec3(off, sqrt(max(0.0, 1.0 - r2)));
  float n = vRound > 0.0 ? fractalNoise(normal * 2.4 + vSeed) : 0.5;
  float lit = pow(max(0.0, dot(normal, uSunView)), 0.8);
  vec3 glow = glowOf(uWarm * (0.55 + 0.95 * n));
  gl_FragColor = vec4(vColor * (glow * mix(1.0, 0.55 + 0.6 * normal.z, vRound) + vec3(0.3, 0.25, 0.22) * lit), 1.0);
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
  vLight = aRadius > 0.0 ? uStrength * (1.0 - aBehind) * (0.22 + 0.9 * smoothstep(0.15, 1.2, aRadius)) : 0.0;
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
    vec3 at = vec3(r * vec2(cos(turned), sin(turned)) * 0.22, 5.0 * float(i) + 2.0 * uLayer);
    float streak = quickNoise(vec3(r * 1.1, 1.5 * cos(turned), 1.5 * sin(turned) + 9.0 * float(i)));
    sum += (1.0 - abs(2.0 * age - 1.0)) * (0.5 * quickFractalNoise(at) * 1.9 + 0.5 * streak);
  }
  float across = (r - uEdges.x) / (uEdges.y - uEdges.x);
  float edge = smoothstep(0.0, 0.06, across) * pow(1.0 - across, 1.6);
  float slant = abs(normalize(vToCamera).z);
  float body = edge * smoothstep(0.34, 0.78, sum) * mix(1.0, 0.5, slant);
  vec3 tone = glowOf(uWarm * (1.25 - 0.62 * across) * (0.7 + 0.6 * sum));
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
void main() {
  int which = int(aBasin + 0.5);
  vec4 basin = uBasins[which];
  float since = uSince[which];
  vec3 up = basin.xyz;
  vec3 east = normalize(vec3(-up.y, up.x, 1e-4));
  vec3 north = cross(up, east);
  float turn = 6.28318530718 * aSeed.x;
  vec3 way = cos(turn) * east + sin(turn) * north;
  float flight = 0.7 + 1.9 * aSeed.y;
  float t = since / flight;
  if (since <= 0.0 || t >= 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // From the rim outwards along the ground, up and down again.
  float range = basin.w * (0.75 + (0.6 + 2.6 * aSeed.z) * t);
  vec3 dir = normalize(cos(range) * up + sin(range) * way);
  float high = basin.w * (0.5 + 1.1 * aSeed.w) * 4.0 * t * (1.0 - t);
  vec4 world = modelMatrix * vec4(dir * (1.0 + high * 0.75), 1.0);
  vRound = 0.0;
  vColor = mix(vec3(1.0, 0.62, 0.24), vec3(0.62, 0.42, 0.33), t) * (1.25 - 0.8 * t);
  gl_PointSize = 1.6 + 1.6 * aSeed.w;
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
