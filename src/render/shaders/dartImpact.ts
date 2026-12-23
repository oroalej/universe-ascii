import { chanceGlsl, turnedGlsl } from '@/render/shaders/cometCrash.ts';
import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * The first seconds after DART has hit, from a few metres away. Places are in metres from where it hit, on axes with z
 * straight up from the ground there.
 */

/** Fine ground around the place, and the hole that opens in it. `position` is where the ground was, on the axes of the asteroid. */
export const patchVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Metres along both sides from where DART hits. */
attribute vec2 aSpot;
varying vec3 vGround;
varying vec3 vBefore;
varying vec3 vUp;
varying vec3 vToCamera;
/** East, north and up at that place, on the axes of the asteroid. */
uniform mat3 uHere;
/** Radius of the hole, m. */
uniform float uHole;
${noiseGlsl}
/** How much the impact has raised or dug out the ground. */
float raised(vec2 at) {
  if (uHole <= 0.0) return 0.0;
  // The rim is ragged: boulders and loose spots change how far it gets.
  float away = length(at);
  vec2 way = at / max(away, 1e-3);
  float ragged = 0.55 * (valueNoise(vec3(way * 1.7, 5.0)) - 0.5) + 0.4 * (valueNoise(vec3(way * 5.0, 9.0)) - 0.5) + 0.2 * (valueNoise(vec3(at / uHole * 4.0, 1.0)) - 0.5);
  float r = away / uHole * (1.0 + ragged);
  float bowl = r < 1.0 ? -0.46 * pow(1.0 - r * r, 0.75) * (1.0 + 0.4 * (valueNoise(vec3(at / uHole * 3.0, 4.0)) - 0.5)) : 0.0;
  float rim = 0.17 * exp(-pow((r - 1.12) / 0.24, 2.0)) * (0.5 + valueNoise(vec3(way * 7.0, r * 3.0)));
  float blocks = 0.1 * smoothstep(2.3, 1.1, r) * smoothstep(0.7, 1.0, r) * (valueNoise(vec3(at / uHole * 6.0, 8.0)) - 0.4);
  return uHole * (bowl + rim + blocks);
}
void main() {
  float here = raised(aSpot);
  float step_ = max(0.12, 0.035 * length(aSpot));
  vec2 slope = vec2(raised(aSpot + vec2(step_, 0.0)), raised(aSpot + vec2(0.0, step_))) - here;
  vec3 at = position + uHere[2] * here;
  vBefore = position + uHere[2] * min(0.0, here) * step(0.01, uHole);
  vGround = at;
  vUp = normalize(normal - (uHere[0] * slope.x + uHere[1] * slope.y) / step_);
  vec4 world = modelMatrix * vec4(at, 1.0);
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** Pieces of the craft: solar cells, foil and metal, each on its own way. */
export const shardVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Where each piece starts, m from the place, and seconds after the impact at which it does. */
attribute vec4 aFrom;
/** How fast it flies, m/s, and how long it is, m. */
attribute vec4 aFlies;
uniform float uSince;
uniform float uSample;
varying vec3 vView;
varying vec3 vLuck;
varying float vAge;
varying vec2 vCell;
${chanceGlsl}
${turnedGlsl}
void main() {
  int own = gl_InstanceID;
  vec3 luck = chance(vec2(float(own % 512), float(own / 512) + 3.5));
  float age = uSince - aFrom.w;
  vec3 middle = aFrom.xyz + aFlies.xyz * max(age, 0.0);
  float size = age > 0.0 ? aFlies.w : 0.0;
  vec4 world = modelMatrix * vec4(middle, 1.0);
  float scale_ = length(modelMatrix[0].xyz);
  size = size > 0.0 ? max(size, 0.5 * uSample * length(world.xyz) / scale_) : 0.0;
  // Slow motion: at the real speed nobody would see them turn.
  float a = age * 700.0 * (luck.x - 0.5);
  mat3 axes = turned(luck);
  axes = axes * mat3(cos(a), sin(a), 0.0, -sin(a), cos(a), 0.0, 0.0, 0.0, 1.0);
  vec3 at = axes * (position * vec3(1.0, 0.35 + 0.6 * luck.y, 0.06)) * size;
  world.xyz += mat3(modelMatrix) * at;
  vCell = position.xy * size / 0.25;
  vView = (viewMatrix * world).xyz;
  vLuck = luck;
  vAge = age;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const shardFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vView;
varying vec3 vLuck;
varying float vAge;
varying vec2 vCell;
uniform vec3 uSunView;
/** Share of them that are solar cells. */
uniform float uFades;
void main() {
  if (uFades <= 0.0) discard;
  vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 color = vLuck.z < 0.62 ? vec3(0.17, 0.24, 0.62) : vLuck.z < 0.82 ? vec3(0.85, 0.66, 0.36) : vec3(0.72, 0.73, 0.76);
  if (vLuck.z < 0.62) {
    vec2 off = abs(fract(vCell) - 0.5);
    color = mix(color, vec3(0.62, 0.6, 0.56), step(0.42, max(off.x, off.y)));
  }
  float sun = max(dot(normal, uSunView), 0.0);
  float shine = pow(max(dot(reflect(-uSunView, normal), normalize(-vView)), 0.0), 12.0);
  // Its torn edges glow for a moment.
  float hot = exp(-vAge / 0.0016) * (0.4 + vLuck.x);
  vec3 light = color * (0.12 + 1.1 * sun) + 0.9 * shine + vec3(2.4, 1.05, 0.35) * hot;
  gl_FragColor = vec4(light * uFades, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Dust and vapour, added up along each line of sight. */
export const burstVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  // The camera stands in the middle of the scene.
  vRay = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;
export const burstFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vRay;
/** Columns are the axes of the place in the world, and metres from there to the camera. */
uniform mat3 uAxes;
uniform vec3 uEye;
/** Towards where the camera looks, on the axes of the place. */
uniform vec3 uAhead;
uniform vec3 uSun;
/** Seconds since the impact, radius of the hole in m, and how far the front of the debris is, m. */
uniform float uSince;
uniform float uHole;
uniform float uFront;
/** Nothing has got further than this. */
uniform float uReach;
/** The axes of the cone of debris as columns, and half its opening where it is widest and narrowest. */
uniform mat3 uCone;
uniform vec2 uHalf;
/** How much there is of the debris, and how much of the hot vapour. */
uniform float uDust;
uniform float uVapour;
/** Its light on the dust around it, and how hot it is, 0 to 1. */
uniform vec3 uGlow;
uniform float uHot;
/** Half the size of the asteroid there, m. */
uniform float uRound;
uniform int uSteps;
/** Length of a step as a share of how far it is from the hole. */
uniform float uStride;
${noiseGlsl}
${quickNoiseGlsl}

/** Where the solar arrays hit the two boulders, and seconds from then to the impact of the box. */
uniform vec4 uSides[2];
/** Hot vapour: tongues that shoot away from a hit, faster than anything else. */
float vapourOf(vec3 p, float away, float since) {
  float reach = 5200.0 * since / (1.0 + since / 0.004);
  float u = away / max(reach, 0.05);
  if (u > 2.4 || p.z < -0.5) return 0.0;
  vec3 way = p / max(away, 1e-3);
  // Long and short tongues, torn into shreds that stream outwards.
  float tongues = quickNoise(way * 3.1 + 4.0) * 0.55 + quickNoise(way * 8.0 + 21.0) * 0.45;
  float ends = 0.14 + 3.6 * tongues * tongues * tongues + 0.6 * max(0.0, way.z);
  if (u > ends) return 0.0;
  float body = smoothstep(ends, 0.1 * ends, u);
  float torn = quickFractalNoise(vec3(way * 6.0) + vec3(0.0, 0.0, 2.2 * u - 1.4 * log(since + 1e-5)));
  return body * (0.05 + 3.4 * pow(max(0.0, torn - 0.3), 1.4)) / (0.12 + 4.0 * u * u);
}
float vapour(vec3 p, float away) {
  float all_ = uSince > 0.0 ? vapourOf(p, away, uSince) : 0.0;
  for (int i = 0; i < 2; i++) {
    float since = uSince + uSides[i].w;
    vec3 off = p - uSides[i].xyz;
    // Thin sheets of cells and foil give much less of it.
    if (since > 0.0 && since < 0.006) all_ += 0.3 * exp(-since / 0.0012) * vapourOf(off, length(off), 1.2 * since);
  }
  return all_;
}

/**
 * The sheet of debris that rises from the edge of the hole: a cone of streams, whose pattern only grows. Outside of it,
 * nothing comes nearer than \`clear\`.
 */
float sheet(vec3 p, bool fine_, out float clump, out float clear) {
  clump = 0.5;
  clear = 0.0;
  vec3 q = p * uCone;
  float flat_ = length(q.xy);
  vec2 way = q.xy / max(flat_, 1e-3);
  float ring = 0.92 * uHole;
  vec2 from = vec2(flat_ - ring, q.z);
  float away = length(from);
  float reach = uFront;
  if (away > 1.15 * reach) {
    clear = 0.8 * (away - 1.15 * reach);
    return 0.0;
  }
  float angle = atan(from.x, from.y);
  float half_ = mix(uHalf.y, uHalf.x, way.x * way.x);
  // Debris that left with the same speed is equally far away now.
  float speed = log(max(away, 1e-3) / max(uSince, 1e-5));
  float coarse = quickNoise(vec3(way * 2.4, 0.5 * speed + 3.0));
  float bent = 0.24 * (coarse - 0.5);
  float wide = 0.15 + 0.1 * coarse + 0.5 * exp(-away / (0.35 * uHole));
  float off = (angle - half_ - bent) / wide;
  if (abs(off) > 2.3) {
    clear = 0.7 * (abs(off) - 2.3) * wide * away;
    return 0.0;
  }
  float body = exp(-off * off);
  float streams = 0.6;
  if (fine_) {
    float bend = 0.5 * (coarse - 0.5);
    vec2 swung = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * way;
    float broad = quickNoise(vec3(swung * 4.6, 0.3 * speed + 9.0));
    float narrow = quickNoise(vec3(swung * 12.0, 0.5 * speed + 1.0));
    float thin = quickNoise(vec3(swung * 31.0, 0.9 * speed + 5.0));
    // Clumps, torn on all scales.
    vec3 rolls = p / (0.24 * uHole + 0.085 * away) + vec3(0.0, 0.0, -0.6 * speed);
    rolls += 0.8 * coarse;
    clump = 0.54 * quickNoise(rolls) + 0.27 * quickNoise(rolls * 2.03 + 17.1) + 0.135 * quickNoise(rolls * 4.1209 + 51.813);
    float dense = 0.9 * broad * broad + 0.8 * narrow * narrow + 0.45 * thin * thin + 2.0 * (clump - 0.47);
    streams = 0.02 + 3.0 * smoothstep(0.5, 1.15, dense) + 0.16 * smoothstep(0.25, 0.6, dense);
  }
  float front = smoothstep(1.1, 0.72, away / reach + 0.35 * (coarse - 0.5));
  float thick = pow(1.0 + away / (0.8 * uHole), -1.1) / (wide * away + 0.25 * uHole);
  return body * streams * thick * front;
}

/** Dust that the shaking ground throws up around the hole. */
float skirt(vec3 p, float high, float flat_) {
  float r = flat_ / uHole;
  if (r > 5.0 || high > 1.1 * uHole || p.z < -uRound) return 0.0;
  float puffs = quickFractalNoise(p / (0.42 * uHole) - vec3(0.0, 0.0, 0.25 * log(uSince + 1e-5)));
  float top = 0.12 + 0.5 * exp(-pow((r - 1.25) / 0.7, 2.0)) * (0.3 + 1.4 * puffs);
  // None on the other side of the asteroid.
  float here = smoothstep(-uRound, -0.3 * uRound, p.z);
  return here * smoothstep(5.0, 1.2, r) * smoothstep(top, 0.15 * top, high / uHole) * smoothstep(0.32, 0.62, puffs) * 0.9 / uHole;
}

void main() {
  vec3 ray = normalize(vRay * uAxes);
  ray += vec3(equal(ray, vec3(0.0))) * 1e-6;
  // The ground bends away below: a ball under the place.
  vec3 middle = vec3(0.0, 0.0, -uRound);
  vec3 off = uEye - middle;
  float b = dot(off, ray);
  float c = dot(off, off) - (uRound - 0.3 * uHole) * (uRound - 0.3 * uHole);
  float hits = b * b - c;
  float ground = hits > 0.0 && b < 0.0 ? -b - sqrt(hits) : 1e9;
  float along = -dot(uEye, ray);
  float near2 = dot(uEye, uEye) - along * along;
  float half_ = uReach * uReach - near2;
  if (half_ <= 0.0) discard;
  float from = max(0.0, along - sqrt(half_));
  float to = min(ground, along + sqrt(half_));
  if (to <= from) discard;
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float t = from;
  float open = 1.0;
  vec3 light = vec3(0.0);
  float glowing = 0.0;
  float depth = 0.0;
  float weight = 0.0;
  bool first = true;
  float share = 60.0 / float(uSteps);
  for (int i = 0; i < 2 * uSteps; i++) {
    vec3 p = uEye + ray * t;
    float away = length(p);
    // Small steps close to the hole, and large ones far from it.
    float stride = share * max(0.09 * uHole, uStride * away);
    if (first) {
      t += stride * dither;
      first = false;
      continue;
    }
    t += stride;
    if (t > to || open < 0.03) break;
    float high = length(p - middle) - uRound;
    float clump;
    float clear = 0.0;
    float dust = uDust > 0.0 ? sheet(p, true, clump, clear) : 0.0;
    float low = uDust > 0.0 ? skirt(p, high, length(p.xy)) : 0.0;
    float thick = (dust * 4.2 + low * 1.6) * uDust;
    float hot = uVapour > 0.0 ? vapour(p, away) * uVapour : 0.0;
    // Large steps through empty space.
    if (dust + low + hot <= 0.0) t += max(0.0, min(clear, high > 1.1 * uHole ? 1e9 : 0.0) - stride);
    if (thick * stride > 1e-4) {
      // The side away from the Sun lies in the shadow of the rest.
      float more;
      float beyond;
      float ahead = sheet(p + uSun * (0.3 * uHole + 0.12 * away), false, more, beyond);
      float shade = exp(-7.0 * ahead * (0.5 * uHole + 0.14 * away)) * (0.26 + 1.0 * smoothstep(0.3, 0.64, clump));
      vec3 dim = vec3(0.6, 0.54, 0.48) * (vec3(1.0, 0.96, 0.9) * 1.25 * shade + 0.07);
      dim += uGlow * 0.5 / (1.0 + away * away * 0.03);
      float lets = exp(-thick * stride);
      light += open * (1.0 - lets) * dim;
      depth += open * (1.0 - lets) * t;
      weight += open * (1.0 - lets);
      open *= lets;
    }
    glowing += open * hot * stride / (0.4 + 0.2 * away);
  }
  // White where it is brightest, and orange at the edges.
  light += 1.3 * (1.0 - exp(-glowing * vec3(2.6, 0.35 + 1.5 * uHot, 0.06 + 0.95 * uHot * uHot) * uHot));
  float covers = 1.0 - open;
  if (covers < 0.004 && dot(light, vec3(1.0)) < 0.004) discard;
  gl_FragColor = vec4(light, covers);
  // Boulders in front of the dust hide it, and those behind it are hidden.
  float seenAt = weight > 0.02 ? depth / weight : min(along, to);
  float w = max(1e-9, seenAt * dot(ray, uAhead) * 1e-3);
  #if defined(USE_LOGARITHMIC_DEPTH_BUFFER) || defined(USE_LOGDEPTHBUF)
    gl_FragDepth = log2(1.0 + w) * logDepthBufFC * 0.5;
  #endif
}
`;

/** Glare in the camera when something is far too bright for it. */
export const glareFragment = /* glsl */ `
precision highp float;
varying vec2 vPlace;
uniform float uStrength;
uniform float uSeconds;
${noiseGlsl}
void main() {
  float away = length(vPlace);
  if (away > 1.0) discard;
  vec2 way = vPlace / max(away, 1e-4);
  float rays = 0.06 + 1.5 * pow(valueNoise(vec3(way * 3.7, 0.5 * uSeconds)), 3.0) + 1.1 * pow(valueNoise(vec3(way * 12.0, 0.8 * uSeconds + 5.0)), 4.0);
  float light = 1.6 * exp(-away / (0.09 * rays + 0.02)) + 0.6 * exp(-away / (0.42 * rays + 0.015));
  vec3 color = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.97, 0.92), clamp(light, 0.0, 1.0));
  gl_FragColor = vec4(color * light * (1.0 - away) * (1.0 - away) * uStrength, 1.0);
}
`;
