/**
 * The fall into a black hole that does not spin, as the eyes of whoever falls would see it. Lengths are in G M / c^2, on
 * ecliptic axes with the hole in the middle.
 *
 * Light is followed backwards from the eye. Its way through the bent space only needs one number for how far it has
 * come and its velocity here, and that works on both sides of the horizon: core/gravity/bentLight.ts explains the sums.
 */

/** The stereographic picture: circles on the sky stay circles. */
const lensGlsl = /* glsl */ `
/** Tangent of half the angle to the upper edge, over that of the usual camera. */
uniform float uLens;
vec3 throughLens(vec2 view) {
  vec2 q = view * uLens;
  float q2 = dot(q, q);
  return vec3(2.0 * q, q2 - 1.0) / (1.0 + q2);
}
/** The other way round. The sign of z says whether it is behind the camera. */
vec3 ontoLens(vec3 toward) {
  float ahead = 1.0 - toward.z;
  return vec3(toward.xy / (max(ahead, 1e-4) * uLens), ahead - 0.12);
}
`;

/** Colour of light that got bluer or redder on its way. The colours past violet and red are made up. */
const shiftGlsl = /* glsl */ `
vec3 shifted(vec3 color, float shift) {
  float s = log2(clamp(shift, 0.02, 60.0));
  float light = dot(color, vec3(0.34, 0.45, 0.21));
  vec3 red = light * vec3(1.65, 0.42, 0.12);
  vec3 blue = light * vec3(0.62, 0.92, 1.75);
  vec3 violet = light * vec3(1.05, 0.78, 1.9);
  if (s < 0.0) return mix(color, red, clamp(-0.8 * s, 0.0, 1.0));
  return mix(mix(color, blue, clamp(0.62 * s, 0.0, 1.0)), violet, clamp(0.3 * s - 0.6, 0.0, 1.0));
}
`;

const watcherGlsl = /* glsl */ `
/** Straight up, away from the hole. */
uniform vec3 uUpwards;
/** Speed towards the hole, and what light has gained: see Watcher in core/gravity/bentLight.ts. */
uniform float uSpeed;
uniform float uScale;
/** The angle from straight up beyond which it is dark. */
uniform float uEdge;
`;

