/** Lines on the map of nearby stars: circles of equal distance, and stems up to each star. */
export const mapLineVertex = /* glsl */ `
attribute float aLight;
varying float vLight;
void main() {
  vLight = aLight;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const mapLineFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
uniform vec3 uColor;
varying float vLight;
void main() {
  gl_FragColor = vec4(uColor * vLight * uStrength, 1.0);
}
`;

/** Trails behind the stars, in the colour of each star. */
export const trailVertex = /* glsl */ `
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const trailFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uStrength, 1.0);
}
`;

/** The belt around a star where water could be liquid. x of uv runs from the inner to the outer edge. */
export const zoneVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vPlace;
void main() {
  vPlace = position.xy;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const zoneFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uInner;
uniform float uStrength;
varying vec2 vPlace;
void main() {
  float across = (length(vPlace) - uInner) / (1.0 - uInner);
  float edge = smoothstep(0.0, 0.12, across) * (1.0 - smoothstep(0.88, 1.0, across));
  gl_FragColor = vec4(vec3(0.1, 0.55, 0.3) * edge * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
