import { noiseGlsl, quickNoiseGlsl } from '@/render/shaders/common.ts';

/** Shaders for the comet that hits Jupiter. Lengths are in km, unless another unit is named. */

/** Three random numbers for a seed. */
export const chanceGlsl = /* glsl */ `
vec3 chance(vec2 seed) {
  vec3 p = fract(vec3(seed.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}
`;

/** Axes of a rock that lies in any direction. */
export const turnedGlsl = /* glsl */ `
mat3 turned(vec3 luck) {
  float a = 6.2831853 * luck.x;
  float b = 6.2831853 * luck.y;
  float c = 2.0 * luck.z - 1.0;
  float s = sqrt(1.0 - c * c);
  vec3 x = vec3(cos(a) * s, sin(a) * s, c);
  vec3 y = normalize(cross(x, vec3(cos(b), sin(b), 0.31)));
  return mat3(x, y, cross(x, y));
}
`;

/**
 * Rocks with corners, one for each grain of the computed pile, turned and stretched each in its own way.
 *
 * FINE: smaller ones that sit around each grain.
 */
export const crumbVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** Where each grain is, km, and how much sunlight gets there. */
attribute vec4 aGrain;
attribute float aRadius;
/** Slope of one sample of the picture: the size of the smallest thing that can be seen, over its distance. */
uniform float uSample;
uniform float uSize;
/** How far the finer rocks have drifted from their grain, km. */
uniform float uLoose;
varying vec3 vView;
varying vec3 vPlace;
varying float vLit;
varying vec3 vLuck;
${chanceGlsl}
${noiseGlsl}
${turnedGlsl}
void main() {
  int own = gl_InstanceID;
  vec3 luck = chance(vec2(float(own % 512), float(own / 512) + 0.5));
  vec3 middle = aGrain.xyz;
  float radius = aRadius * uSize;
  #ifdef FINE
    vec3 more = chance(vec2(float(own % 733), float(own / 733) + 91.5));
    vec3 way = normalize(more - 0.5);
    float far = 0.75 + 0.55 * luck.y;
    middle += way * aRadius * far + way * uLoose * luck.z * luck.z * luck.z;
    radius *= 0.16 + 0.36 * luck.x * luck.x;
  #endif
  vec4 world = modelMatrix * vec4(middle, 1.0);
  radius = max(radius, 0.62 * uSample * length(world.xyz));
  // Longer than wide, with bulges and flat sides.
  vec3 shape = vec3(1.18, 0.95, 0.72) + 0.24 * (luck.zxy - 0.5);
  vec3 p = position;
  float bulge = 0.7 + 0.62 * valueNoise(p * 1.25 + 40.0 * luck) - 0.16 * valueNoise(p * 2.9 + 23.0 * luck);
  vPlace = p * 1.7 + 11.0 * luck;
  vec3 at = turned(luck) * (p * shape * bulge) * radius;
  world.xyz += mat3(modelMatrix) * at;
  vView = (viewMatrix * world).xyz;
  vLit = aGrain.w;
  vLuck = luck;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const crumbFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vView;
varying vec3 vPlace;
varying float vLit;
varying vec3 vLuck;
/** Towards the Sun and towards Jupiter, on the axes of the camera, and how much light Jupiter throws back. */
uniform vec3 uSunView;
uniform vec3 uPlanetView;
uniform float uPlanetshine;
uniform float uStrength;
${noiseGlsl}
void main() {
  // The flat side that this pixel is on, roughened a little.
  vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
  float grit = valueNoise(vPlace * 3.1) - 0.5 + 0.6 * (valueNoise(vPlace * 7.3) - 0.5);
  normal = normalize(normal + 0.34 * vec3(grit, valueNoise(vPlace * 4.7 + 9.0) - 0.5, 0.0));
  float sun = pow(max(dot(normal, uSunView), 0.0), 0.8) * (0.1 + 0.9 * smoothstep(0.05, 0.75, vLit));
  // As dark as coal, with paler ice that has never seen the Sun here and there.
  vec3 stone = mix(vec3(0.3, 0.27, 0.245), vec3(0.42, 0.37, 0.32), vLuck.y);
  stone = mix(stone, vec3(0.7, 0.74, 0.78), smoothstep(0.86, 0.98, vLuck.x) * 0.75);
  stone *= 0.8 + 0.5 * grit + 0.25 * vLuck.z;
  float back = 0.5 + 0.5 * dot(normal, uPlanetView);
  vec3 light = vec3(1.0, 0.97, 0.92) * 2.05 * sun + vec3(1.0, 0.84, 0.66) * uPlanetshine * back * back + 0.035;
  gl_FragColor = vec4(stone * light * uStrength, uStrength);
  #include <logdepthbuf_fragment>
}
`;

/** Fine dust around the stream of rubble: a few specks for each grain. */
export const crumbDustVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aGrain;
/** How far dust has spread, km. */
uniform float uSpread;
uniform float uHeight;
uniform float uStrength;
/** The way from the Sun on the axes of the grains: sunlight blows the finest dust that way, km. */
uniform vec3 uBlown;
varying float vLight;
${chanceGlsl}
void main() {
  vec3 luck = chance(vec2(float(gl_VertexID % 4096), float(gl_InstanceID) * 37.0 + float(gl_VertexID / 4096)));
  vec3 more = chance(vec2(float(gl_VertexID % 3001), float(gl_InstanceID) * 53.0 + 7.5));
  vec3 way = normalize(luck - 0.5);
  float far = uSpread * (0.15 + 1.7 * more.x * more.x * more.x);
  vec3 at = aGrain.xyz + way * far + uBlown * more.y * more.y;
  vec4 world = modelMatrix * vec4(at, 1.0);
  float away = length(world.xyz);
  float size = 0.1 * uSpread * (0.6 + more.z) * uHeight * projectionMatrix[1][1] / away;
  gl_PointSize = clamp(size, 1.6, 26.0);
  float near = smoothstep(0.0, 1.4, away);
  vLight = uStrength * near * min(1.0, (size * size + 1.2) / (gl_PointSize * gl_PointSize)) * (0.4 + luck.y);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;
export const crumbDustFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vLight;
void main() {
  vec2 off = 2.0 * gl_PointCoord - 1.0;
  float soft = max(0.0, 1.0 - dot(off, off));
  gl_FragColor = vec4(vec3(1.0, 0.9, 0.78) * vLight * soft * soft, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/**
 * The cloud of dust around one piece and its tail: a band from the piece to the end of the tail that always faces the
 * camera. Places are relative to the camera.
 */
export const pearlVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** The piece, and how bright it is. */
attribute vec4 aHead;
/** From there to the end of its tail, and a number of its own. */
attribute vec4 aTail;
/** Half the width of the cloud around it. */
attribute float aCloud;
varying vec3 vAt;
varying float vAlong;
varying float vAcross;
varying float vWide;
flat varying vec3 vHead;
flat varying float vLong;
flat varying vec2 vOwn;
void main() {
  float coma = aCloud;
  vec3 head = aHead.xyz;
  float long_ = max(length(aTail.xyz), 1e-3);
  vec3 way = aTail.xyz / long_;
  vec3 aside = cross(way, normalize(head));
  float seen = length(aside);
  // Looked at from behind, there is no way that the tail points to on the screen.
  aside = seen > 1e-3 ? aside / seen : vec3(0.0, 0.0, 1.0);
  vec3 onwards = normalize(cross(normalize(head), aside));
  onwards *= dot(onwards, way) < 0.0 ? -1.0 : 1.0;
  float along = position.x < 0.0 ? -1.0 : 1.0;
  float wide = coma * (along > 0.0 ? 2.6 : 1.15);
  vec3 at = along > 0.0 ? head + aTail.xyz + onwards * coma : head - onwards * 1.15 * coma;
  at += aside * position.y * wide;
  vAt = at;
  vHead = head;
  vLong = max(long_ * seen, coma);
  vWide = coma;
  vAlong = along > 0.0 ? vLong + coma : -1.15 * coma;
  vAcross = position.y * wide;
  vOwn = vec2(aHead.w, aTail.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const pearlFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt;
varying float vAlong;
varying float vAcross;
varying float vWide;
flat varying vec3 vHead;
flat varying float vLong;
flat varying vec2 vOwn;
uniform float uStrength;
${noiseGlsl}
void main() {
  float x = vAlong / vWide;
  float y = vAcross / vWide;
  float long_ = vLong / vWide;
  // The cloud: it thins out as one over the distance. Drawn out a little to the side of the tail.
  float lean = x > 0.0 ? 0.62 : 1.18;
  float off = length(vec2(x * lean, y));
  float torn = fractalNoise(vec3(vec2(x, y) * 2.3, 17.0 * vOwn.y)) - 0.47;
  float cloud = 0.16 * max(0.0, 1.0 / (off + 0.055) - 1.0 / 1.05) * (1.0 + 0.8 * torn);
  // The tail: dust that sunlight pushes away, wider and fainter with distance, in fine straight streaks.
  float share = clamp(x / long_, 0.0, 1.0);
  float wide = 0.3 + 1.5 * pow(share, 0.8);
  float side = y / wide;
  float streaks = 0.62 + 0.76 * valueNoise(vec3(side * 5.0 + 31.0 * vOwn.y, share * 2.2, 3.0)) * valueNoise(vec3(side * 13.0, share * 3.0, 9.0 * vOwn.y)) * 1.7;
  float tail = exp(-2.6 * side * side) * smoothstep(-0.15, 0.35, x) * pow(1.0 - share, 1.7) * 0.42 / (0.55 + 0.9 * wide) * streaks;
  vec3 color = vec3(1.0, 0.9, 0.79) * (cloud + tail) + vec3(0.16, 0.2, 0.24) * smoothstep(0.2, 0.0, off);
  gl_FragColor = vec4(color * uStrength * vOwn.x, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The sheet of finer dust between the pieces and beyond them. Its sharp edge is the line through the pieces. */
export const sheetVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
/** How far along the chain, 0 at the first piece and 1 at the last, and how far from the line. */
attribute vec2 aSpot;
varying vec2 vSpot;
void main() {
  vSpot = aSpot;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;
export const sheetFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vSpot;
uniform float uStrength;
${noiseGlsl}
void main() {
  float beyond = max(max(-vSpot.x / 1.4, (vSpot.x - 1.0) / 2.2), 0.0);
  float ends = pow(max(0.0, 1.0 - beyond), 2.0) * mix(1.0, 0.5, smoothstep(0.0, 0.12, beyond));
  float out_ = vSpot.y;
  float line = out_ > 0.0 ? exp(-26.0 * out_) : exp(-pow(out_ / 0.02, 2.0));
  float haze = out_ > 0.0 ? 0.2 * exp(-3.4 * out_) * (1.0 - smoothstep(0.7, 1.0, out_)) : 0.0;
  haze *= 0.75 + 0.5 * valueNoise(vec3(vSpot.x * 15.0, out_ * 2.0, 4.0));
  gl_FragColor = vec4(vec3(1.0, 0.89, 0.77) * (0.55 * line + haze) * ends * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** The way of the comet: bright where it has just been, dim where it will go. Times in days. */
export const wayVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aTime;
varying float vTime;
void main() {
  vTime = aTime;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;
export const wayFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vTime;
uniform float uNow;
uniform float uStrength;
uniform float uFades;
uniform vec3 uColor;
void main() {
  float age = uNow - vTime;
  float light = age >= 0.0 ? 0.16 + 0.84 * exp(-age / uFades) : 0.13;
  gl_FragColor = vec4(uColor * light * uStrength, 1.0);
  #include <logdepthbuf_fragment>
}
`;

/** How gas and dust leave the place of an impact. Speeds in km/s, on axes east, north and up. */
export const plumeGlsl = /* glsl */ `
/** Where it is thrown to: back up the tunnel, turned by the rotation of Jupiter. */
uniform vec3 uThrown;
/**
 * How much of the plume left with a speed: a cone around the way back that leans over, with a thick front, and fingers
 * where dense gas breaks through thin gas. Every parcel keeps its speed, so the shape only grows and falls.
 */
float launched(vec3 v, float rough) {
  float fast = length(v);
  if (fast < 0.05 || fast > 16.5) return 0.0;
  vec3 way = v / fast;
  float aside = acos(clamp(dot(way, uThrown), -1.0, 1.0));
  if (aside > 1.25) return 0.0;
  float fingers = 0.0;
  float knots = 0.0;
  if (rough > 0.0) {
    fingers = quickNoise(way * 5.5 + 8.0) * 0.5 + quickNoise(way * 13.0 + 0.16 * v + 11.0) * 0.32 + quickNoise(way * 34.0 + 0.3 * v) * 0.18 - 0.5;
    // Deep gaps between them, but none that flies much faster than the rest.
    fingers *= fingers < 0.0 ? 1.6 : 1.0;
    knots = quickFractalNoise(v * 0.62 + 7.0) - 0.47 + 0.55 * (quickNoise(v * 1.9 + 31.0) - 0.5);
  }
  // Faster upwards than aside.
  float most = 13.3 - 3.1 * aside * aside + 3.4 * fingers;
  float inside = (most - fast) / most;
  float cone = smoothstep(1.05 + 0.5 * fingers, 0.42, aside);
  float front = exp(-pow((inside - 0.09) / 0.085, 2.0));
  float fill = smoothstep(0.0, 0.1, inside) * (0.36 + 0.5 * exp(-6.0 * aside * aside)) * (1.0 - 0.45 * inside);
  float body = cone * (0.85 * front + fill) * smoothstep(-0.02, 0.05, inside);
  return max(0.0, body * (1.0 + 2.6 * knots * rough));
}
`;

/** A box around the plume that rays start from. */
export const plumeVertex = /* glsl */ `
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRay = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const plumeFragment = /* glsl */ `
precision highp float;
varying vec3 vRay;
/** From the camera to the middle of Jupiter and to the place of the impact. */
uniform vec3 uMiddle;
uniform vec3 uSite;
/** East, north and up there, as columns on the axes of the world. */
uniform mat3 uLocal;
uniform float uGround;
uniform vec3 uSunward;
/** Seconds for which parcels have flown, and km/s2. */
uniform float uFlown;
uniform float uPull;
/** Beyond this from the site there is nothing of it. */
uniform float uEdge;
uniform float uThick;
/** The colour of its own glow, and how far out it glows, km. */
uniform vec3 uGlow;
uniform float uHot;
/** Infrared glow of what is still warm. */
uniform float uWarm;
/** How far the gas has rolled over in itself. */
uniform float uRolled;
uniform float uStrength;
uniform int uSteps;
${noiseGlsl}
${quickNoiseGlsl}
${plumeGlsl}

/** The speed with which a parcel left that is here now. */
vec3 speedOf(vec3 from, float high) {
  // Along the ground and up. Over thousands of km the ground bends away.
  vec3 local = from * uLocal;
  float flat_ = length(local.xy);
  float along = uGround * atan(flat_, uGround + local.z);
  return vec3(local.xy / max(flat_, 1e-3) * along, high + 0.5 * uPull * uFlown * uFlown) / uFlown;
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(uSite, ray);
  float reach = uEdge * uEdge - max(dot(uSite, uSite) - along * along, 0.0);
  if (reach <= 0.0) discard;
  float from = max(0.0, along - sqrt(reach));
  float to = along + sqrt(reach);
  // Jupiter hides what is behind it.
  float nearest = dot(uMiddle, ray);
  float under = uGround * uGround - max(dot(uMiddle, uMiddle) - nearest * nearest, 0.0);
  if (under > 0.0 && nearest > 0.0) to = min(to, nearest - sqrt(under));
  if (to <= from) discard;

  vec3 light = vec3(0.0);
  float open = 1.0;
  float stride = (to - from) / float(uSteps);
  float t = from + stride * hash3(vec3(gl_FragCoord.xy, 1.0));
  for (int i = 0; i < uSteps; i++) {
    vec3 at = ray * t - uMiddle;
    float high = length(at) - uGround;
    vec3 p = ray * t - uSite;
    vec3 v = speedOf(p, high);
    float dense = high < -30.0 ? 0.0 : launched(v, 1.0);
    if (dense > 0.004) {
      float lets = exp(-dense * uThick * stride);
      // Sunlight passes over the edge of Jupiter, and gets redder close to it.
      float up = dot(at, uSunward);
      float over = length(at - up * uSunward) - uGround;
      float day = up > 0.0 ? 1.0 : smoothstep(-20.0, 90.0, over);
      vec3 sun = mix(vec3(1.0, 0.55, 0.3), vec3(1.0, 0.95, 0.88), up > 0.0 ? 1.0 : smoothstep(0.0, 420.0, over));
      // Less light deeper inside, seen from the Sun.
      vec3 ahead = speedOf(p + uSunward * uEdge * 0.09, high + dot(at / length(at), uSunward) * uEdge * 0.09);
      float shade = exp(-1.7 * launched(ahead, 0.0));
      vec3 dust = vec3(0.78, 0.71, 0.63) * sun * day * (0.24 + 1.15 * shade) + 0.012;
      float hot = exp(-pow(length(p) / uHot, 2.0));
      vec3 glow = vec3(0.0);
      if (uGlow.r > 0.002) {
        // Billows: the gas inside is hot and bright, and what has cooled lies over it as a dark red crust.
        vec3 q = v * vec3(0.95, 0.95, 0.75) - vec3(0.0, 0.0, uRolled);
        float bend = quickNoise(0.6 * q + 21.0);
        float churn = quickFractalNoise(q + 1.7 * bend) + 0.34 * (quickNoise(3.7 * q + 5.0) - 0.5);
        float heat = smoothstep(0.36, 0.72, churn);
        glow = uGlow * mix(vec3(0.34, 0.13, 0.07), vec3(1.7, 1.95, 2.2), heat * heat) * hot * (0.5 + 1.5 * dense);
      }
      glow += vec3(0.42, 0.075, 0.025) * uWarm * (0.35 + dense) * exp(-max(high, 0.0) / 900.0);
      light += open * (1.0 - lets) * (dust + glow);
      open *= lets;
      if (open < 0.03) break;
    }
    t += stride;
  }
  gl_FragColor = vec4(light * uStrength, (1.0 - open) * uStrength);
}
`;

/** Most impacts that can have left a mark. */
export const MOST_STRIKES = 23;

/** What the impacts do to the clouds: a thin layer above them, on the axes of Jupiter. */
export const scarVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
uniform vec3 uRadii;
void main() {
  vSurface = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * (position / (uRadii * uRadii)));
  vToCamera = -world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`;

export const scarFragment = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vSurface;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
uniform vec3 uRadii;
uniform vec3 uSunward;
/** Longitude and latitude in radians, seconds since the impact, and how large a mark it leaves, 0 to 3. */
uniform vec4 uStrikes[${MOST_STRIKES}];
uniform int uCount;
/** Winds by latitude from pole to pole, radians per day. */
uniform sampler2D uDrift;
/** The dark belt that all of them become, 0 to 1. */
uniform float uBelt;
uniform float uDays;
/** Light of a whole day at once, 0 to 1. */
uniform float uDayMean;
uniform vec3 uSunBody;
/** The last impact: its light on the clouds, and the glow where its plume falls down. */
uniform vec4 uFlash;
uniform vec2 uFlashAt;
uniform float uFlown;
uniform float uPull;
uniform float uLanding;
/** How much finer clouds are drawn, for a camera close by. */
uniform float uClose;
${noiseGlsl}
${quickNoiseGlsl}
${plumeGlsl}
const float PI_ = 3.14159265359;

float turnOf(float a) {
  return mod(a + PI_, 2.0 * PI_) - PI_;
}
float dayMean(vec3 p) {
  float across = length(p.xy) * length(uSunBody.xy);
  float along = p.z * uSunBody.z;
  float half_ = acos(clamp(-along / max(across, 1e-5), -1.0, 1.0));
  return max(0.0, (half_ * along + across * sin(half_)) / PI_);
}

/** How dark an impact has made a place, km east and north of it, after so many seconds. */
float scar(vec2 off, float since, float mark, float seed) {
  float large = mark > 2.5 ? 1.0 : mark > 1.7 ? 0.56 : mark > 1.2 ? 0.44 : 0.0;
  float away = length(off);
  float hours = since / 3600.0;
  // Ragged edges.
  float torn = quickFractalNoise(vec3(off * 0.00055, seed)) - 0.47;
  float fine = quickFractalNoise(vec3(off * 0.0019, seed + 9.0)) - 0.47;
  float settled = smoothstep(0.12, 0.42, hours);
  // The core, and a streak from there to the side that the piece came from.
  float size = mark > 0.0 ? mix(800.0, 1300.0, large) : 0.0;
  if (mark <= 0.0) return 0.0;
  vec2 back = vec2(0.42, -0.91);
  float along = clamp(dot(off, back), 0.0, 1500.0 * large + 200.0);
  float core = length(off - back * along) / size + 0.9 * torn + 0.7 * fine;
  float dark = 0.95 * smoothstep(1.12, 0.5, core);
  if (large > 0.0) {
    // Where the plume has come down: a crescent. It slides on outwards for an hour.
    vec2 way = off / max(away, 1.0);
    float aim = acos(clamp(dot(way, normalize(vec2(0.574, -0.819))), -1.0, 1.0));
    float slides = mix(0.62, 1.0, 1.0 - exp(-max(hours - 0.25, 0.0) * 1.9));
    float inner = 6000.0 * large * mix(0.86, 1.0, slides);
    float outer = 13000.0 * large * slides;
    float rays = quickNoise(vec3(way * 13.0, seed + 3.0)) * 0.6 + quickNoise(vec3(way * 31.0, seed + 5.0)) * 0.4;
    float r = away * (1.0 + 0.32 * torn + 0.1 * (rays - 0.5));
    float ring = smoothstep(0.8 * inner, 1.12 * inner, r) * (1.0 - smoothstep(0.62 * outer, 1.02 * outer, r + 2600.0 * large * (rays - 0.5)));
    float open = smoothstep(2.0 + 0.5 * torn, 0.85, aim);
    dark = max(dark, 0.78 * ring * open * (0.62 + 0.75 * rays + 0.8 * fine));
    // Thin rays from the end of the streak to the crescent.
    float thin = smoothstep(0.55, 0.85, rays) * smoothstep(1000.0 * large, 2200.0 * large, away) * (1.0 - smoothstep(0.8 * inner, 1.1 * inner, away));
    dark = max(dark, 0.36 * thin * open);
    // The wave in the air, clearest on the far side: Hammel et al. 1995.
    float wave = 586.0 + 0.454 * since;
    float gone = 1.0 - smoothstep(2.4, 4.2, hours);
    float edge = exp(-pow((away - wave * (1.0 + 0.02 * torn)) / 260.0, 2.0));
    float second = exp(-pow((away - 0.44 * wave) / 200.0, 2.0));
    dark = max(dark, gone * (0.62 * edge + 0.2 * second) * (0.45 + 0.55 * smoothstep(0.7, 2.6, aim)) * (0.75 + 1.1 * fine));
  }
  return clamp(dark, 0.0, 1.0) * settled;
}

void main() {
  vec3 p = normalize(vSurface);
  vec3 normal = normalize(vNormalWorld);
  float lat = atan(p.z * uRadii.z, length(p.xy) * uRadii.x);
  float lon = atan(p.y, p.x);
  float round_ = uRadii.x * cos(lat);
  float drift = texture2D(uDrift, vec2(lat / PI_ + 0.5, 0.5)).r;
  float dark = 0.0;
  for (int i = 0; i < uCount; i++) {
    vec4 one = uStrikes[i];
    float days = one.z / 86400.0;
    // Where the wind has taken this air from since then.
    float east = turnOf(lon - one.x - drift * days);
    vec2 off = vec2(east * round_, (lat - one.y) * uRadii.x);
    if (abs(off.y) > 16000.0 || abs(off.x) > 17000.0) continue;
    // Drawn out into threads, it becomes too thin to see, and the belt takes over.
    dark = max(dark, scar(off, one.z, one.w, 5.0 * float(i)) * (1.0 - smoothstep(9.0, 34.0, days)));
  }
  if (uBelt > 0.0) {
    float middle = (lat + 0.785) / 0.1;
    vec3 q = vec3(cos(lon - drift * uDays), sin(lon - drift * uDays), lat * 9.0);
    float uneven = quickFractalNoise(q * vec3(3.2, 3.2, 2.0)) + 0.5 * quickFractalNoise(q * vec3(9.0, 9.0, 5.0));
    dark = max(dark, uBelt * 0.85 * exp(-middle * middle) * smoothstep(0.42, 0.95, uneven));
  }
  float sun = dot(normal, uSunward);
  float day = smoothstep(-0.02, 0.06, sun) * pow(max(sun, 0.0), 0.8);
  day = mix(day, pow(dayMean(p) * 2.7, 0.8), uDayMean);
  vec3 toCamera = normalize(vToCamera);
  float facing = clamp(dot(normal, toCamera), 0.0, 1.0);
  // Brown and nearly black, high above the haze, so it stays dark towards the edge.
  vec3 color = vec3(0.13, 0.092, 0.07) * day;
  float cover = 0.93 * dark;
  if (uClose > 0.0) {
    // Finer clouds than the map has, drawn out along the wind.
    vec2 q = vec2(lon * round_, lat * uRadii.x) * vec2(0.0011, 0.0034);
    float bend = quickFractalNoise(vec3(q * 0.6, 3.0));
    float threads = quickFractalNoise(vec3(q + 2.4 * bend, 11.0)) - 0.47;
    float haze = clamp(-threads * 1.5, 0.0, 0.5) * uClose * (1.0 - cover);
    color = mix(color, vec3(0.3, 0.23, 0.18) * day, haze * (1.0 - dark));
    cover = max(cover, haze);
  }
  vec3 light = color * cover;
  // Light of the explosion on the clouds around it.
  if (uFlash.w > 0.0 || uLanding > 0.0) {
    vec2 off = vec2(turnOf(lon - uFlashAt.x) * round_, (lat - uFlashAt.y) * uRadii.x);
    float away = length(off);
    float bent = quickNoise(vec3(off * 0.006, 7.0));
    float puffs = 0.3 + 1.0 * quickFractalNoise(vec3(off * vec2(0.004, 0.011) + bent, 2.0));
    puffs += 0.9 * (quickFractalNoise(vec3(off * vec2(0.019, 0.047) + 2.0 * bent, 5.0)) - 0.4) * uClose;
    light += uFlash.rgb * puffs / (1.0 + pow(away / uFlash.w, 2.0));
    if (uLanding > 0.0 && away < 14000.0) {
      vec3 v = vec3(off / uFlown, 0.5 * uPull * uFlown);
      float falls = launched(v, 1.0) * v.z / 8.0;
      light += vec3(1.0, 0.24, 0.07) * falls * uLanding * (0.55 + 0.45 * (1.0 - facing));
    }
  }
  if (cover < 0.004 && dot(light, vec3(1.0)) < 0.004) discard;
  gl_FragColor = vec4(light, cover);
  #include <logdepthbuf_fragment>
}
`;

/** The light of the hit: it breaks out of the clouds upwards, in uneven jets. The square faces the camera. */
export const burstOutFragment = /* glsl */ `
precision highp float;
varying vec2 vPlace;
uniform float uStrength;
uniform float uSeconds;
${noiseGlsl}
void main() {
  // The clouds hide its lower half.
  vec2 p = vec2(vPlace.x, vPlace.y > 0.0 ? 0.8 * vPlace.y : 3.4 * vPlace.y);
  float away = length(p);
  if (away > 1.0) discard;
  vec2 way = p / max(away, 1e-4);
  float jets = valueNoise(vec3(way * 3.1, 0.35 * uSeconds)) * 0.62 + valueNoise(vec3(way * 9.0, 0.6 * uSeconds + 5.0)) * 0.38;
  float torn = away / (0.35 + 1.5 * jets * jets);
  float ends = pow(1.0 - away, 2.0);
  float core = 3.4 * exp(-pow(torn / 0.105, 2.0));
  float halo = 0.75 * exp(-torn / 0.085);
  // Light on the haze above the clouds.
  float haze = 0.5 * exp(-abs(vPlace.y - 0.012) / 0.016) * exp(-abs(vPlace.x) / 0.26);
  vec3 color = vec3(1.0, 0.97, 0.9) * core + vec3(1.0, 0.62, 0.28) * halo + vec3(1.0, 0.8, 0.55) * haze;
  gl_FragColor = vec4(color * ends * uStrength, 1.0);
}
`;
