import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * The place where a piece of the comet hits Jupiter: towering clouds, and above them the gas of a computed fireball. Places
 * are in km from the site: x back along the ground to where the piece came from, y aside and z up.
 */

/** Lights of the fireball, the first one below the clouds. */
export const SITE_LIGHTS = 5;
/** Side of the square of clouds, km, and how far they reach from the lowest to the highest: tools/collisions/clouds.py. */
const CLOUDS = { side: 1200, high: 46 } as const;

/** A ray through every pixel. The camera is in the middle. */
export const crashSiteVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vRay = mat3(modelMatrix) * position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const crashSiteFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
varying vec3 vRay;
/** Density, heat and gas from the upper clouds in two frames of the simulation, and how far it is from one to the other. */
uniform sampler3D uBefore;
uniform sampler3D uAfter;
uniform float uShare;
/** The box of the cells, which leans over along x. */
uniform vec3 uLow;
uniform vec3 uHigh;
uniform float uLean;
/** Around everything there is now. */
uniform vec3 uFrom;
uniform vec3 uTo;
/** Seconds since the piece came to the clouds, and when the first frame was. */
uniform float uSince;
uniform float uFirst;
/** Towards where the piece came from. */
uniform vec3 uBack;
/** Seconds that all gas has flown in the last frame, and by now. */
uniform vec2 uFlown;
uniform float uPull;
/** How much the densest gas hides in a km, and how hot gas is that looks white. */
uniform float uThick;
uniform float uHot;
uniform float uGlow;
uniform float uRolled;
/** How far the gas is drawn out into fingers. */
uniform float uStreaks;
/** Infrared glow of what is still warm. */
uniform float uWarm;
uniform float uFire;
uniform sampler2D uClouds;
/** How much of the clouds is drawn from close by. */
uniform float uClose;
uniform float uGround;
/** Columns are the axes of the site in the world. */
uniform mat3 uAxes;
uniform vec3 uEye;
uniform vec3 uSun;
/** Where they are, and their colour. The scale is the distance at which half of the light is left. */
uniform vec3 uLights[${SITE_LIGHTS}];
uniform vec3 uGlows[${SITE_LIGHTS}];
uniform float uReach;
/** How far the wave along the clouds has got, km, how strong it is, and how wide the hole is. */
uniform vec3 uWave;
/** The angle of one pixel. */
uniform float uPixel;
uniform int uSteps;
${noiseGlsl}
${quickNoiseGlsl}

/** The colour of something so hot: Tanner Helland's fit to black bodies. */
vec3 hot(float kelvin) {
  float k = clamp(kelvin, 700.0, 30000.0) / 100.0;
  vec3 c = k < 66.0
    ? vec3(1.0, 0.39008 * log(k) - 0.63184, k < 19.5 ? 0.0 : 0.5432 * log(k - 10.0) - 1.19625)
    : vec3(1.2929 * pow(k - 60.0, -0.1332), 1.1299 * pow(k - 60.0, -0.0755), 1.0);
  c = clamp(c, vec3(0.0, 0.2, 0.0), vec3(1.0));
  return c * c;
}

float highOf(vec3 p) {
  float r = length(vec3(p.xy, p.z + uGround));
  return (dot(p, p) + 2.0 * uGround * p.z) / (r + uGround);
}

/** From where a ray comes below a height to where it leaves it again, or passes below the other one. */
vec2 shell(vec3 ray, float high, float low) {
  vec3 from = uEye + vec3(0.0, 0.0, uGround);
  float b = dot(from, ray);
  float eye = highOf(uEye);
  float c = eye * (eye + 2.0 * uGround);
  float outer = b * b - c + high * (high + 2.0 * uGround);
  if (outer <= 0.0) return vec2(1.0, -1.0);
  float root = sqrt(outer);
  float near = max(0.0, eye > high ? -b - root : 0.0);
  float far = -b + root;
  float inner = b * b - c + low * (low + 2.0 * uGround);
  if (inner > 0.0 && b < 0.0) far = min(far, -b - sqrt(inner));
  return vec2(near, far);
}

