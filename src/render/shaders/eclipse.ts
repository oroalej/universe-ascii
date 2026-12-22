/** The path of a solar eclipse on the ground, in km on axes that turn with the Earth. */
export const eclipseVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aMinutes; // when the middle of the shadow comes by
varying float vMinutes;
void main() {
  vMinutes = aMinutes;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const eclipseFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
uniform float uMinutes;
uniform float uGap; // minutes on either side of the shadow that stay open
varying float vMinutes;
void main() {
  // Dimmer where the shadow has been already.
  float ahead = smoothstep(-2.0, 2.0, vMinutes - uMinutes);
  // The shadow itself stays dark.
  float clear = smoothstep(uGap, uGap + 1.5, abs(vMinutes - uMinutes));
  gl_FragColor = vec4(uColor, uOpacity * mix(0.5, 1.0, ahead) * clear);
  #include <logdepthbuf_fragment>
}
`;
