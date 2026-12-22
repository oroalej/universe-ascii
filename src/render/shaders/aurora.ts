import { noiseGlsl } from '@/render/shaders/common.ts';

/**
 * Heights in km where the glow is sampled, and how thick a layer each stands for. Green above 95 km
 * and red from 200 to 300 km: US National Park Service, "The Colors of the Aurora".
 */
const LAYERS: readonly { height: number; depth: number; glow: [number, number, number] }[] = [
  // Relative brightness of green, red and purple light. Green needs air thinner than at 95 km, red
  // much thinner still, and purple comes from below the green when a storm drives electrons deep.
  { height: 97, depth: 8, glow: [0.25, 0, 1] },
  { height: 105, depth: 8, glow: [0.8, 0, 0.5] },
  { height: 113, depth: 9, glow: [1, 0, 0.15] },
  { height: 123, depth: 11, glow: [0.85, 0, 0] },
  { height: 135, depth: 14, glow: [0.6, 0.02, 0] },
  { height: 151, depth: 18, glow: [0.36, 0.06, 0] },
  { height: 171, depth: 24, glow: [0.17, 0.16, 0] },
  { height: 200, depth: 32, glow: [0.06, 0.36, 0] },
  { height: 235, depth: 37, glow: [0.02, 0.5, 0] },
  { height: 275, depth: 40, glow: [0, 0.42, 0] },
  { height: 312, depth: 36, glow: [0, 0.2, 0] },
];
/** Everything happens inside a shell up to this height, km. */
export const AURORA_TOP_KM = 330;

const float = (value: number): string => value.toFixed(3);
const list = (type: string, values: string[]) =>
  `const ${type} ${type === 'vec3' ? 'GLOW' : 'LAYER'}[${values.length}] = ${type}[${values.length}](${values.join(', ')});`;

/**
 * Axes here are fixed to the Earth, in km, stretched along the pole so that the Earth is a ball.
 * The far side of the shell is drawn, so that it also works with the camera inside.
 */
