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

/**
 * A boundary in space, like the skin of a soap bubble: bright only where it is seen edge-on.
 * @param shape GLSL with a function that gives the place and the normal of a vertex at this moment
 */
const boundary = (shape: string) => /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vNormalWorld;
varying vec3 vToCamera;
varying float vAlong;
${shape}
void main() {
  vec3 place;
  vec3 facing;
  shape(place, facing);
  // The axis of the shape: positive towards where the wind comes from.
  vAlong = place.y;
  vec4 world = modelMatrix * vec4(place, 1.0);
  vNormalWorld = mat3(modelMatrix) * facing;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/** Always the same shape. */
export const steadyVertex = boundary(/* glsl */ `
void shape(out vec3 place, out vec3 facing) {
  place = position;
  facing = normal;
}
`);

/** An edge of the heliosphere: `position` is its usual shape, au. */
export const rippledVertex = (waves: number) =>
  boundary(/* glsl */ `
uniform float uSize;
uniform float uHeight;
uniform vec4 uWaves[${waves}]; // direction and crowding of the crests, and where they are
void shape(out vec3 place, out vec3 facing) {
  vec3 toward = normalize(position);
  float usual = length(position);
  float height = 0.0;
  vec3 slope = vec3(0.0);
  for (int i = 0; i < ${waves}; i++) {
    float phase = dot(uWaves[i].xyz, toward) + uWaves[i].w;
    height += cos(phase);
    slope -= sin(phase) * uWaves[i].xyz;
  }
  float r = usual * uSize + height * uHeight;
  // How the distance changes with the direction: from the usual shape, then from the ripples.
  vec3 steepness = (toward - normal / dot(normal, toward)) * usual * uSize;
  steepness += (slope - dot(slope, toward) * toward) * uHeight;
  place = toward * r;
  facing = normalize(toward - steepness / r);
}
`);

/** The edge of a magnetic field, in radii of its planet. */
export const magnetopauseVertex = boundary(/* glsl */ `
uniform float uNose;
uniform float uFlare;
uniform float uWaves; // height on the evening side
uniform float uMorning; // height on the other side, compared with that
uniform float uPhase;
attribute vec2 aPlace; // angle from the front, and around the axis
attribute vec3 aCrests; // passed on the way here, more per radian, and how much they have grown
vec3 edge(float angle, float turn, float crests) {
  float r = uNose * pow(2.0 / (1.0 + cos(angle)), uFlare);
  // The two flanks have waves of their own, strongest where the edge runs along the field.
  float side = cos(turn);
  float phase = 6.2831853 * crests - uPhase + (side > 0.0 ? 0.0 : 2.1);
  // The front of a wave is steeper than its back, and no two are alike.
  float wave = sin(phase - 0.5 * sin(phase)) + 0.45 * sin(phase * 0.618 + 1.3 + 0.7 * sin(turn));
  float height = uWaves * aCrests.z * mix(uMorning, 1.0, smoothstep(-0.2, 0.2, side));
  float off = r * sin(angle) + height * side * side * wave;
  return vec3(off * sin(turn), r * cos(angle), off * cos(turn));
}
void shape(out vec3 place, out vec3 facing) {
  float aside = 0.01;
  place = edge(aPlace.x, aPlace.y, aCrests.x);
  vec3 down = edge(aPlace.x + aside, aPlace.y, aCrests.x + aside * aCrests.y) - place;
  vec3 around = edge(aPlace.x, aPlace.y + aside, aCrests.x) - place;
  facing = normalize(cross(around, down));
}
`);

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