export const fallVertex = /* glsl */ `
varying vec2 vView;
void main() {
  vView = (position.xy + projectionMatrix[2].xy) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const fallFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
#include <common>
${lensGlsl}
${shiftGlsl}
${watcherGlsl}
varying vec2 vView;
/** Clouds and threads. */
uniform sampler3D uNoise;
/** Where light comes from, by the angle at which it arrives. */
uniform sampler2D uSources;
uniform mat3 uToWorld;
uniform mat3 uToGalactic;
uniform float uRadius;
uniform vec3 uAxis;
uniform vec3 uSide;
uniform float uTime;
uniform float uStrength;
/** How much of what is behind it hides, 0 to 1. */
uniform float uCover;
/** Length of the steps along a line of sight, 1 or more. */
uniform float uStride;
/** How bright the gas looks to eyes that have got used to it. 0 without gas. */
uniform float uGas;
/** The same for the glow of the sky. */
uniform float uSky;
const float FAR = 32.0;
const float DEPTH = SOURCE_DEPTH;
/** The clouds in the gas are new after this many G M / c^3. */
const float RENEWED = 110.0;

/** Threads and clouds that go around with the gas; two sets take turns, so that they never wind up into nothing. */
vec2 lumps(float angle, float r, float height, float time) {
  vec2 sum = vec2(0.0);
  float pace = pow(max(r, 3.6), -1.5);
  for (int i = 0; i < 2; i++) {
    float age = fract(time / RENEWED + 0.5 * float(i));
    float share = 1.0 - abs(2.0 * age - 1.0);
    if (share < 0.06) continue;
    float turned = angle - age * RENEWED * pace;
    vec3 at = vec3(r * cos(turned), r * sin(turned), 1.6 * height) * 0.071 + 0.37 * float(i);
    vec2 large = texture(uNoise, at).rg;
    vec2 fine = texture(uNoise, at * 3.1 + 0.13 * large.x).rg;
    sum += share * mix(large, fine, vec2(0.4, 0.5));
  }
  return sum;
}

/** The colour of the gas: a choice, since it really shines in radio waves. Hotter and bluer from the left to the right. */
vec3 gasColor(float heat) {
  vec3 color = mix(vec3(0.75, 0.07, 0.02), vec3(1.0, 0.36, 0.06), smoothstep(0.0, 0.38, heat));
  color = mix(color, vec3(1.0, 0.78, 0.36), smoothstep(0.32, 0.72, heat));
  color = mix(color, vec3(1.0, 0.95, 0.85), smoothstep(0.7, 1.05, heat));
  return mix(color, vec3(0.62, 0.8, 1.25), smoothstep(1.05, 1.7, heat));
}

/** The glow of stars too many to tell apart, seen from the middle of the Milky Way. */
vec3 skyAt(vec3 toward) {
  vec3 g = uToGalactic * toward;
  // A cluster 0.71 times as high as wide, that gets thinner by the power 1.38 outwards: Gallego-Cano et al. 2020.
  float cluster = pow(1.0 - g.z * g.z + g.z * g.z / 0.504, -0.69);
  float cloud = texture(uNoise, g * 0.31 + 0.2).r;
  float thread = texture(uNoise, g * 0.83 + 0.6).g;
  float bend = g.z + 0.05 * (cloud - 0.5);
  float band = exp(-abs(bend) / 0.13);
  float dust = smoothstep(0.42, 0.66, mix(cloud, thread, 0.45)) * exp(-100.0 * bend * bend);
  vec3 color = vec3(0.12, 0.085, 0.06) * cluster * (0.55 + 0.9 * cloud);
  color += mix(vec3(0.5, 0.31, 0.17), vec3(0.42, 0.36, 0.34), thread) * band * (0.35 + 0.8 * cloud);
  return color * (1.0 - 0.82 * dust);
}

void main() {
  vec3 toward = normalize(uToWorld * throughLens(vView));
  float cosine = dot(toward, uUpwards);
  vec3 across = toward - uUpwards * cosine;
  float sine = length(across);
  float angle = atan(sine, cosine);
  vec3 level = sine > 1e-6 ? across / sine : uSide;
  bool open = angle < uEdge;
  float energy = uScale * (1.0 + uSpeed * cosine);
  vec3 light = vec3(0.0);

  float outward = uScale * (cosine + uSpeed);
  float swing = uRadius * sine;
  float miss = abs(swing / energy);
  bool passes = uRadius < FAR || (outward < 0.0 && miss < FAR);
  if (uGas > 0.0 && passes && uRadius > 0.02) {
    vec3 place = uUpwards * uRadius;
    vec3 way = uUpwards * outward + level * sine;
    vec3 normalB = cross(uAxis, uSide);
    float swing2 = swing * swing;
    float time = 0.0;
    float passing = 1.0;
    float r = uRadius;
    for (int i = 0; i < 170; i++) {
      float length_ = 0.1 * r;
      if (r < FAR) length_ = min(length_, 0.8);
      // Light that nearly stands still at the horizon still ages.
      float stride = length_ * uStride / max(length(way), 0.6 * passing);
      float r2 = r * r;
      way -= 1.5 * stride * swing2 / (r2 * r2 * r) * place;
      place += way * stride;
      r = length(place);
      r2 = r * r;
      way -= 1.5 * stride * swing2 / (r2 * r2 * r) * place;
      float rising = dot(place, way) / r;
      if (r > FAR && rising > 0.0) break;
      if (!open && (r < 2.02 && uRadius > 2.02)) break;

      // Energy of the light for somebody who falls by there, which stays finite at the horizon.
      float fall2 = 2.0 / r;
      float fall = sqrt(fall2);
      float below = energy + fall * rising;
      passing = (energy * energy + fall2 * swing2 / r2) / max(below, 1e-4);
      // Written so that it also stops where the numbers do.
      if (!(passing < 60.0) || r < 0.02) break;
      time -= passing * stride;
      if (r > 28.0) continue;

      float height = dot(place, uAxis);
      vec3 flatPart = place - uAxis * height;
      float round_ = length(flatPart);
      float puff = height / (0.2 * round_ + 0.12);
      if (abs(puff) > 2.4) continue;
      // Hot, thin gas in a thick ring. It glows and hides nothing.
      float gas = exp(-0.5 * puff * puff) * pow(max(r, 3.2) / 6.0, -2.3) * (1.0 - smoothstep(7.0, 28.0, r))
        * smoothstep(0.7, 2.6, r);
      if (gas < 0.004) continue;

      // Circles down to 6, and from there in free fall: Cunningham 1975.
      float around = r > 6.0 ? inversesqrt(r * r2) / sqrt(1.0 - 3.0 / r) : 3.4641016 / r2;
      float inwards = r > 6.0 ? -0.012 : -0.012 - pow(6.0 / r - 1.0, 1.5) / 3.0;
      float whole = 1.0 + inwards * inwards + round_ * round_ * around * around;
      float pace = whole / (sqrt(max(0.0, fall2 * inwards * inwards + (1.0 - fall2) * whole)) - fall * inwards);
      float own = energy * pace + (rising - fall * passing) * inwards + dot(cross(place, way), uAxis) * around;
      float shift = 1.0 / max(own, 0.02);

      float turned = atan(dot(flatPart, normalB), dot(flatPart, uSide));
      vec2 noise = lumps(turned, round_, height, uTime + time);
      float thread = smoothstep(0.33, 0.78, noise.y);
      gas *= (0.03 + 4.4 * thread * thread * thread * thread) * (0.08 + 1.9 * smoothstep(0.34, 0.66, noise.x));
      float heat = 0.28 * shift + 0.05 + 0.34 * thread + 0.12 * smoothstep(9.0, 3.0, r);
      // Light per length grows with the third power of the shift, for all its colours together.
      float bright = min(shift * shift * shift, 6.0);
      light += gasColor(heat) * gas * bright * stride;
    }
  }
  // What is too bright for the screen keeps its colour and only slowly turns white.
  light *= uGas;
  float peak = max(light.r, max(light.g, light.b));
  vec3 seen = light * (1.0 - exp(-peak)) / max(peak, 1e-4);
  seen = mix(seen, vec3(1.0), 0.45 * smoothstep(2.4, 14.0, peak));

  if (open) {
    float place = -log(max(1.0 - angle / uEdge, 1e-7)) / DEPTH;
    if (place < 1.0) {
      float last = float(textureSize(uSources, 0).x - 1);
      float at = place * last;
      int row = int(at);
      float from = mix(texelFetch(uSources, ivec2(row, 0), 0).r, texelFetch(uSources, ivec2(min(row + 1, int(last)), 0), 0).r,
        at - float(row));
      float shift = 1.0 / energy;
      vec3 sky = skyAt(uUpwards * cos(from) + level * sin(from));
      // The true change is the fourth power, too much for a screen.
      seen += shifted(sky, shift) * min(pow(shift, shift > 1.0 ? 1.5 : 0.9), 1.7) * uSky * (1.0 - seen);
    }
  }
  gl_FragColor = vec4(seen * uStrength, uCover);
}
`;

