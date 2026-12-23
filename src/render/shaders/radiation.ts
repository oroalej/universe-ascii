import { TABLE } from '@/core/physics/radiationBelts.ts';

/**
 * Lengths are in radii of the planet, on the axes of the magnet inside: its middle is the origin, and a
 * compass points along z.
 */
const beltGlsl = /* glsl */ `
uniform sampler2D uLevels; // over distance and latitude: ions, electrons
uniform float uReach;
uniform vec4 uCut; // way to the middle of the opening, cosine and sine of half its angle
const vec3 IONS = vec3(1.0, 0.5, 0.16);
const vec3 ELECTRONS = vec3(0.2, 0.55, 1.0);

/** Where the field line through a place crosses the equator, and the sine of the latitude. */
vec2 shellOf(vec3 place) {
  float r = max(length(place), 1e-4);
  float sine = place.z / r;
  return vec2(r / max(1.0 - sine * sine, 1e-3), sine);
}
vec2 levelsOf(vec2 shell) {
  if (shell.x > uReach) return vec2(0.0);
  float latitude = asin(min(1.0, abs(shell.y))) / ${TABLE.highest.toFixed(6)};
  float along = (shell.x - ${TABLE.from.toFixed(1)}) / (uReach - ${TABLE.from.toFixed(1)});
  vec2 size = vec2(${TABLE.shells}.0, ${TABLE.latitudes}.0);
  vec2 at = (clamp(vec2(along, latitude), 0.0, 1.0) * (size - 1.0) + 0.5) / size;
  return texture2D(uLevels, at).rg * step(${TABLE.from.toFixed(1)}, shell.x);
}
/** Where a ray from the camera meets a face of the cut, and the place there; negative if it does not. */
float faceOn(vec3 eye, vec3 ray, int side, out vec3 place) {
  float turn = side == 0 ? uCut.w : -uCut.w;
  vec2 way = vec2(uCut.x * uCut.z - uCut.y * turn, uCut.y * uCut.z + uCut.x * turn);
  float t = -(eye.y * way.x - eye.x * way.y) / (ray.y * way.x - ray.x * way.y);
  place = eye + ray * t;
  return uCut.w > 1e-4 && dot(place.xy, way) > 0.0 ? t : -1.0;
}
/** 1 in the part that is cut out. */
float cutOut(vec3 place) {
  float aside = dot(normalize(place.xy + 1e-6), uCut.xy);
  return smoothstep(-0.02, 0.02, aside - uCut.z) * step(1e-4, uCut.w);
}
`;

export const beltVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/** The glow of the belts, and the two faces where they are cut open. */
export const beltFragment = /* glsl */ `
precision highp float;
uniform vec3 uEye;
uniform vec3 uPlanet;
uniform vec3 uSpin;
uniform float uFlat; // how much longer the planet would have to be to be round
uniform float uStrength;
uniform vec2 uDecades;
uniform float uApart; // 1 to show electrons on one face and ions on the other
varying vec3 vPlace;
${beltGlsl}
const int STEPS = 44;

vec2 hits(vec3 from, vec3 ray, float radius) {
  float a = dot(ray, ray);
  float b = dot(from, ray) / a;
  float inside = b * b - (dot(from, from) - radius * radius) / a;
  if (inside < 0.0) return vec2(1.0, -1.0);
  return vec2(-b - sqrt(inside), -b + sqrt(inside));
}
vec3 rounded(vec3 v) { return v + uSpin * dot(v, uSpin) * uFlat; }

/** The colour of a cut, with a dark line between factors of ten and a thin one at every radius. */
vec3 faceAt(vec3 place, vec2 kinds) {
  vec2 shell = shellOf(place);
  vec2 levels = levelsOf(shell) * kinds;
  if (shell.x > uReach) return vec3(0.0);
  vec2 tens = levels * uDecades * 2.0;
  vec2 part = fract(tens);
  vec2 bands = (floor(tens) + 0.5 + 0.5 * part) / (uDecades * 2.0);
  vec2 edge = smoothstep(0.0, 0.3, part) * 0.72 + 0.28;
  vec2 light = pow(bands, vec2(2.3)) * edge * step(0.02, levels);
  vec3 color = (IONS * light.x * 1.1 + ELECTRONS * light.y) * 0.85;
  // The brightest places are nearly white.
  color += (vec3(0.4, 0.34, 0.25) * pow(levels.x, 9.0) + vec3(0.3, 0.34, 0.3) * pow(levels.y, 9.0));
  float width = max(fwidth(shell.x), 0.02);
  float line = 1.0 - smoothstep(0.3, 1.1, abs(fract(shell.x + 0.5) - 0.5) / width);
  float equator = 1.0 - smoothstep(0.3, 1.1, abs(place.z) / max(fwidth(place.z), 0.01));
  float crowded = 1.0 - smoothstep(0.1, 0.3, width);
  return color + vec3(0.14, 0.16, 0.2) * max(line * crowded, equator) * (1.0 - 0.6 * max(light.x, light.y));
}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  vec2 span = hits(uEye, ray, uReach);
  if (span.y <= 0.0 || span.x > span.y) discard;
  float from = max(span.x, 0.0);
  float to = span.y;
  vec2 ground = hits(rounded(uEye - uPlanet), rounded(ray), 1.0);
  if (ground.x < ground.y && ground.x > 0.0) to = min(to, ground.x);
  vec3 color = vec3(0.0);
  // The nearer of the two faces hides most of what is behind it.
  float wall = 1e9;
  if (uCut.w > 1e-4) {
    vec3 found = vec3(0.0);
    for (int side = 0; side < 2; side++) {
      vec3 place;
      float t = faceOn(uEye, ray, side, place);
      // They would cover each other.
      vec2 kinds = uApart > 0.5 ? vec2(side, 1 - side) : vec2(1.0);
      vec3 face = faceAt(place, kinds);
      if (t > from && t < to && t < wall) {
        wall = t;
        found = face;
      }
    }
    color += found;
  }
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float pace = max(0.0, to - from) / float(STEPS);
  vec2 glow = vec2(0.0);
  for (int i = 0; i < STEPS; i++) {
    float t = from + (float(i) + grain) * pace;
    vec3 place = uEye + ray * t;
    vec2 levels = levelsOf(shellOf(place));
    float open = cutOut(place);
    glow += levels * levels * levels * (1.0 - open) * (t > wall ? 0.05 : 1.0);
  }
  glow *= pace / uReach;
  color += (IONS * glow.x * 1.6 + ELECTRONS * glow.y) * 3.8;
  gl_FragColor = vec4(color * uStrength, 1.0);
}
`;

