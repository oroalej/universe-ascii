/** Landing sites: dots with a dark rim, which keeps them apart from bright ground. */
export const landingVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
uniform float uDensity;
varying vec3 vColor;
varying float vRing;
void main() {
  vColor = aColor;
  // The larger mark of the chosen site gets a ring around its dot.
  vRing = step(20.0, aSize);
  gl_PointSize = aSize * uDensity;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const landingFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vRing;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float dot = 1.0 - smoothstep(0.55, 0.7, r);
  float small = 1.0 - smoothstep(0.24, 0.34, r);
  float ring = smoothstep(0.58, 0.68, r) * (1.0 - smoothstep(0.86, 1.0, r));
  float light = mix(dot, max(small, ring), vRing);
  float cover = 1.0 - smoothstep(0.86, 1.0, r);
  gl_FragColor = vec4(vColor * light, mix(cover, max(light, 0.55 * cover), vRing));
}
`;
