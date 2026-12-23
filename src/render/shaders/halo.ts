import { noiseGlsl } from '@/render/shaders/common.ts';

/** The faint light around the Sun, on the quad of `coronaVertex`. `uDisc` is the size of the Sun on it. */
export const haloFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uDisc;
uniform float uStrength;
varying vec2 vOffset;
${noiseGlsl}

void main() {
  float r = length(vOffset);
  if (r >= 1.0) discard;
  float angle = atan(vOffset.y, vOffset.x);
  float radii = max(r / uDisc, 1.0);
  float streamers = fractalNoise(vec3(cos(angle) * 2.6, sin(angle) * 2.6, 0.15 * log(radii)));
  // It really fades with about the power 2.5 of the distance. The eye, and long exposures, see much more of it.
  float light = pow(radii, -0.62) * (0.6 + 0.9 * streamers) * smoothstep(1.0, 0.35, r);
  vec3 color = mix(vec3(0.62, 0.72, 1.0), vec3(1.0, 0.96, 0.9), smoothstep(0.05, 0.4, light));
  gl_FragColor = vec4(color * light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
