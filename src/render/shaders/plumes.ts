import { noiseGlsl } from '@/render/shaders/common.ts';

/** Plumes on Io at the same time. */
export const MOST_PLUMES = 24;

/**
 * Lengths are in radii of the moon and directions on its own axes, but for the camera.
 * `sunlit` is 0 in the shadow of the moon, `behind` is 1 where the moon is behind a place.
 */
const placeGlsl = /* glsl */ `
uniform vec3 uSun;
uniform float uHalfHeight; // of the picture, in samples
float sunlit(vec3 place) {
  float along = dot(place, uSun);
  float off = length(place - uSun * along);
  return along > 0.0 ? 1.0 : smoothstep(0.985, 1.015, off);
}
float behind(vec3 world) {
  vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float radius = length(modelMatrix[0].xyz);
  vec3 ray = normalize(world);
  return 1.0 - smoothstep(0.97, 1.0, length(center - ray * dot(center, ray)) / radius);
}
/** Sets the size of a puff, and gives the light that is left when it is smaller than a sample. */
float puff(float size, vec4 view) {
  float samples = size * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * uHalfHeight / -view.z;
  gl_PointSize = clamp(samples, 1.0, 90.0);
  return min(1.0, samples * samples);
}
`;

/**
 * Grains on Io that fly like stones: out of the vent, up and back to the ground. `position` is the vent.
 */
