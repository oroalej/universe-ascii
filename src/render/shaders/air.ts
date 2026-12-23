import { quickNoiseGlsl } from '@/render/shaders/common.ts';

export const CLOUD_LAYERS = 3;

/** A ball around the camera, large enough that all of a craft is inside. */
export const airVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vWay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWay = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

/**
 * Sunlight that the air scatters once on its way, added up along each line of sight, with thin layers of clouds in
 * between. Heights and lengths are in km.
 */
export const airFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uRadius;
/** Height of the camera, and the way up there. */
uniform float uHeight;
uniform vec3 uUp;
uniform vec3 uSun;
uniform float uTop;
/** Light that each km scatters at the ground, by the air and by its haze, and the heights over which both thin out. */
uniform vec3 uAir;
uniform vec3 uHaze;
uniform vec2 uFall;
/** The haze is as thick up to here as at the ground. */
uniform float uHazeFlat;
uniform float uForward;
uniform float uExposure;
/** Light from all sides, which has been scattered many times. */
uniform vec3 uAround;
/** Share of the light that the haze throws back, by its colours. It swallows the rest. */
uniform vec3 uThrown;
uniform float uStrength;
/** For the clouds: the axes of the ground at a place, and the camera from there. */
uniform mat3 uSite;
uniform vec3 uFromSite;
uniform float uClouds;
/** Height, share of the sky, clumps per km and thickness of each layer. */
uniform vec4 uLayers[${CLOUD_LAYERS}];
varying vec3 vWay;
${quickNoiseGlsl}

/** Air on the way to the Sun, in scale heights at the ground, after Schüler, "An approximation to the Chapman grazing incidence function". */
float airTo(float radius, float height, float toSun) {
  float x = radius + height;
  float c = sqrt(1.5708 * x);
  if (toSun >= 0.0) return c / (c * toSun + 1.0) * exp(-height);
  float low = sqrt(1.0 - toSun * toSun) * x;
  return 2.0 * sqrt(1.5708 * low) * exp(min(60.0, radius - low)) - c / (1.0 - c * toSun) * exp(-height);
}

float hazeAt(float height) {
  return exp(-max(0.0, height - uHazeFlat) / uFall.y);
}

/** Sunlight that is left at a height, by its colours. */
vec3 sunlight(float height, float toSun) {
  float air = uFall.x * airTo(uRadius / uFall.x, height / uFall.x, toSun);
  // Haze that is even up to some height and thins out above it.
  float haze = uFall.y * airTo((uRadius + uHazeFlat) / uFall.y, max(0.0, height - uHazeFlat) / uFall.y, toSun);
  haze += max(0.0, uHazeFlat - height) / max(toSun, 0.12);
  return exp(-uAir * air - uHaze * 1.1 * haze);
}

float cloud(vec2 at, vec4 layer) {
  vec3 p = vec3(at * layer.z, layer.x);
  float n = quickFractalNoise(p + 0.6 * quickNoise(p * 0.37)) / 0.94;
  float large = quickNoise(p * 0.23 + 9.0);
  float edge = mix(0.74, 0.3, layer.y);
  return smoothstep(edge, edge + 0.16, n + 0.25 * (large - 0.5));
}

void main() {
  vec3 way = normalize(vWay);
  float up = dot(way, uUp);
  float around = uRadius + uHeight;
  float half_ = around * up;
  // To the ground, if it is in the way, and to the top of the air.
  float over = uHeight * (2.0 * uRadius + uHeight);
  float inGround = half_ * half_ - over;
  // The ground is made of flat pieces and ends a little below the true horizon, so the sky reaches down to there.
  bool low = -up - sqrt(max(over, 0.0)) / around > 0.005;
  float ground = low && inGround > 0.0 ? over / (-half_ + sqrt(inGround)) : 1e9;
  float under = (uTop - uHeight) * (2.0 * uRadius + uTop + uHeight);
  float inAir = half_ * half_ + under;
  if (inAir <= 0.0) discard;
  float root = sqrt(inAir);
  float from = under > 0.0 ? 0.0 : -half_ - root;
  float to = min(ground, -half_ + root);
  // Not the air behind somebody above it who looks away.
  if (to <= max(from, 0.0)) discard;

  float mu = dot(way, uSun);
  float rayleigh = 0.0596831 * (1.0 + mu * mu);
  float g = uForward;
  float mie = 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));

  vec3 light = vec3(0.0);
  vec3 left = vec3(1.0);
  const int STEPS = 14;
  float at = from;
  float whole = to - from;
  // The air is thickest close to the camera, or half way if it is above all of it.
  bool inside = under > 0.0;
  for (int i = 1; i <= STEPS; i++) {
    float s = float(i) / float(STEPS);
    float next = from + whole * (inside ? s * s : s);
    float middle = 0.5 * (at + next);
    float step_ = next - at;
    float rise = middle * (2.0 * half_ + middle);
    float height = uHeight + rise / (around + sqrt(around * around + rise));
    height = max(height, 0.0);
    float toSun = (around * dot(uUp, uSun) + middle * mu) / (uRadius + height);
    vec3 sun = sunlight(height, toSun);
    float air = exp(-height / uFall.x);
    float haze = hazeAt(height);
    vec3 thick = uAir * air + uHaze * 1.1 * haze;
    vec3 scattered = uAir * air * (rayleigh * sun + uAround * 0.0796) + uHaze * uThrown * haze * (mie * sun + uAround * 0.0796);
    vec3 pass = exp(-thick * step_);
    light += left * scattered * (1.0 - pass) / max(thick, vec3(1e-9));
    if (uClouds > 0.0) {
      for (int k = 0; k < ${CLOUD_LAYERS}; k++) {
        vec4 layer = uLayers[k];
        // Where the line of sight goes through the layer, on this part of the way.
        float below = (layer.x - uHeight) * (2.0 * uRadius + layer.x + uHeight);
        float through = half_ * half_ + below;
        if (through < 0.0) continue;
        float far = below > 0.0 ? -half_ + sqrt(through) : -half_ - sqrt(through);
        if (far <= at || far > next || far <= 0.0) continue;
        vec3 place = uSite * way * far + uFromSite;
        float spread = far * fwidth(dot(way, vec3(0.6, 0.7, 0.4))) * layer.z;
        float cover = cloud(place.xy, layer);
        float beside = cloud(place.xy + (uSite * uSun).xy * layer.w, layer);
        float soft = uClouds * (1.0 - smoothstep(60.0, 260.0, length(place.xy))) * (1.0 - 0.7 * smoothstep(0.5, 4.0, spread));
        float hidden = cover * soft * (layer.y > 0.6 ? 0.22 : 0.92);
        float shade = up > 0.0 ? 0.62 : 0.45 + 0.55 * clamp(1.0 - 0.75 * beside + 0.4 * (1.0 - cover), 0.0, 1.0);
        vec3 white = (sun * shade + uAround) * 0.085;
        light += left * hidden * white;
        left *= 1.0 - hidden;
      }
    }
    left *= pass;
    at = next;
  }
  vec3 seen = 1.0 - exp(-light * uExposure);
  float bright = max(seen.r, max(seen.g, seen.b));
  // A bright sky hides the stars behind it.
  float hides = max(1.0 - dot(left, vec3(0.3333)), ground < 1e8 ? 0.0 : smoothstep(0.0, 0.35, bright));
  gl_FragColor = vec4(seen * uStrength, clamp(hides, 0.0, 1.0) * uStrength);
  #include <logdepthbuf_fragment>
}
`;