/**
 * Stars, each at the angle where its light arrives. Drawn three times: straight, bent around the other side of the hole,
 * and once around it. How bright an image is follows from how much of the sky it fills, and from its shift.
 */
export const fallStarVertex = /* glsl */ `
precision highp sampler2D;
${lensGlsl}
${shiftGlsl}
${watcherGlsl}
attribute vec3 aColor;
attribute float aLight;
/** 0, 1 or 2. */
attribute float aImage;
uniform sampler2D uImages;
uniform float uLarger;
uniform float uStrength;
varying vec3 vColor;
const float TURNS = IMAGE_TURNS;
const float PI = 3.14159265359;
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  vColor = vec3(0.0);
  float cosine = dot(position, uUpwards);
  vec3 across = position - uUpwards * cosine;
  float sine = length(across);
  float source = atan(sine, cosine);
  float target = aImage < 0.5 ? source : aImage < 1.5 ? 2.0 * PI - source : 2.0 * PI + source;
  float last = float(textureSize(uImages, 0).x - 1);
  float at = min(target / TURNS * last, last - 0.001);
  int row = int(at);
  vec2 image = mix(texelFetch(uImages, ivec2(row, 0), 0).rg, texelFetch(uImages, ivec2(row + 1, 0), 0).rg, at - float(row));
  vec3 level = across / max(sine, 1e-6) * (aImage > 0.5 && aImage < 1.5 ? -1.0 : 1.0);
  vec3 toward = uUpwards * cos(image.x) + level * sin(image.x);
  float size = abs(sin(image.x) * image.y) / max(sine, 0.03);
  float shift = 1.0 / (uScale * (1.0 + uSpeed * cos(image.x)));
  // The fourth power of the shift. What gets redder is kept brighter than it would be, to stay visible.
  float flux = aLight * size * (shift > 1.0 ? pow(shift, 4.0) : pow(shift, 2.4));
  if (flux < 0.004) return;
  vec3 place = ontoLens(mat3(viewMatrix) * toward);
  if (place.z < 0.0) return;
  vec4 clip = projectionMatrix * vec4(place.xy, -1.0, 1.0);
  gl_Position = vec4(clip.xy / clip.w, 0.9999, 1.0);
  // Eyes judge brightness on a curve.
  float bright = pow(flux, 0.45);
  vColor = shifted(aColor, shift) * min(bright, 2.6) * uStrength
    // Where the sky is squeezed there are many of them in each spot.
    * min(1.0, 1.1 * sqrt(size));
  gl_PointSize = clamp(1.0 + 1.5 * bright, 1.0, 6.5) * uLarger;
}
`;

