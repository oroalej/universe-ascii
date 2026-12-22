/** Streaks of light. The positions arrive relative to the camera, brightness included. */
export const meteorVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aLight;
varying float vLight;
void main() {
  vLight = aLight;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const meteorFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vLight;
void main() {
  // White at the head, and green further back where oxygen still glows.
  vec3 color = mix(vec3(0.35, 0.85, 0.7), vec3(1.0, 0.98, 0.92), smoothstep(0.2, 0.8, vLight));
  gl_FragColor = vec4(color * vLight, 1.0);
  #include <logdepthbuf_fragment>
}
`;
