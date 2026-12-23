import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * Air in front of a piece of the comet that falls at 60 km/s, and the wake behind it. Places are in km from the piece: z
 * points back along its way.
 */
export const wakeVertex = /* glsl */ `
uniform vec3 uFrom;
uniform vec3 uTo;
varying vec3 vPlace;
void main() {
  vPlace = mix(uFrom, uTo, position + 0.5);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const wakeFragment = /* glsl */ `
precision highp float;
varying vec3 vPlace;
uniform vec3 uFrom;
uniform vec3 uTo;
uniform vec3 uEye;
/** Half the width of the piece, and how dense the air is around it, 0 to 1. */
uniform float uWide;
uniform float uAir;
/** How far the wake has streamed by, km. */
uniform float uStreams;
uniform float uStrength;
uniform int uSteps;
${noiseGlsl}
${quickNoiseGlsl}
void main() {
  vec3 ray = normalize(vPlace - uEye);
  ray += vec3(equal(ray, vec3(0.0))) * 1e-6;
  vec3 a = (uFrom - uEye) / ray;
  vec3 b = (uTo - uEye) / ray;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  float from = max(max(near.x, near.y), max(near.z, 0.0));
  float to = min(far.x, min(far.y, far.z));
  if (to <= from) discard;
  float stride = (to - from) / float(uSteps);
  float t = from + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 light = vec3(0.0);
  float open = 1.0;
  // The shock lies closer to the piece where the air is denser.
  float ahead = uWide * mix(0.55, 0.28, uAir);
  for (int i = 0; i < uSteps; i++) {
    vec3 p = uEye + ray * t;
    t += stride;
    float back = p.z + uWide + ahead;
    if (back <= 0.0) continue;
    float away = length(p.xy);
    vec2 way = p.xy / max(away, 1e-3);
    // A bow that opens backwards: narrow at first, and wide far behind.
    float bow = sqrt(2.1 * uWide * back);
    float inside = away / bow;
    if (inside > 1.25) continue;
    // Threads of gas that stream back, torn into tongues.
    vec3 q = vec3(way * (0.8 + 1.6 * inside) * 2.2, 0.42 * (p.z - uStreams) / uWide);
    float bend = quickNoise(0.6 * q + 3.0);
    float torn = quickFractalNoise(q * vec3(1.0, 1.0, 0.8) + 1.2 * bend);
    float threads = quickNoise(vec3(way * 6.5, 0.5 * q.z + 7.0) + bend);
    float skin = exp(-pow((inside - 0.93 - 0.12 * (torn - 0.5)) / 0.085, 2.0));
    float cap = exp(-back / (1.7 * uWide));
    float core = smoothstep(1.02, 0.15, inside + 1.1 * (0.5 - torn)) * smoothstep(0.0, 1.6 * uWide, p.z + 0.4 * uWide);
    float fades = exp(-back / (mix(5.0, 13.0, uAir) * uWide)) * smoothstep(29.0, 20.0, back / uWide);
    float white = clamp(cap * 1.3 + core * exp(-back / (5.0 * uWide)) * (0.4 + torn), 0.0, 1.0);
    float glow = skin * (0.16 * fades + 1.7 * cap) + core * fades * (0.25 + 2.4 * smoothstep(0.38, 0.75, torn) * (0.5 + threads));
    glow *= uAir;
    if (glow < 0.002) continue;
    vec3 color = mix(vec3(1.0, 0.27, 0.05), vec3(1.0, 0.66, 0.28), clamp(1.6 * torn - 0.2 + 0.4 * white, 0.0, 1.0));
    color = mix(color, vec3(0.92, 0.95, 1.0), white * white);
    float hides = glow * stride / uWide;
    float lets = exp(-0.75 * hides);
    light += open * (1.0 - lets) * color * (1.0 + 2.2 * white);
    open *= lets;
    if (open < 0.03) break;
  }
  gl_FragColor = vec4(light * uStrength, (1.0 - open) * uStrength);
}
`;
