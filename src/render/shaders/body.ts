import { HORIZON_DIRECTIONS } from '@/core/bodies/shapeModel.ts';
import { noiseGlsl, shadowGlsl } from '@/render/shaders/common.ts';
import { weatherGlsl } from '@/render/shaders/weather.ts';

export const MAX_OCCLUDERS = 4;

/**
 * Axes: the sphere's own geometry is the body-fixed frame, z = north pole, x = prime meridian.
 * With MEASURED_SHAPE the geometry is the ground in km instead of a unit sphere.
 */
export const bodyVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uRadii;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;

#ifdef MEASURED_SHAPE
uniform vec3 uSunBody;
attribute vec4 aHorizon0;
attribute vec4 aHorizon1;
attribute vec4 aHorizon2;
attribute vec4 aHorizon3;
varying float vSunrise;
varying vec3 vUp;

/** 0 where other parts of the body stand in front of the Sun, 1 where it is well above them. */
float aboveHorizon() {
  // The same axes as in tools/assets/build_shapes.py.
  vec3 east = normalize(vec3(-normal.y, normal.x, 1e-6));
  vec3 north = cross(normal, east);
  float turn = atan(dot(uSunBody, north), dot(uSunBody, east)) / 6.28318530718;
  float at = fract(turn) * ${HORIZON_DIRECTIONS}.0;
  vec4 horizons[4] = vec4[4](aHorizon0, aHorizon1, aHorizon2, aHorizon3);
  int before = int(at) % ${HORIZON_DIRECTIONS};
  int after = (before + 1) % ${HORIZON_DIRECTIONS};
  float horizon = mix(horizons[before / 4][before % 4], horizons[after / 4][after % 4], fract(at));
  // Points are far apart, so the edge of a shadow is softer than the Sun would draw it.
  return smoothstep(-0.05, 0.05, dot(normal, uSunBody) - horizon);
}
#endif

void main() {
  vSurface = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  mat3 rotation = mat3(modelMatrix);
  // On a unit sphere scaled by radii the normal is position / radii. The model matrix holds
  // rotation * radii, so dividing by radii twice cancels its scale and leaves one division.
  #ifdef MEASURED_SHAPE
    vNormalWorld = normalize(rotation * normal);
    vSunrise = aboveHorizon();
    vUp = normal;
  #else
    vNormalWorld = normalize(rotation * (position / (uRadii * uRadii)));
  #endif
  vRelative = rotation * position;
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const bodyFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform sampler2D uNightMap;
uniform sampler2D uReliefMap;
uniform sampler2D uCloudMap;
uniform sampler2D uRingMap;
uniform bool uHasMap;
uniform bool uHasNightMap;
uniform float uCityLights;
uniform bool uHasReliefMap;
uniform bool uHasCloudMap;
uniform float uCloudCover;
uniform bool uHasRingMap;
uniform float uMapLod;
uniform float uMapGain;
uniform float uMapMean;
uniform float uMapContrast;
uniform vec3 uMapTint;
uniform float uMapChroma;
uniform int uPattern;
uniform vec3 uColor;
uniform vec3 uSunPosition;
uniform vec3 uSunBody;
uniform float uSunRadius;
uniform vec4 uOccluders[${MAX_OCCLUDERS}];
uniform vec3 uUmbraColor;
uniform float uShadowScale;
uniform vec2 uRingRadii;
uniform vec3 uRadii;
uniform float uGrain;
uniform vec3 uAtmosphere;
uniform float uAtmosphereStrength;
uniform float uPresence;
/** 1 = the light of a whole day at once, for a camera that turns with a body too fast for the eye. */
uniform float uDayMean;
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vRelative;
varying vec3 vToCamera;
#ifdef MEASURED_SHAPE
varying float vSunrise;
varying vec3 vUp;
#endif
${noiseGlsl}
${shadowGlsl}
${weatherGlsl}

vec3 patternColor(vec3 p) {
  if (uPattern == 1) { // cratered
    float n = fractalNoise(p * 4.0) * 0.7 + fractalNoise(p * 13.0) * 0.5;
    return uColor * (0.45 + 0.9 * n);
  }
  if (uPattern == 2) { // banded
    float n = valueNoise(vec3(0.0, 0.0, p.z * 9.0)) + 0.25 * fractalNoise(p * vec3(3.0, 3.0, 14.0));
    return uColor * (0.65 + 0.5 * n);
  }
  return uColor * (0.85 + 0.25 * fractalNoise(p * 3.0));
}

#ifdef MEASURED_SHAPE
/**
 * Stones that lie on the ground, too small for its plates. Places are in stones, xyz is where the side that is seen
 * faces, and w how far up it is.
 */
vec4 stones(vec3 p, vec3 up, float share) {
  // Uneven, or they would all look round.
  p += 0.22 * (vec3(valueNoise(p * 2.3), valueNoise(p.yzx * 2.3 + 5.0), valueNoise(p.zxy * 2.3 + 9.0)) - 0.5);
  vec3 cell = floor(p - 0.5);
  vec4 best = vec4(up, 0.0);
  for (int i = 0; i < 8; i++) {
    vec3 at = cell + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1);
    float dice = hash3(at + 17.0);
    if (dice > share) continue;
    float size = 0.22 + 0.3 * dice / share;
    vec3 off = p - at - vec3(0.5) - 0.3 * (vec3(hash3(at), hash3(at + 31.0), hash3(at + 57.0)) - 0.5);
    float left = 1.0 - dot(off, off) / (size * size);
    if (left <= 0.0) continue;
    float high = size * sqrt(left) + 0.2 * dot(off, up);
    if (high > best.w) best = vec4(off / size, high);
  }
  if (best.w > 0.0) {
    // A few flat sides, as on broken rock.
    vec3 side = floor(best.xyz * 2.2 + 0.5) / 2.2 + best.xyz * 0.35;
    best.xyz = normalize(side + up * 0.4);
  }
  return best;
}
#endif

