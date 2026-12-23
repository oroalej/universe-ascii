/**
 * Orbit ellipse. The attribute is an eccentric anomaly offset from the body, so the line always
 * passes exactly through it. Differences of cosines are expanded into products, which stay
 * accurate in 32-bit floats when the camera is right next to the body.
 */
export const orbitVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aOffset;
uniform vec3 uBody;
uniform vec3 uMajor;
uniform vec3 uMinor;
uniform float uAnomaly;
varying float vOffset;
void main() {
  vOffset = aOffset;
  float half_ = aOffset * 0.5;
  float middle = uAnomaly + half_;
  vec3 delta = 2.0 * sin(half_) * (uMinor * cos(middle) - uMajor * sin(middle));
  gl_Position = projectionMatrix * viewMatrix * vec4(uBody + delta, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const orbitFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying float vOffset;
void main() {
  // Brightest just behind the body and dimmest just ahead, so the line shows the direction of travel.
  float behind = vOffset < 0.0 ? -vOffset : 6.28318530718 - vOffset;
  float fade = 0.2 + 0.8 * pow(1.0 - behind / 6.28318530718, 1.6);
  gl_FragColor = vec4(uColor * fade * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Path through space. The positions arrive relative to the camera. */
export const trailVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aAge;
uniform float uSpan;
varying float vAge;
void main() {
  vAge = aAge / uSpan;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const trailFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying float vAge;
void main() {
  gl_FragColor = vec4(uColor * uStrength * pow(max(0.0, 1.0 - vAge), 1.3), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * Path of a probe, drawn with the trail's vertex shader: where it has been, and dimly where it is
 * going. Ages ahead of the present are negative.
 */
export const pathFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
varying float vAge;
void main() {
  float light = vAge >= 0.0 ? 0.3 + 0.7 * exp(-4.0 * vAge) : 0.22;
  gl_FragColor = vec4(uColor * uStrength * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Path of a craft in the replay of a mission: bright behind it, and dim where it has yet to go. */
export const missionPathFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
uniform float uLasting;
varying float vAge;
void main() {
  float light = vAge >= 0.0 ? uLasting + (1.0 - uLasting) * exp(-vAge) : 0.42 * uLasting;
  gl_FragColor = vec4(uColor * uStrength * light, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Lines with a colour for each end. The positions arrive relative to the camera. */
export const strokeVertex = /* glsl */ `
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

export const strokeFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
  #include <logdepthbuf_fragment>
}
`;
