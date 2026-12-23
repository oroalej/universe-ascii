import { BufferGeometry, Float32BufferAttribute } from 'three';
import { STARSHIP } from '@/core/missions/starship.ts';
import type { Triple } from '@/scene/parts/craft.ts';

/**
 * The skin of Starship and its booster: rings of steel, and tiles. m, x along the ship. Azimuths are in degrees from the
 * side with the tiles (-z) over +y, as in "Starship and Super Heavy dimensions", github.com/spacecraft-models/starship,
 * 2026, which measured them in photos of version 3 by NASASpaceFlight. Rings 1.83 m high, a nose cone 13.7 m long, and
 * about 18,000 tiles: Wikipedia, "Starship (spacecraft)". The tones of the sheets and tiles are made up.
 */

/** Half as wide as the hull. */
export const HULL = STARSHIP.wide / 2;
export const RING = 1.83;
/** The nose begins above 21 rings. */
export const SHOULDER = 21 * RING;
const NOSE = STARSHIP.ship - SHOULDER;
/** The side of the nose is part of a circle this large, which meets the barrel without an edge. */
const ARC = (HULL ** 2 + NOSE ** 2) / (2 * HULL);
/** Radius of its round tip. */
const TIP = 0.42;

export const STEEL: Triple = [0.54, 0.555, 0.59];
export const TILE: Triple = [0.062, 0.062, 0.068];

export const DEGREE = Math.PI / 180;

/** Always the same number from 0 to 1 for the same numbers. */
export function dice(a: number, b = 0, c = 0): number {
  const value = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + 11.3) * 43758.5453;
  return value - Math.floor(value);
}

/** Smooth hills from 0 to 1, about one step apart from each other, and the same all around for `period` steps in b. */
export function hills(a: number, b: number, k = 0, period = 1e9): number {
  const [i, j] = [Math.floor(a), Math.floor(b)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(a - i), ease(b - j)];
  const at = (m: number, n: number) => dice(i + m, (((j + n) % period) + period) % period, k);
  const low = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
  const high = at(0, 1) + (at(1, 1) - at(0, 1)) * u;
  return low + (high - low) * v;
}

/** From 0 to 1 between two places, without edges. */
export const smooth = (from: number, to: number, x: number): number => {
  const s = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return s * s * (3 - 2 * s);
};

export const shade = (color: Triple, by: number): Triple => [
  color[0] * by,
  color[1] * by,
  color[2] * by,
];

export const blend = (a: Triple, b: Triple, share: number): Triple => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];

/** Half the width of the ship at a place on x. `longer` is by how much a depot is longer. */
export function shipRadius(x: number, longer = 0): number {
  const up = x - SHOULDER - longer;
  if (up <= 0) return HULL;
  const left = NOSE - up;
  if (left <= 0) return 0;
  const pointed = Math.sqrt(ARC ** 2 - up ** 2) + HULL - ARC;
  return Math.sqrt(pointed ** 2 + 2 * TIP * left * Math.exp(-left / 2));
}

/** A place on something round, by its distance from the axis and its azimuth in degrees. */
export const around = (x: number, radius: number, azimuth: number): Triple => [
  x,
  radius * Math.sin(azimuth * DEGREE),
  -radius * Math.cos(azimuth * DEGREE),
];

/** Moves something that was made at the back (+z) of the axis to an azimuth. */
export const turnedTo = (geometry: BufferGeometry, azimuth: number): BufferGeometry =>
  geometry.rotateX((azimuth - 180) * DEGREE);

/** Triangles that are put together one by one. */
export class Pieces {
  private readonly places: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];

  corner(place: Triple, normal: Triple, color: Triple): void {
    this.places.push(...place);
    const long = Math.hypot(...normal) || 1;
    this.normals.push(normal[0] / long, normal[1] / long, normal[2] / long);
    this.colors.push(...color);
  }

  /** A flat one, whose corners go around it to the left as seen from outside. */
  triangle(a: Triple, b: Triple, c: Triple, color: Triple, normal?: Triple): void {
    const flat = normal ?? facing(a, b, c);
    for (const place of [a, b, c]) this.corner(place, flat, color);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.places, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    return geometry;
  }
}

