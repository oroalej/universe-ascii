import { quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * Soft balls of smoke, steam or spray, drawn as squares that face the camera. Each stands out of its square like a ball,
 * so that the ground and a craft cut into it, and not across it.
 */
export const smokeVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aPlace;
/** Radius in km, how dense it is, how much it glows, or less than 0 for mist, and a number of its own. */
attribute vec4 aLook;
attribute vec3 aTone;
varying vec2 vCorner;
varying vec4 vLook;
varying vec3 vTone;
varying vec3 vPlace;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vCorner = position.xy;
  vLook = aLook;
  vTone = aTone;
  vPlace = aPlace + (right * position.x + up * position.y) * aLook.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const smokeFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
/** How far a flame lights the smoke around it, km. */
#define FIRE_REACH 0.03
uniform vec3 uSun;
uniform vec3 uSunlight;
uniform vec3 uSkylight;
/** Away from the ground, and how far that is below the camera, km. */
uniform vec3 uUp;
uniform float uGround;
/** The two ends of a flame, km, and the colour of its light. */
uniform vec3 uFireFrom;
uniform vec3 uFireTo;
uniform vec3 uFirelight;
varying vec2 vCorner;
varying vec4 vLook;
varying vec3 vTone;
varying vec3 vPlace;
${quickNoiseGlsl}
void main() {
  float away = dot(vCorner, vCorner);
  if (away > 1.0) discard;
  float out_ = sqrt(1.0 - away);
  // Lumps on the surface of the ball, which is what the eye sees of it: large ones, and small ones on top of them.
  vec3 at = vec3(vCorner, out_) * 1.15 + vec3(vLook.w, 1.7 * vLook.w, 0.6 * vLook.w);
  vec3 sun = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  float large = quickNoise(at * 1.6);
  float lumps = 0.45 * large + 0.55 * quickFractalNoise(at * 3.4) / 0.94;
  float beside = 0.45 * quickNoise((at + 0.3 * sun) * 1.6) + 0.55 * quickFractalNoise((at + 0.14 * sun) * 3.4) / 0.94;
  float thick = smoothstep(0.1, 0.6, 1.1 * out_ + 3.6 * (lumps - 0.5) - 0.3) * smoothstep(0.0, 0.25, out_);
  // What is thin has no edge, or it would look like a bubble.
  thick *= mix(out_ * out_ * out_, 1.0, smoothstep(0.1, 0.55, vLook.y));
  // Mist has no surface.
  if (vLook.z < 0.0) thick = (1.0 - away) * (1.0 - away) * smoothstep(0.25, 0.75, lumps);
  float hidden = 1.0 - exp(-3.6 * vLook.y * thick);
  float above = dot(vPlace, uUp) + uGround;
  hidden *= smoothstep(-0.02, 0.3, above / vLook.x);
  if (hidden < 0.004) discard;
  vec3 normal = normalize(vec3(vCorner, 0.75 * out_));
  vec3 upwards = normalize((viewMatrix * vec4(uUp, 0.0)).xyz);
  float lit = clamp(0.3 + 0.55 * dot(normal, sun) + 3.2 * (lumps - beside), 0.0, 1.2);
  // Neighbours keep the light away from below.
  float open = 0.5 + 0.5 * dot(normal, upwards);
  lit *= 0.35 + 0.65 * open;
  vec3 color = vTone * (uSunlight * lit + uSkylight * (0.35 + 0.65 * open) * (0.55 + 0.9 * lumps));
  // Light of a flame close by. Smoke scatters it, so that the far side of a puff gets some too.
  vec3 fire = uFireTo - uFireFrom;
  vec3 toFire = uFireFrom + fire * clamp(dot(vPlace - uFireFrom, fire) / max(1e-9, dot(fire, fire)), 0.0, 1.0) - vPlace;
  float gone = length(toFire) / FIRE_REACH;
  float facing = 0.45 + 0.55 * dot(normal, normalize((viewMatrix * vec4(toFire + 1e-9, 0.0)).xyz));
  color += vTone * uFirelight * 1.7 / (1.0 + gone * gone * gone) * facing * (0.45 + 1.1 * lumps);
  // Fire inside: it burns out from the edges, so that the last of it glows in the gaps between the lumps.
  float hot = clamp(vLook.z * 1.5 - 1.5 * lumps * (1.0 - 0.6 * vLook.z), 0.0, 1.0);
  color += mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.86, 0.56), hot) * smoothstep(0.0, 0.5, hot) * 1.2;
  gl_FragColor = vec4(color, hidden);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    gl_FragDepth = log2(max(1e-6, vFragDepth - 0.7 * out_ * vLook.x)) * logDepthBufFC * 0.5;
  #endif
}
`;
