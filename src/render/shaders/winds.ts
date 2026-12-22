/** Grains of a wind. The positions arrive relative to the camera, brightness included. */
export const grainVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aLight;
varying float vLight;
void main() {
  vLight = aLight;
  gl_PointSize = 1.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const grainFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying float vLight;
void main() {
  gl_FragColor = vec4(uColor * vLight * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A boundary in space, like the skin of a soap bubble: bright only where it is seen edge-on. */
export const boundaryVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying float vAlong;
void main() {
  // The axis of the shape: positive towards where the wind comes from.
  vAlong = position.y;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = mat3(modelMatrix) * normal;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const boundaryFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
uniform float uSharpness;
uniform float uTail; // where it has faded out, along the axis
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying float vAlong;
void main() {
  float facing = abs(dot(normalize(vNormalWorld), normalize(vToCamera)));
  float rim = pow(1.0 - facing, uSharpness);
  float fade = smoothstep(uTail, uTail * 0.25, vAlong);
  gl_FragColor = vec4(uColor * uStrength * fade * (0.035 + rim), 1.0);
  #include <logdepthbuf_fragment>
}
`;