/** The way that a triangle looks. */
export function facing(a: Triple, b: Triple, c: Triple): Triple {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

interface Skin {
  /** The places on x between its rows, upwards. */
  rows: readonly number[];
  radius: (x: number) => number;
  columns: number;
  /** By the middle of a sheet. Null leaves a hole. */
  color: (x: number, azimuth: number, row: number, column: number) => Triple | null;
  /** What lies on it without edges, such as ice, dust or soot. */
  cover?: (color: Triple, x: number, azimuth: number) => Triple;
  /** Thin steel is never flat: how much it turns the light. */
  dents?: number;
  from?: number;
  to?: number;
}

/** A round hull of many sheets, each with a tone of its own. */
export function skin({ rows, radius, columns, color, ...more }: Skin): BufferGeometry {
  const { dents = 0, from = 0, to = 360, cover } = more;
  const pieces = new Pieces();
  const step = (to - from) / columns;
  const at = (row: number, column: number) => {
    const x = rows[row];
    const azimuth = from + column * step;
    const r = radius(x);
    const slope = (radius(x - 0.05) - radius(x + 0.05)) / 0.1;
    const turn = azimuth + dents * 60 * (dice(row, column % columns, 1) - 0.5);
    const [, y, z] = around(0, 1, turn);
    const tilt = Math.min(3, slope) + dents * (dice(row, column % columns, 2) - 0.5);
    return { place: around(x, r, azimuth), normal: [tilt, y, z] as const, x, azimuth };
  };
  for (let row = 0; row < rows.length - 1; row++) {
    for (let column = 0; column < columns; column++) {
      const [a, b, c, d] = [
        at(row, column),
        at(row, column + 1),
        at(row + 1, column + 1),
        at(row + 1, column),
      ];
      const tone = color(
        (rows[row] + rows[row + 1]) / 2,
        from + (column + 0.5) * step,
        row,
        column,
      );
      if (!tone) continue;
      for (const { place, normal, x, azimuth } of [a, b, c, a, c, d]) {
        pieces.corner(place, normal, cover ? cover(tone, x, azimuth) : tone);
      }
    }
  }
  return pieces.build();
}

/** Rows for rings of steel from one place to another, each with a thin seam at its top. */
export function ringRows(from: number, to: number, height = RING, seam = 0.07): number[] {
  const rows = [from];
  for (let x = from + height; x < to - 0.3; x += height) rows.push(x - seam, x);
  return [...rows, to];
}

/** Steel by the place of a sheet: a tone for each ring, for each sheet of it, and dark seams. */
export const steelTone = (x: number, azimuth: number, row: number, k = 0): number => {
  const seam = row % 2 === 1 ? 0.66 : 1;
  const ring = 0.93 + 0.14 * dice(Math.floor(x / RING + 0.02), k, 5);
  // The mill leaves streaks along the ship.
  const streak = 0.95 + 0.1 * dice(Math.floor(azimuth / 15), Math.floor(x / 5.5), k + 6);
  return seam * ring * streak;
};

/** How far to both sides of the belly the tiles reach, degrees: further around the nose, from the catch pins on. */
export const tileLine = (x: number): number => (x > 39.45 ? 127.5 : 105);

/** How far an azimuth is from the middle of the belly, 0 to 180. */
export const fromBelly = (azimuth: number): number => {
  const a = ((azimuth % 360) + 360) % 360;
  return Math.min(a, 360 - a);
};

interface TileField {
  from: number;
  to: number;
  /** From one flat side of a drawn tile to the other. */
  size: number;
  radius: (x: number) => number;
  /** Degrees to both sides of the belly. */
  reach: (x: number) => number;
  /** Above the hull. */
  lift?: number;
  color: (x: number, azimuth: number, chance: number) => Triple | null;
  /** For tiles that stand out one by one. */
  height?: (x: number, azimuth: number, chance: number) => number;
}

/**
 * Six-sided tiles in rows around the belly. Real ones are about 0.25 m wide. These stand for a few of them each, because
 * 18,000 would be too many to draw.
 */
export function tiles({ from, to, size, radius, reach, lift = 0.03, ...more }: TileField) {
  const pieces = new Pieces();
  const { color, height } = more;
  const side = (size / Math.sqrt(3)) * 0.965;
  const pitch = (1.5 * size) / Math.sqrt(3);
  const count = Math.floor((to - from) / pitch - 0.2);
  for (let row = 0; row <= count; row++) {
    const x = from + 0.6 * size + row * pitch;
    const r = radius(x);
    if (r < 0.4) continue;
    const limit = reach(x);
    const across = limit >= 180 ? 360 : 2 * limit;
    const room = across * DEGREE * r;
    const many = Math.max(3, Math.floor(room / size));
    const step = limit >= 180 ? 360 / many : size / r / DEGREE;
    for (let k = 0; k < many; k++) {
      const azimuth = (k - (many - 1) / 2 + (row % 2 ? 0.5 : 0)) * step;
      // Half a tile fits at neither end of each second row.
      if (limit < 180 && Math.abs(azimuth) + step / 2 > limit) continue;
      const chance = dice(row, k, Math.round(from));
      const tone = color(x, azimuth, chance);
      if (!tone) continue;
      const out = lift + (height?.(x, azimuth, chance) ?? 0);
      // Each lies a little askew, and catches the light at another moment.
      const [tiltX, tiltA] = [0.09 * (dice(k, row, 3) - 0.5), 9 * (dice(k, row, 4) - 0.5)];
      const slope = (radius(x - 0.1) - radius(x + 0.1)) / 0.2;
      const [, ny, nz] = around(0, 1, azimuth + tiltA);
      const normal: Triple = [slope + tiltX, ny, nz];
      const corners = Array.from({ length: 6 }, (_, i): Triple => {
        const a = (i * Math.PI) / 3;
        const high = x + side * Math.cos(a);
        const turned = azimuth + ((side * Math.sin(a)) / r / DEGREE) * 0.999;
        return around(high, radius(high) + out, turned);
      });
      for (let i = 1; i < 5; i++) {
        pieces.triangle(corners[0], corners[i + 1], corners[i], tone, normal);
      }
    }
  }
  return pieces.build();
}

/** Black of slightly different tones, and here and there a pale one that was put there for a test or lost its coat. */
export const tileTone = (chance: number, pale = 0.012, worn = 0): Triple => {
  if (chance < pale) return [0.5, 0.49, 0.47];
  if (chance > 1 - worn) return [0.3, 0.27, 0.24];
  const tone = 0.7 + 0.9 * dice(chance * 97, 3);
  return shade(TILE, tone);
};

const ICE: Triple = [0.95, 0.975, 1];

/** Ice on the walls of cold tanks, which comes off in streaks and is thin at its ends, as in photos of launches. */
export function frosted(
  color: Triple,
  x: number,
  azimuth: number,
  tanks: readonly (readonly [low: number, high: number])[],
  much: number,
): Triple {
  if (much === 0) return color;
  let ice = 0;
  for (const [low, high] of tanks) {
    const edge = 2.4 * (hills(low, azimuth / 7.5, 2, 48) - 0.5);
    const cold =
      smooth(low + edge, low + edge + 1.6, x) * (1 - smooth(high + edge - 2, high + edge, x));
    ice = Math.max(ice, cold);
  }
  const streak =
    hills(x / 9, azimuth / 7.5, 4, 48) * 0.6 + hills(x / 2.4, azimuth / 15, 7, 24) * 0.4;
  return blend(color, ICE, much * ice * (0.35 + 0.65 * smooth(0.2, 0.62, streak)));
}