/** Lights around the hole, already placed by the sums on the processor: the lamp of the one who falls, and its way. */
export const fallLightVertex = /* glsl */ `
${lensGlsl}
attribute vec3 aColor;
attribute float aSize;
uniform float uLarger;
varying vec3 vColor;
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  gl_PointSize = aSize * uLarger;
  vColor = aColor;
  vec3 place = ontoLens(mat3(viewMatrix) * position);
  if (place.z < 0.0 || aSize <= 0.0) return;
  vec4 clip = projectionMatrix * vec4(place.xy, -1.0, 1.0);
  gl_Position = vec4(clip.xy / clip.w, 0.0, 1.0);
}
`;
/** A soft spot with four rays. */
export const fallLightFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying vec3 vColor;
void main() {
  vec2 at = 2.0 * gl_PointCoord - 1.0;
  float away = length(at);
  float spot = exp(-9.0 * away * away) * 1.6;
  float rays = exp(-14.0 * abs(at.x)) * (1.0 - abs(at.y)) + exp(-14.0 * abs(at.y)) * (1.0 - abs(at.x));
  gl_FragColor = vec4(vColor * (spot + 0.8 * rays * step(away, 1.0)) * uStrength, 1.0);
}
`;

/** Whoever falls, and the beads around them, in metres. The tide draws them out towards the hole and squeezes them. */
export const fallBodyVertex = /* glsl */ `
${lensGlsl}
attribute vec3 aColor;
/** What the tide moves, while the bead or the body around it keeps its shape. */
attribute vec3 aCenter;
/** What it is made of: see MADE_OF in scene/astronaut.ts. */
attribute float aStuff;
/** How open it is to light from all around, and to the lamp. */
attribute vec2 aShade;
/** Across, and towards the hole. */
uniform vec2 uTide;
uniform vec2 uBody;
uniform mat3 uAxes;
uniform vec3 uFromCamera;
varying vec3 vColor;
varying vec3 vNormalBody;
varying vec3 vBody;
varying vec3 vAt;
varying float vStuff;
varying vec2 vShade;
void main() {
  vec3 body = aCenter.x > 99.0 ? position * uBody.xxy : aCenter * uTide.xxy + position;
  vec3 world = uAxes * body + uFromCamera;
  vColor = aColor;
  vNormalBody = normal;
  vBody = position;
  vAt = world;
  vStuff = aStuff;
  vShade = aShade;
  float away = length(world);
  vec3 place = ontoLens(mat3(viewMatrix) * (world / away));
  vec4 clip = projectionMatrix * vec4(place.xy, -1.0, 1.0);
  gl_Position = place.z < 0.0 ? vec4(0.0, 0.0, 2.0, 1.0) : vec4(clip.xy / clip.w, away / (away + 4.0) * 2.0 - 1.0, 1.0);
}
`;
export const fallBodyFragment = /* glsl */ `
precision highp float;
${watcherGlsl}
uniform mat3 uAxes;
/** Where the lamp is, on the axes of the body. */
uniform vec3 uKey;
/** Light from around the hole, below. */
uniform vec3 uGlow;
uniform float uStrength;
varying vec3 vColor;
varying vec3 vNormalBody;
varying vec3 vBody;
varying vec3 vAt;
varying float vStuff;
varying vec2 vShade;

