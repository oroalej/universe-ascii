import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';
import { starSurfaceGlsl } from '@/render/shaders/sun.ts';
import { MOST_LAYERS } from '@/core/stars/inside.ts';

/**
 * A star with an eighth cut out of it, so that its layers show on three walls. Drawn on the front of a ball: a line of
 * sight that enters where the piece is missing goes on to the wall behind it.
 */
export const insideFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
/** Middle of the star, relative to the camera, and its radius. */
uniform vec3 uMiddle;
uniform float uSize;
/** The three ways into the missing piece, at right angles to each other. */
uniform vec3 uCut[3];
uniform int uCount;
/** Outer edge of each layer, from the outside in, its colour, and what goes on in it: see KINDS in StarInside.ts. */
uniform float uEdges[${MOST_LAYERS}];
uniform vec3 uColors[${MOST_LAYERS}];
uniform int uKinds[${MOST_LAYERS}];
varying vec3 vToCamera;
${noiseGlsl}
${quickNoiseGlsl}
${starSurfaceGlsl}

/** Gas that turns over in cells between the inner and the outer edge of its layer. */
float rolls(vec2 at, float inner, float outer) {
  float high = clamp((length(at) - inner) / max(outer - inner, 1e-3), 0.0, 1.0);
  float angle = atan(at.y, at.x);
  // As wide as they are deep.
  float count = max(3.0, floor(2.4 / max(outer - inner, 0.12)) * 2.0);
  float bent = 0.5 * quickNoise(vec3(at * 6.0, uTime * 0.12));
  float turn = sin(angle * count * 2.0 + 2.6 * bent + 0.35 * sin(uTime * 0.2));
  float plume = quickNoise(vec3(angle * count * 1.6, high * 2.4 - uTime * 0.3 * sign(turn), 5.0));
  return clamp(0.5 + 0.42 * turn * sin(3.14159 * clamp(high, 0.06, 0.94)) + 0.75 * (plume - 0.5), 0.0, 1.0);
}

vec3 inside(vec3 p) {
  float r = length(p);
  int found = 0;
  for (int i = 1; i < uCount; i++) if (r < uEdges[i]) found = i;
  float outer = uEdges[found];
  float inner = found + 1 < uCount ? uEdges[found + 1] : 0.0;
  // Every wall is flat: its own two directions.
  vec3 own = vec3(dot(p, uCut[0]), dot(p, uCut[1]), dot(p, uCut[2]));
  vec3 size = abs(own);
  vec2 at = size.x < size.y && size.x < size.z ? own.yz : size.y < size.z ? own.xz : own.xy;
  float deep = 1.0 - r;
  vec3 color = uColors[found];
  int kind = uKinds[found];
  float light;
  if (kind == 0) {
    // Burning: it flickers and shines.
    float fire = quickFractalNoise(vec3(at * 13.0, uTime * 0.7)) + 0.35 * quickNoise(vec3(at * 34.0, uTime * 1.6));
    light = 0.75 + 1.15 * smoothstep(0.25, 0.85, fire);
    color = mix(mix(color, vec3(1.0, 0.62, 0.16), 0.55), vec3(1.0, 0.96, 0.82), 0.1 + 0.6 * smoothstep(0.42, 0.9, fire));
  } else if (kind == 1) {
    float hot = rolls(at, inner, outer);
    light = 0.16 + 0.85 * hot * hot;
    color = mix(color * vec3(0.95, 0.5, 0.42), color, hot);
  } else if (kind == 2) {
    // Light wanders outwards through gas at rest.
    float angle = atan(at.y, at.x);
    float ray = quickNoise(vec3(angle * 30.0, r * 5.0 - uTime * 0.25, 3.0));
    light = 0.3 + 0.42 * smoothstep(0.5, 0.85, ray) + 0.22 * deep;
  } else if (kind == 3) {
    // Packed: grains without any room between them.
    vec2 grid = at * 46.0;
    grid.x += 0.5 * mod(floor(grid.y), 2.0);
    vec2 cell = fract(grid) - 0.5;
    light = 0.36 + 0.62 * smoothstep(0.5, 0.12, length(cell)) * (0.75 + 0.5 * quickNoise(vec3(floor(grid), uTime * 0.8)));
  } else if (kind == 4) {
    // Solid: a lattice.
    vec2 grid = fract(mat2(0.866, 0.5, -0.5, 0.866) * at * 20.0) - 0.5;
    float line = min(abs(grid.x), abs(grid.y));
    light = 0.42 + 0.75 * smoothstep(0.13, 0.03, line);
  } else {
    float angle = atan(at.y, at.x);
    // Inwards, or outwards behind the front of a blast.
    float way = kind == 5 ? 1.0 : -1.0;
    float streak = quickNoise(vec3(angle * 16.0, r * 5.0 + way * uTime * 1.6, 8.0));
    light = 0.25 + 1.0 * smoothstep(0.35, 0.8, streak);
  }
  // A thin dark line between two layers.
  float edge = min(abs(r - outer), found + 1 < uCount ? abs(r - inner) : 1.0);
  if (r > 0.985) edge = 1.0;
  light *= 0.25 + 0.75 * smoothstep(0.003, 0.011, edge);
  // The corner between the walls lies a little in the shade.
  float corner = min(max(size.x, min(size.y, size.z)), max(size.y, size.z));
  return color * light * (0.72 + 0.28 * smoothstep(0.0, 0.05, corner));
}

void main() {
  vec3 ray = normalize(-vToCamera);
  // The shape is not perfectly round, so the place on it is worked out anew.
  vec3 start = -uMiddle / uSize;
  float along = dot(start, ray);
  float under = along * along - dot(start, start) + 1.0;
  if (under <= 0.0) discard;
  vec3 p = start + ray * (-along - sqrt(under));
  vec3 color;
  float far = 1e9;
  bool missing = true;
  for (int i = 0; i < 3; i++) {
    float into = dot(p, uCut[i]);
    if (into <= 0.0) missing = false;
    float speed = dot(ray, uCut[i]);
    if (speed < 0.0) far = min(far, -into / speed);
  }
  if (missing) {
    vec3 wall = p + ray * far;
    // Seen past the corner, there is nothing.
    if (dot(wall, wall) >= 1.0) discard;
    color = inside(wall);
  } else {
    color = starSurface(p, max(dot(p, -ray), 0.0)).rgb * 0.8;
  }
  gl_FragColor = vec4(color, 1.0);
  #include <logdepthbuf_fragment>
}
`;
