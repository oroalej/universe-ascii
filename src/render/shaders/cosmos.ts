import { FULLEST } from '@/core/cosmos/nebulaShapes.ts';
import { PICTURE_DEPTH, PICTURE_FLOOR } from '@/core/cosmos/pictures.ts';
import { MAP_FULLEST, MAP_REACH } from '@/core/cosmos/galaxyMaps.ts';
import { noiseGlsl } from '@/render/shaders/common.ts';

const f = (value: number): string => value.toFixed(5);

/** Half the height of the box around a galaxy, in its radii. */
export const GALAXY_HEIGHT = 1.1;

/**
 * Other galaxies. Each one is a box in which the light of a thin disc and a round middle is added up. The
 * box is one unit of `position` per radius of the galaxy; lengths are in megaparsecs around the camera.
 */
export const galaxiesVertex = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aAlong;
attribute vec3 aAcross;
// The pole, and how bright the galaxy is drawn.
attribute vec4 aPole;
attribute vec4 aLook;
attribute vec3 aTint;
// The light around the picture of the galaxy, and the layer of the picture; -1 if there is none. Around a
// picture that faces us the colours stay.
attribute vec4 aPicture;
// For a picture that faces us: how a place moves over it, to the west and to the south, where the galaxy
// is on it, and how much of it shows.
attribute vec4 aWest;
attribute vec4 aSouth;
attribute float aFacing;
varying vec3 vPlace;
flat varying vec3 vEye;
flat varying vec4 vLook;
flat varying vec4 vTint;
flat varying vec4 vPicture;
flat varying vec4 vWest;
flat varying vec4 vSouth;
flat varying float vFacing;
void main() {
  vPlace = position;
  vWest = aWest;
  vSouth = aSouth;
  vFacing = aFacing;
  vPicture = aPicture;
  vLook = aLook;
  vTint = vec4(aTint, aPole.w);
  float size2 = dot(aAlong, aAlong);
  vEye = -vec3(dot(aCenter, aAlong), dot(aCenter, aAcross), dot(aCenter, aPole.xyz)) / size2;
  vec3 place = aCenter + aAlong * position.x + aAcross * position.y + aPole.xyz * position.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
`;

export const galaxiesFragment = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uMaps;
uniform sampler2DArray uLaid;
varying vec3 vPlace;
flat varying vec3 vEye;
// Layer of the map, light and radius of the round middle, and how flat that is.
flat varying vec4 vLook;
flat varying vec4 vTint;
flat varying vec4 vPicture;
flat varying vec4 vWest;
flat varying vec4 vSouth;
flat varying float vFacing;
// A usual galaxy has a radius of 15 kpc. All are lit like one, or small ones would be too dim to see.
const float KPC = 15.0;

vec4 mapAt(vec2 p) {
  // Round galaxies have no disc.
  if (vLook.x < 0.0) return vec4(0.0);
  vec4 root = texture(uMaps, vec3(p / ${f(2 * MAP_REACH)} + 0.5, vLook.x));
  return root * root * ${f(MAP_FULLEST)};
}

// A picture that lies on the disc. It ends where the disc does.
vec4 pictureAt(vec2 p, float level) {
  vec4 picture = textureLod(uLaid, vec3(p / ${f(2 * MAP_REACH)} + 0.5, vPicture.a), level);
  picture.a *= 1.0 - smoothstep(0.9, 1.1, length(p));
  return picture;
}

// A picture that faces us, in the plane of our sky through the middle of the galaxy.
vec4 facingPicture(vec3 eye, vec3 ray) {
  vec3 toUs = cross(vWest.xyz, vSouth.xyz);
  float slope = dot(ray, toUs);
  vec3 p = eye - ray * dot(eye, toUs) / (abs(slope) < 1e-6 ? 1e-6 : slope);
  vec2 place = vec2(vWest.w + dot(p, vWest.xyz), vSouth.w + dot(p, vSouth.xyz));
  vec4 picture = texture(uLaid, vec3(place, vPicture.a));
  vec2 inside = step(vec2(0.0), place) * step(place, vec2(1.0));
  picture.a *= inside.x * inside.y * vFacing;
  return picture;
}

// Light of a ball whose density falls with the third power of the distance, between two places on a ray.
float ball(vec3 eye, vec3 ray, float near, float far) {
  vec3 squash = vec3(1.0, 1.0, 1.0 / vLook.w);
  vec3 e = eye * squash;
  vec3 r = ray * squash;
  float speed = length(r);
  r /= speed;
  float middle = -dot(e, r);
  float core = vLook.z;
  float q2 = core * core + max(0.0, dot(e, e) - middle * middle);
  vec2 s = vec2(near, far) * speed - middle;
  vec2 sum = s / (q2 * sqrt(q2 + s * s));
  return core * core * core * (sum.y - sum.x) / speed;
}

void main() {
  vec3 ray = vPlace - vEye;
  float reach = length(ray);
  ray /= reach;
  // From far away, start next to the galaxy: small differences between large numbers get lost.
  float ahead = max(0.0, reach - 4.0);
  vec3 eye = vPlace - ray * (reach - ahead);
  vec3 safe = mix(ray, vec3(1e-6), lessThan(abs(ray), vec3(1e-6)));
  vec3 wall = vec3(${f(MAP_REACH)}, ${f(MAP_REACH)}, ${f(GALAXY_HEIGHT)});
  vec3 a = (-wall - eye) / safe;
  vec3 b = (wall - eye) / safe;
  vec3 low = min(a, b);
  vec3 high = max(a, b);
  // How many cells of the picture share a pixel of the screen, as powers of two.
  vec2 middle = (eye + ray * clamp(-eye.z / safe.z, 0.0, 9.0)).xy;
  float cells = length(fwidth(middle)) * float(textureSize(uLaid, 0).x) / ${f(2 * MAP_REACH)};
  float level = clamp(log2(max(cells, 1.0)), 0.0, 6.0);
  float near = max(max(low.x, max(low.y, low.z)), 0.0);
  float far = min(high.x, min(high.y, high.z));
  if (near >= far) discard;

  float crossing = clamp(-eye.z / safe.z, near, far);
  float light1 = ball(eye, ray, near, crossing);
  float light2 = ball(eye, ray, crossing, far);
  vec3 light = vec3(0.0);
  vec3 depth = vec3(0.0);
  vec3 seen = vec3(0.0);
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float scale = 0.015 / max(abs(ray.z), 0.012);
  vec2 u = asinh((vec2(near, far) - crossing) / scale);
  const int STEPS = 22;
  float stepSize = (u.y - u.x) / float(STEPS);
  float lift = mix(2.2, 13.0, smoothstep(0.0, 0.7, abs(ray.z)));
  bool lies = vPicture.a >= 0.0 && vFacing < 0.0;
  for (int i = 0; i < STEPS; i++) {
    float v = u.x + (float(i) + jitter) * stepSize;
    vec3 p = eye + ray * (crossing + scale * sinh(v));
    float along = scale * cosh(v) * stepSize * KPC;
    float height = abs(p.z);
    if (height > 0.35) continue;
    vec4 here = mapAt(p.xy);
    vec4 picture = vec4(0.0);
    if (lies) {
      picture = pictureAt(p.xy, level);
      here *= 1.0 - picture.a;
    }
    float stars = here.r * (exp(-height / 0.02) + 0.04 * exp(-height / 0.06));
    float young = exp(-height / 0.007);
    vec3 glow = vTint.rgb * stars * 0.2
      + vec3(0.36, 0.62, 1.15) * here.g * young * lift
      + vec3(1.3, 0.28, 0.5) * here.b * young * lift * 0.55;
    vec3 dust = vec3(0.75, 1.0, 1.35) * 0.8 * here.a * exp(-height / 0.008) * along;
    if (lies) {
      // What lies around the picture takes on its colours, and the picture is a thin sheet.
      glow = vPicture.rgb * max(max(glow.r, glow.g), glow.b);
      seen += picture.rgb * picture.a * exp(-height / 0.012) / 0.024 * along / KPC;
    }
    light += glow * exp(-depth - 0.5 * dust) * along;
    depth += dust;
  }
  // Seen at a slant there is more of the sheet on the way, but its colours should not burn out.
  seen *= 1.05 * max(abs(ray.z), 0.15);
  // The picture shows the round middle as well.
  float covered = lies ? pictureAt((eye + ray * crossing).xy, level).a : 0.0;
  light1 *= 1.0 - covered;
  light2 *= 1.0 - covered;
  // Half of the round middle shines through the dust of the disc.
  float edge = 1.0 - smoothstep(0.75, ${f(MAP_REACH)}, length(cross(eye, ray)));
  light += vTint.rgb * vLook.y * 7.0 * KPC * edge * (light1 + light2 * exp(-depth));
  float bright = max(max(light.r, light.g), light.b) + 1e-6;
  float shown = pow(asinh(bright * 2.4) / asinh(170.0), 1.35) * 1.45;
  light *= shown / bright;
  if (vFacing > 0.0) {
    vec4 picture = facingPicture(eye, ray);
    light *= mix(1.0, vPicture.r, vFacing) * (1.0 - picture.a);
    seen = picture.rgb * picture.a;
  }
  gl_FragColor = vec4((light + min(seen, 1.0)) * vTint.a, 1.0);
}
`;

/** Galaxies as points: brighter for those that give off more light, dimmer far behind the view. */
export const galaxyDotVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
// Width of the galaxy in the units of the positions; it is drawn in full where it looks large.
attribute float aWidth;
// What it moves along with in the story of our way through space, and how far that has moved.
attribute float aCarrier;
uniform vec3 uMoved[5];
uniform float uLarger;
uniform float uSpan;
uniform float uLarge;
varying vec3 vColor;
void main() {
  int carrier = int(aCarrier + 0.5);
  vec3 moved = carrier > 0 ? uMoved[carrier - 1] : vec3(0.0);
  vec4 seen = viewMatrix * modelMatrix * vec4(position + moved, 1.0);
  float away = length(seen.xyz);
  float fade = 1.0 / (1.0 + pow(away / (2.2 * uSpan), 2.0));
  float large = aWidth / away;
  vColor = aColor * max(fade, 0.12) * 1.35 * (1.0 - smoothstep(uLarge, 2.0 * uLarge, large));
  // On the way to becoming a disc, a dot grows.
  float near = clamp(large / uLarge, 0.0, 1.0);
  gl_PointSize = max(1.0, aSize * uLarger * mix(0.5, 1.0, fade) * (1.0 + 3.0 * sqrt(near)));
  gl_Position = projectionMatrix * seen;
}
`;

/** A soft ball of light that keeps its size in space, but never gets smaller than a dot. */
export const puffVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aRadius;
uniform float uHeight;
uniform float uLeast;
uniform float uLarger;
varying vec3 vColor;
void main() {
  vec4 seen = viewMatrix * modelMatrix * vec4(position, 1.0);
  float size = uHeight * projectionMatrix[1][1] * aRadius / length(seen.xyz);
  // Up close the volume takes over.
  vColor = aColor * (1.0 - smoothstep(26.0, 60.0, size));
  gl_PointSize = clamp(size, uLeast * uLarger, 64.0);
  gl_Position = projectionMatrix * seen;
}
`;

export const puffFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying vec3 vColor;
void main() {
  float r = 2.0 * length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vColor * exp(-3.0 * r * r) * (1.0 - smoothstep(0.7, 1.0, r)) * uStrength, 1.0);
}
`;

/** The box around a nebula, from -1 to 1. */
export const nebulaVertex = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/** Adds up the light of the gas along the line of sight, and takes away what the dust hides. */
export const nebulaFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uVolume;
uniform sampler3D uGrain;
uniform vec3 uEye;
uniform float uExposure;
uniform float uStrength;
// A real picture: its middle and half its width on the sky, and 1 if there is one.
uniform sampler2D uPicture;
uniform vec4 uFrame;
// The gas along each line of sight, added up in the way of gasAt.
uniform sampler2D uColumn;
// The lines of sight meet here in front of the nebula, where the camera first stops.
uniform float uMeet;
// The colour of the picture as a whole. What lies around it takes on some of it, and is dimmer.
uniform vec4 uAround;
// How many places along each line of sight are looked at.
uniform float uSteps;
varying vec3 vPlace;
const int STEPS = 60;
// Turns the grain, so that its rows of cells do not line up with anything.
const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);

// Share of a picture's light that comes from one place along the line of sight.
float gasAt(vec4 here, float z) {
  float gas = here.r + here.g + here.b + 0.5 * here.a;
  return gas * gas + ${f(PICTURE_FLOOR)} * exp(-z * z * ${f(1 / PICTURE_DEPTH ** 2)});
}

// How much light it takes to look as bright as the picture does.
float lightFor(float shown) {
  return pow(-log(1.0 - min(shown, 0.97) / 1.15) / 1.15, 1.0 / 0.9);
}

void main() {
  vec3 ray = vPlace - uEye;
  float reach = length(ray);
  ray /= reach;
  float ahead = max(0.0, reach - 4.0);
  vec3 eye = vPlace - ray * (reach - ahead);
  float middle = -dot(eye, ray);
  float half2 = 1.0 - (dot(eye, eye) - middle * middle);
  if (half2 <= 0.0) discard;
  float near = max(0.0, middle - sqrt(half2));
  float far = middle + sqrt(half2);
  if (near >= far) discard;
  float stepSize = (far - near) / uSteps;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 light = vec3(0.0);
  vec3 depth = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = eye + ray * (near + (float(i) + jitter) * stepSize);
    // Threads and clouds that are finer than the cells of the volume, which they also pull out of shape.
    vec2 wide = texture(uGrain, TURN * p * 0.83 + 0.21).rg;
    vec2 middling = texture(uGrain, p * TURN * 1.9 + 0.37).rg;
    vec2 fine = texture(uGrain, TURN * (TURN * p) * 4.7).rg;
    vec3 pull = vec3(wide.g, middling.g, fine.g) - 0.5;
    vec4 root = texture(uVolume, (p + 0.13 * pull + 0.05 * pull.zxy) * 0.5 + 0.5);
    vec4 here = root * root * ${f(FULLEST)};
    float covered = 0.0;
    vec3 seen = vec3(0.0);
    vec2 sight = p.xy * uMeet / max(uMeet - p.z, 0.1);
    vec2 onPicture = (sight - uFrame.xy) / uFrame.z;
    if (uFrame.w > 0.0 && max(abs(onPicture.x), abs(onPicture.y)) < 1.0) {
      vec4 picture = textureLod(uPicture, onPicture * vec2(-0.5, 0.5) + 0.5, 0.0);
      covered = picture.a;
      if (covered > 0.0) {
        // The picture gives the light of a whole line of sight, and the shape spreads it over the depth.
        // Each line is pushed a little to the front or back, so that threads do not lie in one sheet.
        float push = 0.16 * (texture(uGrain, vec3(sight * 1.7, 0.31)).g - 0.5);
        float z = p.z + push;
        vec2 across = sight * (uMeet - z) / uMeet;
        vec4 deep = texture(uVolume, vec3(across, z) * 0.5 + 0.5);
        deep *= deep * ${f(FULLEST)};
        float share = gasAt(deep, z) / max(texture(uColumn, sight * 0.5 + 0.5).r, 1e-5);
        float level = max(max(picture.r, picture.g), picture.b);
        seen = picture.rgb / max(level, 1e-3) * lightFor(level) * share * covered;
      }
    }
    if (here.r + here.g + here.b + here.a + covered < 0.001) continue;
    float cloud = exp2(7.0 * (0.6 * wide.g + 0.4 * middling.g - 0.58));
    float threads = 1.1 * wide.r + 1.2 * middling.r + 0.8 * fine.r;
    float thread = 0.1 + 2.6 * threads * threads;
    vec3 glow = vec3(1.25, 0.2, 0.34) * here.r * thread
      // Oxygen glows deeper inside, and is spread more evenly.
      + vec3(0.12, 0.95, 0.82) * here.g * mix(1.0, thread, 0.55)
      + vec3(0.34, 0.52, 1.35) * here.b * mix(1.0, thread, 0.4);
    vec3 dust = vec3(0.7, 1.0, 1.4) * here.a * 9.0 * cloud * (0.35 + thread) * stepSize;
    if (uFrame.w > 0.0) {
      glow = mix(glow, uAround.rgb * max(max(glow.r, glow.g), glow.b), 0.7) * uAround.a;
    }
    // The picture shows what the dust hides, and what glows in it.
    dust *= 1.0 - 0.9 * covered;
    vec3 emitted = glow * cloud * (1.0 - covered) * uExposure + seen;
    light += emitted * exp(-depth - 0.5 * dust) * stepSize;
    depth += dust;
  }
  float bright = max(max(light.r, light.g), light.b) + 1e-6;
  float shown = 1.15 * (1.0 - exp(-1.15 * pow(bright, 0.9)));
  gl_FragColor = vec4(light / bright * shown * uStrength, 1.0 - exp(-depth.g));
}
`;

