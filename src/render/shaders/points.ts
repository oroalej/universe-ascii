/**
 * A black hole in front of the sky. xyz is the way to it, and w the square of the angle of its Einstein ring, or 0.
 * This is the usual formula for light that passes at a distance; close to the dark disc it is only roughly right.
 */
const lensGlsl = /* glsl */ `
uniform vec4 uLens;
vec3 turned(vec3 way, float angle) {
  vec3 side = way - uLens.xyz * dot(way, uLens.xyz);
  return uLens.xyz * cos(angle) + side / max(1e-6, length(side)) * sin(angle);
}
float fromHole(vec3 way) {
  return acos(clamp(dot(way, uLens.xyz), -1.0, 1.0));
}
`;

/** Stars, drawn as directions from the camera with the brightness they have from there. */
export const starVertex = /* glsl */ `
attribute float aMagnitude;
attribute vec3 aColor;
uniform float uStrength;
varying vec3 vColor;
${lensGlsl}
void main() {
  // Too faint for the eye, or the star that the camera is at.
  if (aMagnitude > 6.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // Pogson's law, compressed so that the faintest naked-eye stars still register.
  float light = pow(10.0, -0.4 * (aMagnitude - 0.5) * 0.52);
  vColor = aColor * clamp(light, 0.06, 1.4) * uStrength;
  gl_PointSize = aMagnitude < -3.0 ? 3.0 : aMagnitude < 0.8 ? 2.0 : 1.0;
  vec3 way = position;
  if (uLens.w > 0.0) {
    float straight = fromHole(way);
    float seen = 0.5 * (straight + sqrt(straight * straight + 4.0 * uLens.w));
    way = turned(way, seen);
    // The hole also gathers light.
    float ring = uLens.w / (seen * seen);
    vColor *= min(4.0, 1.0 / max(1e-3, 1.0 - ring * ring));
  }
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * way, 1.0);
  gl_Position = clip.xyww;
}
`;

export const starFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

export const skyVertex = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;

/** Milky Way panorama in equatorial coordinates, right ascension growing to the left. */
export const skyFragment = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform mat3 uToEquatorial;
uniform float uStrength;
varying vec3 vDirection;
${lensGlsl}
void main() {
  vec3 way = normalize(vDirection);
  if (uLens.w > 0.0) {
    float seen = max(1e-3, fromHole(way));
    way = turned(way, seen - uLens.w / seen);
  }
  vec3 d = normalize(uToEquatorial * way);
  float ra = atan(d.y, d.x) / 6.28318530718;
  // The panorama is centred on the galactic centre's right ascension, 266.4 degrees.
  vec2 uv = vec2(fract(0.5 + 0.74 - ra), 0.5 + asin(clamp(d.z, -1.0, 1.0)) / 3.14159265359);
  vec3 color = textureLod(uMap, uv, 1.0).rgb;
  float light = dot(color, vec3(0.33));
  gl_FragColor = vec4(color * smoothstep(0.04, 0.5, light) * 0.55 * uStrength, 1.0);
}
`;

/**
 * Real asteroids, moved by Kepler's equation on the GPU, so tens of thousands cost nothing on the CPU.
 * Element epochs are shared; angles are in radians on ecliptic J2000 axes.
 */
export const asteroidVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aShape; // a [au], e, i, node
attribute vec4 aPhase; // argument of perihelion, mean anomaly at epoch, mean motion [rad/day], H
#ifdef STREAK
// How far back along the streak this end of a segment lies, 0..1.
attribute float aBack;
uniform float uStreakDays;
uniform vec3 uDrift; // way forward as drawn, km/day
#endif
uniform float uDays;
uniform vec3 uSun;
uniform float uKmPerAu;
uniform vec3 uColor;
uniform vec3 uOuterColor;
uniform float uSize;
varying vec3 vTone;
varying float vLight;

void main() {
  float e = aShape.y;
  float age = 0.0;
  #ifdef STREAK
  age = aBack * uStreakDays;
  #endif
  // Whole turns are dropped in two steps to keep float precision over centuries.
  float turns = (uDays - age) * (aPhase.z / 6.28318530718);
  float mean = aPhase.y + fract(turns) * 6.28318530718;
  mean = mod(mean + 3.14159265359, 6.28318530718) - 3.14159265359;
  float anomaly = mean + sign(mean) * 0.85 * e;
  for (int i = 0; i < 6; i++) {
    anomaly -= (anomaly - e * sin(anomaly) - mean) / (1.0 - e * cos(anomaly));
  }
  vec2 plane = aShape.x * vec2(cos(anomaly) - e, sqrt(1.0 - e * e) * sin(anomaly));

  float cw = cos(aPhase.x), sw = sin(aPhase.x);
  float cn = cos(aShape.w), sn = sin(aShape.w);
  float ci = cos(aShape.z), si = sin(aShape.z);
  vec2 q = vec2(cw * plane.x - sw * plane.y, sw * plane.x + cw * plane.y);
  vec3 position_ = vec3(cn * q.x - sn * ci * q.y, sn * q.x + cn * ci * q.y, si * q.y) * uKmPerAu;

  // Stony asteroids dominate the inner main belt and darker, bluer carbon-rich ones the outer belt.
  vTone = mix(uColor, uOuterColor, smoothstep(2.3, 3.2, aShape.x));
  vLight = clamp(1.05 - aPhase.w * 0.055, 0.22, 0.8);
  #ifdef STREAK
  position_ -= uDrift * age;
  vLight *= (1.0 - aBack) * (1.0 - aBack);
  #endif
  gl_PointSize = uSize;
  gl_Position = projectionMatrix * viewMatrix * vec4(uSun + position_, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const asteroidFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying vec3 vTone;
varying float vLight;
void main() {
  gl_FragColor = vec4(vTone * vLight * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
