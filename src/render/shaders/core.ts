import { FULL_GAS, GAS_VOLUME } from '@/core/galaxy/coreGas.ts';
import { RING, STAR_LAYERS, WIND_LOBES } from '@/core/galaxy/core.ts';
import { TAU } from '@/core/constants.ts';

const f = (value: number): string => value.toFixed(5);

export const coreVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/** Places looked at along each line of sight. */
export const CORE_STEPS = 48;

const starLayer = ({ density, size, flat }: (typeof STAR_LAYERS)[number]): string => /* glsl */ `
  {
    vec3 squash = vec3(1.0, 1.0, ${f(1 / flat)}) / ${f(size)};
    vec3 e = uEye * squash;
    vec3 r = ray * squash;
    float speed2 = dot(r, r);
    float closest = -dot(e, r) / speed2;
    float off = max(0.0, dot(e, e) - closest * closest * speed2);
    if (closest > 0.0) sum += ${f(density * Math.sqrt(TAU))} * exp(-0.5 * off) * inversesqrt(speed2);
  }`;

/**
 * Gas around the centre of the Milky Way, the crowd of stars that it hides, and the two lobes of hot
 * gas above and below. Lengths are in parsecs from the black hole on galactic axes, and masses in
 * 10,000 Suns.
 */
export const coreFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#include <common>
uniform sampler3D uGas;
uniform sampler3D uGrain;
uniform vec3 uEye;
uniform vec3 uReach;
// Turns that the ring has made since today.
uniform float uLaps;
uniform float uStrength;
uniform float uSteps;
varying vec3 vPlace;
const int MOST_STEPS = ${CORE_STEPS};

// A place in the coordinates of the ring: along it, across it and in height, from 0 to 1.
vec3 onRing(vec3 p) {
  float u = (p.y * ${f(Math.cos(RING.tilt))} + p.x * ${f(Math.sin(RING.tilt))}) / ${f(RING.long)};
  float v = (p.x * ${f(Math.cos(RING.tilt))} - p.y * ${f(Math.sin(RING.tilt))}) / ${f(RING.short)};
  float along = atan(v, u);
  float over = p.z - ${f(RING.height)} * sin(2.0 * along + ${f(RING.phase)});
  return vec3(
    along / ${f(TAU)} - uLaps,
    (length(vec2(u, v)) - ${f(GAS_VOLUME.in)}) / ${f(GAS_VOLUME.out - GAS_VOLUME.in)},
    over / ${f(2 * GAS_VOLUME.over)} + 0.5
  );
}

// Walls of the lobes that rise from the centre: 1 in the middle of the wall.
float lobes(vec3 p) {
  p.y -= ${f(WIND_LOBES.middle)};
  float up = p.z > 0.0 ? 1.0 : 0.0;
  float share = abs(p.z) / mix(${f(WIND_LOBES.south)}, ${f(WIND_LOBES.north)}, up);
  if (share >= 1.0) return 0.0;
  float wide = ${f(WIND_LOBES.radius)} * sqrt(sin(${f(TAU / 2)} * pow(share, 0.75))) + 3.0;
  float off = (length(p.xy) - wide) / (0.12 * wide + 2.0);
  return exp(-0.5 * off * off) * (1.0 - smoothstep(0.75, 1.0, share)) * smoothstep(0.04, 0.2, share);
}

