import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/** The orbit of a planet whose place on it nobody knows: evenly bright, unlike in lines.ts. */
export const ringFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uStrength;
void main() {
  gl_FragColor = vec4(uColor * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A flat ring from `uInner` to 1, softer at the edges. */
export const zoneFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uInner;
uniform float uStrength;
uniform float uTime;
varying vec3 vSurface;
void main() {
  float r = length(vSurface.xy);
  float share = (r - uInner) / (1.0 - uInner);
  if (share < 0.0 || share > 1.0) discard;
  float edges = smoothstep(0.0, 0.08, share) * smoothstep(1.0, 0.92, share);
  float waves = 0.75 + 0.25 * sin(r * 60.0 - uTime * 0.6);
  // Hot on the inside, cold on the outside.
  vec3 color = mix(vec3(0.2, 0.85, 0.35), vec3(0.12, 0.5, 0.85), smoothstep(0.35, 1.0, share));
  float rim = exp(-share / 0.05) + exp(-(1.0 - share) / 0.05);
  gl_FragColor = vec4(color * uStrength * (0.2 * edges * waves + 0.35 * rim), 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** A ball around the whole shell. Its far side is drawn, so that it works from inside too. */
export const shellVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRay = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/**
 * Gas far around a star. Lengths are in radii of the shell. The light is added up along each line of sight, so the rim is
 * brighter than the middle.
 */
export const shellFragment = /* glsl */ `
precision highp float;
/** Centre of the shell, relative to the camera. */
uniform vec3 uCenter;
/** How far out there is anything to see. */
uniform float uBound;
uniform float uStrength;
/** 0 = lit from inside, 1 = glows by itself. */
uniform float uGlow;
/** 0 = thrown off by a dying star, 1 = wreckage, 2 = a bubble around a new hot star, 3 = swept up by a fast wind. */
uniform int uKind;
/** How brightly a pulsar in the middle feeds the plasma around it. */
uniform float uPulsar;
uniform float uTime;
uniform int uSteps;
varying vec3 vRay;
${noiseGlsl}
${quickNoiseGlsl}
const int CORE_STEPS = 22;
/** How far the ring and the jets of a pulsar reach. */
const float CORE = 0.36;
const vec3 OXYGEN = vec3(0.12, 0.88, 0.7);
const vec3 HYDROGEN = vec3(1.0, 0.2, 0.27);

/** Electrons and positrons from a pulsar: a ring around its equator, ripples that run out to it, and two jets. */
vec3 pulsarWind(vec3 ray, float along, float gap, float shift) {
  if (gap >= CORE * CORE) return vec3(0.0);
  float reach = sqrt(CORE * CORE - gap);
  float from = max(0.0, along - reach);
  float size = (along + reach - from) / float(CORE_STEPS);
  if (size <= 0.0) return vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < CORE_STEPS; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float wide = length(p.xy);
    float high = abs(p.z);
    float patchy = 0.45 + 1.1 * quickNoise(p * 26.0);
    float ring = exp(-(pow(wide - 0.22, 2.0) + high * high) / 0.0016) * patchy;
    float ripples = exp(-high * high / 0.0005) * smoothstep(0.05, 0.085, wide) * (1.0 - smoothstep(0.2, 0.25, wide))
      * pow(0.5 + 0.5 * sin(wide * 150.0 - uTime * 2.2), 3.0);
    // The jets bend a little, and get wider.
    vec2 bend = 0.05 * vec2(sin(high * 14.0 - uTime * 0.4), cos(high * 11.0)) * high * 4.0;
    float jet = length(p.xy - bend) / (0.012 + 0.07 * high);
    float jets = exp(-jet * jet) * smoothstep(0.0, 0.03, high) * (1.0 - smoothstep(0.14, 0.33, high)) * patchy;
    sum += (1.5 * ring + 1.3 * ripples + 1.7 * jets) * size;
  }
  return vec3(0.5, 0.68, 1.25) * sum * 11.0;
}

/** Threads: where noise crosses its middle value. */
float threads(vec3 p, float fine, float width) {
  vec3 bent = p * fine + 2.2 * quickNoise(p * fine * 0.42 + 3.0);
  return 1.0 - smoothstep(0.0, width, abs(quickNoise(bent + 11.0) - 0.5));
}

/** The outer layers of a star like the Sun: a ring of light with knots, rays and a faint halo. */
vec3 planetary(vec3 p, float r, vec3 way) {
  float lumps = quickNoise(way * 3.1 + 4.0) * 0.55 + quickNoise(way * 8.3 + r * 3.0) * 0.45;
  // No shell is perfectly round.
  float edge = r + 0.2 * (quickNoise(way * 1.7 + 9.0) - 0.5) + 0.05 * (quickNoise(way * 6.0) - 0.5);
  float gas = smoothstep(0.5, 0.72, edge) * (1.0 - smoothstep(0.78, 0.95, edge));
  gas *= 0.25 + 1.1 * smoothstep(0.25, 0.8, lumps);
  // Dense knots with tails that point away from the star, as in the Helix and the Ring Nebula.
  float knot = smoothstep(0.7, 0.86, quickNoise(way * 34.0 + 40.0)) * smoothstep(0.4, 0.6, quickNoise(way * 5.0 + 20.0));
  float tail = smoothstep(0.6, 0.66, edge) * exp(-max(edge - 0.66, 0.0) * 5.5);
  // Seen from inside they would only be smudges.
  float knots = knot * tail * uGlow * smoothstep(1.0, 2.2, length(uCenter));
  // Light that gets through between the knots draws rays.
  float rays = smoothstep(0.42, 0.75, quickNoise(way * 11.0 + 71.0));
  float halo = smoothstep(0.85, 1.0, edge) * exp(-(edge - 0.9) * 3.4) * (0.1 + 0.55 * rays * uGlow + 0.35 * lumps);
  halo *= 0.6 + 0.4 * sin(edge * 17.0 + 3.0 * lumps);
  halo *= 1.0 - smoothstep(1.5, 1.95, r);
  // Oxygen glows green further in, hydrogen and nitrogen red further out. Nearest to the star is helium.
  vec3 glowing = mix(OXYGEN, HYDROGEN, smoothstep(0.64, 0.86, edge));
  vec3 inner = mix(vec3(0.26, 0.42, 1.0), OXYGEN, smoothstep(0.1, 0.6, r)) * 0.17 * (1.0 - smoothstep(0.45, 0.85, r));
  vec3 dusty = vec3(0.6, 0.34, 0.18) * 0.55;
  vec3 seen = mix(dusty, glowing, uGlow) * gas + inner * (0.3 + 0.7 * uGlow);
  seen += vec3(1.0, 0.46, 0.24) * knots * 2.2;
  return seen + mix(dusty * 0.5, vec3(0.9, 0.2, 0.3) * 0.55, uGlow) * halo;
}

/** What an exploded star has thrown out, behind the front of its blast. */
vec3 wreckage(vec3 p, float r, vec3 way) {
  float edge = r + 0.14 * (quickNoise(way * 1.9 + 9.0) - 0.5);
  float web = threads(p, 5.5, 0.075);
  float fine = threads(p + 0.31, 12.0, 0.09);
  float knots = 0.35 + 1.3 * quickNoise(p * 9.0);
  float bulk = smoothstep(0.26, 0.66, edge) * (1.0 - smoothstep(0.72, 0.82, edge));
  // Each part of the star flies its own way: oxygen, silicon and sulphur, and lumps of iron that get ahead.
  float mixed = quickNoise(p * 2.1 + 5.0);
  vec3 hues = mix(vec3(0.2, 0.92, 0.6), vec3(1.0, 0.4, 0.12), smoothstep(0.4, 0.56, mixed));
  hues = mix(hues, vec3(0.95, 0.24, 0.62), smoothstep(0.62, 0.74, mixed));
  float lead = smoothstep(0.66, 0.82, quickNoise(way * 3.4 + 60.0)) * smoothstep(0.6, 0.75, edge) * (1.0 - smoothstep(0.86, 0.94, edge));
  vec3 inner = vec3(0.22, 0.4, 1.0) * 0.26 * (1.0 - smoothstep(0.1, 0.7, edge));
  vec3 seen = hues * (web * knots * 2.0 + 0.7 * fine * knots + 0.1) * bulk + inner;
  seen += vec3(0.78, 0.42, 1.0) * lead * (0.25 + 1.3 * fine) * knots;
  // The front of the blast: thin, blue, and broken up.
  float front = exp(-pow((edge - 0.95) / 0.017, 2.0));
  return seen + vec3(0.34, 0.6, 1.15) * front * (0.35 + 1.5 * threads(way * 1.7, 4.0, 0.16));
}

/** Gas that a hot young star lights up, inside a rim of dust that it has pushed together. */
vec3 bubble(vec3 p, float r, vec3 way) {
  float rough = 0.6 * quickNoise(way * 2.1 + 30.0) + 0.3 * quickNoise(way * 5.3 + 7.0) + 0.1 * quickNoise(way * 13.0);
  // It opens to the side where the cloud was thin.
  float open = smoothstep(0.35, 0.95, dot(way, normalize(vec3(0.5, -0.62, 0.6))));
  float wall = 0.62 + 0.3 * rough + 0.25 * open;
  // Fingers of dust in the shadow of dense lumps point at the star.
  float finger = smoothstep(0.62, 0.78, quickNoise(way * 7.5 + 90.0));
  wall -= 0.17 * finger * (1.0 - open);
  float off = r - wall;
  float web = threads(p, 6.0, 0.1);
  float cloudy = quickNoise(p * 4.0 + 2.0 * quickNoise(p * 2.0)) * 0.7 + 0.3 * quickNoise(p * 11.0);
  float inside = smoothstep(0.02, -0.05, off);
  float hollow = smoothstep(0.1, 0.42, r);
  // Brightest where the light eats into the wall.
  float skin = exp(-pow((off + 0.025) / 0.035, 2.0));
  vec3 seen = mix(OXYGEN * 0.9, HYDROGEN, smoothstep(0.3, 0.75, r / wall)) * inside * hollow * (0.05 + 0.42 * smoothstep(0.35, 0.8, cloudy) + 0.22 * web);
  seen += vec3(1.0, 0.45, 0.32) * skin * (0.3 + 1.3 * cloudy) * (1.0 - 0.75 * open);
  float dust = smoothstep(-0.01, 0.04, off) * exp(-max(off, 0.0) * 7.0) * (1.0 - 0.8 * open);
  seen += vec3(0.62, 0.27, 0.13) * dust * (0.1 + 1.0 * cloudy * cloudy + 0.4 * web);
  return seen * (1.0 - smoothstep(1.15, 1.38, r));
}

/** Gas that a giant had lost, caught up by the fast wind of its bare core. */
vec3 sweptUp(vec3 p, float r, vec3 way) {
  float edge = r + 0.18 * (quickNoise(way * 2.2 + 13.0) - 0.5);
  float web = threads(p, 6.5, 0.1);
  float fine = threads(p * 1.0 + 0.7, 14.0, 0.12);
  float clumps = smoothstep(0.35, 0.75, quickNoise(way * 5.0 + 2.0));
  float ring = smoothstep(0.66, 0.84, edge) * (1.0 - smoothstep(0.88, 0.95, edge));
  vec3 seen = mix(HYDROGEN, vec3(1.0, 0.5, 0.2), 0.7 * clumps) * ring * (0.06 + 1.7 * web * (0.3 + clumps) + 0.8 * fine * clumps);
  float skin = exp(-pow((edge - 0.96) / 0.03, 2.0));
  seen += OXYGEN * skin * (0.3 + 0.5 * web);
  return seen + vec3(0.2, 0.4, 0.95) * 0.1 * (1.0 - smoothstep(0.1, 0.85, edge));
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float gap = dot(uCenter, uCenter) - along * along;
  if (gap >= uBound * uBound) discard;
  float reach = sqrt(uBound * uBound - gap);
  float from = max(0.0, along - reach);
  float size = (along + reach - from) / float(uSteps);
  if (size <= 0.0) discard;
  // Starting each line of sight elsewhere hides the steps.
  float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uSteps; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = length(p);
    vec3 way = p / max(r, 1e-4);
    vec3 seen;
    if (uKind == 0) seen = planetary(p, r, way);
    else if (uKind == 1) seen = wreckage(p, r, way);
    else if (uKind == 2) seen = bubble(p, r, way);
    else {
      // Longer than wide, as the Crescent Nebula is.
      vec3 q = p * vec3(1.0, 1.25, 1.35);
      float s = length(q);
      seen = sweptUp(q, s, q / max(s, 1e-4));
    }
    sum += seen * size;
  }
  // From inside, a thin shell is only a faint haze. The other kinds are filled, and there is much to fly past.
  sum *= mix(uKind == 1 || uKind == 2 ? 0.6 : 0.22, 1.0, smoothstep(0.5, 1.7, length(uCenter)));
  if (uPulsar > 0.0) sum += pulsarWind(ray, along, gap, shift) * uPulsar;
  gl_FragColor = vec4(sum * uStrength, 1.0);
}
`;

/**
 * Plasma that streams away from a star. Lengths are in radii of the star, and the light is added up along each
 * line of sight, as in the shell above.
 */
export const windFragment = /* glsl */ `
precision highp float;
/** Middle of the star, relative to the camera. */
uniform vec3 uCenter;
/** How far out it is drawn. */
uniform float uReach;
/** The thin, fast wind of a hot star, and the cool, slow one of a giant. */
uniform float uFast;
uniform float uSlow;
uniform float uTime;
uniform vec3 uTint;
/** Clouds that a supergiant throws out: the way they go, and how much of their time is over, 0 to 1. */
uniform vec4 uClouds[3];
uniform float uThrown;
varying vec3 vRay;
${noiseGlsl}
${quickNoiseGlsl}
const int STEPS = 11;

/** Clumps that move outwards without changing their pattern: noise over the sphere, for one shell after another. */
float clumps(vec3 way, float fine, float shell) {
  float at = floor(shell);
  float next = shell - at;
  // Numbers that stay small, however long it runs.
  float seed = mod(at, 97.0);
  return mix(quickNoise(way * fine + 7.3 * seed), quickNoise(way * fine + 7.3 * mod(seed + 1.0, 97.0)),
    next * next * (3.0 - 2.0 * next));
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float gap = dot(uCenter, uCenter) - along * along;
  if (gap >= uReach * uReach) discard;
  float reach = sqrt(uReach * uReach - gap);
  float from = max(0.0, along - reach);
  float to = along + reach;
  // The star hides what is behind it.
  if (gap < 1.0 && along > 0.0) to = min(to, along - sqrt(1.0 - gap));
  float size = (to - from) / float(STEPS);
  if (size <= 0.0) discard;
  float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
  vec3 cool = mix(vec3(0.75, 0.16, 0.05), uTint, 0.35);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = max(length(p), 1.0);
    vec3 way = p / r;
    float ends = 1.0 - smoothstep(0.45 * uReach, uReach, r);
    if (uFast > 0.0) {
      float lump = clumps(way, 11.0, r * 1.5 - uTime * 2.6);
      float streak = valueNoise(way * 24.0 + 3.0);
      float body = 0.03 + 1.5 * smoothstep(0.42, 0.85, 0.7 * lump + 0.4 * streak);
      sum += uTint * uFast * ends * pow(r, -1.6) * body * size;
    }
    if (uSlow > 0.0) {
      // Torn into wisps: noise that is bent by noise.
      float bent = quickNoise(way * 2.7 + vec3(0.7 * r, 9.0, uTime * 0.06));
      float wisp = clumps(way + 0.55 * bent, 5.2, r * 1.7 - uTime * 0.2);
      float body = 0.02 + 1.25 * smoothstep(0.42, 0.85, 0.72 * wisp + 0.36 * bent);
      sum += cool * uSlow * ends * pow(r, -1.4) * body * size;
    }
    if (uThrown > 0.0) {
      for (int k = 0; k < 3; k++) {
        float age = uClouds[k].w;
        vec3 off = p - uClouds[k].xyz * (0.95 + 3.2 * age);
        float near = length(off) / (0.32 + 1.15 * age);
        if (near >= 1.0) continue;
        vec3 at = p * (3.2 - 1.6 * age) + 9.0 * float(k) - uClouds[k].xyz * uTime * 0.12;
        float rough = 0.6 * valueNoise(at) + 0.36 * valueNoise(at * 2.3 + 17.1);
        float body = smoothstep(0.1, 0.55, rough * (1.35 - near));
        vec3 glow = mix(vec3(1.3, 0.55, 0.14), vec3(0.7, 0.16, 0.05), smoothstep(0.0, 0.5, age));
        sum += glow * uThrown * body * smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.5) * 1.5 * size;
      }
    }
  }
  gl_FragColor = vec4(sum, 1.0);
}
`;

/**
 * What happens right above the surface of a star that swells or shrinks: tongues of gas that rise, fronts that run
 * outwards, and streams that sink back. Lengths are in radii of the star.
 */
export const mantleFragment = /* glsl */ `
precision highp float;
/** Middle of the star, relative to the camera. */
uniform vec3 uCenter;
/** How far out it is drawn. */
uniform float uReach;
uniform float uRise;
uniform float uSink;
/** How far the gas has come since it began to rise and to sink. */
uniform vec2 uFlow;
uniform float uTime;
uniform vec3 uHot;
uniform vec3 uCool;
uniform int uSteps;
varying vec3 vRay;
${noiseGlsl}
${quickNoiseGlsl}

/** Turns the grid of the noise away from the view, where its squares would show. */
const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);

/** A pattern on the sphere that moves outwards or inwards as a whole, without changing. */
float moving(vec3 way, float fine, float shell) {
  float at = floor(shell);
  float next = shell - at;
  return mix(quickNoise(way * fine + 7.3 * mod(at, 97.0)), quickNoise(way * fine + 7.3 * mod(at + 1.0, 97.0)),
    next * next * (3.0 - 2.0 * next));
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float gap = dot(uCenter, uCenter) - along * along;
  if (gap >= uReach * uReach) discard;
  float reach = sqrt(uReach * uReach - gap);
  float from = max(0.0, along - reach);
  float to = along + reach;
  // The star hides what is behind it.
  if (gap < 1.0 && along > 0.0) to = min(to, along - sqrt(1.0 - gap));
  // The way to the surface is short, and little of it is shown.
  int steps = gap < 0.74 ? uSteps / 3 : uSteps;
  float size = (to - from) / float(steps);
  if (size <= 0.0) discard;
  float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < steps; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = max(length(p), 1.0);
    vec3 way = TURN * p / r;
    float high = r - 1.0;
    float ends = 1.0 - smoothstep(0.6, 1.0, high / (uReach - 1.0));
    // Some parts of the surface are livelier than others.
    float place = quickNoise(way * 2.3 + vec3(uTime * 0.05, 40.0, 7.0));
    if (uRise > 0.0) {
      vec3 bent = way + 0.16 * place;
      float wide = moving(bent, 8.0, r * 1.6 - uFlow.x);
      // Most of the way there is nothing, and nothing more to work out.
      if (wide > 0.36) {
        float tall = 0.05 + 0.5 * smoothstep(0.35, 0.8, place);
        // Threads: where noise crosses its middle value.
        float thread = 1.0 - smoothstep(0.0, 0.2, abs(moving(bent + 0.06 * wide, 19.0, r * 1.9 - 1.3 * uFlow.x) - 0.5));
        float body = (0.16 + thread) * smoothstep(0.36, 0.66, wide) * exp(-high / tall);
        // Fronts run ahead, uneven and broken up.
        float wave = fract(high * 1.3 - 0.45 * uFlow.x + 0.55 * place);
        float front = exp(-pow((wave - 0.5) / 0.05, 2.0)) * exp(-high * 1.9) * smoothstep(0.42, 0.72, wide) * (0.35 + thread);
        vec3 glow = mix(uHot, uCool, smoothstep(0.0, 0.7, high));
        sum += glow * uRise * ends * (2.3 * body + 1.1 * front) * size;
      }
    }
    if (uSink > 0.0) {
      // Long and thin, since the lower end falls ahead of the upper one.
      float strand = 0.65 * moving(way, 13.0, r * 0.9 + 0.8 * uFlow.y) + 0.3 * (place - 0.5);
      if (strand > 0.25) {
        strand += 0.35 * moving(way, 27.0, r * 1.7 + 1.5 * uFlow.y);
        float body = smoothstep(0.52, 0.76, strand) * exp(-high * 1.7);
        // It lights up where it comes down.
        float landing = body * exp(-high / 0.07);
        sum += (mix(uHot, uCool, smoothstep(0.0, 0.4, high)) * 1.5 * body + uHot * 1.6 * landing) * uSink * ends * size;
      }
    }
  }
  // In front of the star it stays thin, so that the surface and its edge can be made out.
  float over = along > 0.0 ? 1.0 - smoothstep(0.86, 1.04, sqrt(max(gap, 0.0))) : 0.0;
  gl_FragColor = vec4(sum * mix(0.85, 0.22, over), 1.0);
}
`;

/** A cone of radio waves, which nobody could really see from the side. */
export const beamVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying float vAlong;
varying vec3 vNormalWorld;
varying vec3 vRelative;
void main() {
  vAlong = position.y;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = mat3(modelMatrix) * normal;
  vRelative = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const beamFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uLength;
uniform float uStrength;
varying float vAlong;
varying vec3 vNormalWorld;
varying vec3 vRelative;
void main() {
  // Soft at the edges of the cone, and fading outwards.
  float facing = pow(abs(dot(normalize(vNormalWorld), normalize(vRelative))), 1.7);
  float fade = pow(1.0 - vAlong / uLength, 1.4);
  gl_FragColor = vec4(vec3(0.45, 0.62, 1.0) * facing * fade * 0.75 * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;
