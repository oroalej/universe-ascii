/** Positions in kpc. Nothing here touches the depth buffer, so plain perspective is enough. */
export const galaxyVertex = /* glsl */ `
attribute vec3 aColor;
uniform float uPointSize;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_PointSize = uPointSize;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const galaxyFragment = /* glsl */ `
precision highp float;
uniform float uStrength;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uStrength, 1.0);
}
`;

export const sunPathVertex = /* glsl */ `
attribute float aAge;
varying float vAge;
void main() {
  vAge = aAge;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const sunPathFragment = /* glsl */ `
precision highp float;
uniform float uSpan;
uniform float uPhase;
uniform float uStrength;
varying float vAge;
void main() {
  // Brighter dashes run along the path towards the Sun, to show which way it goes.
  float wave = fract((vAge + uPhase) / 40.0);
  float dash = smoothstep(0.75, 1.0, wave);
  float fade = 0.35 + 0.65 * (1.0 - vAge / uSpan);
  gl_FragColor = vec4(vec3(1.0, 0.66, 0.2) * uStrength * fade * (0.75 + 1.1 * dash), 1.0);
}
`;