float ringShadow(vec3 p, vec3 sun) {
  // Follow the ray towards the Sun to the ring plane, in body-fixed axes.
  float steps = -p.z / sun.z;
  if (steps <= 0.0) return 1.0;
  float radius = length(p.xy + sun.xy * steps);
  float across = (radius - uRingRadii.x) / (uRingRadii.y - uRingRadii.x);
  if (across < 0.0 || across > 1.0) return 1.0;
  return 1.0 - 0.85 * texture2D(uRingMap, vec2(across, 0.5)).a;
}

/** How much more or less a slope faces the Sun than level ground. */
float relief(vec3 p, vec2 uv, vec3 sun) {
  vec2 slope = textureLod(uReliefMap, uv, uMapLod).rg * 2.0 - 1.0;
  vec3 east = normalize(vec3(-p.y, p.x, 1e-6));
  vec3 north = cross(p, east);
  // The maps exaggerate heights. Half of that is still plenty along the terminator.
  return 0.55 * (slope.x * dot(east, sun) + slope.y * dot(north, sun));
}

/** Height of the Sun, as a sine, averaged over a day in which the body turns once. */
float dayMean(vec3 p) {
  float across = length(p.xy) * length(uSunBody.xy);
  float along = p.z * uSunBody.z;
  float noonToSunset = acos(clamp(-along / max(across, 1e-5), -1.0, 1.0));
  return max(0.0, (noonToSunset * along + across * sin(noonToSunset)) / 3.14159265359);
}

