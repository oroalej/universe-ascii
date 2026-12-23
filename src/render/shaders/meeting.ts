/** Two galaxies that meet, in kpc around their centre of mass. Members: see core/galaxy/meeting.ts. */
export const MEMBER_COUNT = 4;
/** In which newborn stars lose most of their light, millions of years. */
const YOUNG_MYR = 40;

export const meetingStarVertex = /* glsl */ `
// Place and speed in one frame of the simulation, and in the next one.
attribute vec4 aTo;
attribute vec4 aSpeed;
attribute vec4 aToSpeed;
attribute vec3 aColor;
attribute float aSize;
attribute float aMember;
// Millions of years from today at which gas becomes a star. 0 for gas that never does, and less for stars.
attribute float aBirth;
uniform float uMyr;
uniform float uUnit;
uniform float uShare;
uniform float uReach;
// 0 while each galaxy only turns.
uniform float uSimulated;
uniform vec3 uCentres[${MEMBER_COUNT}];
// Where the middles are in the first frame.
uniform vec3 uFirst[${MEMBER_COUNT}];
uniform vec3 uSpins[${MEMBER_COUNT}];
uniform float uAngles[${MEMBER_COUNT}];
uniform float uLights[${MEMBER_COUNT}];
uniform float uLarger;
// Width of the glow around a star, kpc, or 0 for the star itself. Pixels for something as wide as its distance.
uniform float uGlow;
// 1 to draw clouds of gas instead of stars.
uniform float uGas;
uniform float uPixels;
uniform vec3 uYoung;
// Colours of gas: most of them are in between.
uniform vec3 uCloud;
uniform vec3 uThin;
varying vec3 vColor;
varying float vLight;
// Another one for each cloud, so that no two look alike.
varying float vSeed;

vec3 turned(vec3 p, vec3 axis, float angle) {
  return p * cos(angle) + cross(axis, p) * sin(angle) + axis * dot(axis, p) * (1.0 - cos(angle));
}

void main() {
  int member = int(aMember + 0.5);
  vec3 place;
  if (uSimulated > 0.5) {
    float t = uShare;
    float left = 1.0 - t;
    place = position * (1.0 + 2.0 * t) * left * left + aTo.xyz * t * t * (3.0 - 2.0 * t);
    place += uReach * (aSpeed.xyz * t * left * left - aToSpeed.xyz * t * t * left);
    place *= uUnit;
  } else {
    place = uCentres[member] + turned(position * uUnit - uFirst[member], uSpins[member], uAngles[member]);
  }
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place, 1.0);
  vColor = aColor;
  vLight = uLights[member];
  vSeed = fract(aColor.x * 91.7 + aColor.y * 57.3 + aBirth * 0.137) * 6.2832;
  bool cloud = aBirth > -0.5 && (aBirth < 0.5 || uMyr < aBirth);
  // Hot blue stars shine for tens of millions of years, and light up the gas around them.
  float young = aBirth > 0.5 && !cloud ? exp((aBirth - uMyr) / ${YOUNG_MYR}.0) : 0.0;
  if (uGas > 0.5) {
    vColor = mix(uCloud, uThin, fract(vSeed * 7.31)) * (0.4 + 0.6 * fract(vSeed * 3.77));
    // From far away the clouds are small, and would be lost among the stars.
    vLight *= (cloud ? 1.0 : 3.5 * young) * clamp(gl_Position.w / 70.0, 1.0, 2.2);
  } else if (cloud) {
    vLight = 0.0;
  }
  if (uGas < 0.5) vColor = mix(vColor, uYoung, young);
  if (uGlow > 0.0) {
    float wide = uGlow * uPixels / max(gl_Position.w, 1e-3);
    gl_PointSize = clamp(wide, 2.0, uGas > 0.5 ? 64.0 : 40.0);
    // The same light, however small it is drawn.
    vLight *= min(1.0, wide * wide / (gl_PointSize * gl_PointSize));
  } else {
    gl_PointSize = aSize * uLarger * (1.0 + 0.9 * young);
  }
  // Nothing to draw: out of the picture.
  if (vLight < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const meetingStarFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
uniform float uGlow;
uniform float uGas;
varying vec3 vColor;
varying float vLight;
varying float vSeed;
void main() {
  float light = 1.0;
  if (uGlow > 0.0) {
    vec2 p = 2.0 * gl_PointCoord - 1.0;
    if (uGas > 0.5) {
      // Drawn out one way, and torn into wisps. It fades before the edge of the point.
      float edge = max(0.0, 1.0 - dot(p, p));
      p = mat2(cos(vSeed), sin(vSeed), -sin(vSeed), cos(vSeed)) * p;
      p.y *= 1.5 + 0.7 * sin(vSeed * 3.0);
      p += 0.24 * sin(p.yx * 5.0 + vSeed * vec2(2.0, 5.0));
      light = edge * (0.65 + 0.35 * sin(p.x * 7.0 + vSeed * 4.0) * sin(p.y * 6.0 + vSeed));
    }
    light *= max(0.0, 1.0 - dot(p, p));
    if (uGas < 0.5) light *= light;
  }
  // Laid over what is behind it instead of added to it: crowds of stars would lose their colour.
  gl_FragColor = vec4(vColor, uStrength * light * vLight);
}
`;

export const meetingPathVertex = /* glsl */ `
attribute float aTime;
varying float vTime;
void main() {
  vTime = aTime;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const meetingPathFragment = /* glsl */ `
precision highp float;
uniform float uNow;
uniform float uStrength;
uniform vec3 uColor;
// Millions of years after which a path has faded, and what is left of it.
uniform float uFade;
uniform float uLeft;
varying float vTime;
void main() {
  float light;
  if (vTime < uNow) {
    light = uLeft + (1.0 - uLeft) * exp((vTime - uNow) / uFade);
    if (light < 0.02) discard;
  } else {
    if (uLeft <= 0.0) discard;
    // Dots for what is still to come.
    if (fract(vTime / 120.0) > 0.4) discard;
    light = 0.3;
  }
  gl_FragColor = vec4(uColor * light * uStrength, 1.0);
}
`;
