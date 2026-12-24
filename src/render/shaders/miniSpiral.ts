import { ARM_BOX, GAS_DISC, SHELL } from '@/core/galaxy/miniSpiral.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { shellGlsl } from '@/render/shaders/galacticHalo.ts';

const f = (value: number): string => value.toFixed(5);
const vec = (values: readonly number[]): string => `vec3(${values.map(f).join(', ')})`;

const { axis, inner, outer } = GAS_DISC;
const side = normalize([0, 0, 0], cross([0, 0, 0], axis, [0, 0, 1]));
const front: Vec3 = cross([0, 0, 0], axis, side);

/** Half the box around everything, pc. */
export const SPIRAL_REACH = 7.4;
/** Places looked at along each line of sight. */
export const SPIRAL_STEPS = 44;

/** Gas around the black hole, pc on galactic axes: its disc, the hot arms inside, and an old explosion. */
export const spiralFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uArms;
uniform sampler3D uGrain;
uniform vec3 uEye;
uniform float uStrength;
uniform float uSteps;
// Angle that the disc has turned since today.
uniform float uTurned;
varying vec3 vPlace;
const int MOST_STEPS = ${SPIRAL_STEPS};
const vec3 SIDE = ${vec(side)};
const vec3 FRONT = ${vec(front)};
const vec3 AXIS = ${vec(axis)};
const float REACH = ${f(SPIRAL_REACH)};

float torn(vec3 p) {
  vec2 wide = texture(uGrain, p / 6.1).rg;
  vec2 thin = texture(uGrain, p / 2.3 + 0.37).rg;
  return exp2(5.0 * (0.6 * wide.g + 0.4 * thin.g - 0.5)) * (0.3 + 1.9 * wide.r + 1.9 * thin.r);
}
${shellGlsl}

// Gas of the disc: a sharp edge around an empty middle, then thicker and thinner outwards.
float discAt(vec3 q) {
  float r = length(q.xy);
  float thick = 0.12 + 0.11 * r;
  float up = q.z / thick;
  if (r < ${f(inner * 0.8)} || r > ${f(outer * 1.15)} || abs(up) > 3.0) return 0.0;
  float turn = uTurned;
  vec3 back = vec3(q.x * cos(turn) + q.y * sin(turn), q.y * cos(turn) - q.x * sin(turn), q.z);
  vec2 wide = texture(uGrain, back / 3.1).rg;
  vec2 fine = texture(uGrain, back / 1.05 + 0.41).rg;
  float edge = ${f(inner)} + 0.3 * (wide.g - 0.5);
  float body = smoothstep(edge - 0.12, edge + 0.1, r) * exp(-max(0.0, r - edge) / 1.7);
  body *= 1.0 - smoothstep(${f(outer * 0.8)}, ${f(outer * 1.15)}, r);
  float clump = exp2(8.0 * (0.6 * wide.g + 0.4 * fine.g - 0.54)) * (0.25 + 1.6 * wide.r + 2.4 * fine.r);
  return body * clump * exp(-0.5 * up * up);
}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  // On the axes of the disc.
  vec3 e = vec3(dot(uEye, SIDE), dot(uEye, FRONT), dot(uEye, AXIS));
  vec3 r = vec3(dot(ray, SIDE), dot(ray, FRONT), dot(ray, AXIS));
  float middle = -dot(uEye, ray);
  float off = dot(uEye, uEye) - middle * middle;
  float half1 = REACH * REACH - off;
  if (half1 <= 0.0) discard;
  half1 = sqrt(half1);
  float near = max(0.0, middle - half1);
  float far = middle + half1;
  if (near >= far) discard;
  float crossing = clamp(-e.z / (abs(r.z) < 1e-5 ? 1e-5 : r.z), near, far);
  float scale = 0.7 / max(abs(r.z), 0.2);
  vec2 u = asinh((vec2(near, far) - crossing) / scale);
  float stepSize = (u.y - u.x) / uSteps;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 light = vec3(0.0);
  float hidden = 0.0;
  for (int i = 0; i < MOST_STEPS; i++) {
    if (float(i) >= uSteps) break;
    float v = u.x + (float(i) + jitter) * stepSize;
    float t = crossing + scale * sinh(v);
    float along = scale * cosh(v) * stepSize;
    vec3 p = uEye + ray * t;
    vec3 q = e + r * t;
    float gas = discAt(q);
    float away = length(q);
    // The light of the young stars in the middle warms its inner edge.
    float warm = exp(-max(0.0, away - ${f(inner)}) / 1.1);
    vec3 glow = mix(vec3(0.62, 0.09, 0.1), vec3(1.35, 0.5, 0.12), warm) * gas * 0.8;
    vec3 at = p / ${f(2 * ARM_BOX.reach)} + 0.5;
    if (max(max(abs(at.x - 0.5), abs(at.y - 0.5)), abs(at.z - 0.5)) < 0.5) {
      float root = texture(uArms, at).r;
      float hot = root * root;
      if (hot > 0.004) {
        vec2 fine = texture(uGrain, p / 1.6 + 0.2).rg;
        vec2 finer = texture(uGrain, p / 0.6 + 0.6).rg;
        hot *= exp2(4.5 * (0.6 * fine.g + 0.4 * finer.g - 0.5)) * (0.2 + 1.7 * fine.r + 1.7 * finer.r);
        glow += mix(vec3(1.2, 0.25, 0.62), vec3(1.3, 0.95, 1.1), smoothstep(0.5, 1.6, hot + 0.35 / (0.3 + away))) * hot * 2.3;
      }
    }
    light += glow * along * exp(-hidden);
    hidden += gas * along * 0.9;
  }
  vec2 wreck = shell(ray, ${vec(SHELL.center)}, ${vec(SHELL.axis)}, ${f(SHELL.long)}, ${f(SHELL.wide)}, ${f(1 - SHELL.wall)});
  light += vec3(0.22, 0.42, 1.15) * (1.0 - exp(-0.05 * wreck.x - 0.008 * wreck.y)) * 0.62;
  float bright = max(max(light.r, light.g), light.b) + 1e-6;
  float shown = 1.3 * (1.0 - exp(-1.1 * bright));
  gl_FragColor = vec4(light / bright * shown * uStrength, clamp(uStrength * (1.0 - exp(-hidden)), 0.0, 1.0));
}
`;

/** Clumps of gas that move along their arm. */
export const clumpVertex = /* glsl */ `
attribute vec3 aAlong;
attribute float aLight;
// Places along every arm, one row each, with the share that 1,000 years are of the whole way in their w.
uniform sampler2D uPlaces;
uniform vec2 uSize;
uniform float uMillennia;
uniform float uLarger;
varying vec3 vColor;
void main() {
  float row = (aAlong.y + 0.5) / uSize.y;
  float rate = texture2D(uPlaces, vec2(0.5, row)).w;
  float share = fract(aAlong.x + rate * uMillennia);
  vec3 middle = texture2D(uPlaces, vec2((share * (uSize.x - 1.0) + 0.5) / uSize.x, row)).xyz;
  float ends = smoothstep(0.0, 0.08, share) * smoothstep(1.0, 0.92, share);
  float away = length(middle);
  vec3 place = middle * aAlong.z + position * (0.5 + min(1.5, away));
  vColor = mix(vec3(1.5, 1.25, 1.35), vec3(1.4, 0.75, 0.95), smoothstep(0.15, 0.9, away)) * aLight * ends;
  gl_PointSize = 1.0;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
}
`;
