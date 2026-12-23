/** Points along the trail of a rocket. */
export const TRAIL_POINTS = 40;

/** A box around all of the smoke. Places are in m on the axes of the launch pad: up, east and north. */
export const smokeVolumeVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uFrom;
uniform vec3 uTo;
varying vec3 vPlace;
varying float vDepth;
void main() {
  vPlace = mix(uFrom, uTo, position + 0.5);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  vDepth = gl_Position.w;
  #include <logdepthbuf_vertex>
}
`;

/**
 * Clouds of a launch, added up along each line of sight: a box of cells on the pad has their large shapes, and the
 * trail of the rocket is a column around a list of points. Billows of all sizes are carved out of both.
 */
export const smokeVolumeFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler3D uCells;
uniform sampler3D uFlow;
uniform sampler3D uNoise;
uniform vec3 uEye;
/** Everything, and the box of cells. */
uniform vec3 uFrom;
uniform vec3 uTo;
uniform vec3 uCellsFrom;
uniform vec3 uCellsTo;
uniform float uPad;
/** How much light gets stuck in the clouds on the pad, 0 to 1. */
uniform float uThick;
uniform float uFastest;
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uSunlight;
uniform vec3 uSkylight;
/** Of the clouds on the pad, m. */
uniform float uLumps;
/** Steam, dark smoke and the trail. */
uniform vec3 uTones[3];
/** Centre and radius, and how dense it is, from the top to the foot. */
uniform vec4 uTrail[${TRAIL_POINTS}];
uniform float uTrailDense[${TRAIL_POINTS}];
uniform float uTrails;
/** The two ends of the flame, its radius at both, and how bright it is. */
uniform vec3 uFlameFrom;
uniform vec3 uFlameTo;
uniform vec2 uFlameWide;
uniform float uFlame;
uniform vec3 uFirelight;
uniform int uSteps;
varying vec3 vPlace;
varying float vDepth;

/** Bubbles of the noise side by side in one repeat. */
#define BUBBLES 8.0
/** How much the smoke hides in one metre, for lumps of 20 m. */
#define THICK 0.4
/** Seconds after which billows are drawn anew. */
#define DRIFTS 2.6
/** How far a flame lights the smoke around it, m. */
#define FIRE_REACH 34.0

/**
 * Lumps like those of a cauliflower: 0 in the creases between them, 1 on top. A thick cloud has large ones with small
 * ones on them, and a thin column only small ones.
 */
float billows(vec3 p, float wide, int layers) {
  // Large ones in some places, and small ones in others.
  wide *= exp(4.5 * (textureLod(uNoise, p.zxy / (30.0 * wide), 0.0).r - 0.5));
  float level = max(0.0, log(wide / 3.0) / 0.8);
  float first = floor(level);
  float sum = 0.0;
  float whole = 0.0;
  vec3 bend = vec3(0.0);
  for (int i = 0; i < layers; i++) {
    float own = first + 1.0 - float(i);
    float below = level - own;
    float share = below < 0.0 ? 1.0 + below : exp(-0.46 * below);
    if (own < -0.5 || share < 0.04) continue;
    vec4 found = textureLod(uNoise, p.yzx / (BUBBLES * 3.0 * exp(0.8 * own)) + bend + 0.37 * own, 0.0);
    // Bubbles alone would look like a heap of pebbles.
    sum += share * mix(sqrt(found.b), smoothstep(0.25, 0.7, found.r), 0.16);
    whole += share;
    bend = 0.1 * (found.rgr - 0.5) * vec3(1.0, 1.0, -1.0);
  }
  return whole > 0.0 ? smoothstep(0.15, 0.85, sum / whole) : 0.5;
}

/** Billows that drift with the flow. Two sets of them take turns, or the flow would tear them apart. */
float drifting(vec3 p, vec3 flow, int layers) {
  float phase = uTime / DRIFTS;
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float own = phase + 0.5 * float(i);
    float share = smoothstep(0.32, 0.68, 1.0 - abs(2.0 * fract(own) - 1.0));
    if (share < 0.01) continue;
    vec3 from = p - flow * (fract(own) - 0.5) * DRIFTS;
    sum += share * billows(from + 31.7 * mod(floor(own), 13.0) + 77.0 * float(i), uLumps, layers);
  }
  return sum;
}

/** The trail at a height: its middle and radius, how dense it is there, and which way it leads. */
vec4 trailAt(float height, out float dense, out vec3 along) {
  float share = clamp((uTrail[0].x - height) / (uTrail[0].x - uTrail[${TRAIL_POINTS - 1}].x), 0.0, 1.0);
  float at = min(sqrt(share) * ${(TRAIL_POINTS - 1).toFixed(1)}, ${(TRAIL_POINTS - 1.001).toFixed(3)});
  int i = int(at);
  vec4 above = uTrail[i];
  vec4 below = uTrail[i + 1];
  float part = clamp((above.x - height) / max(0.01, above.x - below.x), 0.0, 1.0);
  dense = mix(uTrailDense[i], uTrailDense[i + 1], part);
  along = normalize(above.xyz - below.xyz);
  return mix(above, below, part);
}

vec2 through(vec3 from, vec3 ray, vec3 low, vec3 high) {
  vec3 a = (low - from) / ray;
  vec3 b = (high - from) / ray;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  return vec2(max(max(near.x, near.y), max(near.z, 0.0)), min(far.x, min(far.y, far.z)));
}

/** How deep a place lies in the smoke, once the creases have been cut into it. Less than 0 is outside. */
float carved(float body, float lump) {
  return 1.1 * body - 0.06 - 0.8 * (1.0 - lump);
}

void main() {
  vec3 ray = normalize(vPlace - uEye);
  ray += vec3(equal(ray, vec3(0.0))) * 1e-6;
  vec2 whole = through(uEye, ray, uFrom, uTo);
  vec2 pad = uPad > 0.0 ? through(uEye, ray, uCellsFrom, uCellsTo) : vec2(1e9, -1e9);
  if (whole.x >= whole.y) discard;

  // Where the line of sight passes the flame, and how much of it that is.
  vec3 flame = uFlameTo - uFlameFrom;
  float covers = 0.0;
  float atFlame = 1e9;
  if (uFlame > 0.0) {
    vec3 gap = uEye - uFlameFrom;
    float a = dot(flame, flame);
    float b = dot(flame, ray);
    float along = clamp((dot(gap, flame) - b * dot(gap, ray)) / max(1e-3, a - b * b), 0.0, 1.0);
    atFlame = dot(uFlameFrom + along * flame - uEye, ray);
    float off = length(uEye + ray * atFlame - uFlameFrom - along * flame);
    covers = uFlame * (1.0 - smoothstep(0.6, 1.0, off / mix(uFlameWide.x, uFlameWide.y, along))) * (1.0 - smoothstep(0.75, 1.0, along));
  }

  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float t = whole.x;
  float left = 1.0;
  float front = 1.0;
  bool passed = false;
  vec3 color = vec3(0.0);
  float seen = -1.0;
  float middle = 0.0;
  float weight = 0.0;
  float forward = pow(max(0.0, dot(ray, uSun)), 5.0);
  bool first = true;
  for (int i = 0; i < uSteps; i++) {
    if (t > whole.y) break;
    vec3 p = uEye + ray * t;
    if (!passed && t > atFlame) {
      passed = true;
      front = left;
      left *= 1.0 - covers;
    }
    // How far it is to the next thing that could be there.
    float ahead = 1e9;
    float body = 0.0;
    vec4 cell = vec4(0.0);
    bool inside = t >= pad.x && t < pad.y;
    if (inside) {
      cell = textureLod(uCells, (p - uCellsFrom) / (uCellsTo - uCellsFrom), 0.0);
      body = cell.r;
      ahead = body < 0.02 ? 7.0 : 0.0;
    } else if (t < pad.x) ahead = pad.x - t + 0.01;
    float dense = 0.0;
    float column = 0.0;
    float wide = 1.0;
    vec3 aside = vec3(0.0);
    if (uTrails > 0.0) {
      vec3 along;
      vec4 trail = trailAt(p.x, dense, along);
      vec3 off = p - trail.xyz;
      aside = off - along * dot(off, along) * step(abs(off.x), 1.0);
      wide = trail.w;
      float away = length(aside) / wide;
      column = 1.0 - away * away;
      float gap = (away - 1.0) * wide;
      ahead = min(ahead, gap > 0.0 ? max(0.7 * gap, 0.12 * wide) : 0.0);
      if (dense < 0.01) column = 0.0;
    }
    float size = max(0.0022 * t, 0.06 * max(uLumps, column > 0.0 ? wide : 0.0));
    if (ahead > 0.0) {
      t += max(ahead, size) * (first ? 0.3 + 0.7 * dither : 1.0);
      first = false;
      continue;
    }
    first = false;

    // The billows eat into the edge.
    float shape = -1.0;
    float lump = 0.0;
    float opaque = 0.0;
    vec3 flow = vec3(0.0);
    vec4 move = vec4(0.0);
    if (body > 0.0) {
      move = textureLod(uFlow, (p - uCellsFrom) / (uCellsTo - uCellsFrom), 0.0);
      flow = (2.0 * move.rgb - 1.0) * uFastest;
      if (body > 0.08) {
        lump = drifting(p, flow, 5);
        shape = carved(body, lump);
        opaque = THICK * uThick * 20.0 / uLumps * clamp(shape * 7.0, 0.0, 1.0);
      }
    }
    float ofTrail = 0.0;
    if (column > 0.0) {
      float own = billows(p, wide, 5);
      float cut = carved(column, own);
      float thick = THICK * 20.0 / wide * clamp(cut * 6.0, 0.0, 1.0) * dense;
      if (thick > opaque) {
        ofTrail = thick / (thick + opaque);
        shape = mix(shape, cut, ofTrail);
        lump = mix(lump, own, ofTrail);
      }
      opaque = max(opaque, thick);
    }
    float stride = size * (shape < -0.25 ? 1.8 : 1.0);
    if (opaque > 0.0005) {
      // A little closer to the Sun: is there less smoke?
      float next = 0.0;
      float reach = 0.16 * mix(uLumps, wide, ofTrail);
      vec3 toSun = p + uSun * reach;
      if (ofTrail < 0.5) {
        float there = textureLod(uCells, (toSun - uCellsFrom) / (uCellsTo - uCellsFrom), 0.0).r;
        next = carved(there, drifting(toSun, flow, 4));
      } else {
        vec3 beside = aside + uSun * reach;
        next = carved(1.0 - dot(beside, beside) / (wide * wide), billows(toSun, wide, 4));
      }
      float faces = clamp(0.55 + 1.9 * (clamp(shape, -0.1, 0.5) - next), 0.1, 1.2);
      float sunny = mix(cell.g, clamp(0.55 + 0.6 * dot(aside / wide, uSun), 0.12, 1.0), ofTrail);
      float open = mix(cell.b, 0.6 + 0.25 * aside.x / wide, ofTrail);
      vec3 tone = mix(mix(uTones[0], uTones[1], cell.a), uTones[2], ofTrail);
      // Little light gets into the creases, and what does has gone through a lot of smoke.
      float crease = smoothstep(0.0, 0.8, lump);
      vec3 shade = mix(vec3(0.5, 0.46, 0.44), vec3(1.0), crease);
      // White steam hands light on, so that no side of it is black.
      vec3 light = uSunlight * (0.1 + 0.95 * sunny * faces) * (1.0 + 0.9 * forward) + uSkylight * (0.35 + 0.75 * open);
      light *= shade;
      // The flame lights what is around it, most of all the side that faces it.
      if (uFlame > 0.0) {
        float along = clamp(dot(p - uFlameFrom, flame) / max(1e-3, dot(flame, flame)), 0.0, 1.0);
        vec3 toFire = uFlameFrom + along * flame - p;
        float gone = length(toFire) / FIRE_REACH;
        float lit = uFlame * 1.5 / (1.0 + gone * gone * (0.6 + gone));
        light += mix(uFirelight, vec3(1.0, 0.84, 0.6), 0.6 * min(1.0, lit)) * lit * (0.25 + 0.75 * crease);
      }
      vec3 glow = tone * light;
      // Smoke that has just left the fire still glows between the lumps.
      float hot = clamp(move.a * (1.0 - ofTrail) * 1.5 - 0.6 * lump, 0.0, 1.0);
      glow = mix(glow, mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.84, 0.5), hot), smoothstep(0.0, 0.6, hot));
      float takes = 1.0 - exp(-opaque * stride);
      color += glow * takes * left;
      middle += t * takes * left;
      weight += takes * left;
      left *= 1.0 - takes;
      if (seen < 0.0 && left < 0.6) seen = t;
      if (left < 0.015) break;
    }
    t += stride;
  }
  float alpha = passed ? 1.0 - (front - (front * (1.0 - covers) - left)) : 1.0 - left;
  if (weight < 0.004) discard;
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    // Whatever stands in the smoke is hidden behind where most of it is.
    float at = seen > 0.0 ? min(seen, middle / weight) : middle / weight;
    gl_FragDepth = log2(1.0 + vDepth * at / distance(vPlace, uEye)) * logDepthBufFC * 0.5;
  #endif
}
`;
