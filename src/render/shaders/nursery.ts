import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/**
 * Where a star is born: a cloud that falls in, a disc, two jets, and gas that falls onto the star. Lengths are in units of
 * the usual disc, 100 au, and the poles of the disc are on z. The cloud is added up along each line of sight, with
 * most of the steps near its middle; disc and jets are worked out where the line of sight meets them.
 *
 * The result covers what is behind it: `gl_FragColor.a` is how much of that light the dust takes away.
 */
export const nurseryFragment = /* glsl */ `
precision highp float;
/** The star, relative to the camera, and its radius as it is drawn. */
uniform vec3 uCenter;
uniform float uStar;
/** Radius of the cloud, how much of it is left, how far it has fallen in, and how wide the jets have opened it. */
uniform float uCloud;
uniform float uDust;
uniform float uPacked;
uniform float uOpened;
/** Radius of the disc and of the hole in its middle, how much of it is left, and how deep its gaps are. */
uniform float uDisc;
uniform float uEdge;
/** Where dust evaporates, 0 for nowhere, and where water freezes. */
uniform float uRim;
uniform float uSnow;
uniform float uGas;
uniform float uGaps;
/** Length and strength of the jets. */
uniform float uReach;
uniform float uJets;
uniform float uStreams;
/** How strongly the light in the middle shows in the dust around it. */
uniform float uLit;
uniform float uTime;
uniform int uSteps;
varying vec3 vRay;
${noiseGlsl}
${quickNoiseGlsl}
const float BEYOND = 1e9;

/** Noise on the disc that turns faster further in. Each ring of it turns as a whole, and blends into the next. */
float ringNoise(float angle, float wide, float fine) {
  float ring = log(wide) * 2.2;
  float at = floor(ring);
  float next = ring - at;
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float own = at + float(i);
    float turned = angle - uTime * 0.16 * exp(-0.68 * (own - 2.2 * log(uDisc) + 2.0) * 0.35);
    vec3 p = vec3(cos(turned) * 2.6, sin(turned) * 2.6, log(wide) * fine);
    float share = i == 0 ? 1.0 - next : next;
    sum += share * (0.65 * quickNoise(p + 7.0 * mod(own, 7.0)) + 0.35 * quickNoise(p * 2.7 + 11.0));
  }
  return sum;
}

/** A dark ring in the disc, swept clean by a young planet. */
float gap(float share, float at, float width) {
  float off = (share - at) / width;
  return 1.0 - uGaps * 0.92 * exp(-off * off);
}

/** Light and cover of the disc where the line of sight goes through it. */
vec4 disc(vec3 p, float slant) {
  float wide = length(p.xy);
  if (wide > 1.25 * uDisc || wide < 0.7 * uEdge) return vec4(0.0);
  float share = wide / uDisc;
  float angle = atan(p.y, p.x);
  float lumps = ringNoise(angle, wide, 9.0);
  // Arms wind through a disc that is still being fed.
  float arms = 0.5 + 0.5 * sin(2.0 * angle + 7.0 * log(wide) - uTime * 0.25);
  float body = smoothstep(0.7 * uEdge, 1.1 * uEdge, wide) * (1.0 - smoothstep(0.72, 1.15, share + 0.25 * (lumps - 0.5)));
  body *= mix(0.55 + 0.75 * arms, 1.0, uGaps) * (0.35 + 1.25 * lumps);
  body *= gap(share, 0.13, 0.022) * gap(share, 0.32, 0.045) * gap(share, 0.64, 0.045) * gap(share, 0.74, 0.03);
  // Fine rings between them.
  body *= 1.0 - 0.35 * uGaps * (0.5 + 0.5 * sin(share * 95.0));
  float dust = uRim > 0.0 ? smoothstep(0.93, 1.05, wide / uRim) : 1.0;
  float ice = smoothstep(0.94, 1.05, wide / uSnow);
  // Hot and yellow near the star, dull red far out. Its colour goes with the distance, so that one can tell how close one is.
  float heat = uRim > 0.0
    ? 0.42 * clamp(log(uDisc / wide) / log(uDisc / uSnow), 0.0, 1.0) + 0.58 * clamp(log(uSnow / wide) / log(uSnow / uRim), 0.0, 1.0)
    : clamp(-log(max(share, 1e-5)) / 5.5, 0.0, 1.0);
  vec3 tone = mix(vec3(0.86, 0.2, 0.09), vec3(1.0, 0.5, 0.14), smoothstep(0.0, 0.35, heat));
  tone = mix(tone, vec3(1.0, 0.66, 0.27), smoothstep(0.35, 1.0, heat));
  float cover = 1.0 - exp(-uGas * body * 1.5 / max(slant, 0.18));
  float shade = 0.5 + 0.45 * heat + 0.35 * lumps;
  if (uRim > 0.0) {
    // Ice makes up most of the solid matter, so there is less to see where it is gone.
    shade *= mix(0.66, 1.0, ice);
    // The edge of the dust gets the full light of the star, and stands up a little.
    float bright = exp(-pow((wide / uRim - 1.07) / 0.09, 2.0));
    shade += 0.75 * bright * (0.7 + 0.6 * lumps);
    tone = mix(tone, vec3(1.0, 0.86, 0.62), 0.85 * bright);
    // Further in there is only thin gas, in streaks.
    float streaks = ringNoise(angle + 1.3 * log(wide), wide, 26.0);
    float thin = 0.05 + 0.5 * smoothstep(0.42, 0.78, streaks);
    shade = mix(thin, shade, dust);
    tone = mix(vec3(1.0, 0.5, 0.34), tone, dust);
    cover *= mix(0.45, 1.0, dust);
  }
  return vec4(tone * cover * shade, cover * 0.92);
}

/** A young planet that shines in its gap, with the gas that it stirs up ahead and behind. */
vec3 planet(vec3 p, float at, float phase) {
  float turn = phase + uTime * 0.05 * pow(at, -1.5) * 0.2;
  vec2 place = vec2(cos(turn), sin(turn)) * at * uDisc;
  float off = length(p.xy - place) / (0.02 * uDisc);
  return vec3(1.0, 0.72, 0.42) * exp(-off * off) * uGaps * uGas * 1.3;
}

/** The two jets, seen where the line of sight passes closest to their axis. */
vec3 jets(vec3 ray, out float where) {
  float flat_ = max(1.0 - ray.z * ray.z, 1e-3);
  float along = dot(ray, uCenter);
  where = (along - ray.z * uCenter.z) / flat_;
  vec3 p = ray * where - uCenter;
  float high = abs(p.z);
  if (where <= 0.0 || high > 1.1 * uReach) return vec3(0.0);
  float side = sign(p.z);
  // They wiggle a little, like the jet of HH 211.
  vec2 bend = 0.045 * high * vec2(sin(3.1 * log(high + 1e-4) + side), cos(2.3 * log(high + 1e-4)));
  float off = length(p.xy - bend);
  float width = min(0.36 * high, 0.2 * pow(high, 0.62)) + 0.8 * uStar;
  float beam = off / width;
  float flow = log(high + 1e-5) * 4.2 - uTime * 0.85 + 0.5 * beam * beam;
  float knots = quickNoise(vec3(flow, 3.0 * side, 2.0)) * 0.7 + 0.5 * quickNoise(vec3(flow * 2.6, off / width * 1.5, 9.0 * side));
  knots = smoothstep(0.3, 0.9, knots + 0.12 * sin(beam * 9.0 + flow * 5.0));
  float share = high / uReach;
  float core = exp(-beam * beam * 2.4) * (0.42 + 1.2 * knots);
  // Gas pushed aside by the knots glows around them.
  float skirt = exp(-beam * 1.5) * 0.3 * knots;
  float ends = 1.0 - smoothstep(0.82, 1.0, share + 0.6 * pow(off / max(uReach, 1e-4) / 0.09, 2.0));
  // The head of the jet ploughs into gas at rest: a bow of light.
  float bow = abs(share + pow(off / uReach / 0.075, 2.0) * 0.09 - 0.96);
  float head = exp(-pow(bow / 0.022, 2.0)) * exp(-off / uReach / 0.09);
  vec3 tone = mix(vec3(1.0, 0.83, 0.75), vec3(1.0, 0.3, 0.42), smoothstep(0.0, 0.55, beam));
  tone = mix(tone, vec3(0.2, 0.85, 0.8), 0.6 * smoothstep(0.35, 1.0, quickNoise(vec3(flow * 0.7, 21.0, side))));
  float fade = smoothstep(10.0 * uEdge, 60.0 * uEdge + 0.002, high);
  return uJets * (tone * (core + skirt) * ends * fade + vec3(0.35, 0.95, 0.75) * head * 1.1);
}

/** Gas that leaves the inner edge of the disc and falls along the magnetic field onto the star. */
vec3 streams(vec3 ray, float along, float closest) {
  float outer = 1.12 * uEdge;
  if (closest >= outer * outer) return vec3(0.0);
  float reach = sqrt(outer * outer - closest);
  float from = max(0.0, along - reach);
  float to = along + reach;
  if (closest < uStar * uStar && along > 0.0) to = along - sqrt(uStar * uStar - closest);
  const int COUNT = 26;
  float size = (to - from) / float(COUNT);
  if (size <= 0.0) return vec3(0.0);
  float shift = hash3(vec3(gl_FragCoord.xy, 3.0));
  float sum = 0.0;
  float spots = 0.0;
  for (int i = 0; i < COUNT; i++) {
    vec3 p = ray * (from + (float(i) + shift) * size) - uCenter;
    float r = length(p);
    float level = p.z / r;
    // All points of one field line of a magnet share this number: how far out it crosses the disc.
    float line = r / max(1.0 - level * level, 1e-3) / uEdge;
    float sheet = exp(-pow((line - 0.95) / 0.09, 2.0));
    float angle = atan(p.y, p.x) - uTime * 0.35 - (level > 0.0 ? 0.0 : 3.14159265);
    // The magnet leans to one side, so most of the gas comes down in two streams.
    float side = pow(0.5 + 0.5 * cos(angle), 9.0);
    float fall = quickNoise(vec3(cos(angle) * 3.0, sin(angle) * 3.0, 7.0 * r / uEdge + uTime * 1.5));
    float near = uStar / r;
    sum += sheet * side * (0.25 + 1.6 * smoothstep(0.3, 0.8, fall)) * (0.45 + 1.6 * near) * size / uEdge;
    spots += sheet * side * smoothstep(1.35, 1.0, r / uStar) * size / uStar;
  }
  return uStreams * (vec3(1.0, 0.52, 0.3) * sum * 3.0 + vec3(0.8, 0.85, 1.1) * spots * 1.1);
}

/** Dust and gas of the cloud at a point: light in rgb, cover in a, both for a length of 1. */
vec4 cloud(vec3 p) {
  float r = length(p);
  float share = r / uCloud;
  if (share > 1.15) return vec4(0.0);
  vec3 way = p / max(r, 1e-4);
  // It turns a little as it falls in, and streams instead of coming in evenly.
  float swirl = uPacked * 1.6 * exp(-r * 0.12);
  float c = cos(swirl);
  float s = sin(swirl);
  vec3 q = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
  vec3 grid = q / uCloud * 4.2 + way * (uTime * 0.03 + uPacked * 1.2);
  float bent = quickNoise(grid + 3.0);
  float lumps = 0.62 * quickNoise(grid * 1.7 + 2.4 * bent) + 0.38 * quickNoise(grid * 4.4 + 2.0 * bent + 31.0);
  float edge = 1.0 - smoothstep(0.55, 1.0, share + 0.75 * (bent - 0.5));
  // At first the middle is as wide as a third of the cloud. As it falls in, it gets smaller and denser.
  float core = mix(0.34 * uCloud, 0.8, pow(uPacked, 0.35));
  float dense = 1.0 / (1.0 + pow(r / core, 2.0)) / core;
  float body = dense * edge * (0.12 + 2.1 * smoothstep(0.3, 0.72, lumps));
  // The jets have blown it open along their axis.
  float slope = abs(way.z);
  float hollow = smoothstep(cos(uOpened) - 0.1, cos(uOpened) + 0.05, slope);
  float wall = hollow * (1.0 - hollow) * 4.0;
  body *= (1.0 - 0.97 * hollow) * (1.0 + 1.2 * wall);
  // Around the disc most of the gas has already come down.
  body *= mix(1.0, smoothstep(0.2, 3.2, r / max(uDisc, 0.05)), uGas);
  // Starlight from outside gives it a dim blue rim. Inside only its own warmth shows, as infrared light.
  vec3 rim = vec3(0.16, 0.3, 0.52) * smoothstep(0.2, 0.75, share) * 1.25;
  vec3 deep = vec3(0.3, 0.13, 0.2) * 0.4;
  float warm = 0.72 * uLit / (1.0 + pow(r / 9.0, 1.6));
  vec3 ember = mix(vec3(0.95, 0.2, 0.08), vec3(1.0, 0.62, 0.28), clamp(2.0 / (1.0 + r), 0.0, 1.0)) * warm;
  return uDust * vec4((rim + deep + ember * (0.7 + 2.2 * wall)) * body, body * 0.85);
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uCenter, ray);
  float closest = max(dot(uCenter, uCenter) - along * along, 0.0);
  // Whatever comes after the star is hidden by it.
  float hidden = closest < uStar * uStar && along > 0.0 ? along - sqrt(uStar * uStar - closest) : BEYOND;

  vec3 light = vec3(0.0);
  float open = 1.0;

  // Where the line of sight meets the disc.
  float meets = uGas > 0.0 && abs(ray.z) > 1e-5 ? uCenter.z / ray.z : -1.0;
  vec4 plate = vec4(0.0);
  if (meets > 0.0 && meets < hidden) {
    vec3 p = ray * meets - uCenter;
    plate = disc(p, abs(ray.z));
    if (uGaps > 0.0) plate.rgb += planet(p, 0.32, 0.6) + planet(p, 0.69, 3.9);
  }

  float passes = 0.0;
  vec3 beams = uJets > 0.0 ? jets(ray, passes) : vec3(0.0);
  if (passes > hidden) beams = vec3(0.0);

  float reach = uCloud * uCloud * 1.3 - closest;
  if (uDust > 0.0 && reach > 0.0) {
    float half_ = sqrt(reach);
    float from = max(0.0, along - half_);
    float to = min(along + half_, hidden);
    if (to > from) {
      // Steps of equal angle, as seen from the middle: close together there, wide apart outside.
      float wide = sqrt(closest) + 0.05 * uCloud;
      float first = atan((from - along) / wide);
      float turn = (atan((to - along) / wide) - first) / float(uSteps);
      float shift = hash3(vec3(gl_FragCoord.xy, 1.0));
      float last = from;
      for (int i = 0; i < uSteps; i++) {
        float t = along + wide * tan(first + (float(i) + shift) * turn);
        float next = along + wide * tan(first + float(i + 1) * turn);
        if (last < passes && next >= passes) light += beams * open;
        if (last < meets && next >= meets) {
          light += plate.rgb * open;
          open *= 1.0 - plate.a;
        }
        vec4 part = cloud(ray * t - uCenter);
        float lets = exp(-part.a * (next - last));
        light += open * part.rgb * (1.0 - lets) / max(part.a, 1e-5);
        open *= lets;
        last = next;
      }
    }
  } else {
    bool before = passes < meets;
    if (before) light += beams;
    light += plate.rgb;
    open = 1.0 - plate.a;
    if (!before) light += beams * open;
  }
  if (uStreams > 0.0) light += streams(ray, along, closest);
  gl_FragColor = vec4(light, 1.0 - open);
}
`;
