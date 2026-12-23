/**
 * The sky behind something far outside, for shaders that also bend its light: stars as examples, and our own
 * Milky Way. Needs `noiseGlsl`.
 */
export const ownSkyGlsl = /* glsl */ `
uniform mat3 uToEquatorial;
uniform sampler2D uSky;
uniform float uSkyThere;
vec3 starlight(vec3 ray) {
  vec3 sum = vec3(0.0);
  // Many faint stars and a few bright ones.
  for (int i = 0; i < 2; i++) {
    float cells = i == 0 ? 90.0 : 38.0;
    vec3 cell = floor(ray * cells);
    float pick = hash3(cell + 100.0 + 31.0 * float(i));
    float rare = i == 0 ? 0.93 : 0.955;
    if (pick < rare) continue;
    vec3 center = normalize(cell + 0.5);
    float spot = 1.0 - smoothstep(0.0, i == 0 ? 0.0036 : 0.0062, length(ray - center));
    vec3 tint = mix(vec3(1.0, 0.72, 0.45), vec3(0.62, 0.8, 1.0), hash3(cell));
    sum += tint * spot * (i == 0 ? 0.7 : 1.5) * (0.3 + (pick - rare) / (1.0 - rare));
  }
  return sum;
}

vec3 skyAt(vec3 ray) {
  // Stars too faint to tell apart: without them the dark discs would not stand out.
  vec3 seen = 1.3 * starlight(ray) + vec3(0.03, 0.045, 0.085) * (0.4 + fractalNoise(ray * 5.0));
  if (uSkyThere < 0.5) return seen;
  vec3 d = normalize(uToEquatorial * ray);
  float ra = atan(d.y, d.x) / 6.28318530718;
  vec2 uv = vec2(fract(0.5 + 0.74 - ra), 0.5 + asin(clamp(d.z, -1.0, 1.0)) / 3.14159265359);
  vec3 color = textureLod(uSky, uv, 0.0).rgb;
  float glow = dot(color, vec3(0.33));
  return seen + color * smoothstep(0.06, 0.6, glow) * 0.42;
}
`;
