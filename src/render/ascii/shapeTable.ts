/**
 * Chooses characters by shape instead of by brightness alone.
 *
 * Every character cell is rendered as SUB_X x SUB_Y samples. Each sample is reduced to
 * LEVELS brightness steps, which gives LEVELS^(SUB_X * SUB_Y) = 4096 possible patterns.
 * For each pattern we precompute the characters whose ink best covers the same places,
 * so the GPU only needs one table lookup per cell. A planet's limb picks up characters
 * like `/`, `)` and `_` this way, and stays sharp far below the size of a cell.
 */
export const SUB_X = 2;
export const SUB_Y = 3;
export const SAMPLES = SUB_X * SUB_Y;
export const LEVELS = 4;
/** The table is stored as a square texture with this side. */
export const TABLE_SIDE = 64;
/** Alternatives stored per pattern, so flat areas do not repeat one letter. */
export const VARIANTS = 4;

export const FIRST_CHAR = 32;
export const LAST_CHAR = 126;
export const CHAR_COUNT = LAST_CHAR - FIRST_CHAR + 1;

/** How much worse than the best match (squared distance) an alternative may be. */
const VARIANT_TOLERANCE = 0.1;

/**
 * @param coverage ink per character and sample, CHAR_COUNT * SAMPLES values in 0..1.
 *   Samples run left to right, then top to bottom.
 * @returns RGBA bytes: up to four character indices per pattern
 */
export function buildShapeTable(coverage: Float32Array): Uint8Array {
  const scaled = normalize(coverage);
  const patterns = TABLE_SIDE * TABLE_SIDE;
  const table = new Uint8Array(patterns * VARIANTS);
  const target = new Float32Array(SAMPLES);
  const ranked: { char: number; error: number }[] = [];

  for (let pattern = 1; pattern < patterns; pattern++) {
    let rest = pattern;
    for (let s = 0; s < SAMPLES; s++) {
      target[s] = (rest % LEVELS) / (LEVELS - 1);
      rest = Math.floor(rest / LEVELS);
    }
    ranked.length = 0;
    // Start at 1: a pattern with any light in it never becomes a blank.
    for (let char = 1; char < CHAR_COUNT; char++) {
      let error = 0;
      for (let s = 0; s < SAMPLES; s++) error += (scaled[char * SAMPLES + s] - target[s]) ** 2;
      ranked.push({ char, error });
    }
    ranked.sort((a, b) => a.error - b.error);
    const best = ranked[0];
    for (let v = 0; v < VARIANTS; v++) {
      const option = ranked[v];
      const usable = option.error <= best.error + VARIANT_TOLERANCE;
      table[pattern * VARIANTS + v] = usable ? option.char : best.char;
    }
  }
  return table;
}

/** Stretches coverage so the fullest character in each sample position counts as full. */
function normalize(coverage: Float32Array): Float32Array {
  const highest = new Float32Array(SAMPLES);
  coverage.forEach((value, i) => {
    highest[i % SAMPLES] = Math.max(highest[i % SAMPLES], value);
  });
  return coverage.map((value, i) => value / (highest[i % SAMPLES] || 1));
}

/** The table index for six brightness levels, matching the shader. */
export function patternIndex(levels: readonly number[]): number {
  return levels.reduce((sum, level, i) => sum + level * LEVELS ** i, 0);
}