float cloudTexture(vec2 at, float level) {
  float one = textureLod(uClouds, at / ${CLOUDS.side.toFixed(1)} + 0.5, level).r;
  float away = smoothstep(420.0, 900.0, length(at));
  if (away <= 0.0) return one;
  // Further out another copy takes turns with it, so that nobody sees it repeat.
  float turns = smoothstep(0.4, 0.6, textureLod(uClouds, at.yx / 5300.0 + 0.2, 5.0).r);
  float other = textureLod(uClouds, mat2(0.8, 0.6, -0.6, 0.8) * at / 1710.0, max(0.0, level - 0.5)).r;
  return mix(one, other, away * turns);
}

/** How high the clouds are, km. */
float cloudsAt(vec2 at, float level) {
  float away = length(at) + 1e-3;
  float ring = 0.0;
  if (uWave.y > 0.0) {
    float wide = 4.0 + 0.07 * uWave.x;
    ring = uWave.y * exp(-pow((away - uWave.x) / wide, 2.0));
    // The wave shoves them outwards, and has pressed those behind it down.
    at -= at / away * min(0.45 * away, 7.0 * ring);
  }
  float high = (cloudTexture(at, level) - 0.45) * ${CLOUDS.high.toFixed(1)};
  float behind = uWave.y * smoothstep(uWave.x, 0.0, away);
  high = mix(high, 0.55 * high - 3.0, min(0.8, behind)) + 9.0 * ring;
  float hole = exp(-pow(away / max(uWave.z, 0.1), 2.0));
  return high - 26.0 * hole * step(0.2, uWave.z);
}

/** Light of the fireball on something, with its normal. */
vec3 firelight(vec3 p, vec3 normal, float wraps) {
  vec3 sum = vec3(0.0);
  for (int i = 1; i < ${SITE_LIGHTS}; i++) {
    vec3 to = uLights[i] - p;
    float away = length(to);
    float faces = wraps + (1.0 - wraps) * max(0.0, dot(normal, to) / max(away, 1e-3));
    sum += uGlows[i] * faces / (1.0 + away * away / (uReach * uReach));
  }
  return sum;
}

/** Sunlight high above the ground: it is there before the Sun rises below, and redder close to the edge. */
vec3 sunlight(vec3 p, float edge) {
  vec3 at = p + vec3(0.0, 0.0, uGround);
  float up = dot(at, uSun);
  if (up > 0.0) return vec3(1.0, 0.95, 0.88);
  float over = length(at - up * uSun) - uGround;
  return mix(vec3(1.0, 0.55, 0.3), vec3(1.0, 0.95, 0.88), smoothstep(0.0, 420.0, over)) * smoothstep(-20.0, edge, over);
}

