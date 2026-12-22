import { noiseGlsl } from '@/render/shaders/common.ts';

/** Looks noise up in noiseVolume.ts, which costs far less than working it out. */
const volumeGlsl = /* glsl */ `
uniform sampler3D uNoise;
/** Clouds, threads, distance from the edge of a bubble, and a number for each bubble. */
vec4 noiseAt(vec3 p) {
  return texture(uNoise, p * 0.25);
}
`;

const cellsGlsl = /* glsl */ `
vec3 spread(vec3 p) {
  return vec3(hash3(p + 7.3), hash3(p + 31.7), hash3(p + 71.9));
}
/** Distance to the nearest and to the second nearest of some points that wander about, and a random number of the nearest. */
vec3 bubbles(vec3 p, float time) {
  vec3 cell = floor(p);
  vec3 inside = p - cell;
  vec2 near = vec2(9.0);
  float own = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 other = vec3(x, y, z);
    vec3 random = spread(cell + other);
    vec3 off = other + 0.5 + 0.42 * sin(time + 6.2832 * random) - inside;
    float far = dot(off, off);
    if (far < near.x) {
      near = vec2(far, near.x);
      own = random.x;
    } else if (far < near.y) near.y = far;
  }
  return vec3(sqrt(near), own);
}
`;

/**
 * The boiling surface of a star: bright bubbles of hot gas that rise, and dark lanes where it sinks.
 *
 * MAP: a photographed surface, with details that are too fine for the map.
 */
export const giantFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime;
uniform vec3 uCool;
uniform vec3 uHot;
uniform float uFlat;
/** Large bubbles along the radius. */
uniform float uBubbles;
/** Small ones inside each of the large ones, along its width. */
uniform float uFiner;
/** Difference between bubbles and lanes, 0 to 1. */
uniform float uContrast;
/** How much dust hangs in front, 0 to 1. */
uniform float uDust;
#ifdef MAP
uniform sampler2D uMap;
uniform bool uHasMap;
uniform float uMapLod;
#endif
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
${noiseGlsl}
${volumeGlsl}
${cellsGlsl}

