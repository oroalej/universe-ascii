/**
 * The dusty air of Mars, for a camera inside of it. The same lines of code draw the sky and the haze in front of the
 * ground, so the two meet at the horizon without an edge. The gas itself, at 6 mbar, scatters next to nothing.
 *
 * Pressure: 6.36 mbar on average, 4 to 8.7 with the seasons (NASA, Mars Fact Sheet).
 * Height over which the dust thins out: 11.1 km ("Interactive Visualization of Atmospheric Effects for Celestial
 * Bodies", arXiv 2010.03534).
 * How much light it takes away, straight up: 0.4 to over 1.25 at the rover Curiosity ("Dust particle size and optical
 * depth on Mars retrieved by the MSL Navigation Cameras", arXiv 1905.01073). 0.5 stands for a clear day.
 * Share of the light that it throws on: worked out from the scattering and the absorption at 680, 550 and 440 nm in
 * Schneegans et al. 2024, Computer Graphics Forum, doi 10.1111/cgf.15010.
 * Why the sky is blue around a low Sun: the dust throws blue light more strongly ahead (Ehlers et al. 2014,
 * Applied Optics 53, 1808). Over all colours its forward share is 0.67 (arXiv 1905.01074).
 * Chosen by eye: how that share differs between the colours, the light that was thrown on more than once, and how
 * bright all of it is drawn.
 */
export const marsDustGlsl = /* glsl */ `
/** Radius of the ball under the air, km, and up to where there is dust worth drawing. */
const float MARS_BALL = 3389.5;
const float DUST_TOP = 110.0;
/** The dust thins out over this height, km, and hides this much per km at the ground, in all colours alike. */
const float DUST_FALL = 11.1;
const float DUST_THICK = 0.5 / DUST_FALL;
/** Share of the light that a grain throws on, by its colours. It swallows the rest, most of all of the blue. */
const vec3 DUST_THROWN = vec3(0.96, 0.83, 0.69);
/** How narrow the beam is that a grain throws ahead. Blue light stays closest to the Sun. */
const vec3 DUST_AHEAD = vec3(0.62, 0.7, 0.84);
/** Light that has been thrown on more than once, or up from the ground, as a share of the sunlight. */
const vec3 DUST_AROUND = vec3(0.44, 0.26, 0.18);

/**
 * Dust on the way to the Sun, as a share of that straight up from the ground, after Schüler, "An approximation to the
 * Chapman grazing incidence function". thin is how much there is at this height, as a share of that at the ground.
 */
float dustTo(float height, float thin, float toSun) {
  float x = (MARS_BALL + height) / DUST_FALL;
  float c = sqrt(1.5708 * x);
  if (toSun >= 0.0) return c / (c * toSun + 1.0) * thin;
  float low = sqrt(1.0 - toSun * toSun) * x;
  return 2.0 * sqrt(1.5708 * low) * exp(min(60.0, MARS_BALL / DUST_FALL - low)) - c / (1.0 - c * toSun) * thin;
}

/** How much more light goes this way than on average, for an angle with this cosine. An eye holds back the glare. */
vec3 dustPhase(float mu) {
  vec3 g = DUST_AHEAD;
  vec3 ahead = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, vec3(1.5));
  return pow(0.86 * ahead + 0.14, vec3(0.45));
}

/**
 * Light that the dust throws towards the camera on a stretch of a line of sight, and in w how much of what is behind it
 * gets through. height is that of the camera and rise the sine of the way above level, all lengths in km.
 */
vec4 dustAlong(float height, float rise, float sunHeight, float mu, float from, float to) {
  float around = MARS_BALL + height;
  float half_ = around * rise;
  vec3 phase = dustPhase(mu) * DUST_THROWN;
  // More steps close to the camera, where the dust is thickest for whoever is inside of it.
  float even = smoothstep(0.0, 60.0, height);
  vec3 many = DUST_THROWN * DUST_AROUND;
  vec3 light = vec3(0.0);
  float left = 1.0;
  float at = from;
  for (int i = 1; i <= 8; i++) {
    float share = float(i) / 8.0;
    float next = from + (to - from) * share * mix(share, 1.0, even);
    float middle = 0.5 * (at + next);
    float up = middle * (2.0 * half_ + middle);
    float here = max(height + up / (around + sqrt(around * around + up)), 0.0);
    float toSun = (around * sunHeight + middle * mu) / (MARS_BALL + here);
    float thin = exp(-here / DUST_FALL);
    float pass = exp(-DUST_THICK * thin * (next - at));
    float sun = exp(-DUST_THICK * DUST_FALL * dustTo(here, thin, toSun));
    // The light that has gone from grain to grain fades with the Sun, but not as soon as that itself.
    light += left * (1.0 - pass) * (phase * sun + many * smoothstep(-0.16, 0.34, toSun));
    left *= pass;
    at = next;
  }
  return vec4(light, left);
}

/**
 * Colours on the screen for that light, to a camera at this height, km. The eye gets used to the twilight, but not where
 * it still sees far into the day. A low Sun keeps more of the colour of the glow around it.
 */
vec3 dustSeen(vec3 light, float sunHeight, float height) {
  float low = (1.0 - smoothstep(-0.04, 0.3, sunHeight)) * (1.0 - smoothstep(4.0, 40.0, height));
  light *= 1.6 * pow(3.4, low);
  float most = max(light.r, max(light.g, light.b));
  vec3 kept = light * (1.0 - exp(-most)) / max(most, 1e-5);
  return mix(1.0 - exp(-light), kept, 0.2 + 0.6 * low);
}
`;