/** Particles as short lines that swing between the poles and go around the planet. */
export const particleVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed; // distance, turn, moment of the swing, latitude where it turns back
attribute vec2 aPart; // 1 for an electron, place in the tail
uniform vec2 uTurns; // of ions and electrons at the distance of the example, towards their side
uniform vec2 uUnits; // distances of those examples
uniform vec2 uTail; // turns in the length of a tail
uniform float uSwings;
uniform float uStrength;
uniform vec3 uEye;
varying vec3 vColor;
${beltGlsl}
void main() {
  bool electron = aPart.x > 0.5;
  float l = aSeed.x;
  float pace = l / (electron ? uUnits.y : uUnits.x);
  float turns = (electron ? uTurns.y : uTurns.x) - (electron ? uTail.y : uTail.x) * aPart.y;
  // Longer lines take longer.
  float swings = (uSwings - 0.09 * aPart.y) * sqrt((electron ? uUnits.y : uUnits.x) / l);
  float latitude = aSeed.w * sin(PI2 * (swings + aSeed.z));
  float around = PI2 * (aSeed.y + turns * pace);
  float c = cos(latitude);
  vec3 place = l * c * c * vec3(c * cos(around), c * sin(around), sin(latitude));
  vec2 levels = levelsOf(vec2(l, sin(latitude)));
  float level = electron ? levels.y : levels.x;
  // Leave the cut readable: dim what is in front of it or behind it.
  float seen = mix(1.0, 0.2, cutOut(place));
  for (int side = 0; side < 2; side++) {
    vec3 crossed;
    float t = faceOn(uEye, place - uEye, side, crossed);
    if (t > 0.0 && t < 1.0 && shellOf(crossed).x < uReach) seen = 0.12;
  }
  float light = pow(level, 1.4) * pow(1.0 - aPart.y, 1.4) * seen * 1.7;
  vColor = (electron ? ELECTRONS + 0.25 : IONS + 0.2) * light * uStrength;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

/** The way of single particles, with wider circles than they really make. */
export const spiralVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aWay; // number of the particle, place on its way from 0 to 1, 1 for an electron
uniform float uAround[4];
uniform vec2 uHeads[4]; // where each particle is on its way, and the side it goes to
uniform float uStrength;
varying vec3 vColor;
void main() {
  int which = int(aWay.x + 0.5);
  float c = cos(uAround[which]);
  float s = sin(uAround[which]);
  vec3 place = vec3(c * position.x - s * position.y, s * position.x + c * position.y, position.z);
  float behind = (uHeads[which].x - aWay.y) * uHeads[which].y;
  float light = 0.13 + (behind >= 0.0 ? 1.7 * exp(-behind * 11.0) : 0.0);
  vColor = (aWay.z > 0.5 ? vec3(0.62, 0.85, 1.0) : vec3(1.0, 0.8, 0.48)) * light * uStrength;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const particleFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The map of protons above the Earth. Positions are on the axes of the Earth, on a ball of size 1. */
export const anomalyVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vWay;
void main() {
  vWay = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const anomalyFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap; // logarithm of the flux, from the south pole, eastwards from 180 degrees west
uniform float uTens; // that a value of 1 stands for
uniform float uMost; // the largest value, in the same units
uniform float uShift; // turns that the anomaly has moved to the east
uniform float uStrength;
varying vec3 vWay;
void main() {
  vec3 way = normalize(vWay);
  float turn = atan(way.y, way.x) / PI2 + 0.5;
  float tens = texture2D(uMap, vec2(turn - uShift, asin(way.z) / PI + 0.5)).r * uTens;
  float level = clamp((tens - 0.4) / (uMost - 0.4), 0.0, 1.0);
  float steps = fract(tens * 2.0);
  float line = 1.0 - smoothstep(0.0, 0.3, steps);
  vec3 color = mix(vec3(0.8, 0.16, 0.05), vec3(1.0, 0.62, 0.2), level);
  gl_FragColor = vec4(color * uStrength * step(1e-3, level) * (0.16 + 0.6 * level * level + 0.3 * line), 1.0);
  #include <logdepthbuf_fragment>
}
`;
