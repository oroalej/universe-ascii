/**
 * Chooses characters by shape instead of by brightness alone.
 *
 * Every character cell is rendered as SUB_X x SUB_Y samples. For each printable character we
 * measure how much ink it puts under each of those samples. The GPU then picks, for every cell,
 * the character whose ink comes closest to the light in the scene. A planet's limb picks up
 * characters like `/`, `)` and `_` this way, and craters stay readable below the size of a cell.
 */
export const SUB_X = 3;
export const SUB_Y = 5;
/**
 * Pixels rendered per sample, along each axis, but no more than `finest`. Large characters have room for
 * finer colours than the shape search needs; small ones do not.
 */
export const sceneScale = (cellWidth: number, finest = 2): number =>
  Math.min(finest, cellWidth >= SUB_X * 2 ? 2 : 1);

export const SAMPLES = SUB_X * SUB_Y;

export const FIRST_CHAR = 32;
export const LAST_CHAR = 126;
export const CHAR_COUNT = LAST_CHAR - FIRST_CHAR + 1;

/** RGBA texels that hold the samples of one character. The last channel is spare. */
export const SHAPE_TEXELS = Math.ceil(SAMPLES / 4);

/**
 * @param coverage ink per character and sample, CHAR_COUNT * SAMPLES values in 0..1.
 *   Samples run left to right, then top to bottom.
 * @returns RGBA bytes of a SHAPE_TEXELS x CHAR_COUNT texture, one row per character. The fullest
 *   character in each sample position counts as 255, so bright areas can reach the densest ones.
 */
export function packShapes(coverage: Float32Array): Uint8Array {
  const highest = new Float32Array(SAMPLES);
  coverage.forEach((value, i) => {
    highest[i % SAMPLES] = Math.max(highest[i % SAMPLES], value);
  });
  const stride = SHAPE_TEXELS * 4;
  const packed = new Uint8Array(CHAR_COUNT * stride);
  coverage.forEach((value, i) => {
    const sample = i % SAMPLES;
    const char = (i - sample) / SAMPLES;
    packed[char * stride + sample] = Math.round((255 * value) / (highest[sample] || 1));
  });
  return packed;
}
