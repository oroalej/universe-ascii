/** Reads the files of tools/tides/pack.py: places of many pieces at a few moments, and where they go after. */

/** All pieces at one moment. */
export interface Moment {
  /** In the unit of time of the file. */
  time: number;
  /** Length of one step of `places`. */
  step: number;
  /** For the star, its middle; for the moon, what it has lost, and how far it is from Mars. */
  middle: readonly [number, number, number];
  /** Three numbers for each piece. */
  places: Int16Array;
}

export interface TideRecord {
  count: number;
  moments: readonly Moment[];
  /** Place and speed of each piece at the last moment, six numbers each. */
  ending: Float32Array;
  /** What follows in the file. */
  rest: ArrayBuffer;
}

const HEAD = 5;

export function parseRecord(data: ArrayBuffer): TideRecord {
  const [many, count] = new Uint32Array(data, 0, 2);
  const heads = new Float32Array(data, 8, many * HEAD);
  let at = 8 + 4 * HEAD * many;
  const moments = Array.from({ length: many }, (_, i): Moment => {
    const [time, step, x, y, z] = heads.subarray(i * HEAD, (i + 1) * HEAD);
    const places = new Int16Array(data, at, count * 3);
    at += places.byteLength;
    return { time, step, middle: [x, y, z], places };
  });
  // Six bytes for each piece may end between two floats.
  const ending = new Float32Array(data.slice(at, at + count * 24));
  return { count, moments, ending, rest: data.slice(at + count * 24) };
}

/** Which moments lie around a time, and how far it is from the first to the second, 0 to 1. */
export function between(
  moments: readonly { time: number }[],
  time: number,
): { index: number; share: number } {
  let index = 0;
  while (index < moments.length - 2 && moments[index + 1].time <= time) index++;
  const [from, to] = [moments[index].time, moments[index + 1].time];
  return { index, share: Math.min(1, Math.max(0, (time - from) / (to - from))) };
}

/**
 * Weights of four values in a row for a smooth way through them, at a share of the way from the second
 * to the third: Catmull & Rom 1974, for moments that are not evenly spaced. At either end pass the
 * end twice.
 */
export function smoothWeights(
  times: readonly [number, number, number, number],
  share: number,
): [number, number, number, number] {
  const [a, b, c, d] = times;
  const gap = c - b;
  const s2 = share * share;
  const s3 = s2 * share;
  const [startAt, endAt] = [2 * s3 - 3 * s2 + 1, 3 * s2 - 2 * s3];
  const [startSlope, endSlope] = [(s3 - 2 * s2 + share) * gap, (s3 - s2) * gap];
  // Slopes from the neighbours on either side.
  const before = startSlope / (c - a);
  const after = endSlope / (d - b);
  return [-before, startAt - after, endAt + before, after];
}