void main() {
  vec3 p = normalize(vSurface);
  vec2 uv = vec2(atan(p.y, p.x) / 6.28318530718 + 0.5, 0.5 + asin(clamp(p.z, -1.0, 1.0)) / 3.14159265359);
  vec3 surface;
  if (uHasMap) {
    vec3 map = surfaceMap(p, uv);
    // Keep the overall colour of the body and spread the differences around it.
    float grey = dot(map, vec3(0.3333));
    vec3 shade = uMapTint * grey;
    map = max(vec3(grey) + shade * min(uMapChroma, 1.0) + (map - grey - shade) * uMapChroma, 0.0);
    // Dark areas such as deep ocean keep some of their light, or the stretch would turn them black.
    vec3 stretched = map + (dot(map, vec3(0.3333)) - uMapMean) * (uMapContrast - 1.0);
    surface = max(stretched, map * 0.6) * uMapGain;
  } else {
    #ifdef MEASURED_SHAPE
      surface = uPattern == 3 ? uColor : patternColor(vSurface * uGrain);
    #else
      surface = patternColor(p);
    #endif
  }
  float smoothed = 0.0;
#if defined(WEATHER_SATURN)
  surface = polarStorm(p, surface);
#elif defined(WEATHER_MARS)
  vec2 dust = dustAt(p);
  smoothed = dust.y;
  surface = mix(surface, vec3(0.83, 0.54, 0.31) * max(0.62, 0.86 + 0.7 * dust.x), dust.y);
#endif

  vec3 normal = normalize(vNormalWorld);
  vec3 toSun = normalize(uSunPosition);
  vec3 toCamera = normalize(vToCamera);
  float sunHeight = dot(normal, toSun);
  float facing = clamp(dot(normal, toCamera), 0.0, 1.0);
  vec3 noon = vec3(normalize(p.xy + vec2(1e-6, 0.0)) * length(uSunBody.xy), uSunBody.z);
  vec3 sun = normalize(mix(uSunBody, noon, uDayMean));
  float slopes = uHasReliefMap ? relief(p, uv, sun) * (1.0 - smoothed) : 0.0;
  #ifdef MEASURED_SHAPE
    if (uPattern == 3) {
      vec3 metres = vSurface * 1000.0;
      vec3 up = normalize(vUp);
      // Fields of stones, with plains of gravel between them.
      float field = smoothstep(0.35, 0.65, fractalNoise(metres / 55.0));
      vec4 large = stones(metres / 9.0, up, 0.15 + 0.5 * field);
      vec4 small = stones(metres / 3.7, up, 0.25 + 0.5 * field);
      vec3 side = large.w > 0.05 ? large.xyz : small.xyz;
      float grain = valueNoise(metres * 1.1) - 0.5;
      slopes = 0.95 * (dot(side, uSunBody) - dot(up, uSunBody)) + 0.2 * grain;
      float patches = fractalNoise(metres / 80.0 + 3.0);
      surface *= 0.5 + 0.7 * patches + 0.4 * grain + (large.w > 0.05 ? 0.25 : small.w > 0.0 ? 0.14 : 0.0);
      // Rock that lay in the Sun for long is redder than what has rolled over since.
      surface *= mix(vec3(1.05, 0.99, 0.92), vec3(0.96, 1.0, 1.05), smoothstep(0.4, 0.7, patches));
    }
  #endif
  float lit = sunHeight + slopes;
  float glint = 0.0;
  float cloud = 0.0;
  if (uHasCloudMap) {
    vec2 weather = textureLod(uCloudMap, uv, uMapLod).rg;
    cloud = smoothstep(0.12, 0.85, weather.r) * 0.85 * uCloudCover;
    // Sunlight mirrored by the sea, as photographed from orbit.
    float mirror = max(dot(reflect(-toSun, normal), toCamera), 0.0);
    glint = weather.g * (1.0 - cloud) * pow(mirror, 40.0) * 0.8;
    surface = mix(surface, vec3(0.9, 0.93, 0.98), cloud);
  }
  float light = smoothstep(-0.02, 0.06, sunHeight) * pow(max(lit, 0.0), 0.8);
  #ifdef MEASURED_SHAPE
    light *= vSunrise;
  #endif
  if (uDayMean > 0.0) {
    // Exposed longer than a moment, or it would be a third as bright. Darker towards the edge.
    float mean = dayMean(p);
    float exposed = pow(max(mean * (1.0 + slopes), 0.0) * 2.7, 0.8) * (0.3 + 0.7 * sqrt(facing));
    light = mix(light, exposed, uDayMean);
    sunHeight = mix(sunHeight, 2.0 * mean - 0.25, uDayMean);
  }

  // Eclipse geometry uses true sizes even when the body is drawn enlarged.
  vec3 truePoint = vRelative * uShadowScale;
  vec3 tint = vec3(1.0);
  for (int i = 0; i < ${MAX_OCCLUDERS}; i++) {
    float visible = sunVisible(truePoint, uSunPosition, uSunRadius, uOccluders[i]);
    tint *= mix(uUmbraColor, vec3(1.0), visible);
  }
  // Shadows of moons rush by.
  tint = mix(tint, vec3(1.0), uDayMean);
  if (uHasRingMap) light *= ringShadow(p * uRadii, sun);

  // A trace of light keeps the night side readable against space.
  vec3 color = surface * (light * tint * 1.08 + 0.022);
  color += vec3(1.0, 0.9, 0.7) * glint * light * tint;
  if (uHasNightMap) {
    float night = 1.0 - smoothstep(-0.12, 0.05, sunHeight);
    // Blue as in moonlight, just enough to tell land from sea.
    color += surface * vec3(0.045, 0.07, 0.13) * night;
    // Street lamps are orange, and the middle of a large city burns out to a warm white.
    vec2 city = textureLod(uNightMap, uv, max(uMapLod - 0.7, 0.0)).rg;
    vec3 lamps = mix(vec3(1.0, 0.6, 0.24), vec3(1.0, 0.93, 0.76), smoothstep(0.15, 0.6, city.r));
    vec3 glow = lamps * city.r * 2.3 + vec3(1.0, 0.5, 0.16) * city.g * 0.55;
    // Clouds hide part of it and spread the rest. Towards the edge the light crosses more air.
    color += glow * night * uCityLights * (1.0 - 0.5 * cloud) * (0.45 + 0.55 * smoothstep(0.0, 0.5, facing));
    color += uAtmosphere * pow(1.0 - facing, 5.0) * uAtmosphereStrength * 0.12 * night;
  }
  float limb = pow(1.0 - facing, 3.0);
  color += uAtmosphere * limb * uAtmosphereStrength * smoothstep(-0.25, 0.35, sunHeight) * tint;

  gl_FragColor = vec4(color * uPresence, 1.0);
  #include <logdepthbuf_fragment>
}
`;
