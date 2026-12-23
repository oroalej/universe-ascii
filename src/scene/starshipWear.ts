import type { BufferGeometry } from 'three';
import { once } from '@/core/once.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { build, type Triple } from '@/scene/parts/craft.ts';
import {
  blend,
  DEGREE,
  dice,
  fromBelly,
  hills,
  HULL,
  RING,
  shade,
  shipRadius,
  skin,
  smooth,
  STEEL,
  steelTone,
  TILE,
  tileLine,
  tiles,
} from '@/scene/starshipHull.ts';

/**
 * What the way through the air and the landing leave on Starship. Each of these is a second skin that lies below the
 * first one and grows a little, so that one spot after the other comes through and nothing appears at once. Ships that
 * came back from space had pale and rusty tiles, and steel that was blue and brown next to them: photos and films by
 * SpaceX of its flights in 2024 and 2025. Where each spot is, is made up.
 */

/** Smaller than the hull at first, so that all of the skin is hidden. */
const HIDDEN = 0.965;
/** A skin comes this far through at the end, m. The black tiles stand 0.035 m high. */
const [LOW, HIGH] = [0.045, 0.085];

/** Grows from 0 to 1 by a share that goes with the time. At 0 it is so much smaller than the hull. */
const growing = (
  geometry: BufferGeometry,
  share: (seconds: number) => number,
  hidden = HIDDEN,
): LoosePart => ({
  geometry,
  move: (mesh, seconds) => {
    const much = share(seconds);
    const wide = hidden + (1 - hidden) * much;
    mesh.scale.set(1, wide, wide);
    return much > 0.01;
  },
});

/** The later a spot comes through, the lower it lies. Those that never do stay below the hull. */
const above = (late: number): number => (late < 1 ? HIGH - (HIGH - LOW) * late : -0.12);

const PALE: Triple = [0.4, 0.37, 0.34];
const RUST: Triple = [0.24, 0.145, 0.095];
const TANNED: Triple = [0.33, 0.255, 0.2];
const BLUE: Triple = [0.36, 0.385, 0.48];
const SOOT: Triple = [0.075, 0.062, 0.058];
const DUST: Triple = [0.5, 0.31, 0.19];
/** What the bare steel looks like where a spot ends, so that nobody sees the edge. */
const CLEAN = shade(STEEL, 1.02);

/** Pushes every point of a skin on the round barrel to its own distance from the axis. */
function pushed(
  geometry: BufferGeometry,
  radius: (x: number, azimuth: number) => number,
): BufferGeometry {
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const share =
      radius(x, ((Math.atan2(y, -z) / DEGREE) % 360) + (y < 0 ? 360 : 0)) / Math.hypot(y, z);
    at.setXYZ(i, x, y * share, z * share);
  }
  return geometry;
}

/** The seams between the rings show through. */
const rowsUpTo = (rings: number): number[] =>
  Array.from({ length: rings }, (_, k) =>
    [k, k + 0.5, k + 1 - 0.07 / RING].map((r) => r * RING),
  ).flat();
const seams = (x: number, azimuth: number): Triple =>
  shade([1, 1, 1], steelTone(x, azimuth, x % RING > RING - 0.07 ? 1 : 0));

/** So far the hot air reached around the edge of the tiles, in tongues, degrees. */
const tongue = (x: number, azimuth: number): number => {
  const side = azimuth < 180 ? 0 : 40;
  return (
    6 +
    50 * hills(x / 2.1, side + 3, 41) * hills(x / 7, side + 5, 42) +
    5 * hills(x / 0.8, side, 43)
  );
};
const scorched = (from: number, to: number): BufferGeometry =>
  pushed(
    skin({
      rows: rowsUpTo(21),
      radius: () => HULL,
      columns: 7,
      ...{ from, to },
      dents: 0.085,
      color: seams,
      cover: ([tone], x, azimuth) => {
        const share = (fromBelly(azimuth) - 105) / tongue(x, azimuth);
        const warm = blend(RUST, TANNED, smooth(0, 0.45, share));
        const cool = blend(
          blend(warm, BLUE, smooth(0.3, 0.65, share)),
          CLEAN,
          smooth(0.6, 0.95, share),
        );
        return shade(cool, tone);
      },
    }),
    (x, azimuth) =>
      HULL +
      0.028 * Math.max(-4, Math.min(1, 6 * (1 - (fromBelly(azimuth) - 105) / tongue(x, azimuth)))),
  );

/** Tiles that lost their black coat, and steel that the hot air coloured around the edge of the tiles. */
const worn = once(
  () =>
    build([
      tiles({
        ...{ from: 0.05, to: 50.6, size: 0.86, radius: shipRadius, reach: tileLine, lift: 0 },
        color: (x, azimuth, chance) => {
          // They lie in streaks along the ship.
          const streak = hills(x / 9, azimuth / 13, 31) + 0.45 * (chance - 0.5);
          if (streak < 0.72) return null;
          const pale = blend([0.11, 0.1, 0.1], PALE, smooth(0.7, 1.05, streak));
          return blend(pale, RUST, 0.75 * dice(chance * 31, 2));
        },
        height: (_x, _azimuth, chance) => above(chance * 0.95),
      }),
      scorched(105.4, 160),
      scorched(200, 254.6),
    ]).hull,
);
export const wear = (share: (seconds: number) => number): LoosePart => growing(worn(), share);

/** So much dust lies there, 0 at the edges of the patches: most of it at the lower end. */
const dusty = (x: number, azimuth: number): number => {
  const patch =
    0.6 * hills(x / 2.6, azimuth / 15, 51, 24) + 0.4 * hills(x / 1.1, azimuth / 7.5, 54, 48);
  return 1.02 - smooth(1.2, 16, x) * 1.05 - 0.62 * patch;
};

/** Dust from the ground of Mars, and soot at the very end, on steel or on tiles. */
function dirtOn(clean: Triple, x: number, azimuth: number): Triple {
  const patch = hills(x / 1.6, azimuth / 15, 52, 24);
  // It thins out to what lies below.
  const dust = blend(clean, DUST, 0.75 * smooth(0, 0.4, dusty(x, azimuth)));
  return blend(dust, SOOT, 0.92 * (1 - smooth(0.4 + 1.6 * patch, 2.2 + 3.5 * patch, x)));
}

/** Soot around the skirt, and dust that the engines blew up from the ground, in patches up to some height. */
const dirtSkin = once(
  () =>
    build([
      pushed(
        skin({
          rows: rowsUpTo(9),
          radius: () => HULL,
          columns: 20,
          ...{ from: 105, to: 255 },
          dents: 0.085,
          color: seams,
          cover: ([tone], x, azimuth) => shade(dirtOn(CLEAN, x, azimuth), tone),
        }),
        (x, azimuth) => HULL + 0.036 * Math.max(-4, Math.min(1, 3.5 * dusty(x, azimuth))),
      ),
      tiles({
        ...{ from: 0.05, to: 16.5, size: 0.86, radius: shipRadius, reach: tileLine, lift: 0.036 },
        color: (x, azimuth, chance) =>
          dusty(x, azimuth) < 0.04
            ? null
            : shade(dirtOn(TILE, x, azimuth), 0.75 + 0.5 * dice(chance * 83, 7)),
        height: (x, azimuth, chance) =>
          0.012 + 0.05 * Math.min(1, 1.4 * dusty(x, azimuth)) * (0.8 + 0.2 * chance),
      }),
    ]).hull,
);
export const dirt = (share: (seconds: number) => number): LoosePart =>
  growing(dirtSkin(), share, 0.988);
