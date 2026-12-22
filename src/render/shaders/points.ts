/** Stars, drawn as directions from the camera with the brightness they have from there. */
export const starVertex = /* glsl */ `
attribute float aMagnitude;
attribute vec3 aColor;
uniform float uStrength;
varying vec3 vColor;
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
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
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
void main() {
  vec3 d = normalize(uToEquatorial * vDirection);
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
  gl_PointSize = 1.0;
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

/** Grains of a comet tail: xy = offset across the tail, z = distance along it, both 0..1. */
export const cometVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uHead;
uniform vec3 uAway;
uniform vec3 uSide;
uniform vec3 uUp;
varying float vAlong;
void main() {
  vAlong = position.z;
  float width = 0.08 + position.z;
  vec3 world = uHead + uAway * position.z + (uSide * position.x + uUp * position.y) * width;
  gl_PointSize = 1.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const cometFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying float vAlong;
void main() {
  gl_FragColor = vec4(vec3(0.62, 0.82, 1.0) * uStrength * pow(1.0 - vAlong, 1.5), 1.0);
  #include <logdepthbuf_fragment>
}
`;