export const auroraVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTop;
varying vec3 vPoint;
varying float vDepth;
void main() {
  vPoint = position * uTop;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vPoint, 1.0);
  vDepth = gl_Position.w;
  #include <logdepthbuf_vertex>
}
`;

export const auroraFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCamera;
uniform vec3 uSunBody;
uniform float uGround;
uniform sampler2D uMagnetic; // direction on magnetic axes by geographic place
uniform vec2 uMagneticSize;
uniform sampler2D uOval; // edges of the ring by magnetic local time
uniform float uSunLongitude;
uniform float uTime;
uniform float uStrength;
uniform float uStorm;
varying vec3 vPoint;
varying float vDepth;
${noiseGlsl}
${list(
  'vec2',
  LAYERS.map(({ height, depth }) => `vec2(${float(height)}, ${float(depth)})`),
)}
${list(
  'vec3',
  LAYERS.map(({ glow }) => `vec3(${glow.map(float).join(', ')})`),
)}

vec3 magnetic(vec3 up) {
  vec2 at = vec2(atan(up.y, up.x) / 6.28318530718, asin(clamp(up.z, -1.0, 1.0)) / 3.14159265359 + 0.5);
  vec2 uv = vec2(at.x + 0.5 / uMagneticSize.x, (at.y * (uMagneticSize.y - 1.0) + 0.5) / uMagneticSize.y);
  return normalize(textureLod(uMagnetic, uv, 0.0).xyz);
}

/**
 * Brightness above one place, from 0 to about 2: sharp curtains, and the same smeared out. Oxygen
 * takes almost two minutes to give off its red light, and drifts away in the meantime.
 */
vec2 curtains(vec3 up) {
  // No ring gets closer to the equator than this, and most of the sky ends here.
  if (abs(up.z) < 0.42) return vec2(0.0);
  vec3 m = magnetic(up);
  float off = length(m.xy);
  float fromPole = degrees(atan(off, abs(m.z)));
  float clock = fract((atan(m.y, m.x) - uSunLongitude) / 6.28318530718 + 0.5); // 0 at midnight
  vec3 edges = textureLod(uOval, vec2(clock, 0.5), 0.0).rgb;
  if (fromPole < edges.x - 3.0 || fromPole > edges.z + 0.5) return vec2(0.0);

  vec2 round_ = m.xy / max(off, 1e-4);
  float side = m.z > 0.0 ? 0.0 : 40.0;
  // Curtains follow the ring, but they wander, split and curl on the way, and end without warning.
  vec3 place = vec3(round_ * 5.0, fromPole * 0.16 + side);
  float drift = uTime * 0.012;
  float fold = (valueNoise(place + vec3(0.0, 0.0, drift)) - 0.5) * 5.0
    + (valueNoise(place * 3.7 + drift * 2.0) - 0.5) * 2.6
    + (valueNoise(place * 13.0 + drift * 4.0) - 0.5) * 0.9;
  float width = max(edges.y - edges.x, 1.0);
  float across = (fromPole - edges.x) / width;
  float strand = (fromPole + fold) / 2.6;
  float ridge = pow(0.5 - 0.5 * cos(6.28318530718 * strand), 5.0);
  float patches = smoothstep(0.3, 0.75, valueNoise(vec3(round_ * 4.0, floor(strand) * 5.3 + drift + side)))
    * (0.5 + valueNoise(vec3(round_ * 15.0, floor(strand) * 2.9 - drift + side)));
  float rays = 0.5 + 0.6 * valueNoise(vec3(round_ * 130.0, uTime * 0.09 + side))
    + 0.4 * valueNoise(vec3(round_ * 310.0, uTime * 0.13 + side));
  float bright = smoothstep(-0.1, 0.2, across) * (1.0 - smoothstep(0.85, 1.12, across));
  float even = smoothstep(edges.x - 1.5, edges.x + 1.5, fromPole) * (1.0 - smoothstep(edges.y - 1.0, edges.z, fromPole));
  // Most of the energy comes down shortly before midnight.
  float hour = mix(0.4, 1.0, 0.5 + 0.5 * cos(6.28318530718 * (clock + 0.04)));
  float day = smoothstep(-0.1, 0.12, dot(up, uSunBody));
  vec2 glow = vec2(
    bright * ridge * patches * rays * 2.1 + even * 0.16,
    bright * (0.35 + 0.65 * ridge) * (0.3 + 0.7 * patches) * 0.75 + even * 0.12
  );
  return glow * hour * mix(1.0, 0.05, day);
}

void main() {
  vec3 ray = normalize(vPoint - uCamera);
  float middle = -dot(uCamera, ray);
  vec3 closest = uCamera + ray * middle;
  float miss = dot(closest, closest);
  bool blocked = miss < uGround * uGround && middle > 0.0;
  vec3 color = vec3(0.0);
  float first = -1.0;
  for (int i = 0; i < ${LAYERS.length}; i++) {
    float r = uGround + LAYER[i].x;
    float inside = r * r - miss;
    if (inside <= 0.0) continue;
    float half_ = sqrt(inside);
    // Seen along the layer, there is more of it in the way.
    float thickness = LAYER[i].y * min(r / half_, 7.0) / 50.0;
    vec3 amount = GLOW[i] * vec3(1.0, 0.3 + 0.6 * uStorm, 0.7 * uStorm) * thickness;
    for (int side = 0; side < 2; side++) {
      float along = side == 0 ? middle - half_ : middle + half_;
      if (along <= 0.0 || (side == 1 && blocked)) continue;
      vec2 light = curtains(normalize(uCamera + ray * along));
      if (light.x <= 0.0) continue;
      if (first < 0.0 || along < first) first = along;
      color += light.xyx * amount;
    }
  }
  if (first < 0.0) discard;
  vec3 seen = color.r * vec3(0.16, 1.0, 0.42) + color.g * vec3(1.0, 0.13, 0.2) + color.b * vec3(0.55, 0.22, 1.0);
  // Bright curtains keep their colour instead of burning out to white.
  gl_FragColor = vec4(seen * uStrength / (1.0 + 0.45 * max(seen.r, max(seen.g, seen.b))), 1.0);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    // As deep as the nearest glow, so that whatever is behind that stays behind.
    gl_FragDepth = log2(1.0 + vDepth * first / distance(vPoint, uCamera)) * logDepthBufFC * 0.5;
  #endif
}
`;