/** Creases in thick cloth. */
vec3 creased(vec3 normal, vec3 at) {
  vec3 warp = at + 0.03 * sin(at.yzx * 23.0);
  vec3 large = sin(warp.zxy * vec3(41.0, 37.0, 33.0) + 2.0 * sin(warp.yzx * 19.0));
  vec3 small = sin(warp.yzx * vec3(97.0, 83.0, 91.0) + 1.7 * sin(warp.zxy * 47.0));
  return normalize(normal + 0.27 * large + 0.12 * small);
}

/** What the gold mirrors: the dark below, the bright edge around it, and the stars above. */
vec3 mirrored(vec3 toward) {
  float angle = acos(clamp(dot(toward, uUpwards), -1.0, 1.0));
  float past = angle - uEdge;
  float edge = exp(-abs(past) * (past > 0.0 ? 40.0 : 5.0));
  vec3 cell = floor(toward * 9.0);
  float star = step(0.9, fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55));
  return uGlow * 1.5 * edge + (past < 0.0 ? vec3(0.06 + 0.5 * star) : vec3(0.015));
}

void main() {
  vec3 toCamera = normalize(-vAt);
  if (vStuff < 0.5) {
    float facing = max(dot(normalize(uAxes * vNormalBody), toCamera), 0.0);
    gl_FragColor = vec4(vColor * (0.28 + 0.72 * facing * facing) * uStrength, 1.0);
    return;
  }
  if (vStuff > 3.5) {
    gl_FragColor = vec4(vColor * uStrength, 1.0);
    return;
  }
  bool cloth = vStuff < 1.5;
  vec3 own = normalize(vNormalBody);
  if (cloth) own = creased(own, vBody);
  vec3 normal = normalize(uAxes * own);
  vec3 key = normalize(uAxes * uKey);
  float facing = max(dot(normal, toCamera), 0.0);
  float shine = pow(max(dot(normal, normalize(key + toCamera)), 0.0), cloth ? 8.0 : vStuff > 2.5 ? 160.0 : 40.0);
  float rim = pow(1.0 - facing, 3.0);
  if (vStuff > 2.5) {
    float soft = pow(max(dot(normal, normalize(key + toCamera)), 0.0), 14.0);
    vec3 light = vColor * (0.05 + 1.5 * mirrored(reflect(-toCamera, normal)) + 0.55 * soft);
    light += vec3(1.5, 1.35, 1.0) * shine + 0.35 * vColor * rim;
    gl_FragColor = vec4(light * uStrength, 1.0);
    return;
  }
  float lamp = pow(max(dot(normal, key), 0.0), 1.35) * vShade.y;
  float below = 0.5 - 0.5 * dot(normal, uUpwards);
  vec3 light = vec3(0.74, 0.72, 0.68) * lamp
    + vShade.x * (vec3(0.05, 0.06, 0.095) + 0.07 * facing + uGlow * (0.3 * below * below + 0.4 * rim));
  vec3 color = vColor * light + shine * vShade.y * (cloth ? 0.05 : 0.45);
  gl_FragColor = vec4(color * uStrength, 1.0);
}
`;