/** Low hills around the site: km to the east and north, radius and height. All of them are made up. */
const HILLS: readonly (readonly [number, number, number, number])[] = [
  [-19, 21, 4.6, 0.42],
  [-25, 15, 3.6, 0.3],
  [-12, 27, 5.2, 0.34],
  [24, 24, 5.5, 0.46],
  [31, 13, 4.2, 0.36],
  [27, -22, 5, 0.32],
  [-30, -17, 6, 0.44],
];
export const marsHillsGlsl = /* glsl */ `
const vec4 HILLS[${HILLS.length}] = vec4[${HILLS.length}](${HILLS.map((hill) => `vec4(${hill.map((value) => value.toFixed(2)).join(', ')})`).join(', ')});
/** Of their shaded sides, as on the ground there. */
const vec3 HILL_COLOR = vec3(0.4, 0.25, 0.16);
`;

/** The sky of Mars around the camera, down to the horizon. It is far behind the ground and everything on it. */
export const marsSkyFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uUp;
uniform vec3 uSun;
/** Height of the camera, km. */
uniform float uHeight;
uniform float uStrength;
/** Cosine of half the width of the Sun, as it is drawn. */
uniform float uSunEdge;
/** Turns the axes of the scene to east, north and up at the site, and the place of the camera from there, km. */
uniform mat3 uSite;
uniform vec2 uFromSite;
varying vec3 vWay;
${marsDustGlsl}
${marsHillsGlsl}

void main() {
  vec3 way = normalize(vWay);
  float around = MARS_BALL + uHeight;
  // The ground hides whatever is lower than the horizon, except where its flat pieces end a little too soon.
  float level = -sqrt(uHeight * (2.0 * MARS_BALL + uHeight)) / around;
  float rise = dot(way, uUp);
  if (rise < level - 0.015) discard;
  rise = max(rise, level);
  float half_ = around * rise;
  float under = (DUST_TOP - uHeight) * (2.0 * MARS_BALL + DUST_TOP + uHeight);
  float inside = half_ * half_ + under;
  if (inside <= 0.0) discard;
  float root = sqrt(inside);
  float from = under > 0.0 ? 0.0 : -half_ - root;
  float to = -half_ + root;
  if (to <= max(from, 0.0)) discard;
  float sunHeight = dot(uUp, uSun);
  // Low hills behind the horizon, which only whoever is close to the ground sees against the sky.
  bool hill = false;
  if (uHeight < 0.6 && rise < 0.05) {
    vec2 ahead = normalize((uSite * way).xy);
    for (int i = 0; i < HILLS.length(); i++) {
      vec2 there = HILLS[i].xy - uFromSite;
      float far = dot(there, ahead);
      if (far < 4.0) continue;
      float beside = there.x * ahead.y - there.y * ahead.x;
      float share = beside / HILLS[i].z;
      float high = HILLS[i].w * exp(-share * share) * (0.8 + 0.12 * sin(beside * 2.1 + float(i) * 2.0) + 0.05 * sin(beside * 6.3 + float(i)));
      if ((high - uHeight - far * far / (2.0 * MARS_BALL)) / far > rise && far < to) {
        to = far;
        hill = true;
      }
    }
  }
  vec4 dust = dustAlong(uHeight, rise, sunHeight, dot(way, uSun), from, to);
  vec3 seen = dustSeen(dust.rgb, sunHeight, uHeight);
  if (hill) seen += dust.w * HILL_COLOR * (0.15 + 0.85 * smoothstep(-0.02, 0.6, sunHeight));
  // A bright sky hides the stars behind it.
  float hides = hill ? 1.0 : max(1.0 - dust.w, smoothstep(0.0, 0.35, max(seen.r, seen.b)));
  // The Sun itself is so bright that it shines through a lot of dust, and blinds the eye to all that there is on it.
  if (!hill && dot(way, uSun) > uSunEdge) {
    hides = smoothstep(0.0, 0.1, 1.0 - dust.w);
    seen = mix(seen, vec3(0.95, 0.97, 1.0) * hides, 1.0 - exp(-2e4 * dust.w));
  }
  gl_FragColor = vec4(seen * uStrength, clamp(hides, 0.0, 1.0) * uStrength);
  #include <logdepthbuf_fragment>
}
`;
