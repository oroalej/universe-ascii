/** Field lines of a body. Positions are in its radii, on axes that turn with it. */
export const fieldVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aOutward; // how much the field points away from the centre, -1 to 1
attribute float aAlong; // distance along the line in the direction of the field
uniform float uReach;
varying float vOutward;
varying float vAlong;
varying float vFade;
void main() {
  vOutward = aOutward;
  vAlong = aAlong;
  float r = length(position);
  vFade = (1.0 - smoothstep(0.8, 1.2, r / uReach)) * mix(1.0, 0.55, clamp(r / uReach, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const fieldFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
uniform float uTime;
uniform float uSpacing;
uniform vec3 uInward;
uniform vec3 uOutward;
varying float vOutward;
varying float vAlong;
varying float vFade;
void main() {
  vec3 color = mix(uInward, uOutward, smoothstep(-0.7, 0.7, vOutward));
  // Beads of light run the way a compass needle points.
  float bead = fract(vAlong / uSpacing - uTime);
  float light = 0.5 + 0.9 * smoothstep(0.75, 1.0, bead);
  gl_FragColor = vec4(color * uStrength * vFade * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Lines whose points are worked out on the processor, with a colour and brightness each. */
export const threadVertex = /* glsl */ `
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

export const threadFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
