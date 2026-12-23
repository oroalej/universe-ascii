import { TABLE } from '@/core/physics/radiationBelts.ts';

/**
 * Lengths are in radii of the planet, on the axes of the magnet inside: its middle is the origin, and a
 * compass points along z.
 */
const beltGlsl = /* glsl */ `
uniform sampler2D uLevels; // over distance and latitude: ions, electrons
uniform float uReach;
uniform vec4 uCut; // way to the middle of the opening, cosine and sine of half its angle
uniform float uApart; // 1 to show electrons on one side and ions on the other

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
/** Which kinds are shown at a place: both, or each on its own side. */
vec2 kindsAt(vec3 place) {
  if (uApart < 0.5) return vec2(1.0);
  float side = dot(normalize(place.xy + 1e-6), vec2(-uCut.y, uCut.x));
  float share = smoothstep(-0.12, 0.12, side);
  return vec2(1.0 - share, share);
}
`;

export const beltVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/** The belts as thick clouds, and the two faces where they are cut open. The colour is multiplied with the alpha. */
export const beltFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform vec3 uEye;
uniform vec3 uPlanet;
uniform vec3 uSpin;
uniform float uFlat; // how much longer the planet would have to be to be round
uniform float uStrength;
uniform vec2 uDecades; // factors of ten between levels 0 and 1
uniform float uRadio; // 1 where electrons glow in radio light
uniform float uEdge; // field line where the cold plasma ends, 0 if there is none
uniform vec2 uTurns;
uniform vec2 uUnits;
uniform sampler3D uNoise;
varying vec3 vPlace;
${beltGlsl}
uniform int uSteps;
const vec3 RADIO = vec3(1.0, 0.42, 0.85);
const float TURN = 6.2831853;
/** Turns in which a cloud of particles is drawn out into a spiral and gives way to a new one. */
const float LASTS = 1.5;

vec2 hits(vec3 from, vec3 ray, float radius) {
  float a = dot(ray, ray);
  float b = dot(from, ray) / a;
  float inside = b * b - (dot(from, from) - radius * radius) / a;
  if (inside < 0.0) return vec2(1.0, -1.0);
  return vec2(-b - sqrt(inside), -b + sqrt(inside));
}
vec3 rounded(vec3 v) { return v + uSpin * dot(v, uSpin) * uFlat; }

/** Colours from the first few particles to the most. */
vec3 ions(float level) {
  vec3 color = mix(vec3(0.3, 0.02, 0.03), vec3(0.95, 0.26, 0.04), smoothstep(0.1, 0.55, level));
  color = mix(color, vec3(1.0, 0.62, 0.14), smoothstep(0.5, 0.82, level));
  return mix(color, vec3(1.0, 0.95, 0.72), smoothstep(0.8, 1.0, level));
}
vec3 electrons(float level) {
  vec3 color = mix(vec3(0.13, 0.05, 0.42), vec3(0.07, 0.26, 0.95), smoothstep(0.1, 0.55, level));
  color = mix(color, vec3(0.1, 0.74, 1.0), smoothstep(0.5, 0.84, level));
  return mix(color, vec3(0.8, 1.0, 0.92), smoothstep(0.84, 1.02, level));
}

/** Clouds that drift around the planet, the faster the further out they are, which draws them into spirals. */
float clouds(vec3 place, float l, float turns, float unit) {
  float around = atan(place.y, place.x) / TURN;
  float sum = 0.0;
  float weights = 0.0;
  for (int i = 0; i < 2; i++) {
    float age = fract(turns / LASTS + 0.5 * float(i));
    float weight = 1.0 - abs(2.0 * age - 1.0);
    float start = around - (age - 0.5) * LASTS * l / unit;
    // Clouds, and thin threads along the field lines.
    vec2 noise = texture(uNoise, vec3(start * 4.0, l * 0.09, 0.21 + 0.5 * float(i))).rg - 0.5;
    sum += weight * (noise.x + 0.5 * noise.y);
    weights += weight * weight;
  }
  return clamp(0.5 + 1.9 * sum / sqrt(weights), 0.0, 1.0);
}

/** Radio light of electrons that circle fast: it grows with their number and the square of the field. */
float radioAt(vec3 place, vec2 shell, float level) {
  float r = length(place);
  float field = pow(1.4 / r, 3.0) * sqrt(1.0 + 3.0 * shell.y * shell.y);
  return min(1.4, 3.4 * pow(10.0, uDecades.y * (level - 1.0)) * field * field) * uRadio;
}

