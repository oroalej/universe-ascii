import type { GasBubble } from '@/core/galaxy/halo.ts';

const f = (value: number): string => value.toFixed(5);
const vec = (values: readonly number[]): string => `vec3(${values.map(f).join(', ')})`;

export const bubbleVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const shell = ({ center, axis, long, wide, wall }: GasBubble, light: string): string =>
  `${light} += shell(ray, ${vec(center)}, ${vec(axis)}, ${f(long)}, ${f(wide)}, ${f(1 - wall)});`;

/** The wall of a bubble as we look through it. It needs `uEye`, `uGrain` and `torn(vec3)`. */
export const shellGlsl = /* glsl */ `
// Light of a wall between an ellipsoid and a smaller copy of it. x: the wall, y: the whole inside.
vec2 shell(vec3 ray, vec3 center, vec3 axis, float longSide, float wideSide, float inner) {
  vec3 e = uEye - center;
  float ea = dot(e, axis);
  float ra = dot(ray, axis);
  vec3 eo = (e - axis * ea) / wideSide + axis * (ea / longSide);
  vec3 ro = (ray - axis * ra) / wideSide + axis * (ra / longSide);
  float a = dot(ro, ro);
  float b = dot(eo, ro);
  // No bubble is perfectly round: it bulges where the gas around it gives way.
  vec3 closest = normalize(eo - ro * (b / a) + 1e-4);
  float bulge = texture(uGrain, closest * 0.16 + center * 0.013).g + 0.5 * texture(uGrain, closest * 0.4).g;
  float grown = 0.93 + 0.13 * bulge;
  eo /= grown;
  ro /= grown;
  a = dot(ro, ro);
  b = dot(eo, ro);
  float c = dot(eo, eo);
  float outer = b * b - a * (c - 1.0);
  if (outer <= 0.0) return vec2(0.0);
  float half1 = sqrt(outer) / a;
  float middle = -b / a;
  float half2 = sqrt(max(0.0, b * b - a * (c - inner * inner))) / a;
  float near = max(0.0, middle - half1);
  float far = max(0.0, middle + half1);
  float first = max(0.0, middle - half2) - near;
  float last = far - max(0.0, middle + half2);
  vec3 p = uEye + ray * (near + 0.4 * first);
  vec3 q = uEye + ray * (far - 0.4 * last);
  return vec2(
    max(0.0, first) * torn(p) + max(0.0, last) * torn(q),
    (far - near) * 0.5 * (torn(p) + torn(q))
  );
}
`;

/** Bubbles of hot gas above and below the Galaxy, kpc on galactic axes: walls that we look through. */
export const bubbleFragment = (
  gammaRays: readonly GasBubble[],
  xRays: readonly GasBubble[],
): string => /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uGrain;
uniform vec3 uEye;
uniform float uStrength;
// How far the threads in the gas have risen, kpc.
uniform float uRisen;
varying vec3 vPlace;

// Clouds and threads in a wall, around 1 on average.
float torn(vec3 p) {
  float side = p.z < 0.0 ? -1.0 : 1.0;
  // Stretched upwards, and carried away from the disc.
  vec3 q = vec3(p.xy, (p.z - side * uRisen) * 0.55);
  vec2 wide = texture(uGrain, q / 15.0).rg;
  vec2 thin = texture(uGrain, q / 5.5 + 0.37).rg;
  return exp2(5.0 * (0.62 * wide.g + 0.38 * thin.g - 0.5)) * (0.35 + 2.1 * wide.r + 1.5 * thin.r);
}

${shellGlsl}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  vec2 rose = vec2(0.0);
  vec2 cyan = vec2(0.0);
  ${gammaRays.map((bubble) => shell(bubble, 'rose')).join('\n  ')}
  ${xRays.map((bubble) => shell(bubble, 'cyan')).join('\n  ')}
  // Gamma rays come from all of the inside with a sharp edge, X-rays mostly from the wall.
  float inside = 0.05 * rose.x + 0.045 * rose.y;
  float around = 0.075 * cyan.x + 0.004 * cyan.y;
  vec3 light = vec3(1.15, 0.22, 0.72) * (1.0 - exp(-inside)) + vec3(0.1, 0.62, 0.85) * (1.0 - exp(-around));
  gl_FragColor = vec4(light * uStrength, 1.0);
}
`;

/** Stars that move along the stream they belong to. */
export const streamVertex = /* glsl */ `
attribute vec2 aAlong;
attribute float aLight;
// Places along every stream, one row each, and the speed of its stars in their w.
uniform sampler2D uPlaces;
uniform vec2 uSize;
uniform sampler2D uColors;
uniform float uMyr;
uniform float uLarger;
varying vec3 vColor;
void main() {
  float row = (aAlong.y + 0.5) / uSize.y;
  float speed = texture2D(uPlaces, vec2(0.5, row)).w;
  float share = fract(aAlong.x + speed * uMyr);
  vec3 middle = texture2D(uPlaces, vec2((share * (uSize.x - 1.0) + 0.5) / uSize.x, row)).xyz;
  // Streams have no sharp ends.
  float ends = smoothstep(0.0, 0.08, share) * smoothstep(1.0, 0.92, share);
  vec4 look = texture2D(uColors, vec2(0.5, row));
  vColor = look.rgb * aLight * ends;
  gl_PointSize = look.a * uLarger;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(middle + position, 1.0);
}
`;
