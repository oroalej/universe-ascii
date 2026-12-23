import { LANDING_SUN } from '@/core/missions/southPole.ts';

/** Brightness 1 in the stored light and in the stored shade is this much of the sunlight: see `tools/moon-site/build_site.py`. */
const MOST = { sun: 0.8, shade: 0.04 };

/**
 * The hills around the landing place at the south pole of the Moon. Their points are km to the east, to the north and up
 * from that place, which lie still on the graphics card, and only their place next to the camera changes.
 */
export const poleVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Radius of the Moon, km. */
uniform float uRadius;
/** How high the hills are, 0 to 1 of their height. */
uniform float uRise;
/** East, north and up at the place, on the axes of the Moon. */
uniform mat3 uSiteAxes;
/** The place, on the axes of the ground whose coordinates start again after some km. */
uniform vec3 uSiteGround;
attribute float aHeight;
/** Direction in turns, distance as a share of the rings, and light in the shade. */
attribute vec3 aHill;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;
varying vec3 vGround;
varying vec3 vSite;
varying vec2 vWater;
varying vec3 vHill;
void main() {
  vec3 up = normalize(position + vec3(0.0, 0.0, uRadius));
  vec4 world = modelMatrix * vec4(position + up * aHeight * uRise, 1.0);
  mat3 turn = mat3(modelMatrix);
  vSurface = uSiteAxes * up;
  vNormalWorld = turn * up;
  vRelative = turn * up * uRadius;
  vToCamera = -world.xyz;
  vGround = uSiteAxes * position + uSiteGround;
  vSite = position;
  vWater = vec2(0.0);
  vHill = aHill;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** What the ground of a body needs on top for these hills, in `bodyFragment`. */
export const poleGlsl = /* glsl */ `
#ifdef POLE_GROUND
uniform float uRise;
uniform mat3 uSiteAxes;
uniform sampler2D uLight;
varying vec3 vHill;
/** The Sun for which the shadows were worked out, to the east, to the north and up. */
const vec3 LANDING_SUN = vec3(${LANDING_SUN.join(', ')});

/** How much of the ground here is that of the hills. Beyond them it goes over into that of the ball. */
float poleShare() {
  return uRise * (1.0 - smoothstep(380.0, 640.0, length(vSite.xy)));
}

/** The map ends at the pole in streaks. Close up only their mean is left. */
vec3 poleMap(vec3 map, vec2 uv) {
  vec3 even = textureLod(uMap, vec2(0.25, 0.09), 8.0).rgb;
  return mix(map, even, poleShare() * (1.0 - smoothstep(0.05, 0.1, uv.y)));
}

vec2 corner2(vec2 at, float key) {
  float turn = 6.2832 * hash3(vec3(at, key));
  return vec2(cos(turn), sin(turn));
}

/** Slope of smooth random bumps, to the east and to the north: gradient noise and its derivative. */
vec2 bumps(vec2 at, float key) {
  vec2 i = floor(at);
  vec2 f = at - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 a = corner2(i, key);
  vec2 b = corner2(i + vec2(1.0, 0.0), key);
  vec2 c = corner2(i + vec2(0.0, 1.0), key);
  vec2 d = corner2(i + vec2(1.0, 1.0), key);
  float va = dot(a, f);
  float vb = dot(b, f - vec2(1.0, 0.0));
  float vc = dot(c, f - vec2(0.0, 1.0));
  float vd = dot(d, f - vec2(1.0, 1.0));
  return a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * (a - b - c + d)
    + du * (u.yx * (va - vb - vc + vd) + vec2(vb, vc) - va);
}

/** One small crater under a low Sun, like crater, whose rim also throws a long shadow. low is the slope of the sunlight. */
void poleCrater(inout Ground ground, vec2 at, float depth, float seen, float low, vec2 way, float own) {
  float r = length(at);
  if (r > 2.45 || seen <= 0.0) return;
  vec2 away = at / max(r, 1e-6);
  r *= 0.86 + 0.28 * valueNoise(vec3(away * 1.5, own * 97.0)) + 0.08 * (valueNoise(vec3(at * 6.0, own * 41.0)) - 0.5);
  float inside = 1.0 - smoothstep(0.93, 1.04, r);
  float wall = depth * 2.4 * smoothstep(0.05, 0.7, r) * r;
  float rim = 0.2 * depth;
  float steep = mix(-3.0 * rim * pow(max(0.0, 1.0 - (r - 1.0) / 1.3), 2.0), wall, inside);
  ground.slope += away * steep * seen;
  float along = r * dot(away, way);
  float aside = r * dot(away, vec2(-way.y, way.x));
  float half_ = sqrt(max(1.0 - aside * aside, 0.0));
  // From inside, to the rim on the side of the Sun. From behind, to the nearer rim.
  float over = depth * (1.0 - r * r) - low * (half_ - along);
  float behind = rim * (1.0 - pow(max(0.0, 1.0 - (r - 1.0) / 1.3), 3.0)) - low * (-along - half_);
  float dark = smoothstep(-0.015, 0.03, over) * inside;
  dark = max(dark, smoothstep(-0.01, 0.015, behind) * (1.0 - inside) * step(along, 0.0) * step(0.02, half_));
  ground.shadow = max(ground.shadow, dark * seen * (1.0 - smoothstep(2.0, 2.4, r)));
  ground.pale += smoothstep(0.24, 0.36, depth) * seen * (r < 1.0 ? 0.3 : 0.6 * exp(-1.6 * (r - 1.0)));
}

/** Boulders, one at most in each cell. The cells are long and lie along the sunlight, so that each holds a whole shadow. */
void boulders(inout Ground ground, vec2 at, float size, float key, float seen, float low, vec2 way) {
  float aside = dot(at, vec2(-way.y, way.x)) / (size * 5.0);
  float lane = floor(aside);
  float along = -dot(at, way) / (size * 55.0) + hash3(vec3(lane, key, 3.0));
  float cell = floor(along);
  vec3 seed = vec3(lane, cell, key);
  float chance = hash3(seed);
  if (chance > 0.55) return;
  float other = hash3(seed + 40.0);
  float third = hash3(seed + 80.0);
  float x = (along - cell) * 55.0 - 2.0 - 9.0 * other;
  float y = (aside - lane - 0.5) * 5.0 - 2.6 * (third - 0.5);
  float wide = 0.32 + 0.45 * fract(chance * 9.7);
  float tall = wide * (0.7 + 0.7 * other);
  // Broken sides rather than balls.
  float edge = wide * (0.8 + 0.35 * valueNoise(vec3(normalize(vec2(x, y) + 1e-5) * 1.7, chance * 60.0)));
  float stone = (1.0 - smoothstep(0.9, 1.1, length(vec2(x, y)) / edge)) * seen;
  float end = tall / low;
  float shadow = step(0.0, x) * (1.0 - smoothstep(0.75, 1.0, x / end)) * (1.0 - smoothstep(0.75, 1.1, abs(y) / (edge * (1.0 - 0.45 * x / end))));
  ground.shadow = max(ground.shadow, shadow * seen) * (1.0 - stone);
  // The side of the Sun is as bright as a wall, and the other one dark.
  ground.slope = mix(ground.slope, way * -0.55 * clamp(-2.2 * x / edge + 0.5, 0.0, 1.0), stone);
  ground.shadow = max(ground.shadow, stone * smoothstep(0.1, 0.45, x / edge));
}

/**
 * What is smaller than the stored hills: bumps, craters and boulders, all made up. at is to the east and to the north
 * from the landing place, away its length, and span the width of a sample, km. low is the slope of the sunlight there.
 */
Ground poleDetails(vec2 at, float away, float span, float low, vec2 way) {
  Ground ground = Ground(vec2(0.0), 0.0, 0.0);
  // The stored hills have craters from about 3% of the distance on, but none on the level ground around the place.
  float largest = away * mix(0.3, 0.11, smoothstep(0.8, 3.0, away));
  // Where the base grows the ground is calmer, so that its shadows can be told from those of the ground.
  float bumpy = mix(0.014, 0.034, smoothstep(0.25, 1.2, away));
  float size = 0.0011;
  mat2 axes = mat2(1.0);
  for (int i = 0; i < 16; i++) {
    float share = span / size;
    vec2 place = axes * at / size;
    float known = 1.0 - smoothstep(0.5, 1.0, size / max(largest, 0.06));
    if (known > 0.0 && share < 0.6 && share > 0.0006) {
      ground.slope += bumps(place, float(i)) * axes * bumpy * known * (1.0 - smoothstep(0.25, 0.6, share));
    }
    // A crater is much smaller than its cell.
    float seen = (1.0 - smoothstep(0.5, 1.0, size / max(largest, 0.004))) * (1.0 - smoothstep(0.12, 0.34, share));
    if (seen > 0.0 && share > 0.0006) {
      vec2 cell = floor(place);
      vec2 nearer = step(fract(place), vec2(0.5));
      for (int k = 0; k < 4; k++) {
        vec2 corner = cell + vec2(k & 1, k >> 1) - nearer;
        vec3 seed = vec3(corner, float(i) * 3.0 + 11.0);
        vec3 chance = vec3(hash3(seed), hash3(seed + 40.0), hash3(seed + 80.0));
        if (fract(chance.x * 7.31 + chance.z * 3.7) > 0.72) continue;
        float radius = 0.07 + 0.22 * chance.x * chance.z;
        float age = fract(chance.y * 5.13 + chance.z);
        vec2 from = (place - corner - 0.25 - 0.5 * chance.xy) * axes / radius;
        poleCrater(ground, from, 0.05 + 0.33 * age * age * age, seen, low, way, chance.z);
      }
    }
    size *= 2.13;
    // Turned from one size to the next, so that their cells do not line up.
    axes = mat2(0.8, 0.6, -0.6, 0.8) * axes;
  }
  size = 0.00025;
  for (int i = 0; i < 6; i++) {
    // Close to the place only small ones: large ones there would have to be more than a picture on the ground.
    float seen = (1.0 - smoothstep(0.25, 0.7, span / size)) * smoothstep(12.0, 60.0, away / size);
    if (seen > 0.0) boulders(ground, at, size, float(i) * 7.0, seen, low, way);
    size *= 2.0;
  }
  return ground;
}

/**
 * Light of the hills: the stored sunlight with its shadows, the small things on top, and in the shade what other slopes
 * and the Earth send there. color is that of the ground, and tint that of an eclipse.
 */
vec3 poleGround(vec3 color, vec3 tint) {
  vec3 sun = uSunBody * uSiteAxes;
  // Without the colours that the map exaggerates.
  color = uColor / dot(uColor, vec3(0.3333)) * dot(color, vec3(0.3333));
  float away = length(vSite.xy);
  float span = length(fwidth(vSite));
  // The Sun would have to be where it was.
  float same = smoothstep(0.96, 0.99, dot(sun, LANDING_SUN));
  // Far from there the ground is level, but its light ends as softly as between hills.
  float level = max(dot(normalize(vSurface), uSunBody), 0.0);
  level *= smoothstep(0.0, 0.08, level);
  float kept = same * (1.0 - smoothstep(0.95, 0.99, vHill.y));
  float sunlight = mix(level, ${MOST.sun.toFixed(2)} * pow(texture(uLight, vHill.xy).r, 2.2), kept);
  float shade = ${MOST.shade.toFixed(2)} * pow(vHill.z, 2.2);
  vec2 way = normalize(sun.xy);
  Ground ground = poleDetails(vSite.xy, away, span, max(sunlight, 0.02), way);
  float lit = smoothstep(0.0, 0.02, sunlight);
  sunlight = max(sunlight - lit * dot(ground.slope, sun.xy), 0.0) * (1.0 - ground.shadow);
  color *= 0.76 + 0.32 * stains(vGround, 3.0) + 0.18 * stains(vGround, 90.0);
  float fine = 1.0 - smoothstep(0.00004, 0.00016, span);
  if (fine > 0.0) color *= 1.0 + fine * (0.75 * stains(vGround, 2600.0) - 0.35);
  color *= 1.0 + 0.4 * min(ground.pale, 1.0);
  // A camera, or an eye, gets used to so little light. What is in the shade gets a little more than its share.
  float bright = 2.0 * pow(sunlight, 0.44);
  float faint = 7.0 * pow(max(shade, 0.0), 0.5) * max(0.0, 1.0 + 1.3 * dot(ground.slope, vec2(-0.76, 0.65)));
  return color * (bright * tint + faint * vec3(0.9, 0.98, 1.12) + 0.04);
}
#endif
`;