// Stars on the whole line of sight, in 10,000 Suns per square parsec.
float starsOn(vec3 ray) {
  float sum = 0.0;
  ${STAR_LAYERS.map(starLayer).join('')}
  return sum;
}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  vec3 safe = mix(ray, vec3(1e-6), lessThan(abs(ray), vec3(1e-6)));
  vec3 a = (-uReach - uEye) / safe;
  vec3 b = (uReach - uEye) / safe;
  vec3 low = min(a, b);
  vec3 high = max(a, b);
  float near = max(max(low.x, max(low.y, low.z)), 0.0);
  float far = min(high.x, min(high.y, high.z));
  if (near >= far) discard;

  float middle = max(0.0, -dot(uEye, ray));
  // Steps are short where the ray crosses the plane, where most of the gas is.
  float crossing = clamp(-uEye.z / safe.z, near, far);
  float scale = 34.0 / max(abs(ray.z), 0.12);
  vec2 u = asinh((vec2(near, far) - crossing) / scale);
  float stepSize = (u.y - u.x) / uSteps;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);

  vec3 light = vec3(0.0);
  float hidden = 0.0;
  float inFront = 0.0;
  for (int i = 0; i < MOST_STEPS; i++) {
    if (float(i) >= uSteps) break;
    float v = u.x + (float(i) + jitter) * stepSize;
    float t = crossing + scale * sinh(v);
    float along = scale * cosh(v) * stepSize;
    vec3 p = uEye + ray * t;
    vec3 at = onRing(p);
    float gas = 0.0;
    if (at.y > 0.0 && at.y < 1.0 && at.z > 0.0 && at.z < 1.0) {
      float root = texture(uGas, at).r;
      gas = root * root * ${f(1.5 * FULL_GAS)};
    }
    if (gas > 0.0002) {
      // Threads and clumps below the size of the cells go around with the gas.
      float turn = uLaps * ${f(TAU)};
      vec2 back = vec2(p.x * cos(turn) - p.y * sin(turn), p.y * cos(turn) + p.x * sin(turn));
      vec3 place = vec3(back, p.z);
      vec2 wide = texture(uGrain, place / 60.0).rg;
      vec2 middling = texture(uGrain, place / 23.0 + 0.37).rg;
      vec2 fine = texture(uGrain, place / 9.0 + 0.71).rg;
      float clump = exp2(9.0 * (0.4 * wide.g + 0.35 * middling.g + 0.25 * fine.g - 0.57));
      gas *= clump * (0.25 + 1.5 * wide.r + 2.4 * middling.r + 1.8 * fine.r);
    }
    float column = gas * along;
    float dense = smoothstep(0.008, 0.16, gas);
    vec3 glow = mix(vec3(0.8, 0.1, 0.3), vec3(1.3, 0.62, 0.42), dense) * column * 1.15;
    float wall = lobes(p);
    if (wall > 0.01) {
      vec2 torn = texture(uGrain, vec3(p.xy, p.z * 0.6) / 120.0).rg;
      vec2 thin = texture(uGrain, vec3(p.xy, p.z * 0.45) / 47.0 + 0.6).rg;
      glow += vec3(0.34, 0.32, 1.0) * wall * (0.05 + 2.4 * torn.r + 2.4 * thin.r) * torn.g * along * 0.0054;
    }
    light += glow * exp(-0.35 * hidden);
    hidden += column * 2.6;
    if (t < middle) inFront = hidden;
  }
  float stars = starsOn(ray);
  // Half of the crowd is behind the gas around it.
  float seen = stars * (0.12 + 0.88 * exp(-inFront)) * mix(1.0, exp(-hidden), 0.4);
  float gold = asinh(seen * 0.4) / asinh(40.0);
  light += mix(vec3(1.0, 0.62, 0.26), vec3(1.05, 0.86, 0.6), smoothstep(0.5, 1.1, gold)) * gold * 0.95;
  float bright = max(max(light.r, light.g), light.b) + 1e-6;
  float shown = 1.25 * (1.0 - exp(-1.1 * bright));
  gl_FragColor = vec4(light / bright * shown * uStrength, clamp(uStrength * (1.0 - exp(-hidden)), 0.0, 1.0));
}
`;

/** Straight threads that shine evenly, and fade at both ends. */
export const threadVertex = /* glsl */ `
attribute float aLight;
varying float vLight;
void main() {
  vLight = aLight;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const threadFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying float vLight;
void main() {
  gl_FragColor = vec4(vec3(0.42, 0.95, 1.15) * vLight * uStrength, 1.0);
}
`;

/**
 * Stars around the centre. Old ones go around at the same speed everywhere, each on its own circle; the
 * stars of a young cluster move with it.
 */
export const coreStarVertex = (homes: number): string => /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
// The cluster that a star belongs to, or -1.
attribute float aHome;
uniform vec3 uHomes[${homes}];
// Parsecs that a star has moved since today.
uniform float uMoved;
uniform float uLarger;
varying vec3 vColor;
void main() {
  vec3 place = position;
  if (aHome < 0.0) {
    float turn = uMoved / max(length(position.xy), 0.5);
    float c = cos(turn);
    float s = sin(turn);
    place.xy = vec2(position.x * c + position.y * s, position.y * c - position.x * s);
  } else {
    place += uHomes[int(aHome + 0.5)];
  }
  vColor = aColor;
  gl_PointSize = aSize * uLarger;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
}
`;
