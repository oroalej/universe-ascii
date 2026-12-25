import { BAR_ANGLE, BAR_LANES, DISC } from '@/core/galaxy/structure.ts';

const f = (value: number): string => value.toFixed(5);

/**
 * Light and dust of the Milky Way at a place, in kpc on galactic axes. The map holds the disc from
 * above, the box one eighth of the bar; both come from `core/galaxy/structure.ts`.
 */
const galaxyGlsl = /* glsl */ `
precision highp sampler3D;
uniform sampler2D uMap;
uniform float uMapReach;
uniform sampler3D uBar;
uniform vec3 uBarReach;
// How far the arms, the bar and the bend of the disc have turned since today: the first two as cosine
// and sine, to undo the turn before looking up the maps.
uniform vec2 uArmsTurned;
uniform vec2 uBarTurned;
uniform float uWarpTurned;
const float EDGE = ${f(DISC.edge + 0.6)};
const float HALF_HEIGHT = 3.2;

// The same as warpAt in structure.ts.
float warp(vec2 p) {
  float r = length(p);
  float node = radians(3.87 * r - 41.79) + uWarpTurned;
  return 0.00019 * pow(min(r, 18.5), 3.08) * sin(atan(p.y, -p.x) - node);
}
// The opposite of turned() in rotation.ts.
vec2 turnBack(vec2 p, vec2 turn) {
  return vec2(p.x * turn.x - p.y * turn.y, p.y * turn.x + p.x * turn.y);
}
vec4 mapAt(vec2 p) {
  return texture(uMap, turnBack(p, uArmsTurned) / (2.0 * uMapReach) + 0.5);
}
// Optical depth per kpc in green light. It averages one magnitude per kpc at the Sun's distance.
float dustAt(float surface, float height) {
  return 0.82 * surface * exp(-height / ${f(DISC.dust.height)});
}
// The two ends of a ray inside a flat cylinder around the disc; x > y if it misses.
vec2 clip(vec3 eye, vec3 ray) {
  float a = dot(ray.xy, ray.xy) + 1e-9;
  float b = dot(eye.xy, ray.xy) / a;
  float c = (dot(eye.xy, eye.xy) - EDGE * EDGE) / a;
  float root = b * b - c;
  if (root < 0.0) return vec2(1.0, 0.0);
  vec2 round = vec2(-b - sqrt(root), -b + sqrt(root));
  float slope = abs(ray.z) < 1e-6 ? 1e-6 : ray.z;
  vec2 flatEnds = (vec2(-HALF_HEIGHT, HALF_HEIGHT) - eye.z) / slope;
  if (flatEnds.x > flatEnds.y) flatEnds = flatEnds.yx;
  return vec2(max(max(round.x, flatEnds.x), 0.0), min(round.y, flatEnds.y));
}
`;

export const discVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/** Places looked at along each line of sight. */
export const DISC_STEPS = 44;