export const ioVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aUp;
attribute vec4 aSeed; // angle off the vertical, way it leans, moment, size
attribute float aPlume;
uniform vec4 uPlumes[${MOST_PLUMES}]; // height, reach, strength, 1 for a giant
uniform float uFlights[${MOST_PLUMES}]; // flights since the start of time
uniform float uLight;
varying vec3 vColor;
${noiseGlsl}${placeGlsl}
void main() {
  int index = int(aPlume + 0.5);
  vec4 plume = uPlumes[index];
  gl_PointSize = 1.0;
  vColor = vec3(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (plume.z > 0.0) {
    float lean = aSeed.x;
    float flights = uFlights[index] / cos(lean) + aSeed.z;
    float age = fract(flights);
    float high = plume.x * 4.0 * age * (1.0 - age) * cos(lean) * cos(lean);
    float far = plume.y * sin(2.0 * lean) * age;
    vec3 east = normalize(cross(vec3(0.0, 0.0, 1.0), aUp));
    vec3 aside = east * cos(aSeed.y) + cross(aUp, east) * sin(aSeed.y);
    // The ground curves away below.
    vec3 place = (position + aUp * high) * cos(far) + aside * sin(far) * (1.0 + high);
    vec4 world = modelMatrix * vec4(place, 1.0);
    vec4 view = viewMatrix * world;
    // The vent does not blow evenly: puffs travel up and over the top.
    float puffs = valueNoise(vec3((uFlights[index] - age * cos(lean)) * 7.0, aPlume * 3.7, aSeed.y * 0.8));
    float size = plume.x * aSeed.w;
    float share = puff(size, view) * plume.z * uLight * 0.24 * (0.35 + 1.3 * puffs);
    float day = sunlit(place);
    vec3 dust = mix(vec3(0.5, 0.72, 1.15), vec3(0.72, 0.66, 1.2), plume.w);
    // Hot ground lights up the foot of the column at night.
    float foot = exp(-high / (0.1 * plume.x)) * exp(-far / (0.25 * plume.y));
    vec3 lava = vec3(2.6, 0.75, 0.12) * foot * (1.0 - 0.7 * day);
    vColor = (dust * day * mix(1.0, 0.4, behind(world.xyz)) + dust * 0.05 + lava) * share;
    gl_Position = projectionMatrix * view;
  }
  #include <logdepthbuf_vertex>
}
`;

/** Glowing ground. The size of a point is in radii. */
export const hotSpotVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aLight;
uniform float uLight;
varying vec3 vColor;
${placeGlsl}
void main() {
  vec4 view = viewMatrix * modelMatrix * vec4(position * 1.004, 1.0);
  float share = puff(0.05 + 0.1 * aLight, view);
  gl_PointSize = max(gl_PointSize, 3.0);
  float night = 1.0 - smoothstep(-0.1, 0.15, dot(normalize(position), uSun));
  vec3 color = mix(vec3(1.3, 0.25, 0.04), vec3(1.6, 0.95, 0.4), smoothstep(0.3, 0.9, aLight));
  vColor = color * aLight * max(share, 0.3) * mix(0.25, 1.9, night) * uLight;
  gl_Position = projectionMatrix * view;
  #include <logdepthbuf_vertex>
}
`;

/**
 * Grains of ice over Enceladus. They slow down on the way up as gravity asks, and most fall back.
 * `position` is the geyser; times are in units that make gravity and the radius 1.
 */
export const geyserVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aUp;
attribute vec3 aLean; // the way the grain leaves
attribute vec3 aSeed; // speed compared with the escape speed, moment, light
uniform float uTime;
uniform float uLight;
varying vec3 vColor;
${placeGlsl}
void main() {
  float straight = dot(aLean, aUp);
  float speed = aSeed.x * straight;
  float arch = 0.5 / (1.0 - speed * speed);
  float pace = pow(arch, 1.5);
  float start = acos(1.0 - 2.0 * speed * speed);
  float rise = pace * (start + sin(start));
  float age = fract(uTime / (2.0 * rise) + aSeed.y);
  // Kepler's equation for a fall straight down.
  float sought = abs(2.0 * age - 1.0) * rise / pace;
  float angle = 0.5 * sought;
  for (int i = 0; i < 5; i++) angle -= (angle + sin(angle) - sought) / (1.0 + cos(angle));
  float high = arch * (1.0 + cos(angle)) - 1.0;
  vec3 aside = (aLean - aUp * straight) * 1.41421356 * aSeed.x * age * 2.0 * rise;
  vec3 place = position + aUp * high + aside;
  vec4 world = modelMatrix * vec4(place, 1.0);
  vec4 view = viewMatrix * world;
  float size = 0.026 + 0.05 * high;
  float share = puff(size, view) * aSeed.z * pow(0.026 / size, 1.2);
  // Fine ice throws light forward: it is brightest against the Sun.
  float against = max(0.0, dot(normalize(world.xyz), normalize(mat3(modelMatrix) * uSun)));
  float glow = 0.55 + 0.9 * against * against;
  vColor = vec3(0.72, 0.9, 1.15) * share * uLight * glow * (0.05 + 0.95 * sunlit(place))
    * mix(1.0, 0.45, behind(world.xyz));
  gl_Position = projectionMatrix * view;
  #include <logdepthbuf_vertex>
}
`;

export const puffFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  vec2 off = gl_PointCoord * 2.0 - 1.0;
  float r = dot(off, off);
  if (r >= 1.0) discard;
  gl_FragColor = vec4(vColor * (1.0 - r) * (1.0 - r), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * A dark cloud over Triton that the wind draws out to the west, or its shadow on the ground.
 * `position.x` runs along it from 0 to 1, and `position.y` across it from -1 to 1.
 */
export const cloudVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uUp;
uniform vec3 uEast;
uniform vec3 uSun;
uniform float uLength; // radii
uniform float uHeight;
uniform float uShadow; // 1 for the shadow
uniform float uSeed;
varying vec2 vPlace;
varying float vDay;
${noiseGlsl}
void main() {
  vPlace = position.xy;
  vec3 north = cross(uUp, uEast);
  float along = position.x * uLength;
  // It widens on the way, and bends with the wind.
  float width = uLength * (0.012 + 0.1 * pow(position.x, 0.8));
  float bend = uLength * 0.07 * (valueNoise(vec3(position.x * 2.5, uSeed, 0.0)) - 0.5) * position.x;
  vec3 place = normalize(uUp - uEast * along + north * (position.y * width + bend));
  float sunHeight = dot(place, uSun);
  vDay = smoothstep(0.0, 0.12, sunHeight);
  if (uShadow > 0.5) {
    vec3 away = -(uSun - place * sunHeight) / max(sunHeight, 0.15);
    place = normalize(place + away * uHeight) * 1.0008;
  } else {
    place *= 1.0 + uHeight;
  }
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const cloudFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
uniform float uShadow;
uniform float uDrift; // lengths of the cloud that the wind has covered
uniform float uSeed;
varying vec2 vPlace;
varying float vDay;
${noiseGlsl}
void main() {
  float along = (vPlace.x - uDrift) * 9.0;
  float wisps = fractalNoise(vec3(along, vPlace.y * 1.6, uSeed));
  // The plume does not blow evenly, so the cloud comes in clumps, with frayed sides.
  float clumps = smoothstep(0.2, 0.75, valueNoise(vec3(along * 0.8, vPlace.y * 0.7, uSeed + 9.0)));
  float frayed = abs(vPlace.y + 0.5 * (valueNoise(vec3(along * 1.7, uSeed, 4.0)) - 0.5));
  float edge = 1.0 - smoothstep(0.3, 1.0, frayed + 0.7 * (wisps - 0.45));
  float ends = 1.0 - smoothstep(0.6, 1.0, vPlace.x + 0.3 * (wisps - 0.5));
  float cover = edge * ends * (0.3 + 0.9 * wisps) * mix(0.45, 1.35, clumps) * uStrength;
  vec3 color = mix(vec3(0.16, 0.11, 0.09), vec3(0.03, 0.04, 0.06), uShadow) * vDay;
  gl_FragColor = vec4(color, clamp(cover, 0.0, 0.9) * mix(1.0, 0.4 * vDay, uShadow));
  #include <logdepthbuf_fragment>
}
`;

/** The column below the cloud. Its geometry is a pipe with a radius and a height of 1. */
export const columnVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uUp;
uniform vec3 uEast;
uniform vec3 uSun;
uniform float uHeight;
uniform float uWidth;
varying float vDay;
void main() {
  vec3 north = cross(uUp, uEast);
  vec3 place = uUp * (1.0 + position.y * uHeight) + (uEast * position.x + north * position.z) * uWidth;
  vDay = smoothstep(0.0, 0.12, dot(uUp, uSun));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const columnFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uStrength;
varying float vDay;
void main() {
  gl_FragColor = vec4(vec3(0.14, 0.1, 0.08) * vDay, 0.85 * uStrength);
  #include <logdepthbuf_fragment>
}
`;
