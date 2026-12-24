import { DEG, TAU } from '@/core/constants.ts';
import { armRadius, arms, armSpan, DISC, starFormingRegions } from '@/core/galaxy/structure.ts';
import { chanceAt, createRandom } from '@/core/math/noise.ts';
import { SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';

export interface GalaxyMap {
  size: number;
  /** The map goes this far from the centre to each side, kpc. */
  reach: number;
  /** For every place: old stars, young stars, glowing gas and dust. y runs from row to row. */
  values: Float32Array;
}

const bell = (off: number): number => Math.exp(-0.5 * off * off);
const clamped = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number): number => {
  const t = clamped((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Smooth random hills from 0 to 1 with a size of 1, always the same. They repeat after `period` steps of x. */
function hills(x: number, y: number, period = 0, layer = 0): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [u, v] = [x - i, y - j];
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const a = period ? ((i % period) + period) % period : i;
  const b = period ? (a + 1) % period : i + 1;
  const low = chanceAt(a, j, layer) * (1 - u) + chanceAt(b, j, layer) * u;
  const high = chanceAt(a, j + 1, layer) * (1 - u) + chanceAt(b, j + 1, layer) * u;
  return low * (1 - v) + high * v;
}
/** The same with smaller hills on top. */
const rough = (x: number, y: number): number =>
  0.5 * hills(x, y) +
  0.27 * hills(2.1 * x + 7, 2.1 * y) +
  0.15 * hills(4.3 * x, 4.3 * y + 3) +
  0.08 * hills(8.9 * x + 1, 8.9 * y + 5);
/** Thin where the hills cross their middle height, 0 to 1. */
const ridge = (height: number): number => 1 - Math.abs(2 * height - 1);

/**
 * Streaks that wind outwards at one angle to the circles around the centre, as the turning of the disc
 * shears every cloud into. There are `across` of them around the centre, each `long` times as long as wide.
 */
function streaks(pitch: number, across: number, long: number, layer: number) {
  const [sin, tan] = [Math.sin(pitch * DEG), Math.tan(pitch * DEG)];
  const step = long * ((TAU * sin) / across) * sin;
  return (angle: number, logRadius: number): number => {
    const x = ((angle + logRadius / tan) / TAU) * across;
    const y = logRadius / step;
    return (
      0.62 * hills(x, y, across, layer) + 0.38 * hills(2 * x, 2 * y + 9, 2 * across, layer + 1)
    );
  };
}
/** Branches that leave the dust of an arm at a wide angle, and the patches between the arms. */
const feathers = streaks(48, 84, 3.2, 1);
const patches = streaks(20, 22, 2.6, 5);
const wisps = streaks(30, 60, 3, 9);

/** A glowing cloud, or the hole that the stars in one have blown. */
interface Spot {
  x: number;
  y: number;
  radius: number;
  light: number;
}

/** Adds something to every cell of the map within a few radii of a spot. */
function stamp(
  size: number,
  reach: number,
  { x, y, radius }: Spot,
  wide: number,
  add: (cell: number, away: number) => void,
): void {
  const cell = (2 * reach) / size;
  const [column, row] = [(x + reach) / cell - 0.5, (y + reach) / cell - 0.5];
  const span = (wide * radius) / cell;
  for (let j = Math.max(0, Math.ceil(row - span)); j <= Math.min(size - 1, row + span); j++) {
    for (
      let i = Math.max(0, Math.ceil(column - span));
      i <= Math.min(size - 1, column + span);
      i++
    ) {
      add((j * size + i) * 4, (Math.hypot(i - column, j - row) * cell) / radius);
    }
  }
}

/**
 * The disc seen from above, row by row, so that the work can be spread over several frames. Lengths,
 * widths and places of the arms are measured. The small clouds in them are an example, because
 * nobody has a map that sharp.
 */
export function* drawGalaxyMap(size: number, reach = 17.5): Generator<void, GalaxyMap, void> {
  // Radius of every arm for each degree, so that a place only has to look it up.
  const tracks = arms.map((arm) => {
    const [from, to] = armSpan(arm);
    const first = Math.floor(from);
    const radii = Float64Array.from({ length: Math.ceil(to) - first + 2 }, (_, i) =>
      armRadius(arm, Math.min(to, Math.max(from, first + i))),
    );
    return { arm, first, radii, last: first + radii.length - 1 };
  });
  const values = new Float32Array(size * size * 4);
  const cell = (2 * reach) / size;
  for (let row = 0; row < size; row++) {
    yield;
    const y = (row + 0.5) * cell - reach;
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5) * cell - reach;
      const radius = Math.hypot(x, y);
      if (radius > reach) continue;
      const angle = Math.atan2(y, -x);
      const azimuth = angle / DEG;
      const logRadius = Math.log(Math.max(0.3, radius) / SUN_GALACTIC_RADIUS_KPC);
      const bend =
        0.5 * (rough(0.8 * x + 40, 0.8 * y) - 0.5) + 0.26 * (rough(2.6 * x, 2.6 * y) - 0.5);
      let [old, young, lane, behind] = [0, 0, 0, 0];
      for (const { arm, first, radii, last } of tracks) {
        for (
          let turn = azimuth + 360 * Math.ceil((first - azimuth) / 360);
          turn < last;
          turn += 360
        ) {
          const i = Math.floor(turn - first);
          const middle = radii[i] + (radii[i + 1] - radii[i]) * (turn - first - i);
          // Arms get wider on their way out: Reid et al. 2019, section 4.
          const width = arm.width + 0.036 * Math.max(0, middle - arm.radius);
          const off = (radius - middle + bend) / width;
          if (off < -5 || off > 8) continue;
          const ends = Math.min(1, (turn - first) / 25, (last - turn) / 25);
          young += ends * bell(off / 1.1) * (0.6 + 0.4 * arm.old);
          old += ends * arm.old * bell(off / 2.6);
          // Gas piles up on the inner side of an arm. Branches of it cross the arm and end behind it.
          lane += ends * bell((off + 1.35) / 0.42);
          behind += ends * smooth(-1.8, -1, off) * (1 - smooth(1.2, 5.5, off));
        }
      }
      const outskirts = 1 - clamped((radius - 13) / (DISC.edge - 13)) ** 2;
      const disc = Math.exp(-(radius - SUN_GALACTIC_RADIUS_KPC) / DISC.thin.length) * outskirts;
      // Young stars and gas are rare inside the ends of the bar.
      const hollow = 1 / (1 + Math.exp(-(radius - 3.6) / 0.35));
      const share = Math.exp(-(radius - SUN_GALACTIC_RADIUS_KPC) / 4.6) * outskirts * hollow;
      const clumps = rough(1.7 * x + 11, 1.7 * y + 23);
      const feather = ridge(feathers(angle, logRadius)) ** 3;
      const patch = patches(angle, logRadius);
      const wisp = ridge(wisps(angle, logRadius)) ** 2;
      const at = (row * size + column) * 4;
      values[at] = disc * (1 + 0.45 * old);
      values[at + 1] =
        share *
        (0.03 +
          0.22 * smooth(0.5, 0.8, patch) * (0.3 + 0.7 * wisp) +
          young * (0.25 + 2.4 * Math.max(0, clumps - 0.28)) * (1 - 0.45 * feather));
      values[at + 3] =
        Math.exp(-(radius - SUN_GALACTIC_RADIUS_KPC) / DISC.dust.length) *
        (0.1 + 0.9 * hollow) *
        outskirts *
        (0.22 +
          2.6 * lane * (0.45 + 1.1 * clumps) +
          1.5 * feather * behind * (0.3 + 1.2 * clumps) +
          0.8 * wisp * smooth(0.42, 0.75, patch));
    }
  }
  const spots = yield* glowingClouds(tracks);
  for (const spot of spots) {
    // The stars in the middle have pushed the gas away, and light up the wall of the hole.
    stamp(size, reach, spot, 3, (at, away) => {
      values[at + 2] += spot.light * (0.45 * bell(away / 0.7) + 0.8 * bell((away - 1) / 0.35));
      values[at + 1] += 0.55 * spot.light * bell(away / 0.6);
      values[at + 3] *= 1 - 0.75 * bell(away / 0.8);
    });
  }
  return { size, reach, values };
}

