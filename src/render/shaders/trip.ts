/** Lines of the trip, relative to the camera, each point with a colour of its own. */
export const tripLineVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const tripLineFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The flames of engines and the hot air around a capsule, in metres. */
export const flameVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vColor;
varying float vAlong;
void main() {
  vColor = color;
  vAlong = position.x;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const flameFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
uniform float uTime;
/** Waves in the flame, per metre. */
uniform float uWaves;
varying vec3 vColor;
varying float vAlong;
void main() {
  // The gas streams back, and never quite evenly.
  float stream = sin(vAlong * uWaves + uTime * 31.0) * 0.6 + sin(vAlong * uWaves * 2.3 + uTime * 47.0) * 0.4;
  gl_FragColor = vec4(vColor * uStrength * (1.0 + 0.16 * stream), 1.0);
  #include <logdepthbuf_fragment>
}
`;
