/**
 * Lines of equal height on a map of the forces between two bodies. Positions are in distances between
 * them.
 */
export const gravityVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aHeight; // 1 at the hilltops, 0 at the lowest line, -1 for the straight lines
attribute float aGap; // to the next line
uniform float uUnit; // km per unit
uniform float uMark; // angle of the smallest dot that still reads as one
varying float vHeight;
varying float vFade;
void main() {
  vHeight = aHeight;
  vec4 place = viewMatrix * modelMatrix * vec4(position, 1.0);
  float marks = aGap * uUnit / (uMark * max(1.0, -place.z));
  // Where the lines run into each other they make an even glow.
  vFade = min(1.0, marks / 6.0);
  gl_Position = projectionMatrix * place;
  #include <logdepthbuf_vertex>
}
`;

export const gravityFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying float vHeight;
varying float vFade;
void main() {
  vec3 low = vec3(0.12, 0.24, 0.72);
  vec3 middle = vec3(0.5, 0.26, 0.78);
  vec3 top = vec3(1.0, 0.7, 0.28);
  vec3 color = mix(mix(low, middle, smoothstep(0.1, 0.55, vHeight)), top, smoothstep(0.6, 0.95, vHeight));
  if (vHeight < 0.0) color = vec3(0.62, 0.68, 0.76);
  float light = uStrength * (1.0 + 0.9 * smoothstep(0.7, 0.9, vHeight));
  gl_FragColor = vec4(color * vFade * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Lines in the colour of each point, on axes of their own. */
export const wayVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;