/** The sphere around everything, from where the oldest light started. */
export const oldestLightVertex = /* glsl */ `
varying vec3 vPlace;
varying vec3 vRay;
void main() {
  vPlace = position;
  vec4 seen = modelMatrix * vec4(position, 1.0);
  vRay = seen.xyz;
  gl_Position = projectionMatrix * viewMatrix * seen;
}
`;

export const oldestLightFragment = /* glsl */ `
precision highp float;
${noiseGlsl}
uniform float uStrength;
varying vec3 vPlace;
varying vec3 vRay;
void main() {
  vec3 p = normalize(vPlace);
  // Spots of all sizes, the strongest about one degree wide.
  float t = 0.55 * (valueNoise(p * 5.0) - 0.5) + 0.6 * (valueNoise(p * 13.0 + 7.0) - 0.5)
    + 0.75 * (valueNoise(p * 29.0 + 3.0) - 0.5) + 0.9 * (valueNoise(p * 57.0) - 0.5);
  t = clamp(0.5 + 1.15 * t, 0.0, 1.0);
  vec3 cold = mix(vec3(0.08, 0.2, 0.85), vec3(0.3, 0.65, 0.95), smoothstep(0.05, 0.45, t));
  vec3 warm = mix(vec3(1.0, 0.82, 0.5), vec3(1.0, 0.36, 0.1), smoothstep(0.55, 0.95, t));
  vec3 color = mix(cold, warm, smoothstep(0.42, 0.58, t));
  float contrast = 0.35 + 1.1 * abs(t - 0.5);
  float facing = abs(dot(p, normalize(vRay)));
  float limb = 0.2 + 0.85 * pow(1.0 - facing, 1.8);
  gl_FragColor = vec4(color * contrast * limb * uStrength, 1.0);
}
`;