/** The clouds that a ray meets. Moves its end there. */
vec3 clouds(vec3 ray, inout float to, out float cover) {
  cover = 0.0;
  float top = 27.0 + 9.0 * uWave.y;
  vec2 way = shell(ray, top, -30.0);
  if (way.x >= way.y) {
    // Haze over the edge of the planet.
    vec3 q = uEye + ray * max(0.0, -dot(uEye + vec3(0.0, 0.0, uGround), ray));
    float haze = exp(-max(0.0, highOf(q) - top) / 34.0);
    cover = 0.0;
    return vec3(0.075, 0.085, 0.11) * haze;
  }
  float t = way.x;
  float last = t;
  float high = 0.0;
  float ground = 0.0;
  float level = 0.0;
  bool found = false;
  for (int i = 0; i < 64; i++) {
    vec3 p = uEye + ray * t;
    level = max(0.0, log2(max(t * uPixel, 1e-3) / 1.4));
    high = highOf(p);
    ground = cloudsAt(p.xy, level);
    float gap = high - ground;
    if (gap < 0.0) {
      found = true;
      break;
    }
    if (t >= way.y) break;
    last = t;
    t += max(0.55 * gap, max(0.5, 0.0024 * t));
  }
  if (found) {
    // Closer to where it goes in.
    float a = last;
    float b = t;
    for (int i = 0; i < 5; i++) {
      float middle = 0.5 * (a + b);
      vec3 p = uEye + ray * middle;
      if (highOf(p) < cloudsAt(p.xy, level)) b = middle;
      else a = middle;
    }
    t = b;
  }
  to = min(to, t);
  vec3 p = uEye + ray * t;
  float off = max(1.3, 1.2 * t * uPixel);
  high = cloudsAt(p.xy, level);
  vec2 slope = vec2(cloudsAt(p.xy + vec2(off, 0.0), level), cloudsAt(p.xy + vec2(0.0, off), level)) - high;
  vec3 up = normalize(p + vec3(0.0, 0.0, uGround));
  vec3 normal = normalize(vec3(-slope / off, 1.0));
  float fine = quickFractalNoise(vec3(p.xy * 0.55, 0.8 * high)) - 0.47;
  normal = normalize(normal + 0.8 * vec3(fine, quickNoise(vec3(p.xy * 0.8, 9.0)) - 0.5, 0.0) * smoothstep(900.0, 60.0, t));

  // Grey-blue in the depths, tan above, and nearly white on the towers.
  float lifted = smoothstep(-17.0, 3.0, high);
  vec3 stuff = mix(vec3(0.13, 0.17, 0.25), vec3(0.66, 0.55, 0.45), lifted);
  stuff = mix(stuff, vec3(1.0, 0.95, 0.88), smoothstep(2.0, 17.0, high));
  stuff *= 1.0 + 0.5 * fine;
  float open = 0.22 + 0.78 * smoothstep(-20.0, 9.0, high);

  // At night only the sky gives a little light, more from where the Sun is about to rise.
  vec3 aside = normalize(vec3(uSun.xy, 0.24));
  vec3 light = vec3(0.075, 0.09, 0.13) * open + vec3(0.13, 0.135, 0.16) * max(0.0, dot(normal, aside)) * open;
  float day = dot(normalize(mix(up, normal, 0.4)), uSun);
  light += vec3(1.0, 0.93, 0.84) * smoothstep(-0.02, 0.06, dot(up, uSun)) * pow(max(day, 0.0), 0.8);
  light += firelight(p, normal, 0.1) * (0.35 + 0.65 * open);
  vec3 seen = stuff * light;
  // The tunnel below shines through where the clouds are thin.
  vec3 down = uLights[0] - vec3(p.xy, high);
  float thin = exp(-max(high + 21.0, 0.0) / 7.0);
  float rolls = quickFractalNoise(vec3(p.xy * 0.085, 0.35 * uSince)) + 0.5 * fine;
  seen += uGlows[0] * (0.04 + thin * smoothstep(0.3, 0.7, rolls) * 1.6) / (1.0 + dot(down.xy, down.xy) / 620.0);
  // The wave squeezes the air until cloud forms in it.
  float ring = uWave.y * exp(-pow((length(p.xy) - uWave.x) / (3.0 + 0.05 * uWave.x), 2.0));
  seen += (vec3(0.16, 0.17, 0.2) + firelight(p, normal, 0.6)) * min(1.0, ring) * (0.7 + 0.8 * fine);
  float haze = 1.0 - exp(-t / 3400.0);
  seen = mix(seen, vec3(0.05, 0.058, 0.078), haze * smoothstep(0.06, -0.02, dot(up, uSun)));
  cover = 1.0;
  return seen;
}

/** Where a place lies in the box of the cells, and how much hotter it was there. */
vec3 inBox(vec3 p, float high, out float hotter) {
  hotter = 1.0;
  float flat_ = length(p.xy);
  vec3 q = vec3(flat_ > 200.0 ? p.xy / flat_ * uGround * atan(flat_, uGround + p.z) : p.xy, high);
  if (uFlown.y > uFlown.x) {
    float back = uFlown.x / uFlown.y;
    q = vec3(q.xy * back, (q.z + 0.5 * uPull * uFlown.y * uFlown.y) * back - 0.5 * uPull * uFlown.x * uFlown.x);
  } else if (uSince < uFirst) {
    // Before the first frame, the trail behind the piece is as much narrower as it is younger.
    float passed = -max(high, 0.0) / uBack.z / 60.4;
    float age = uSince - passed;
    if (age <= 0.0) return vec3(-1.0);
    float narrow = sqrt(age / (uFirst - passed));
    float axis = q.z * uBack.x / uBack.z;
    q.x = axis + (q.x - axis) / narrow;
    q.y /= narrow;
    hotter = pow(narrow, -0.7);
  }
  q.x -= uLean * q.z;
  return (q - uLow) / (uHigh - uLow);
}

