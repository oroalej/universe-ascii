import { CHAR_COUNT, SAMPLES, SHAPE_TEXELS, SUB_X, SUB_Y } from '@/render/ascii/shapeTable.ts';
import { ATLAS_COLUMNS } from '@/render/ascii/glyphAtlas.ts';

/** Brightness of a character in a cell where the scene has this much light. */
const inkGlsl = /* glsl */ `
float inkOf(float light) {
  return clamp(0.16 + pow(min(light, 1.4), 0.75) * 0.95, 0.0, 1.0);
}
`;

export const fullscreenVertex = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Cell pass: one output pixel per character cell.
 * rgb = colour, a = character index / 255.
 */
export const cellFragment = /* glsl */ `
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uShapes;
uniform int uScale;
${inkGlsl}
uint scramble(uint h) {
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}

/** Brightness as drawn. The shoulder keeps detail in areas that would otherwise be all white. */
float toneOf(float light) {
  return pow(1.12 * (1.0 - exp(-1.9 * light)), 0.85);
}

float lightOf(vec3 color) {
  return max(dot(color, vec3(0.3, 0.55, 0.15)), max(color.r, max(color.g, color.b)) * 0.75);
}

/**
 * One of the 3x5 samples of a cell. Where the scene is rendered finer than that, bright pixels
 * count for more, so that stars and thin lines do not fade away.
 */
vec3 sampleAt(ivec2 at) {
  if (uScale == 1) return texelFetch(uScene, at, 0).rgb;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 color = texelFetch(uScene, at * 2 + ivec2(i & 1, i >> 1), 0).rgb;
    float weight = lightOf(color) + 1e-4;
    sum += vec4(color * weight, weight);
  }
  return sum.rgb / sum.a;
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  ivec2 corner = cell * ivec2(${SUB_X}, ${SUB_Y});

  // The surroundings, from a blurred copy. Pushing every sample away from them brings out craters,
  // cloud bands and coastlines that differ too little in brightness to change the character.
  vec2 middle = (vec2(corner) + vec2(${SUB_X}.0, ${SUB_Y}.0) * 0.5) * float(uScale) / vec2(textureSize(uScene, 0));
  float around = lightOf(textureLod(uScene, middle, uScale == 1 ? 3.5 : 4.5).rgb);

  vec4 target[${SHAPE_TEXELS}];
  target[${SHAPE_TEXELS - 1}] = vec4(0.0);
  vec3 weighted = vec3(0.0);
  float total = 0.0;
  float peak = 0.0;
  for (int i = 0; i < ${SAMPLES}; i++) {
    // Character samples run top to bottom, texture rows bottom to top.
    ivec2 offset = ivec2(i % ${SUB_X}, ${SUB_Y - 1} - i / ${SUB_X});
    vec3 color = sampleAt(corner + offset);
    float light = lightOf(color);
    weighted += color * light;
    total += light;
    light = max(light + (light - around) * 0.8 * min(1.0, light * 6.0), light * 0.35);
    peak = max(peak, light);
    // Eyes judge brightness on a curve; without this, dim detail would all look alike.
    target[i / 4][i % 4] = toneOf(light);
  }
  if (peak <= 0.035) {
    gl_FragColor = vec4(0.0);
    return;
  }

  // Stars and thin lines fill little of the cell. Judge them by their shape, not their dimness, or
  // they would all turn into the lightest character.
  float strongest = toneOf(peak);
  float sum = 0.0;
  for (int t = 0; t < ${SHAPE_TEXELS}; t++) sum += dot(target[t], vec4(1.0));
  float fill = sum / (${SAMPLES}.0 * strongest);
  // Even the densest character leaves gaps, so a full cell aims a little below full ink.
  float lift = mix(max(1.0, 0.6 / strongest), 0.76, smoothstep(0.25, 0.6, fill));

  for (int t = 0; t < ${SHAPE_TEXELS}; t++) target[t] *= lift;

  // Each cell slightly prefers some characters, at random but always the same ones. That keeps flat
  // areas from repeating one letter, and cannot outweigh a real difference in shape.
  uint seed = scramble(uint(cell.x) * 374761393u + uint(cell.y) * 668265263u);

  int best = 1;
  float smallest = 1e9;
  // Start at 1: a cell with light in it never becomes a blank.
  for (int c = 1; c < ${CHAR_COUNT}; c++) {
    float error = float(scramble(seed + uint(c) * 2654435769u) & 1023u) * (0.45 / 1023.0);
    for (int t = 0; t < ${SHAPE_TEXELS}; t++) {
      vec4 difference = texelFetch(uShapes, ivec2(t, c), 0) - target[t];
      error += dot(difference, difference);
    }
    if (error < smallest) {
      smallest = error;
      best = c;
    }
  }

  // The character already carries part of the brightness, so its colour is lifted to compensate.
  vec3 color = weighted / max(total, 1e-5);
  vec3 hue = color / max(max(color.r, max(color.g, color.b)), 1e-4);
  gl_FragColor = vec4(hue * inkOf(peak), float(best) / 255.0);
}
`;

