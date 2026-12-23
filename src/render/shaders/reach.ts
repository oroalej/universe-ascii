import { noiseGlsl } from '@/render/shaders/common.ts';

/** The front of the light: a thin shell around the Earth. One unit of `position` is its radius. */
export const frontVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const frontFragment = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uStrength;
uniform float uTime;
// Where the camera is, in radii of the shell.
uniform vec3 uEye;
// How much light there is on the face of the shell, compared with its rim.
uniform float uFace;
varying vec3 vPlace;
${noiseGlsl}
void main() {
  vec3 outward = normalize(vPlace);
  vec3 ray = normalize(vPlace - uEye);
  // Along the rim, a line of sight stays in the shell for longer.
  float slant = min(abs(dot(ray, outward)), 1.0);
  float rim = 0.9 * pow(1.0 - slant, 14.0) + 0.16 * pow(1.0 - slant, 3.0);
  // It glitters, so that the eye can see it is a surface and which way that curves.
  float grain = valueNoise(outward * 26.0 + vec3(0.0, 0.0, uTime * 0.35));
  float glint = smoothstep(0.8, 0.98, valueNoise(outward * 58.0 - uTime * 0.5));
  // Circles over it like those on a globe, every 30 degrees.
  float height = asin(clamp(outward.z, -1.0, 1.0)) / 0.5235988;
  float turn = (abs(outward.z) < 0.9999 ? atan(outward.y, outward.x) : 0.0) / 0.5235988;
  vec2 lines = abs(fract(vec2(height, turn) + 0.5) - 0.5) / max(fwidth(vec2(height, turn)), 1e-4);
  // Where the turn jumps from one end to the other, and at the poles, there is no line.
  float grid = max(1.0 - lines.x, (1.0 - lines.y) * step(abs(outward.z), 0.97));
  float light = rim + uFace * (0.22 * grain * grain + 0.9 * glint + 0.4 * clamp(grid, 0.0, 1.0));
  gl_FragColor = vec4(uColor * light * uStrength, 1.0);
}
`;

/** Streaks that fly out with the front. x of aStreak is 0 at the tail and 1 at the head. */
export const streakVertex = /* glsl */ `
attribute vec3 aStreak;
uniform float uTime;
varying float vLight;
void main() {
  float flicker = 0.55 + 0.45 * sin(uTime * (2.0 + 3.0 * aStreak.z) + 40.0 * aStreak.z);
  float back = (1.0 - aStreak.x) * aStreak.y;
  vLight = aStreak.x * flicker;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position * (1.0 - back), 1.0);
}
`;

export const streakFragment = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uStrength;
varying float vLight;
void main() {
  gl_FragColor = vec4(uColor * vLight * vLight * uStrength, 1.0);
}
`;

/** One plain ring. */
export const ringVertex = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const ringFragment = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uStrength;
void main() {
  gl_FragColor = vec4(uColor * uStrength, 1.0);
}
`;

/**
 * Everything we ever sent, as waves on a flat sheet. Each distance holds the year in which the waves there left the
 * Earth; a table says how loud that year was, and in which colour.
 */
export const wavesVertex = /* glsl */ `
varying vec2 vPlace;
void main() {
  vPlace = position.xy;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const wavesFragment = /* glsl */ `
precision highp float;
uniform sampler2D uYears;
// First and last year of the table.
uniform vec2 uSpan;
uniform float uYear;
// Light-years from the middle to the edge of the sheet.
uniform float uReach;
uniform float uStrength;
varying vec2 vPlace;
${noiseGlsl}
void main() {
  float away = length(vPlace) * uReach;
  if (away > uReach) discard;
  float left = uYear - away;
  vec4 look = texture2D(uYears, vec2((left - uSpan.x) / (uSpan.y - uSpan.x), 0.5));
  // A crest every two years, and a stronger one every ten. Real waves are metres long, not light-years.
  float width = max(fwidth(left), 1e-4);
  float fine = 0.5 + 0.5 * cos(3.14159265 * left);
  float coarse = pow(max(0.5 + 0.5 * cos(0.62831853 * left), 0.0), 6.0);
  float crests = mix(0.35, fine, clamp(1.0 - width * 1.4, 0.0, 1.0));
  vec2 out2 = vPlace / max(length(vPlace), 1e-5);
  float uneven = 0.55 + 0.9 * valueNoise(vec3(out2 * 7.0, left * 0.35));
  float light = look.a * (0.12 + 0.5 * crests + 0.45 * coarse) * uneven;
  // Close to the Earth the sheet would otherwise be one bright spot.
  light *= smoothstep(0.0, 0.05, length(vPlace));
  gl_FragColor = vec4(look.rgb * light * uStrength, 1.0);
}
`;

/** Stars that light up when the front gets to them. */
export const reachedVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
// Light-years from the Earth.
attribute float aAway;
uniform float uLarger;
uniform float uReach;
uniform float uStrength;
varying vec3 vColor;
void main() {
  float since = (uReach - aAway) / max(uReach, 1e-6);
  float lit = step(0.0, since);
  // Stars that wait would get an endless number here, and nothing times endless is not a number: that spreads over
  // the whole picture as grey blocks.
  float flare = lit * exp(-max(since, 0.0) * 26.0);
  vColor = aColor * uStrength * (mix(0.16, 0.95, lit) + 2.2 * flare);
  gl_PointSize = aSize * uLarger * (1.0 + 1.5 * flare);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/** Rings that open where the light has just arrived. aAge is in seconds, and negative before that. */
export const arrivalVertex = /* glsl */ `
attribute float aAge;
// How far the ring opens, CSS pixels.
attribute float aOpens;
uniform float uLarger;
varying float vAge;
varying float vOpens;
void main() {
  vAge = aAge;
  vOpens = aOpens;
  gl_PointSize = (aAge < 0.0 ? 12.0 : 12.0 + aOpens * (1.0 - exp(-max(aAge, 0.0) * 2.2)) * step(aAge, 2.4)) * uLarger;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const arrivalFragment = /* glsl */ `
precision highp float;
uniform vec3 uColor;
varying float vAge;
varying float vOpens;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float size = vAge < 0.0 || vAge > 2.4 ? 12.0 : 12.0 + vOpens * (1.0 - exp(-max(vAge, 0.0) * 2.2));
  // The line stays as thick as it is while the ring opens.
  float thick = 3.6 / size;
  float ring = smoothstep(1.0 - 2.0 * thick, 1.0 - thick, r) * (1.0 - smoothstep(1.0 - 0.3 * thick, 1.0, r));
  float opening = vAge < 0.0 ? 0.28 : vAge > 2.4 ? 0.55 : 1.5 * exp(-max(vAge, 0.0) * 1.1);
  float flash = vAge >= 0.0 && vAge < 1.2 ? (1.0 - vAge / 1.2) * exp(-r * r * size * size / 260.0) : 0.0;
  gl_FragColor = vec4(uColor * (ring * opening + 1.3 * flash), 1.0);
}
`;

/** Lines whose light is given at both ends. */
export const beamVertex = /* glsl */ `
attribute vec4 aLight;
varying vec4 vLight;
void main() {
  vLight = aLight;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const beamFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying vec4 vLight;
void main() {
  gl_FragColor = vec4(vLight.rgb * vLight.a * uStrength, 1.0);
}
`;
