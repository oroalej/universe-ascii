import { noiseGlsl } from '@/render/shaders/common.ts';

/**
 * The fire behind an engine. `position` lies on a tube: x goes from 0 at the engine to 1 at the far end, and y and z
 * on a circle of radius 1. Lengths are in metres.
 */
export const fireVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uAt;
uniform float uWidth;
uniform float uLength;
uniform float uSpread;
uniform float uNose;
uniform float uTime;
/** Pieces that tumble as they burn have no smooth bow in front of them. */
uniform float uRagged;
uniform float uSoot;
varying float vAlong;
varying float vAround;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
${noiseGlsl}
void main() {
  // The round front of a glowing capsule needs more of the points than its long tail.
  float x = uNose > 0.0 ? pow(position.x, 2.4) : position.x;
  vAlong = x;
  vAround = atan(position.z, position.y);
  float beat = valueNoise(vec3(x * 5.0 - uTime * 9.0, 2.0 * position.y, 2.0 * position.z));
  float radius = 0.5 * uWidth * (1.0 + uSpread * pow(x, 0.7)) * (0.86 + 0.28 * beat);
  // Next to an engine it is as wide as that, and soot billows out further down.
  float torn = uNose > 0.0 ? uRagged : uRagged * smoothstep(0.02, 0.35, x);
  radius *= 1.0 + torn * (1.9 * valueNoise(vec3(x * 7.0 - uTime * 4.0, 1.7 * position.yz + uAt)) - 0.95);
  // Air that piles up in front of a heat shield is round there, and glows most.
  if (uNose > 0.0) {
    float ahead = 1.0 - min(x / uNose, 1.0);
    radius *= sqrt(1.0 - ahead * ahead);
  }
  // It ends in a point, or the open end would show. Glowing soot breaks up before that.
  if (uSoot == 0.0) radius *= 1.0 - 0.75 * smoothstep(0.55, 1.0, x);
  vec4 world = modelMatrix * vec4(uAt - x * uLength, position.yz * radius, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * vec3(0.0, position.yz));
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const fireFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uNose;
uniform float uPower;
uniform float uTime;
uniform float uRagged;
/** Glowing soot hides what is behind it, and clear gas does not. */
uniform float uSoot;
/** How empty the air is, 0 to 1: up there the soot spreads until it hides little. */
uniform float uEmpty;
varying float vAlong;
varying float vAround;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
${noiseGlsl}
void main() {
  // Most light comes from where the line of sight crosses the most gas.
  float deep = pow(abs(dot(normalize(vNormalWorld), normalize(vToCamera))), 1.6);
  float streaks = fractalNoise(vec3(vAlong * 9.0 - uTime * 7.0, 3.0 * cos(vAround), 3.0 * sin(vAround)));
  float fade = pow(1.0 - vAlong, 1.7);
  float light = deep * fade * (0.25 + 1.3 * streaks * streaks + 0.5 * streaks);
  vec3 hot = mix(uColor, vec3(max(uColor.r, uColor.b)), 0.8 * exp(-9.0 * vAlong) * deep);
  if (uNose > 0.0) {
    // Seen from the side, the shock is a bright bow, and behind the craft the gas flickers in tongues.
    float bow = exp(-1.8 * vAlong / uNose);
    float tongues = smoothstep(0.3, 0.75, streaks);
    light = 0.5 * bow * (0.2 + 0.8 * (1.0 - deep)) + 0.75 * deep * fade * mix(0.3, tongues, smoothstep(0.5 * uNose, 3.0 * uNose, vAlong));
    hot = mix(uColor, vec3(1.0, 0.86, 0.68), 0.75 * bow);
    // Brightest in the middle, without an edge, and torn into tongues.
    float torn = deep * deep * (1.3 * bow + 0.9 * fade * smoothstep(0.35, 0.7, streaks)) * smoothstep(0.2, 0.62, streaks + 0.3 * bow);
    light = mix(light, 3.2 * torn, uRagged);
    hot = mix(hot, mix(uColor, vec3(1.0, 0.93, 0.8), deep * bow), uRagged);
  }
  vec3 color = hot * light * uPower * 1.25;
  float whole = 1.0 - smoothstep(0.3, 0.95, vAlong + 0.9 * (0.5 - streaks) * smoothstep(0.05, 0.5, vAlong));
  // Tongues that race down its sides, so that it has no edge like that of a pipe.
  float far = smoothstep(0.0, 0.45, vAlong);
  float licks = fractalNoise(vec3(vAlong * 24.0 - uTime * 13.0, 2.2 * cos(vAround) + 7.0, 2.2 * sin(vAround)));
  float body = deep + (0.5 + 1.7 * far) * (licks - 0.5) + 0.7 * far * (streaks - 0.5);
  float hides = uSoot * smoothstep(0.12, 0.5, body) * (1.0 - exp(-mix(5.0, 1.6, uEmpty) * (0.25 + deep) * uPower * whole));
  // White-hot in the middle and next to the engines, and orange around that, with darker soot between the tongues.
  float heat = clamp(body * (0.6 + 0.7 * streaks) + 0.35 * exp(-7.0 * vAlong), 0.0, 1.0);
  vec3 soot = mix(vec3(0.78, 0.24, 0.05), vec3(1.0, 0.5, 0.13), smoothstep(0.05, 0.35, heat));
  soot = mix(soot, vec3(1.0, 0.94, 0.74), smoothstep(0.35, 0.95, heat));
  color = mix(color, soot * (0.72 + 0.55 * mix(streaks, licks, 0.5)), hides);
  gl_FragColor = vec4(color, hides);
  #include <logdepthbuf_fragment>
}
`;
