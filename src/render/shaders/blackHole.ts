import { noiseGlsl } from '@/render/shaders/common.ts';

/** Covers the screen and hands on the direction of each line of sight, on ecliptic axes. */
export const holeVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vec2 view = (position.xy + projectionMatrix[2].xy) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  vRay = transpose(mat3(viewMatrix)) * vec3(view, -1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Follows light back from the camera through the bent space around a black hole that does not spin.
 * Lengths are in gravitational radii: the horizon is at 2, and light on a circle at 3.
 */
export const holeFragment = /* glsl */ `
precision highp float;
#include <common>
${noiseGlsl}
uniform vec3 uEye;
uniform vec3 uAxis;
uniform vec3 uSide;
uniform float uTime;
uniform float uStrength;
varying vec3 vRay;
#ifdef IN_FRONT
// Others stand next to it, so the gas ends early.
const float FAR = 11.0;
const vec2 GAS_ENDS = vec2(4.5, 10.0);
#else
const float FAR = 36.0;
const vec2 GAS_ENDS = vec2(9.0, 30.0);
#endif

// Lumps in the gas that go around as fast as its orbit; two sets take turns, so that they never
// get wound up into fine threads.
float lumps(float angle, float r, float height) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float age = fract(uTime / 170.0 + 0.5 * float(i));
    float turned = angle - age * 170.0 * pow(r, -1.5);
    vec3 at = vec3(r * 0.55 * cos(turned), r * 0.55 * sin(turned), height + 9.0 * float(i));
    sum += (1.0 - abs(2.0 * age - 1.0)) * fractalNoise(at);
  }
  return sum;
}

vec3 starlight(vec3 ray) {
  vec3 cell = floor(ray * 70.0);
  float pick = hash3(cell + 100.0);
  if (pick < 0.985) return vec3(0.0);
  vec3 center = (cell + 0.5) / 70.0;
  float spot = 1.0 - smoothstep(0.0, 0.006, length(ray - normalize(center) * length(ray)));
  return mix(vec3(1.0, 0.75, 0.5), vec3(0.7, 0.85, 1.0), hash3(cell)) * spot * 40.0 * (pick - 0.985);
}

void main() {
  vec3 ray = normalize(vRay);
  vec3 place = uEye;
  float along = -dot(place, ray);
  float miss = length(place + ray * along);
  vec3 light = vec3(0.0);
  bool caught = false;
  if (miss < FAR && along > -FAR) {
    float start = along - sqrt(FAR * FAR - miss * miss);
    if (start > 0.0) place += ray * start;
    vec3 swing = cross(place, ray);
    float h2 = dot(swing, swing);
    vec3 normalA = uSide;
    vec3 normalB = cross(uAxis, uSide);
    for (int i = 0; i < 130; i++) {
      float r = length(place);
      if (r < 2.03) {
        caught = true;
        break;
      }
      if (r > FAR + 1.0 && dot(place, ray) > 0.0) break;
      float stride = 0.1 * r;
      ray -= 3.0 * h2 * place / pow(r, 5.0) * stride;
      place += ray * stride;

      // Thin hot gas in a thick ring, which glows but hides nothing.
      float height = dot(place, uAxis);
      vec3 flatPart = place - uAxis * height;
      float round = length(flatPart);
      float puff = height / (0.34 * round + 0.2);
      if (abs(puff) > 2.3 || round < 2.4 || round > GAS_ENDS.y) continue;
      float angle = atan(dot(flatPart, normalB), dot(flatPart, normalA));
      float gas = exp(-0.5 * puff * puff) * smoothstep(2.4, 5.0, round) * pow(round / 5.0, -3.5)
        * (1.0 - smoothstep(GAS_ENDS.x, GAS_ENDS.y, round));
      gas *= 0.25 + 2.4 * pow(lumps(angle, round, height), 2.0);
      // Gas that comes towards the camera looks brighter, and light loses energy on its way out.
      vec3 heading = cross(uAxis, flatPart) / round;
      float speed = 0.8 * inversesqrt(round);
      float shift = sqrt(max(0.0, 1.0 - 2.0 / r)) * sqrt(1.0 - speed * speed)
        / (1.0 + speed * dot(heading, normalize(ray)));
      vec3 color = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.82, 0.5), clamp(1.5 * shift - 0.55, 0.0, 1.0));
      light += color * gas * shift * shift * shift * stride;
    }
  } else if (along > 0.0) {
    // Far out, light bends by 4 divided by the distance.
    ray = normalize(ray - normalize(place + ray * along) * 4.0 / miss);
  }
  vec3 seen = 1.0 - exp(-1.15 * light);
#ifdef IN_FRONT
  // The sky behind shows through, unless the hole has swallowed its light.
  gl_FragColor = vec4(seen * uStrength, caught ? 1.0 : 0.0);
#else
  if (!caught) seen += starlight(normalize(ray)) * (1.0 - seen);
  gl_FragColor = vec4(seen * uStrength, 1.0);
#endif
}
`;

export const orbitVertex = /* glsl */ `
attribute float aPhase;
attribute float aStar;
attribute float aLight;
uniform float uNow[STARS];
varying float vSince;
varying vec3 vColor;
void main() {
  // Laps since the star was here.
  vSince = fract(uNow[int(aStar + 0.5)] - aPhase);
  vColor = aStar < 0.5 ? vec3(1.0, 0.75, 0.25) : mix(vec3(0.35, 0.6, 1.0), vec3(0.6, 0.5, 1.0), fract(aStar * 0.618));
  vColor *= aLight;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const orbitFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying float vSince;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uStrength * (0.16 + 1.1 * exp(-9.0 * vSince)), 1.0);
}
`;

export const dotVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
uniform float uLarger;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_PointSize = aSize * uLarger;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;