/**
 * Final pass: draws the characters over a darker copy of the scene and a soft glow. Every pixel of a
 * character takes the colour of the scene behind it, so one character can hold several colours.
 */
export const glyphFragment = /* glsl */ `
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform vec2 uCellSize;
uniform vec2 uGrid;
uniform float uCanvasHeight;
uniform float uSceneLod;
uniform float uVividness;
${inkGlsl}
/** Strengthens weak colours more than strong ones, and leaves greys and brightness alone. */
vec3 enrich(vec3 color) {
  float high = max(color.r, max(color.g, color.b));
  float low = min(color.r, min(color.g, color.b));
  float saturation = (high - low) / max(high, 1e-4);
  float grey = dot(color, vec3(0.3, 0.55, 0.15));
  return max(grey + (color - grey) * (1.0 + 0.75 * uVividness * (1.0 - saturation)), 0.0);
}

void main() {
  // The grid is anchored to the top left corner of the canvas.
  vec2 pixel = vec2(gl_FragCoord.x, uCanvasHeight - gl_FragCoord.y);
  ivec2 fromTop = ivec2(floor(pixel / uCellSize));
  ivec2 inside = ivec2(pixel - vec2(fromTop) * uCellSize);
  ivec2 cell = ivec2(fromTop.x, int(uGrid.y) - 1 - fromTop.y);

  vec4 data = texelFetch(uCells, cell, 0);
  int glyph = int(data.a * 255.0 + 0.5);
  ivec2 origin = ivec2(glyph % ${ATLAS_COLUMNS}, glyph / ${ATLAS_COLUMNS}) * ivec2(uCellSize);
  float ink = texelFetch(uAtlas, origin + inside, 0).r;

  vec2 uv = vec2(pixel.x, uGrid.y * uCellSize.y - pixel.y) / (uGrid * uCellSize);
  vec3 glow = textureLod(uScene, uv, 2.0 + uSceneLod).rgb * 0.14 +
    textureLod(uScene, uv, 4.7 + uSceneLod).rgb * 0.18;
  // The light itself, dimmed, fills the gaps inside and between the characters.
  vec3 here = textureLod(uScene, uv, 0.0).rgb;
  float light = max(here.r, max(here.g, here.b));
  vec3 lifted = here / max(light, 1e-4) * inkOf(light);
  glow = min(glow + lifted * smoothstep(0.02, 0.3, light) * 0.3, vec3(0.5));

  // Where the scene is dark behind part of a character, such as beside a star or a thin line, that
  // part keeps the colour of the whole cell and stays readable.
  float cellInk = max(data.r, max(data.g, data.b));
  vec3 inkColor = mix(data.rgb, lifted, 0.8 * smoothstep(0.35, 0.75, inkOf(light) / max(cellInk, 0.01)));

  vec3 background = vec3(0.012, 0.014, 0.024) + enrich(glow);
  gl_FragColor = vec4(mix(background, max(enrich(inkColor), background), ink), 1.0);
}
`;
