/**
 * Dust that streams away from the ground of a comet. Lengths are in km on the axes of the nucleus, `position` is where
 * a grain left the ground. The nucleus has turned since then, so a stream bends, and it was lit as it was at that time.
 */
export const jetVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aUp;
attribute vec3 aWay; // the way of the grain, 1 long
attribute vec4 aSeed; // moment, width over distance, light, the stream
uniform vec3 uSun;
uniform float uHalfHeight; // of the picture, in samples
uniform float uReach;
uniform float uTurn; // radians that the nucleus turns while a grain flies 1 km
uniform float uFlown; // flights since the start of time
uniform float uLight;
varying vec3 vColor;
vec3 back(vec3 v, float angle) {
  float s = sin(angle), c = cos(angle);
  return vec3(c * v.x + s * v.y, c * v.y - s * v.x, v.z);
}
void main() {
  float age = fract(uFlown + aSeed.x);
  // The gas speeds the dust up on its first kilometres.
  float gone = uReach * age * (0.12 + 0.88 * age);
  float angle = uTurn * gone;
  vec4 view = modelViewMatrix * vec4(back(position + aWay * gone, angle), 1.0);
  float width = 0.14 + 1.6 * aSeed.y * gone;
  float samples = 2.0 * width * projectionMatrix[1][1] * uHalfHeight / -view.z;
  gl_PointSize = clamp(samples, 1.0, 80.0);
  float seen = min(1.0, samples * samples) * (1.0 - smoothstep(60.0, 160.0, samples));
  float day = smoothstep(-0.05, 0.45, dot(back(aUp, angle), uSun));
  // The streams do not blow evenly.
  float gusts = 0.75 + 0.25 * sin(6.2831853 * (2.0 * (age - uFlown) + aSeed.w * 7.31));
  float thin = (0.12 + 1.76 * age) / (1.0 + 0.5 * gone) * (1.0 - smoothstep(0.55, 1.0, age));
  vColor = vec3(1.0, 0.93, 0.8) * (aSeed.z * uLight * seen * day * gusts * thin);
  gl_Position = projectionMatrix * view;
  #include <logdepthbuf_vertex>
}
`;
