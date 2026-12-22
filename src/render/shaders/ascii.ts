import { LEVELS, SUB_X, SUB_Y, TABLE_SIDE } from '@/render/ascii/shapeTable.ts';
import { ATLAS_COLUMNS } from '@/render/ascii/glyphAtlas.ts';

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
uniform sampler2D uShapeTable;

float hash(ivec2 p) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 1023u) / 1023.0;
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  // A fixed random value per cell: dithers brightness steps and varies the letters.
  float noise = hash(cell);

  vec3 weighted = vec3(0.0);
  float total = 0.0;
  float peak = 0.0;
  int brightest = 0;
  int pattern = 0;
  int place = 1;
  for (int row = 0; row < ${SUB_Y}; row++) {
    for (int column = 0; column < ${SUB_X}; column++) {
      // Character samples run top to bottom, texture rows bottom to top.
      ivec2 texel = cell * ivec2(${SUB_X}, ${SUB_Y}) + ivec2(column, ${SUB_Y - 1} - row);
      vec3 color = texelFetch(uScene, texel, 0).rgb;
      float light = max(dot(color, vec3(0.3, 0.55, 0.15)), max(color.r, max(color.g, color.b)) * 0.75);
      // Eyes judge brightness on a curve; without this, dim detail falls into the lowest step.
      float tone = pow(clamp(light, 0.0, 1.0), 0.72);
      int level = int(clamp(tone * ${LEVELS - 1}.0 + 0.5 + (noise - 0.5) * 0.6, 0.0, ${LEVELS - 1}.0));
      pattern += level * place;
      if (light > peak) {
        peak = light;
        brightest = place;
      }
      place *= ${LEVELS};
      weighted += color * light;
      total += light;
    }
  }

  // Keep faint stars and thin lines as a single small mark in the right corner of the cell.
  if (pattern == 0 && peak > 0.035) pattern = brightest;
  if (pattern == 0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec4 options = texelFetch(uShapeTable, ivec2(pattern % ${TABLE_SIDE}, pattern / ${TABLE_SIDE}), 0);
  int pick = int(noise * 3.999);
  float glyph = pick == 0 ? options.r : pick == 1 ? options.g : pick == 2 ? options.b : options.a;

  // The character already carries part of the brightness, so its colour is lifted to compensate.
  vec3 color = weighted / max(total, 1e-5);
  float strongest = max(color.r, max(color.g, color.b));
  vec3 hue = color / max(strongest, 1e-4);
  float brightness = clamp(0.16 + pow(min(peak, 1.4), 0.75) * 0.95, 0.0, 1.0);
  gl_FragColor = vec4(hue * brightness, glyph);
}
`;

/** Final pass: draws the characters, over a soft glow taken from blurred copies of the scene. */
export const glyphFragment = /* glsl */ `
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform vec2 uCellSize;
uniform vec2 uGrid;
uniform float uCanvasHeight;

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
  vec3 glow = textureLod(uScene, uv, 1.3).rgb * 0.2 + textureLod(uScene, uv, 4.0).rgb * 0.2;
  glow = min(glow, vec3(0.42));

  vec3 background = vec3(0.012, 0.014, 0.024) + glow;
  gl_FragColor = vec4(mix(background, max(data.rgb, background), ink), 1.0);
}
`;
