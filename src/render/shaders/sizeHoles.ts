/**
 * A black hole in the line-up of sizes. Follows light back from the camera through the bent space
 * around one that does not spin, as in blackHole.ts, with finer gas, and with neighbours next to it.
 * Lengths are in gravitational radii: the horizon is at 2, and light on a circle at 3.
 *
 * THIN: a flat, dense disc as around a quasar, instead of a thick ring of thin hot gas.
 * JET: gas that shoots away along the axis.
 */
export const sizeHoleFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#include <common>
uniform sampler3D uNoise;
uniform vec3 uEye;
uniform vec3 uAxis;
uniform vec3 uSide;
uniform float uTime;
uniform float uStrength;
/** Length of the steps along a line of sight, 1 or more. */
uniform float uStride;
varying vec3 vRay;
#ifdef JET
const float FAR = 26.0;
#else
const float FAR = 12.0;
#endif
// Others stand next to it, so the gas ends early.
const vec2 GAS_ENDS = vec2(5.0, 11.0);

// Clouds and threads in the gas that go around as fast as its orbit, which winds them up into
// spirals; two sets take turns, so that they never get wound up into nothing.
vec2 lumps(float angle, float r, float height) {
  vec2 sum = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float age = fract(uTime / 170.0 + 0.5 * float(i));
    float turned = angle - age * 170.0 * pow(r, -1.5);
    vec3 at = vec3(r * cos(turned), r * sin(turned), height) * 0.071 + 0.37 * float(i);
    vec2 rough_ = texture(uNoise, at).rg;
    vec2 fine = texture(uNoise, at * 2.7 + 0.13 * rough_.x).rg;
    sum += (1.0 - abs(2.0 * age - 1.0)) * mix(rough_, fine, 0.42);
  }
  return sum;
}

float shiftOf(vec3 flatPart, float round_, float r, vec3 ray, float speed) {
  vec3 heading = cross(uAxis, flatPart) / round_;
  return sqrt(max(0.0, 1.0 - 2.0 / r)) * sqrt(1.0 - speed * speed)
    / (1.0 + speed * dot(heading, normalize(ray)));
}

