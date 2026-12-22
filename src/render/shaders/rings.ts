import { shadowGlsl } from '@/render/shaders/common.ts';

/** Annulus geometry: `position.xy` is a unit direction, `position.z` runs 0..1 from inner to outer edge. */
export const ringVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uRingRadii;
varying float vAcross;
varying vec3 vRelative;
varying vec3 vToCamera;
void main() {
  vAcross = position.z;
  vec3 local = vec3(position.xy * mix(uRingRadii.x, uRingRadii.y, position.z), 0.0);
  vec4 world = modelMatrix * vec4(local, 1.0);
  vRelative = mat3(modelMatrix) * local;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const ringFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uRingMap;
uniform bool uHasRingMap;
uniform vec3 uColor;
uniform float uOpacity;
uniform vec3 uNormal;
uniform vec3 uSunPosition;
uniform float uSunRadius;
uniform vec4 uPlanet;
uniform float uPresence;
varying float vAcross;
varying vec3 vRelative;
varying vec3 vToCamera;
${shadowGlsl}

void main() {
  vec4 ring = uHasRingMap ? texture2D(uRingMap, vec2(vAcross, 0.5)) : vec4(1.0);
  float alpha = ring.a * uOpacity;
  float sunSide = dot(uNormal, normalize(uSunPosition));
  float viewSide = dot(uNormal, normalize(vToCamera));
  // Seen from the unlit side, only light that filters through reaches the viewer.
  float lit = sunSide * viewSide > 0.0 ? 1.0 : 0.28 * (1.1 - alpha);
  lit *= 0.6 + 0.4 * sqrt(min(1.0, abs(sunSide) * 3.0));
  float shadow = sunVisible(vRelative, uSunPosition, uSunRadius, uPlanet);
  vec3 color = (uHasRingMap ? ring.rgb : uColor) * (0.35 + 0.85 * ring.a) * (lit * shadow + 0.02);
  gl_FragColor = vec4(color, alpha * uPresence);
  #include <logdepthbuf_fragment>
}
`;
