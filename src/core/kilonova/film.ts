import { TAU } from '@/core/constants.ts';
import { EVENT } from '@/core/kilonova/event.ts';
import table from '@/core/kilonova/film.json';
import { ramp } from '@/core/stories/stages.ts';

/**
 * The crash as computed by tools/kilonova: gas on a grid around the axis, at some moments. Times in
 * milliseconds after the strongest wave.
 */
const [LONG, AWAY, HIGH] = table.grid;
export const GRID = { long: LONG, away: AWAY, high: HIGH };
/** Bytes in a cell: density and heat. */
const PARTS = 2;
export const FRAME_BYTES = LONG * AWAY * HIGH * PARTS;

const moments = table.moments.map(([ms, apart, angle, wave, dense, hottest, armX, armY]) => ({
  ...{ ms, apart, angle, wave, dense, hottest, armX, armY },
}));
export const FILM = {
  start: moments[0].ms,
  end: moments[moments.length - 1].ms,
  count: moments.length,
  /** Pieces that the two stars were made of, and what became of them, in Suns and km/s. */
  pieces: table.pieces,
  escapes: table.escapes,
  escapeSpeed: table.escapeSpeed,
  around: table.around,
} as const;

/** The size of the grid, as in tools/kilonova/pack.cpp, km. The shader needs the same numbers. */
export const SHAPE = { soft: 12, reach: 450, low: 16, slope: 0.7 };
/** What the bytes stand for, g/cm^3 and K, both in even steps of the logarithm. */
export const SCALES = { dense: [1e8, 3e15], heat: [1e9, 1e12] } as const;

export interface FilmTime {
  /** The moment before, and how far it is from there to the next, 0 to 1. */
  index: number;
  share: number;
}

export function filmTime(ms: number): FilmTime {
  let index = 0;
  while (index < moments.length - 2 && moments[index + 1].ms <= ms) index++;
  return { index, share: ramp(ms, moments[index].ms, moments[index + 1].ms) };
}

type Column = keyof (typeof moments)[number];
/** Smooth from moment to moment: Catmull & Rom 1974. */
function readColumn(column: Column, ms: number): number {
  const { index, share } = filmTime(ms);
  const at = (i: number) => moments[Math.min(moments.length - 1, Math.max(0, i))];
  const [a, b, c, d] = [index - 1, index, index + 1, index + 2].map(at);
  const gap = c.ms - b.ms;
  const before = c.ms > a.ms ? ((c[column] - a[column]) / (c.ms - a.ms)) * gap : 0;
  const after = d.ms > b.ms ? ((d[column] - b[column]) / (d.ms - b.ms)) * gap : 0;
  const [s2, s3] = [share ** 2, share ** 3];
  return (
    b[column] * (2 * s3 - 3 * s2 + 1) +
    c[column] * (3 * s2 - 2 * s3) +
    before * (s3 - 2 * s2 + share) +
    after * (s3 - s2)
  );
}

/** Distance of the middles of both stars, km. */
export const apartAt = (ms: number): number => Math.max(0, readColumn('apart', ms));
/** Direction from the lighter to the heavier star, later that of the long side of what they became, radians. */
export const angleAt = (ms: number): number => readColumn('angle', ms);
/** Strength of the waves, 1 at most. */
export const strengthAt = (ms: number): number => Math.max(0, readColumn('wave', ms));
/** Heat of the hottest hundredth of the matter, K. */
export const hottestAt = (ms: number): number => Math.max(0, readColumn('hottest', ms));

/** The middle of the long arm, km from that of the star, or null while there is none. */
export function armAt(ms: number): [x: number, y: number] | null {
  const { index } = filmTime(ms);
  const there = [moments[index], moments[index + 1]].every(({ armX }) => armX !== 0);
  return there ? [readColumn('armX', ms), readColumn('armY', ms)] : null;
}

/**
 * For each ring of the grid: how far it has turned since the moment before, how far it still has to go to the
 * next, and how fast it goes around, radians and radians per millisecond.
 */
export function turnsAt(ms: number, out: Float32Array): FilmTime {
  const time = filmTime(ms);
  const { index, share } = time;
  const [from, to] = [table.turned[index], table.turned[index + 1]];
  const gap = moments[index + 1].ms - moments[index].ms;
  for (let ring = 0; ring < AWAY; ring++) {
    const turn = to[ring] - from[ring];
    out[ring * 4] = share * turn;
    out[ring * 4 + 1] = (1 - share) * turn;
    out[ring * 4 + 2] = turn / gap;
  }
  return time;
}

/** Laps per second of what the stars became, at the end. */
export const LAST_PACE = (() => {
  const from = Math.floor(moments.length * 0.8);
  const ring = 4;
  const { turned } = table;
  const turn = turned[turned.length - 1][ring] - turned[from][ring];
  return (turn / (FILM.end - moments[from].ms) / TAU) * 1000;
})();

/** The two stars until they touch: from the middle of their mass, km along the line between them. */
export function starsAt(apart: number): [heavier: number, lighter: number] {
  const [heavier, lighter] = EVENT.masses;
  const total = heavier + lighter;
  return [(apart * lighter) / total, (-apart * heavier) / total];
}

/** Unpacks the file with the film. */
export async function readFilm(packed: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length !== FILM.count * FRAME_BYTES) throw new Error('The film of the crash is broken');
  return bytes;
}

/** The last moment of the film, evened out around the axis: density and heat by distance and height. */
export function meanOf(film: Uint8Array): Uint8Array<ArrayBuffer> {
  const last = film.subarray(film.length - FRAME_BYTES);
  const out = new Uint8Array(AWAY * HIGH * PARTS);
  for (let i = 0; i < AWAY * HIGH; i++) {
    for (let part = 0; part < PARTS; part++) {
      let sum = 0;
      for (let angle = 0; angle < LONG; angle++) sum += last[(i * LONG + angle) * PARTS + part];
      out[i * PARTS + part] = sum / LONG;
    }
  }
  return out;
}