void main() {
  vec3 ray = normalize(vRay);
  vec3 place = uEye;
  float along = -dot(place, ray);
  float miss = length(place + ray * along);
  if (miss >= FAR || along <= -FAR) discard;
  float start = along - sqrt(FAR * FAR - miss * miss);
  // One of the neighbours, whose gas is left out. Seen from outside, its shadow is a circle: light ends in
  // the hole if it would pass at less than sqrt(27) from it, here for a ray that is straight up to FAR.
  if (uStrength < 0.004 && start > 0.0) {
    if (miss * miss * (1.0 + 54.0 / (FAR * FAR * FAR)) > 27.0) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  if (start > 0.0) place += ray * start;
  vec3 light = vec3(0.0);
  // Share of the light from behind that still gets through.
  float clear = 1.0;
  vec3 swing = cross(place, ray);
  float h2 = dot(swing, swing);
  vec3 normalB = cross(uAxis, uSide);
  float before = dot(place, uAxis);
  for (int i = 0; i < 190; i++) {
    float r = length(place);
    if (r < 2.03) {
      clear = 0.0;
      break;
    }
    if (clear < 0.02) break;
    if (r > FAR + 1.0 && dot(place, ray) > 0.0) break;
    float stride = 0.1 * r;
    if (r < GAS_ENDS.y) stride = min(stride, 0.42);
    stride *= uStride;
    float r2 = r * r;
    ray -= 3.0 * h2 * place / (r2 * r2 * r) * stride;
    vec3 last = place;
    place += ray * stride;
    // Only the shadow is needed.
    if (uStrength < 0.004) continue;
    float height = dot(place, uAxis);

#ifdef JET
    // Widths grow with the height to the power 0.58, and the edges are brighter than the inside.
    float up = abs(height);
    float across = length(place - uAxis * height);
    float wide = 1.9 + 1.35 * pow(up, 0.58);
    if (up > 1.5 && across < 1.5 * wide) {
      float turned = atan(dot(place, normalB), dot(place, uSide)) + 5.0 * log(up) - uTime * 0.05;
      vec3 at = vec3(cos(turned) * 0.62, sin(turned) * 0.62, 0.035 * up - 0.008 * uTime);
      float thread = texture(uNoise, at).g;
      float edge = exp(-pow((across / wide - 1.0) / 0.17, 2.0)) + 0.16 * exp(-pow(across / (0.25 * wide), 2.0));
      float fade = smoothstep(1.5, 4.0, up) * exp(-up / 13.0) * (1.0 - smoothstep(18.0, 25.0, r));
      // The far one points away from us, and its light is beamed away too.
      float beam = height > 0.0 ? 1.0 : 0.04;
      light += vec3(0.55, 0.72, 1.0) * edge * fade * beam * (0.1 + 2.1 * pow(smoothstep(0.32, 0.72, thread), 2.0)) * 0.34 * stride * clear;
    }
#endif

#ifdef THIN
    if (before * height < 0.0) {
      vec3 cut = mix(last, place, before / (before - height));
      float round_ = length(cut);
      if (round_ > 5.6 && round_ < GAS_ENDS.y + 1.0) {
        float angle = atan(dot(cut, normalB), dot(cut, uSide));
        vec2 noise = lumps(angle, round_, 0.0);
        float shift = shiftOf(cut, round_, round_, ray, inversesqrt(round_ - 2.0));
        // Hot inside and cooler outside: Shakura & Sunyaev 1973.
        float warmth = pow(6.0 / round_, 3.0) * (1.0 - 0.8 * sqrt(5.5 / round_)) * 4.6;
        float dense = smoothstep(5.6, 6.3, round_) * (1.0 - smoothstep(8.5, GAS_ENDS.y + 1.0, round_));
        float grain = 0.22 + 1.5 * pow(smoothstep(0.3, 0.72, noise.y), 2.0) * (0.3 + 1.4 * smoothstep(0.3, 0.62, noise.x));
        vec3 tone = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.86, 0.66), smoothstep(0.55, 1.0, shift));
        tone = mix(tone, vec3(0.72, 0.86, 1.0), smoothstep(1.0, 1.45, shift));
        light += clear * tone * warmth * grain * dense * shift * shift * shift * 4.2;
        clear *= 1.0 - 0.94 * dense;
      }
    }
    before = height;
    // A little hot gas above and below.
    const float GAS = 0.12;
#else
    const float GAS = 1.0;
#endif
    // Thin hot gas in a thick ring, which glows but hides nothing.
    vec3 flatPart = place - uAxis * height;
    float round_ = length(flatPart);
    float puff = height / (0.3 * round_ + 0.2);
    if (abs(puff) > 2.3 || round_ < 2.2 || round_ > GAS_ENDS.y) continue;
    float angle = atan(dot(flatPart, normalB), dot(flatPart, uSide));
    float gas = exp(-0.5 * puff * puff) * smoothstep(2.2, 4.6, round_) * pow(round_ / 5.0, -3.2)
      * (1.0 - smoothstep(GAS_ENDS.x, GAS_ENDS.y, round_));
    if (gas < 0.003) continue;
    vec2 noise = lumps(angle, round_, height);
    float thread = smoothstep(0.3, 0.72, noise.y);
    gas *= (0.12 + 2.9 * thread * thread * thread) * (0.25 + 1.5 * smoothstep(0.3, 0.62, noise.x));
    // Gas that comes towards the camera looks brighter, and light loses energy on its way out.
    float shift = shiftOf(flatPart, round_, r, ray, 0.8 * inversesqrt(round_));
    float hot = clamp(1.3 * shift - 0.9 + 0.75 * thread, 0.0, 1.0);
    vec3 color = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.85, 0.56), hot);
    light += GAS * clear * color * gas * shift * shift * shift * stride;
  }
  // The sky behind shows through, unless the hole or its disc is in the way.
  gl_FragColor = vec4((1.0 - exp(-0.62 * light)) * uStrength, 1.0 - clear * step(0.02, clear));
}
`;
