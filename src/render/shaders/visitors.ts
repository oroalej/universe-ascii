/**
 * The paths of the visitors from other stars. Places are split into two numbers each, a large and a
 * small one, so that the camera can be taken away from them on the graphics card without losing the
 * last kilometres. One point of the path always lies exactly on the visitor.
 */
const place = /* glsl */ `
attribute vec3 aHigh;
attribute vec3 aLow;
attribute float aDay;
uniform vec3 uCameraHigh;
uniform vec3 uCameraLow;
uniform float uNow;
vec3 fromCamera(vec3 high, vec3 low) {
  return (high - uCameraHigh) + (low - uCameraLow);
}
`;

/** A ribbon that is equally wide on the screen everywhere, or its shadow on the plane of the planets. */
export const pathVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${place}
attribute vec3 aAlong;
attribute float aSpeed;
attribute float aIndex;
attribute float aSide;
uniform vec3 uBody;
uniform float uNearest;
uniform float uWidth;
uniform float uFlat;
varying float vSince;
varying float vSpeed;
varying float vHeight;
varying vec3 vMiddle;
varying vec3 vEdge;
void main() {
  vec3 at = fromCamera(aHigh, aLow);
  bool here = abs(aIndex - uNearest) < 0.5;
  vec3 along = aAlong;
  if (here) at = uBody;
  vHeight = at.z + uCameraHigh.z + uCameraLow.z;
  if (uFlat > 0.5) {
    at.z = -uCameraHigh.z - uCameraLow.z;
    along.z = 0.0;
  }
  vSince = here ? 0.0 : uNow - aDay;
  vSpeed = aSpeed;
  vec4 view = viewMatrix * vec4(at, 1.0);
  vec3 side = cross((viewMatrix * vec4(along, 0.0)).xyz, view.xyz / length(view.xyz));
  float size = length(side);
  vMiddle = view.xyz;
  // Seen from right ahead, a line has no sides.
  if (size > 1e-5) view.xyz += side / size * aSide * uWidth * length(view.xyz);
  vEdge = view.xyz;
  gl_Position = projectionMatrix * view;
  #include <logdepthbuf_vertex>
}
`;

export const pathFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
uniform float uGlow;
uniform float uFlat;
uniform float uWidth;
varying float vSince;
varying float vSpeed;
varying float vHeight;
varying vec3 vMiddle;
varying vec3 vEdge;
void main() {
  // Next to the camera, a long piece between two far-off points would be too wide.
  if (length(vEdge - vMiddle) > uWidth * length(vMiddle)) discard;
  // White hot where it is fastest.
  vec3 color = mix(uColor, vec3(1.0, 0.96, 0.82), 0.75 * smoothstep(1.02, 2.6, vSpeed));
  float light = vSince >= 0.0 ? 0.5 + 0.9 * exp(-vSince / uGlow) : 0.2;
  if (uFlat > 0.5) {
    color = vHeight > 0.0 ? vec3(0.3, 0.55, 1.0) : vec3(1.0, 0.5, 0.25);
    light = vSince >= 0.0 ? 0.3 : 0.12;
  }
  gl_FragColor = vec4(color * light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** How far apart the dates of one kind are on the screen decides whether they show. */
const spacing = /* glsl */ `
attribute float aGap;
uniform vec2 uRoom;
float roomFor(vec3 at) {
  return smoothstep(uRoom.x, uRoom.y, aGap / length(at));
}
`;

/** Lines from the path straight down or up to the plane of the planets, at even steps of time. */
export const dropVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${place}
uniform vec2 uRoom;
attribute float aFoot;
attribute vec3 aStep;
varying float vLight;
varying float vHeight;
void main() {
  vec3 top = fromCamera(aHigh, aLow);
  float height = top.z + uCameraHigh.z + uCameraLow.z;
  vec3 at = top;
  if (aFoot > 0.5) at.z -= height;
  vHeight = height;
  float since = uNow - aDay;
  // Too short to be seen, they would only thicken the line.
  float tall = smoothstep(0.01, 0.04, abs(height) / length(top));
  // Where they lie one behind the other, they would make a wall. Only the way aside keeps them apart.
  float apart = abs(dot(aStep.xy, normalize(vec2(-top.y, top.x)))) / length(top);
  vLight = smoothstep(uRoom.x, uRoom.y, apart) * tall * (since >= 0.0 ? 1.0 : 0.3) * (aFoot > 0.5 ? 0.2 : 0.75);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const dropFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying float vLight;
varying float vHeight;
void main() {
  if (vLight < 0.01) discard;
  vec3 color = vHeight > 0.0 ? vec3(0.3, 0.55, 1.0) : vec3(1.0, 0.5, 0.25);
  gl_FragColor = vec4(color * vLight * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The first of a month, of a year and so on. */
export const dateVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${place}
${spacing}
attribute float aSize;
uniform float uDensity;
varying float vLight;
void main() {
  vec3 at = fromCamera(aHigh, aLow);
  vLight = roomFor(at) * (uNow >= aDay ? 1.0 : 0.35);
  gl_PointSize = aSize * uDensity;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const dateFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying float vLight;
void main() {
  if (vLight < 0.02) discard;
  float r = length(gl_PointCoord - 0.5) * 2.0;
  vec3 color = mix(uColor, vec3(1.0), 0.45);
  gl_FragColor = vec4(color * vLight * uStrength * (1.0 - smoothstep(0.55, 1.0, r)), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Straight lines: 0 for a length, 1 for light that somebody sees, 2 for a push. The last two run along. */
export const sightLineVertex = /* glsl */ `
attribute float aShare;
attribute float aLight;
attribute float aKind;
varying float vShare;
varying float vLight;
varying float vKind;
void main() {
  vShare = aShare;
  vLight = aLight;
  vKind = aKind;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const sightLineFragment = /* glsl */ `
precision highp float;
uniform float uTime;
varying float vShare;
varying float vLight;
varying float vKind;
void main() {
  vec3 color = vec3(0.85, 0.8, 0.95);
  float lit = step(fract(vShare * 26.0), 0.55);
  if (vKind > 1.5) {
    color = vec3(1.0, 0.62, 0.95);
    lit = 0.25 + 0.85 * smoothstep(0.4, 0.95, fract(vShare * 5.0 - uTime * 0.9));
  } else if (vKind > 0.5) {
    color = vec3(0.55, 1.0, 0.75);
    lit = 0.22 + 0.9 * smoothstep(0.55, 0.95, fract(vShare * 26.0 - uTime * 1.4));
  }
  gl_FragColor = vec4(color * lit * vLight, 1.0);
}
`;