/** Clouds around newborn stars: those that were measured, and examples in the arms. */
function* glowingClouds(
  tracks: readonly { first: number; last: number; radii: Float64Array; arm: { width: number } }[],
): Generator<void, Spot[], void> {
  const random = createRandom(6174);
  const spots: Spot[] = starFormingRegions.map(([x, y]) => ({
    ...{ x, y },
    radius: 0.045 + 0.04 * random(),
    light: 0.9 + 0.8 * random(),
  }));
  yield;
  for (const { first, last, radii, arm } of tracks) {
    const turns = (last - first) / 360;
    const count = Math.round(170 * turns);
    for (let i = 0; i < count; i++) {
      const at = random() * (radii.length - 1);
      const middle = radii[Math.floor(at)];
      const angle = (first + at) * DEG;
      const off = arm.width * (0.2 + 0.9 * (random() + random() - 1));
      const bright = random() ** 3;
      const radius = 0.03 + 0.09 * bright;
      const from = middle + off;
      const falls = Math.exp(-(from - SUN_GALACTIC_RADIUS_KPC) / 9);
      spots.push({
        x: -from * Math.cos(angle),
        y: from * Math.sin(angle),
        radius,
        light: (0.35 + 1.5 * bright) * falls,
      });
    }
  }
  return spots;
}
