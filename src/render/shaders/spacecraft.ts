/** Spacecraft are small enough to be lit as a whole: the Earth's shadow is worked out on the CPU. */
export const spacecraftVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vColor;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
void main() {
  vColor = color;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = mat3(modelMatrix) * normal;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const spacecraftFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun;
uniform vec3 uUp;
uniform float uSunlight;
uniform float uEarthlight;
uniform float uFill;
/** Light that comes from the camera, for a craft that turns its dark side to it. */
uniform float uLamp;
uniform float uPresence;
varying vec3 vColor;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
void main() {
  vec3 normal = vNormalWorld / max(length(vNormalWorld), 1e-6) * (gl_FrontFacing ? 1.0 : -1.0);
  float sun = max(dot(normal, uSun), 0.0) * uSunlight;
  // The sunlit Earth below fills the shadows with blue.
  float earth = max(0.25 - 0.75 * dot(normal, uUp), 0.0) * uEarthlight;
  float shine = pow(max(dot(reflect(-uSun, normal), normalize(vToCamera)), 0.0), 24.0) * uSunlight;
  // A little more than an eye would see in the dark, so that the shape stays readable.
  float dim = mix(0.34, uFill, uSunlight);
  vec3 color = vColor * (dim + 1.05 * sun + earth * vec3(0.24, 0.32, 0.45)) + shine * 0.5;
  // It also gives the edges a shine, or black paint could not be told from the black of space.
  // Never above 1: rounding alone would do that, and one pixel that is no number blurs into a patch.
  float facing = min(abs(dot(normal, normalize(vToCamera))), 1.0);
  float edge = 1.0 - facing;
  color += uLamp * (vColor * (0.25 + 0.75 * facing) + vec3(0.2, 0.22, 0.26) * edge * edge);
  gl_FragColor = vec4(color * uPresence, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** From afar: a dot in the colour of its kind, dimmer in the Earth's shadow. */
export const spacecraftDotFragment = /* glsl */ `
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
