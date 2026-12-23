/**
 * The paths that Apophis could have taken past the Earth, as far as was known. All of them come in side by side and
 * are bent by the Earth, each along its own hyperbola. `position.x` runs along a path, from -1 to 1.
 */
export const possibleVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** How far from the middle of all paths, in standard deviations: along their line, and beside it. */
attribute vec2 aScore;
uniform vec3 uEarth;
uniform vec3 uInwards;
uniform vec3 uAlong;
uniform vec3 uAcross;
/** Middle and standard deviation on the line, how far beside the Earth the line passes, and the deviation there, km. */
uniform vec4 uCloud;
/** Half the axis of all hyperbolas, radius of the Earth, and what is aimed closer than this hits it, km. */
uniform vec3 uPull;
/** How far the paths are drawn, and the length of a step next to the Earth, km. */
uniform vec2 uReach;
uniform float uFlow;
/** Paths next to each other on one line of the picture, in the middle of all of them. */
uniform float uPacked;
varying float vLight;
varying float vHits;
void main() {
  vec3 aimed = uAlong * (uCloud.x + uCloud.y * aScore.x) + uAcross * (uCloud.z + uCloud.w * aScore.y);
  float aim = max(1.0, length(aimed));
  float axis = uPull.x;
  float e = sqrt(1.0 + aim * aim / (axis * axis));
  vec3 nearest = (aimed / axis + uInwards) / e;
  vec3 ahead = (uInwards * e - nearest) / sqrt(e * e - 1.0);
  float s = position.x;
  float along = sign(s) * uReach.y * (exp(abs(s) * log(1.0 + uReach.x / uReach.y)) - 1.0);
  vHits = aim < uPull.z ? 1.0 : 0.0;
  if (vHits > 0.5) {
    // It ends on the ground.
    float touch = (uPull.y / axis + 1.0) / e;
    along = min(along, -aim * sqrt(max(0.0, touch * touch - 1.0)));
  }
  float shape = along / aim;
  vec3 place = nearest * axis * (e - sqrt(1.0 + shape * shape)) + ahead * along;
  // A light that runs along each of them shows which way they go.
  float run = fract(0.9 * s - uFlow + fract(aScore.x * 91.7 + aScore.y * 13.1));
  vLight = (0.42 + 2.1 * pow(run, 9.0)) * smoothstep(1.0, 0.62, abs(s)) * (s > 0.0 ? 0.55 : 1.0);
  // Far from the middle they are few, and each of them shows. Close together, they share the light.
  if (vHits < 0.5) vLight *= min(1.0, 0.9 / (uPacked * exp(-0.5 * aScore.x * aScore.x)));
  gl_Position = projectionMatrix * viewMatrix * vec4(uEarth + place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const possibleFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform vec3 uHitColor;
/** Brightness of a path that misses, and of one that hits. */
uniform vec2 uStrength;
varying float vLight;
varying float vHits;
void main() {
  vec3 color = vHits > 0.5 ? uHitColor * uStrength.y : uColor * uStrength.x;
  gl_FragColor = vec4(color * vLight, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** Where on the Earth something can be seen at night: a shell just above the ground. */
export const seenVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vUp;
void main() {
  vUp = mat3(modelMatrix) * position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const seenFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
/** From the middle of the Earth, in its radii, and the way to the Sun. */
uniform vec3 uTarget;
uniform vec3 uSun;
/** Sines of the heights of the Sun at which the sky starts to be dark, and is. */
uniform vec2 uDark;
uniform vec3 uColor;
uniform float uStrength;
varying vec3 vUp;
void main() {
  vec3 up = normalize(vUp);
  float height = dot(normalize(uTarget - up), up);
  float dark = smoothstep(uDark.x, uDark.y, dot(up, uSun));
  float seen = smoothstep(0.0, 0.03, height) * dark;
  // Brighter the higher it stands, with a line for every 30 degrees.
  float degrees_ = degrees(asin(clamp(height, -1.0, 1.0)));
  float step_ = abs(fract(degrees_ / 30.0 + 0.5) - 0.5) * 30.0;
  float line = 1.0 - smoothstep(0.35, 1.1, step_);
  float light = seen * (0.09 + 0.2 * height * height + 0.7 * line);
  gl_FragColor = vec4(uColor * light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
