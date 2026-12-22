import {
  CHAR_COUNT,
  FIRST_CHAR,
  SAMPLES,
  SUB_X,
  SUB_Y,
  packShapes,
} from '@/render/ascii/shapeTable.ts';

export const ATLAS_COLUMNS = 16;
export const ATLAS_ROWS = Math.ceil(CHAR_COUNT / ATLAS_COLUMNS);

export interface GlyphAtlas {
  /** One byte of ink per pixel, row 0 at the top. */
  pixels: Uint8Array;
  width: number;
  height: number;
  cellWidth: number;
  cellHeight: number;
  /** See `packShapes`. */
  shapes: Uint8Array;
}

export const FONT_FAMILY = '"JetBrains Mono"';
const FONT_WEIGHT = 600;

/** Cell size in device pixels for a font size in CSS pixels. */
export function cellSize(fontPx: number, pixelRatio: number): { width: number; height: number } {
  const size = fontPx * pixelRatio;
  return {
    width: Math.max(4, Math.round(size * 0.6)),
    height: Math.max(6, Math.round(size * 1.1)),
  };
}

/** Rasterises printable ASCII at the exact size used on screen, so glyphs stay crisp. */
export async function createGlyphAtlas(fontPx: number, pixelRatio: number): Promise<GlyphAtlas> {
  const { width: cellWidth, height: cellHeight } = cellSize(fontPx, pixelRatio);
  const font = `${FONT_WEIGHT} ${fontPx * pixelRatio}px ${FONT_FAMILY}, monospace`;
  // Resolves with an empty list if the font is missing; the monospace fallback then applies.
  await document.fonts.load(font, 'A').catch(() => []);

  const canvas = document.createElement('canvas');
  canvas.width = cellWidth * ATLAS_COLUMNS;
  canvas.height = cellHeight * ATLAS_ROWS;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot draw the character atlas');
  context.font = font;
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  for (let i = 0; i < CHAR_COUNT; i++) {
    const x = (i % ATLAS_COLUMNS) * cellWidth;
    const y = Math.floor(i / ATLAS_COLUMNS) * cellHeight;
    context.save();
    context.beginPath();
    context.rect(x, y, cellWidth, cellHeight);
    context.clip();
    context.fillText(String.fromCharCode(FIRST_CHAR + i), x + cellWidth / 2, y + cellHeight * 0.79);
    context.restore();
  }

  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4 + 3];

  return {
    pixels,
    width: canvas.width,
    height: canvas.height,
    cellWidth,
    cellHeight,
    shapes: packShapes(measureCoverage(pixels, canvas.width, cellWidth, cellHeight)),
  };
}

function measureCoverage(
  pixels: Uint8Array,
  atlasWidth: number,
  cellWidth: number,
  cellHeight: number,
): Float32Array {
  const coverage = new Float32Array(CHAR_COUNT * SAMPLES);
  const counts = new Float32Array(SAMPLES);
  for (let char = 0; char < CHAR_COUNT; char++) {
    const left = (char % ATLAS_COLUMNS) * cellWidth;
    const top = Math.floor(char / ATLAS_COLUMNS) * cellHeight;
    counts.fill(0);
    for (let y = 0; y < cellHeight; y++) {
      for (let x = 0; x < cellWidth; x++) {
        const sample =
          Math.floor((y * SUB_Y) / cellHeight) * SUB_X + Math.floor((x * SUB_X) / cellWidth);
        coverage[char * SAMPLES + sample] += pixels[(top + y) * atlasWidth + left + x] / 255;
        counts[sample]++;
      }
    }
    for (let s = 0; s < SAMPLES; s++) coverage[char * SAMPLES + s] /= counts[s];
  }
  return coverage;
}
