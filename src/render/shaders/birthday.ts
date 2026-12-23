/**
 * The way of a planet since somebody was born. The past is moved back along `uWay` for every day it is ago:
 * a little for a stack of laps, or as far as the whole solar system has come.
 */
export const wayVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aDay;
uniform vec3 uOrigin;
uniform vec3 uWay;
uniform float uNow;
varying float vDay;
void main() {
  vDay = aDay;
  gl_Position = projectionMatrix * viewMatrix * vec4(uOrigin + position + uWay * (aDay - uNow), 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const wayFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
uniform float uNow;
/** Days of the whole life for colours by age, or 0 for one colour. */
uniform float uLife;
varying float vDay;
void main() {
  if (vDay > uNow || vDay < 0.0) discard;
  vec3 color = uColor;
  float light = 0.55;
  if (uLife > 0.0) {
    float age = vDay / uLife;
    vec3 young = vec3(0.38, 0.45, 1.0);
    vec3 middle = vec3(0.2, 0.95, 0.78);
    vec3 late = vec3(1.0, 0.72, 0.22);
    color = age < 0.5 ? mix(young, middle, age * 2.0) : mix(middle, late, age * 2.0 - 1.0);
    light = 0.85;
  }
  // The last half year shines.
  light += 0.9 * exp((vDay - uNow) / 120.0);
  gl_FragColor = vec4(color * uStrength * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Birthdays along that way. */
export const beadVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aDay;
attribute float aSize;
uniform vec3 uOrigin;
uniform vec3 uWay;
uniform float uNow;
uniform float uDensity;
varying float vShown;
void main() {
  // Each one lights up when it is reached.
  float since = uNow - aDay;
  vShown = since < 0.0 ? 0.0 : 0.75 + 1.4 * exp(-since / 200.0);
  gl_PointSize = aSize * uDensity;
  gl_Position = projectionMatrix * viewMatrix * vec4(uOrigin + position + uWay * (aDay - uNow), 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const beadFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying float vShown;
void main() {
  if (vShown <= 0.0) discard;
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vec3(1.0, 0.93, 0.75) * vShown * uStrength * (1.0 - smoothstep(0.55, 1.0, r)), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * The circle that a place on the Earth goes around in. Each turn lies a little further out than the last, so
 * that they can be counted. The attribute is the angle since birth.
 */
export const turnVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aAngle;
attribute float aSide;
uniform vec3 uCenter;
uniform vec3 uHalf;
uniform vec3 uAcross;
uniform vec3 uAhead;
uniform float uLift;
varying float vAngle;
void main() {
  vAngle = aAngle;
  vec3 around = uAcross * cos(aAngle) + uAhead * sin(aAngle);
  vec3 place = uCenter + around * (1.0 + uLift * aAngle / 6.28318530718) + uHalf * aSide;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const turnFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uNow;
varying float vAngle;
void main() {
  if (vAngle > uNow) discard;
  float light = 0.55 + 0.6 * exp((vAngle - uNow) * 1.6);
  gl_FragColor = vec4(uColor * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Straight lines with a width, drawn over everything. */
export const barVertex = /* glsl */ `
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const barFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

/** Lines of sight, relative to the camera. */
export const sightVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const sightFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
void main() {
  gl_FragColor = vec4(uColor * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