void main() {
  vec3 ray = normalize(vRay * uAxes);
  ray += vec3(equal(ray, vec3(0.0))) * 1e-6;
  float ends = 1e9;
  vec3 light = vec3(0.0);
  float open = 1.0;
  float cover = 0.0;
  vec3 behind = vec3(0.0);
  if (uClose > 0.0) {
    behind = clouds(ray, ends, cover) * uClose;
    cover *= uClose;
  }
  vec2 solid = shell(ray, -8.0, -9.0);
  if (solid.x < solid.y) ends = min(ends, solid.x);

  if (uFire > 0.0) {
    // The sheared box, straightened.
    vec3 eye = vec3(uEye.x - uLean * uEye.z, uEye.yz);
    vec3 way = vec3(ray.x - uLean * ray.z, ray.yz);
    way += vec3(equal(way, vec3(0.0))) * 1e-6;
    vec3 a = (uFrom - eye) / way;
    vec3 b = (uTo - eye) / way;
    vec3 near = min(a, b);
    vec3 far = max(a, b);
    float from = max(max(near.x, near.y), max(near.z, 0.0));
    float to = min(min(far.x, ends), min(far.y, far.z));
    if (to > from) {
      vec3 size = uHigh - uLow;
      float steps = float(uSteps);
      float stride = (to - from) / steps;
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float t = from + stride * dither;
      for (int i = 0; i < uSteps; i++) {
        vec3 p = uEye + ray * t;
        float high = highOf(p);
        float hotter;
        vec3 at = inBox(p, high, hotter);
        t += stride;
        if (any(lessThan(at, vec3(0.0))) || any(greaterThan(at, vec3(1.0)))) continue;
        vec4 cell = mix(texture(uBefore, at), texture(uAfter, at), uShare);
        if (max(cell.r, cell.b) < 0.02) continue;
        // Billows that are finer than the cells. They roll over while the gas flies apart.
        vec3 q = at * size / size.z * 15.0;
        // Later it has drawn out into fingers, away from where it came from.
        vec3 outwards = p + vec3(0.0, 0.0, 0.0127 * uFlown.y * uFlown.y);
        float flown = length(outwards);
        if (uStreaks > 0.0) {
          // Broad and narrow ones, that bend and end at different heights.
          vec3 way = outwards / flown;
          float swings = quickNoise(way * 6.0 + vec3(3.0, 8.0, 1.3 * flown / uTo.z));
          way += 0.11 * vec3(swings - 0.5, 0.5 - swings, swings - 0.5);
          q = mix(q, way * (13.0 + 22.0 * swings * swings) + vec3(0.0, 0.0, 2.6 * flown / uTo.z), uStreaks);
        }
        q.z -= uRolled;
        float bend = quickNoise(0.7 * q + 21.0);
        vec3 rolls = q + 1.4 * bend;
        float broad = 0.5 * quickNoise(rolls) + 0.25 * quickNoise(rolls * 2.03 + 17.1);
        float lumps = broad + 0.125 * quickNoise(rolls * 4.1209 + 51.813) + 0.0625 * quickNoise(rolls * 8.365427 + 122.28039);
        // The edges are torn on all scales, not only as finely as the cells.
        vec3 torn = 0.055 * vec3(bend - 0.5, lumps - 0.47, 0.7 * (quickNoise(0.8 * q.zxy + 9.0) - 0.5));
        cell = mix(texture(uBefore, at + torn), texture(uAfter, at + torn), uShare);
        float crisp = 1.0 - abs(2.0 * quickNoise(2.9 * q + 2.2 * bend + 5.0) - 1.0);
        float rough = (lumps - 0.47) * mix(0.62, 1.5, uStreaks) + (0.45 - crisp) * mix(0.14, 0.3, uStreaks);
        float dense = cell.r > 0.02 ? pow(10.0, 2.4 * (min(1.05, cell.r + rough) - 1.0)) * smoothstep(0.02, 0.16 + 0.4 * uStreaks, cell.r + 0.8 * rough) : 0.0;
        float vapour = cell.b > 0.02 ? pow(10.0, 2.4 * (min(1.0, cell.b + 1.2 * rough) - 1.0)) * smoothstep(0.02, 0.2, cell.b + rough) : 0.0;
        vapour *= smoothstep(-2.0, 14.0, high);
        float hides = uThick * (dense + 0.6 * vapour);
        if (hides * stride < 1e-4) continue;
        float lets = exp(-hides * stride);
        float kelvin = 100.0 * exp(4.94164 * cell.g) * hotter * clamp(1.0 + 1.9 * rough, 0.35, 1.8);
        // Dust and vapour that sunlight and the light of the fire fall on.
        vec3 sun = sunlight(p, 90.0);
        float shade = 1.0;
        if (sun.r > 0.01) {
          // Billows have a bright side, and what lies deep inside gets less light.
          float more;
          float grown = max(1.0, uFlown.y / uFlown.x);
          float step_ = size.z * 0.06 * grown;
          vec3 to_ = p + uSun * step_;
          vec3 ahead = inBox(to_, highOf(to_), more);
          float there = texture(uBefore, ahead + torn).r;
          vec3 next = rolls + uSun * 0.45;
          float beyond = 0.5 * quickNoise(next) + 0.25 * quickNoise(next * 2.03 + 17.1);
          float faces = clamp(0.5 + 1.5 * (cell.r - there) + 1.6 * (broad - beyond), 0.03, 1.25);
          // A thin veil has no dark sides.
          shade = mix(faces, 0.55 + 0.45 * faces, uStreaks) * exp(-1.5 * smoothstep(0.4, 1.0, there));
        }
        vec3 lit = sun * (0.06 + 1.05 * shade) + firelight(p, vec3(0.0, 0.0, 1.0), 1.0) * 0.5 + vec3(0.03, 0.034, 0.045);
        vec3 dust = mix(vec3(0.74, 0.65, 0.56), vec3(1.0, 0.97, 0.93), vapour / (vapour + dense + 1e-6)) * lit;
        float strong = min(uGlow * pow(max(kelvin, 1.0) / uHot, 3.2), 1.7) * mix(0.16, 1.2, smoothstep(0.3, 0.62, lumps)) * (0.7 + 0.5 * crisp);
        vec3 glow = hot(0.75 * kelvin) * strong * dense / (dense + 0.6 * vapour + 1e-6);
        glow += vec3(0.42, 0.075, 0.025) * uWarm * (0.35 + 1.3 * lumps) * exp(-max(high, 0.0) / 900.0);
        light += open * (1.0 - lets) * (dust + glow);
        open *= lets;
        if (open < 0.03) break;
      }
    }
    // The air around it glows with its light, most just above the clouds.
    for (int i = 1; i < ${SITE_LIGHTS}; i++) {
      vec3 to_ = uLights[i] - uEye;
      float along = clamp(dot(to_, ray), 0.0, ends);
      vec3 closest = uEye + ray * along;
      float off = length(uLights[i] - closest) / uReach;
      light += uGlows[i] * 0.07 * exp(-max(0.0, highOf(closest)) / 60.0) / (0.12 + off * off) * open;
    }
    light *= uFire;
    open = mix(1.0, open, uFire);
  }
  light += open * behind;
  float covers = 1.0 - open * (1.0 - cover);
  if (covers < 0.003 && dot(light, vec3(1.0)) < 0.003) discard;
  gl_FragColor = vec4(light, covers);
}
`;