/** The colour of a cut, and how much it hides. */
vec4 faceAt(vec3 place, vec2 kinds) {
  vec2 shell = shellOf(place);
  if (shell.x > uReach) return vec4(0.0);
  vec2 levels = levelsOf(shell) * kinds;
  bool ionic = levels.x > levels.y;
  float level = max(levels.x, levels.y);
  float drift = clouds(place, shell.x, ionic ? uTurns.x : uTurns.y, ionic ? uUnits.x : uUnits.y);
  // Fine steps, like the lines of a map of heights.
  float tens = (ionic ? levels.x * uDecades.x : levels.y * uDecades.y) * 2.0;
  float line = 1.0 - smoothstep(0.0, max(1.6 * fwidth(tens), 0.08), abs(fract(tens) - 0.5));
  float shine = 0.62 * pow(level, 1.6) * (0.3 + 1.15 * drift) + 0.3 * level * line * step(0.12, level);
  vec3 color = (ionic ? ions(level) : electrons(level)) * shine;
  color += RADIO * radioAt(place, shell, levels.y) * 0.8;
  float width = max(fwidth(shell.x), 0.02);
  float radius = 1.0 - smoothstep(0.3, 1.0, abs(fract(shell.x + 0.5) - 0.5) / width);
  // Marks on the equator.
  radius *= (1.0 - smoothstep(0.1, 0.3, width)) * step(abs(place.z), 0.035 * uReach);
  float equator = 1.0 - smoothstep(0.3, 1.1, abs(place.z) / max(fwidth(place.z), 0.01));
  color += vec3(0.3, 0.33, 0.4) * max(radius, 0.4 * equator);
  // The edge of the cold plasma, as dashes.
  float edge = (1.0 - smoothstep(0.6, 1.5, abs(shell.x - uEdge) / width)) * step(width, 0.5);
  color += vec3(0.25, 0.9, 0.45) * edge * step(0.4, fract(shell.y * 9.0)) * step(0.5, uEdge);
  return vec4(color, smoothstep(0.02, 0.3, level));
}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  vec2 span = hits(uEye, ray, uReach);
  if (span.y <= 0.0 || span.x > span.y) discard;
  float from = max(span.x, 0.0);
  float to = span.y;
  vec2 ground = hits(rounded(uEye - uPlanet), rounded(ray), 1.0);
  if (ground.x < ground.y && ground.x > 0.0) to = min(to, ground.x);
  // The nearer of the two faces. Each kind has one of its own if they would cover each other.
  float wall = 1e9;
  vec3 at = vec3(0.0, 0.0, 1.0);
  vec2 kinds = vec2(1.0);
  for (int side = 0; side < 2; side++) {
    vec3 place;
    float t = faceOn(uEye, ray, side, place);
    if (uCut.w > 1e-4 && t > from && t < to && t < wall) {
      wall = t;
      at = place;
      if (uApart > 0.5) kinds = vec2(side, 1 - side);
    }
  }
  vec4 face = faceAt(at, kinds) * step(wall, 1e8);
  // They are lit from above, only to show their shape.
  vec3 toEye = normalize(uEye);
  float up = uEye.z < 0.0 ? -1.0 : 1.0;
  vec3 light = normalize(vec3(-toEye.y, toEye.x, 0.0) * -0.6 * up + vec3(0.0, 0.0, up) + 0.5 * toEye);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float pace = max(0.0, to - from) / float(uSteps);
  float reach = uReach / 8.0;
  vec3 color = vec3(0.0);
  float clear = 1.0;
  bool passed = false;
  for (int i = 0; i < uSteps; i++) {
    float t = from + (float(i) + grain) * pace;
    if (!passed && t > wall) {
      passed = true;
      color += face.rgb * clear;
      clear *= 1.0 - face.a;
    }
    if (clear < 0.02) break;
    vec3 place = uEye + ray * t;
    vec2 shell = shellOf(place);
    vec2 levels = levelsOf(shell) * kindsAt(place) * (1.0 - cutOut(place));
    float level = max(levels.x, levels.y);
    if (level < 0.25) continue;
    bool ionic = levels.x > levels.y;
    vec2 lit = levelsOf(shellOf(place + light * 0.22 * reach));
    float shade = clamp(0.62 + 3.0 * (level - (ionic ? lit.x : lit.y)), 0.22, 1.5);
    float drift = clouds(place, shell.x, ionic ? uTurns.x : uTurns.y, ionic ? uUnits.x : uUnits.y);
    float dense = smoothstep(0.25, 0.9, level);
    dense *= dense;
    float hides = 1.0 - exp(-dense * pace * 6.0 / reach);
    float shown = level * 0.75 + 0.3 * drift;
    vec3 own = (ionic ? ions(shown) : electrons(shown)) * shade * (0.12 + 1.7 * drift * drift);
    color += (own * hides + RADIO * radioAt(place, shell, levels.y) * pace * 0.9) * clear;
    clear *= 1.0 - hides;
  }
  if (!passed && wall < to) {
    color += face.rgb * clear;
    clear *= 1.0 - face.a;
  }

  gl_FragColor = vec4(color, 1.0 - clear) * uStrength;
}
`;

/** The way of single particles, with wider circles than they really make. */
export const spiralVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aWay; // number of the particle, place on its way from 0 to 1, 1 for an electron
uniform float uAround[2];
uniform vec2 uHeads[2]; // where each particle is on its way, and the side it goes to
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

export const spiralFragment = /* glsl */ `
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