/** Adds up the light along the line of sight, dimmed and reddened by the dust in front of it. */
export const discFragment = /* glsl */ `
precision highp float;
#include <common>
${galaxyGlsl}
uniform vec3 uEye;
uniform float uStrength;
uniform float uSteps;
// How close the camera is: 0 for the whole disc in view, 1 for a small part of it.
uniform float uNear;
// A camera next to the bright bar would let in less light, too.
uniform float uExposure;
uniform float uContrast;
uniform sampler3D uNoise;
varying vec3 vPlace;
const int MOST_STEPS = ${DISC_STEPS};

// Onto the axes of the bar: along it, and across it to the side that leads as it turns.
vec2 alongBar(vec2 p) {
  vec2 c = vec2(${f(Math.cos(BAR_ANGLE))}, ${f(Math.sin(BAR_ANGLE))});
  p = turnBack(p, uBarTurned);
  return vec2(-p.x * c.x + p.y * c.y, p.x * c.y + p.y * c.x);
}
float barAt(vec2 onBar, float up) {
  vec3 q = abs(vec3(onBar, up)) / uBarReach;
  if (max(q.x, max(q.y, q.z)) >= 1.0) return 0.0;
  float root = texture(uBar, q).r;
  return root * root;
}
// The two lanes of dust along which gas falls from the ends of the bar to the ring at the centre.
float laneAt(vec2 onBar, float bend) {
  vec2 q = onBar.x < 0.0 ? -onBar : onBar;
  float share = q.x / ${f(BAR_LANES.long)};
  if (share > 1.15) return 0.0;
  float middle = mix(${f(BAR_LANES.start)}, ${f(BAR_LANES.end)}, share) + ${f(BAR_LANES.bow)} * sin(3.14159 * min(share, 1.0));
  float off = (q.y - middle - bend) / ${f(BAR_LANES.width)};
  return exp(-0.5 * off * off) * smoothstep(1.15, 0.85, share) * smoothstep(-0.03, 0.05, share);
}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  vec2 ends = clip(uEye, ray);
  if (ends.x >= ends.y) discard;
  // Steps are short where the ray crosses the thin disc, and long above and below it.
  float crossing = -uEye.z / (abs(ray.z) < 1e-6 ? 1e-6 : ray.z);
  crossing = clamp(crossing, ends.x, ends.y);
  float scale = 0.22 / max(abs(ray.z), 0.012);
  vec2 u = asinh((ends - crossing) / scale);
  float stepSize = (u.y - u.x) / uSteps;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);

  // Seen from above, the arms are lifted so that they stand out against the old stars. Seen from the
  // side that would drown the band of dust, which is what the eye and the camera see there.
  float lift = mix(2.2, 13.0, smoothstep(0.0, 0.7, abs(ray.z)));
  vec3 light = vec3(0.0);
  vec3 blue = vec3(0.0);
  vec3 depth = vec3(0.0);
  for (int i = 0; i < MOST_STEPS; i++) {
    if (float(i) >= uSteps) break;
    float v = u.x + (float(i) + jitter) * stepSize;
    vec3 p = uEye + ray * (crossing + scale * sinh(v));
    float along = scale * cosh(v) * stepSize;
    vec4 here = mapAt(p.xy);
    float height = abs(p.z - warp(p.xy));
    vec2 onBar = alongBar(p.xy);
    float lane = 0.0;
    if (uNear > 0.0) {
      // Below the size of the cells of the map: threads of dust, and clumps of stars and gas.
      vec3 at = vec3(turnBack(p.xy, uArmsTurned), p.z * 1.6);
      vec4 fine = texture(uNoise, at / 1.7);
      vec4 finer = texture(uNoise, at.yxz / 0.43 + 0.31);
      float threads = fine.g * fine.g * 3.1 * (0.35 + 1.3 * finer.r);
      here.a *= mix(1.0, 0.25 + threads, uNear);
      // Around the bar the dust turns with it.
      if (abs(onBar.y) < 1.2 && height < 0.4) {
        vec4 torn = texture(uNoise, vec3(onBar * vec2(0.45, 1.0), p.z) / 0.9);
        lane = laneAt(onBar, 0.22 * (torn.r - 0.5)) * (0.25 + 2.6 * torn.g) * exp(-height / ${f(BAR_LANES.height)});
      }
      here.gb *= mix(1.0, 0.2 + 2.6 * smoothstep(0.32, 0.72, 0.6 * fine.r + 0.4 * finer.r), uNear);
    }
    float stars = here.r * (exp(-height / ${f(DISC.thin.height)}) +
      ${f(DISC.thick.local)} * exp(-height / ${f(DISC.thick.height)}));
    float young = exp(-height / ${f(DISC.young.height)});
    // One unit is the starlight near the Sun; the bar comes in 10^10 solar masses per cubic kpc.
    vec3 old = vec3(1.0, 0.74, 0.46) * stars * 0.2 + vec3(1.0, 0.7, 0.36) * barAt(onBar, p.z) * 75.0;
    vec3 fresh = (vec3(0.36, 0.62, 1.15) * here.g + vec3(0.72, 0.15, 0.28) * here.b) * young * lift;
    vec3 dust = vec3(0.75, 1.0, 1.35) * (dustAt(here.a, height) + ${f(BAR_LANES.dark)} * lane * uNear) * along;
    vec3 seen = exp(-depth - 0.5 * dust) * along;
    light += (old + fresh) * seen;
    blue += fresh * seen;
    depth += dust;
  }
  // Astronomers stretch their pictures like this, to show faint arms and a bright middle together.
  float bright = max(max(light.r, light.g), light.b) + 1e-6;
  float shown = asinh(bright * 2.4 * uExposure) / asinh(170.0);
  // Everything in the bar is bright. A steeper curve for old stars shows its shape.
  float share = clamp(dot(blue, vec3(1.0)) / (dot(light, vec3(1.0)) + 1e-6), 0.0, 1.0);
  float steep = mix(0.6, 1.45, smoothstep(0.45, 1.05, shown));
  shown = pow(shown, uContrast) * mix(steep, 1.6, smoothstep(0.1, 0.6, share));
  gl_FragColor = vec4(light / bright * shown * uStrength, 1.0);
}
`;

