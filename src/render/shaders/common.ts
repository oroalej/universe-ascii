/** Value noise and fractal noise on the unit sphere, for surfaces without a map. */
export const noiseGlsl = /* glsl */ `
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float valueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x),
        mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
        mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fractalNoise(vec3 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * valueNoise(p);
    p = p * 2.03 + 17.1;
    weight *= 0.5;
  }
  return sum;
}
`;

/**
 * The same kinds of noise, for shaders that need it at every step along a line of sight. The random
 * numbers come from a volume that repeats after 64 steps, and the graphics card blends eight of them in
 * one go.
 */
export const quickNoiseGlsl = /* glsl */ `
uniform highp sampler3D uRandom;
float quickNoise(vec3 p) {
  vec3 f = fract(p);
  return texture(uRandom, (floor(p) + 0.5 + f * f * (3.0 - 2.0 * f)) / 64.0).r;
}
float quickFractalNoise(vec3 p) {
  return 0.5 * quickNoise(p) + 0.25 * quickNoise(p * 2.03 + 17.1)
    + 0.125 * quickNoise(p * 4.1209 + 51.813) + 0.0625 * quickNoise(p * 8.365427 + 122.28039);
}
`;

/** Fraction of the Sun's disc left visible past a spherical occluder. */
export const shadowGlsl = /* glsl */ `
float sunVisible(vec3 point, vec3 sunPosition, float sunRadius, vec4 occluder) {
  vec3 toSun = sunPosition - point;
  vec3 toOccluder = occluder.xyz - point;
  float sunDistance = length(toSun);
  float occluderDistance = length(toOccluder);
  if (occluder.w <= 0.0 || occluderDistance >= sunDistance || occluderDistance <= occluder.w) return 1.0;
  float sunAngle = sunRadius / sunDistance;
  float occluderAngle = occluder.w / occluderDistance;
  // The chord between unit vectors keeps its precision for tiny angles, unlike acos(dot()).
  float separation = length(toSun / sunDistance - toOccluder / occluderDistance);
  // In radii of the Sun.
  float size = occluderAngle / sunAngle;
  float apart = separation / sunAngle;
  if (apart >= 1.0 + size) return 1.0;
  if (apart <= abs(1.0 - size)) return size >= 1.0 ? 0.0 : 1.0 - size * size;
  // Area of the lens where the two discs overlap.
  float sunPart = acos(clamp((apart * apart + 1.0 - size * size) / (2.0 * apart), -1.0, 1.0));
  float otherPart = acos(clamp((apart * apart + size * size - 1.0) / (2.0 * apart * size), -1.0, 1.0));
  float kite = 0.5 * sqrt(max(0.0,
    (1.0 + size - apart) * (apart + 1.0 - size) * (apart + size - 1.0) * (apart + size + 1.0)));
  return 1.0 - (sunPart + size * size * otherPart - kite) / 3.14159265359;
}
`;