void main() {
  vec3 p = normalize(vSurface);
  float facing = max(dot(normalize(vNormalWorld), normalize(vToCamera)), 0.0);
  // Bent edges, or the bubbles would look like tiles.
  vec3 bend = vec3(noiseAt(p * uBubbles * 1.3 + 0.02 * uTime).r, noiseAt(p.yzx * uBubbles * 1.3 + 1.3).r, noiseAt(p.zxy * uBubbles * 1.3 + 2.6 - 0.02 * uTime).r);
  bend = 1.5 * (bend - 0.47);
  vec3 at = p * uBubbles + 0.9 * bend;
  vec3 large = bubbles(at, uTime * 0.12);
  vec4 small = noiseAt(0.5 * (p * uBubbles * uFiner + 1.6 * bend.yzx));
  float lane = 1.0 - smoothstep(0.0, 0.3, large.y - large.x);
  float crack = 1.0 - smoothstep(0.0, 0.5, small.b);
  float ripple = noiseAt((p * uBubbles + 0.4 * bend) * uFiner * 2.3 + vec3(uTime * 0.1)).r;
  float relief = 0.5 * (large.z - 0.5) + 0.45 * (small.a - 0.5) - 0.42 * lane - 0.36 * crack
    + 0.9 * (ripple - 0.47) + 0.22 * (1.0 - large.x);
  // Limb darkening: linear law with a coefficient of 0.6, close to the visible-light value.
  float limb = 1.0 - 0.6 * (1.0 - facing);
  float heat = clamp((0.8 + 0.85 * uContrast * relief) * limb, 0.0, 1.25);
  vec3 color = mix(uCool * (0.5 + 0.8 * heat), uHot, smoothstep(0.28, 0.92, heat));
  color = mix(color, vec3(1.0, 0.97, 0.9), 0.55 * smoothstep(0.85, 1.2, heat));
  color *= 0.3 + 0.72 * heat;
#ifdef MAP
  if (uHasMap) {
    vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
    vec3 map = textureLod(uMap, uv, uMapLod).rgb;
    float bright = dot(map, vec3(0.3333));
    // Ultraviolet light, as on the map, is brightest along the edges of the bubbles, and in fine threads.
    float thread = smoothstep(0.3, 0.75, noiseAt(p * 22.0 + 2.0 * bend + vec3(0.0, 0.0, uTime * 0.04)).g);
    float detail = 0.62 + 0.4 * lane + 0.75 * thread + 0.5 * (ripple - 0.47);
    map *= (0.35 + 0.9 * bright) * detail * (0.45 + 0.55 * limb);
    // The poles of the map are smeared, so the drawn surface takes over there.
    color = mix(map, color, smoothstep(0.75, 0.92, abs(p.z)));
  }
#endif
  if (uDust > 0.0) {
    float cloud = noiseAt(vec3(p.xz * 1.9 + bend.xy, uTime * 0.05) + 5.0).r + 0.35 * (noiseAt(p * 7.0 + uTime * 0.06).r - 0.5);
    color *= 1.0 - uDust * smoothstep(0.42, 0.66, cloud) * vec3(0.7, 0.85, 0.95);
  }
  // On a disc of a few characters, the dark edge would look like a ring.
  gl_FragColor = vec4(mix(color, uHot, uFlat), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** What surrounds a star, on the quad of coronaVertex. Distances are in radii of the star. */
export const aroundFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime;
uniform float uDisc;
uniform float uStrength;
uniform vec3 uCool;
uniform vec3 uHot;
/** How bright the clumps of a swollen atmosphere are, and how far out they reach. */
uniform vec2 uClumps;
/** Lumps in a fast wind. */
uniform float uWind;
/** A single arm that the star winds around itself. */
uniform float uArm;
varying vec2 vOffset;
${volumeGlsl}
#define clouds(p) noiseAt(p).r

void main() {
  float r = length(vOffset);
  if (r >= 1.0 || r < 0.96 * uDisc) discard;
  float out_ = r / uDisc;
  vec2 way = vOffset / r;
  float broad = clouds(vec3(way * 2.2, uTime * 0.03));
  float rays = clouds(vec3(way * 11.0, uTime * 0.05 + 0.25 * out_));
  float above = max(r - uDisc, 0.0) / (1.0 - uDisc);
  float glow = exp(-above * (7.4 - 5.0 * (0.45 * broad + 0.55 * rays))) * (1.0 - r);
  glow *= 0.55 + 0.95 * rays;
  vec3 light = mix(uCool, uHot, exp(-above * 9.0)) * glow * 0.85;
  if (uClumps.x > 0.0) {
    float share = (out_ - 1.0) / (uClumps.y - 1.0);
    float lump = clouds(vec3(way * out_ * 2.6, uTime * 0.04 + 3.0));
    float thread = 2.0 * noiseAt(vec3(way * out_ * 4.0 + 2.0 * lump, 9.0 - uTime * 0.05)).g - 0.35;
    float gas = smoothstep(0.34 + 0.24 * share, 0.62 + 0.2 * share, lump) * (0.45 + 0.75 * max(thread, 0.0));
    light += uClumps.x * gas * max(1.0 - share, 0.0) * exp(-1.1 * max(share, 0.0)) * mix(uCool, uHot, 0.35 * lump);
  }
  if (uWind > 0.0) {
    float flow = clouds(vec3(way * 9.0, 1.6 * out_ - uTime * 0.8));
    float knots = clouds(vec3(way * 24.0, 4.0 * out_ - uTime * 2.0));
    light += uWind * uHot * smoothstep(0.42, 0.75, 0.55 * flow + 0.5 * knots) * (1.0 - r) / (out_ * out_);
  }
  if (uArm > 0.0) {
    float turn = atan(way.y, way.x) + 1.5 * (out_ - 1.0) + uTime * 0.12;
    float off = abs(mod(turn, 6.28318530718) - 3.14159265359);
    float arm = exp(-pow(off / 0.55, 2.0)) * (0.35 + 1.3 * clouds(vec3(way * out_ * 5.0, uTime * 0.1)));
    light += uArm * uHot * arm * (1.0 - smoothstep(1.2, 3.0, out_));
  }
  gl_FragColor = vec4(light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