/** Positions in kpc. Nothing here touches the depth buffer, so plain perspective is enough. */
export const galaxyVertex = /* glsl */ `
#include <common>
${galaxyGlsl}
attribute vec3 aColor;
attribute float aSize;
attribute float aLight;
uniform float uLarger;
uniform vec3 uEye;
varying vec3 vColor;
void main() {
  // Dust between the camera and the star.
  vec3 ray = position - uEye;
  float reach = length(ray);
  ray /= reach;
  vec2 ends = clip(uEye, ray);
  ends.y = min(ends.y, reach);
  float depth = 0.0;
  if (ends.x < ends.y) {
    float crossing = clamp(-uEye.z / (abs(ray.z) < 1e-6 ? 1e-6 : ray.z), ends.x, ends.y);
    float scale = 0.22 / max(abs(ray.z), 0.012);
    vec2 u = asinh((ends - crossing) / scale);
    float stepSize = (u.y - u.x) / 12.0;
    for (int i = 0; i < 12; i++) {
      float v = u.x + (float(i) + 0.5) * stepSize;
      vec3 p = uEye + ray * (crossing + scale * sinh(v));
      depth += dustAt(mapAt(p.xy).a, abs(p.z - warp(p.xy))) * scale * cosh(v) * stepSize;
    }
  }
  vColor = aColor * aLight * exp(-depth * vec3(0.75, 1.0, 1.35));
  // Example stars stay as fine as the picture allows; measured things have to stand out.
  gl_PointSize = aSize > 1.5 ? aSize * uLarger : aSize;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const galaxyFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uStrength, 1.0);
}
`;

/** A bright ring with a black middle that keeps its size on the screen, to mark a place. */
export const markVertex = /* glsl */ `
uniform float uSize;
void main() {
  gl_PointSize = uSize;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const markFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
uniform vec3 uColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float ring = smoothstep(0.52, 0.66, r) * (1.0 - smoothstep(0.86, 1.0, r));
  float cover = 1.0 - smoothstep(0.86, 1.0, r);
  gl_FragColor = vec4(uColor * ring, cover) * uStrength;
}
`;

export const sunPathVertex = /* glsl */ `
attribute float aAge;
uniform float uHeight;
uniform float uNow;
varying float vAge;
void main() {
  vAge = aAge + uNow;
  vec4 place = vec4(position.xy, position.z * uHeight, 1.0);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * place;
}
`;

export const sunPathFragment = /* glsl */ `
precision highp float;
uniform float uSpan;
uniform float uStrength;
varying float vAge;
void main() {
  // Only the way the Sun has come. It fades with time.
  if (vAge < 0.0 || vAge > uSpan) discard;
  float fade = 0.22 + 0.78 * pow(1.0 - vAge / uSpan, 1.4);
  gl_FragColor = vec4(vec3(1.0, 0.78, 0.25) * uStrength * fade, 1.0);
}
`;

/** Dots along a line. */
export const dottedFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying float vAge;
void main() {
  if (fract(vAge) > 0.45) discard;
  gl_FragColor = vec4(vec3(0.75, 0.95, 1.0) * uStrength, 1.0);
}
`;
