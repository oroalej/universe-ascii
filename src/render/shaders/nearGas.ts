import { LOCAL_BUBBLE, NEAR_REACH } from '@/core/galaxy/nearGas.ts';
import { shellGlsl } from '@/render/shaders/galacticHalo.ts';

const f = (value: number): string => value.toFixed(5);
const vec = (values: readonly number[]): string => `vec3(${values.map(f).join(', ')})`;

/** Places looked at along each line of sight. */
export const NEAR_STEPS = 40;

/** Clouds of gas and dust around the Sun, pc on galactic axes, and the hollow that it is in. */
export const nearGasFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uGas;
uniform sampler3D uGrain;
uniform vec3 uEye;
uniform float uStrength;
uniform float uSteps;
varying vec3 vPlace;
const int MOST_STEPS = ${NEAR_STEPS};
const vec3 REACH = ${vec(NEAR_REACH)};

float torn(vec3 p) {
  vec2 wide = texture(uGrain, p / 420.0).rg;
  vec2 thin = texture(uGrain, p / 150.0 + 0.37).rg;
  return exp2(5.0 * (0.6 * wide.g + 0.4 * thin.g - 0.5)) * (0.3 + 1.9 * wide.r + 1.9 * thin.r);
}
${shellGlsl}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  vec3 safe = mix(ray, vec3(1e-6), lessThan(abs(ray), vec3(1e-6)));
  vec3 a = (-REACH - uEye) / safe;
  vec3 b = (REACH - uEye) / safe;
  vec3 low = min(a, b);
  vec3 high = max(a, b);
  float near = max(max(low.x, max(low.y, low.z)), 0.0);
  float far = min(high.x, min(high.y, high.z));
  if (near >= far) discard;
  float along = (far - near) / uSteps;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 light = vec3(0.0);
  float hidden = 0.0;
  for (int i = 0; i < MOST_STEPS; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = uEye + ray * (near + (float(i) + jitter) * along);
    vec2 root = texture(uGas, p / (2.0 * REACH) + 0.5).rg;
    vec2 gas = root * root;
    if (gas.x + gas.y < 0.002) continue;
    vec2 fine = texture(uGrain, p / 130.0 + 0.2).rg;
    vec2 finer = texture(uGrain, p / 52.0 + 0.6).rg;
    gas *= exp2(8.0 * (0.6 * fine.g + 0.4 * finer.g - 0.53)) * (0.12 + 2.2 * fine.r + 1.9 * finer.r);
    vec3 glow = vec3(1.05, 0.58, 0.26) * gas.x * 0.022 + vec3(0.98, 0.3, 0.42) * gas.y * 0.016;
    light += glow * along * exp(-hidden);
    hidden += dot(gas, vec2(1.0)) * along * 0.008;
  }
  vec2 hollow = shell(ray, ${vec(LOCAL_BUBBLE.center)}, ${vec(LOCAL_BUBBLE.axis)}, ${f(LOCAL_BUBBLE.long)}, ${f(LOCAL_BUBBLE.wide)}, ${f(1 - LOCAL_BUBBLE.wall)});
  light += vec3(0.35, 0.5, 1.1) * (1.0 - exp(-0.003 * hollow.x)) * 0.6;
  float bright = max(max(light.r, light.g), light.b) + 1e-6;
  float shown = 1.2 * (1.0 - exp(-bright));
  gl_FragColor = vec4(light / bright * shown * uStrength, clamp(uStrength * (1.0 - exp(-hidden)), 0.0, 1.0));
}
`;
