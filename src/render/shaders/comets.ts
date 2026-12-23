/** Soft dots of a comet tail. The positions arrive relative to the nucleus. */
export const tailVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aSize;
attribute float aLight;
uniform vec3 uHead; // nucleus from the camera
uniform float uLength;
uniform float uStrength;
uniform float uPixels; // on the screen for each unit of width over distance
varying float vLight;
void main() {
  vec4 view = viewMatrix * vec4(uHead + position, 1.0);
  float width = 2.0 * aSize * uPixels / max(1e-6, -view.z);
  float drawn = clamp(width, 1.5, 64.0);
  // As bright per area as the tail is there, whatever the distance.
  float dense = uLength / aSize;
  vLight = aLight * uStrength * dense * dense * min(1.0, width / drawn);
  // Right next to the camera, single dots would show.
  vLight *= 1.0 - smoothstep(40.0, 110.0, width);
  gl_PointSize = drawn;
  gl_Position = projectionMatrix * view;
  #include <logdepthbuf_vertex>
}
`;

export const tailFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
varying float vLight;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  float soft = max(0.0, 1.0 - dot(off, off));
  gl_FragColor = vec4(uColor * vLight * soft * soft, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** How much shorter the haze is towards the Sun, and longer away from it, as a share of its radius across. */
const PUSHED = '0.3';

/** The glow around the nucleus: a square that faces the camera. */
export const comaVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uHead;
uniform float uRadius;
uniform vec3 uAway; // from the Sun, of length 1
varying vec2 vOff;
varying vec2 vAway;
void main() {
  vOff = position.xy / (1.0 - ${PUSHED});
  vAway = (viewMatrix * vec4(uAway, 0.0)).xy;
  vec4 view = viewMatrix * vec4(uHead, 1.0);
  view.xy += vOff * uRadius;
  gl_Position = projectionMatrix * view;
  #include <logdepthbuf_vertex>
}
`;

/**
 * Gas that flows out evenly gets thinner with distance, so its light falls off as one over it. Sunlight
 * and wind push it back: the haze is blunt towards the Sun and long away from it, with uneven edges.
 */
export const comaFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying vec2 vOff;
varying vec2 vAway;
void main() {
  float off = length(vOff);
  vec2 way = vOff / max(1e-4, off);
  // An ellipse around the nucleus, which is at the focus on the side of the Sun.
  off *= 1.0 - ${PUSHED} * dot(way, vAway);
  if (off > 1.0) discard;
  float turn = atan(way.y, way.x);
  float uneven = sin(3.0 * turn + 1.3) + 0.8 * sin(5.0 * turn + 4.1) + 0.6 * sin(11.0 * turn + 2.2);
  off *= 1.0 + 0.1 * (1.0 + 0.4 * uneven) * smoothstep(0.1, 0.8, off);
  float light = 0.24 * max(0.0, 1.0 / (off + 0.09) - 1.0 / 1.09) * smoothstep(1.0, 0.8, off);
  vec3 color = mix(uColor, vec3(1.0), 0.6 * smoothstep(0.25, 0.0, off));
  gl_FragColor = vec4(color * light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
