/** Two galaxies that meet, in kpc around their centre of mass. Members: see core/galaxy/meeting.ts. */
export const MEMBER_COUNT = 4;

export const meetingStarVertex = /* glsl */ `
// Place and speed in one frame of the simulation, and in the next one.
attribute vec4 aTo;
attribute vec4 aSpeed;
attribute vec4 aToSpeed;
attribute vec3 aColor;
attribute float aSize;
attribute float aMember;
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
uniform float uPixels;
varying vec3 vColor;
varying float vLight;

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
  if (uGlow > 0.0) {
    float wide = uGlow * uPixels / max(gl_Position.w, 1e-3);
    gl_PointSize = clamp(wide, 2.0, 40.0);
    // The same light, however small it is drawn.
    vLight *= min(1.0, wide * wide / (gl_PointSize * gl_PointSize));
  } else {
    gl_PointSize = aSize * uLarger;
  }
}
`;

export const meetingStarFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
uniform float uGlow;
varying vec3 vColor;
varying float vLight;
void main() {
  float light = 1.0;
  if (uGlow > 0.0) {
    vec2 p = 2.0 * gl_PointCoord - 1.0;
    light = max(0.0, 1.0 - dot(p, p));
    light *= light;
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
varying float vTime;
void main() {
  float light;
  if (vTime < uNow) {
    light = 0.25 + 0.75 * exp((vTime - uNow) / 900.0);
  } else {
    // Dots for what is still to come.
    if (fract(vTime / 120.0) > 0.4) discard;
    light = 0.3;
  }
  gl_FragColor = vec4(uColor * light * uStrength, 1.0);
}
`;
