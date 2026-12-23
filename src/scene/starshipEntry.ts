import { STARSHIP } from '@/core/missions/starship.ts';
import { once } from '@/core/once.ts';
import type { LoosePart, MissionModel } from '@/scene/missionModels.ts';
import { build, type Triple } from '@/scene/parts/craft.ts';
import { FOLDED, bareShip } from '@/scene/starshipBody.ts';
import { entryFires } from '@/scene/starshipFires.ts';
import { type FlapName, flapMover, looseFlap, type Side } from '@/scene/starshipFlaps.ts';
import {
  DEGREE,
  dice,
  fromBelly,
  hills,
  shade,
  shipRadius,
  smooth,
  tileLine,
  tiles,
} from '@/scene/starshipHull.ts';
import { wear } from '@/scene/starshipWear.ts';

/**
 * Starship belly first in the air of Mars. It comes in at 7.5 km/s, and the air takes away nearly all of that: SpaceX,
 * "Mars & Beyond", spacex.com/humanspaceflight/mars. That tiles glow while it is hottest is from the flights around the
 * Earth. Which tiles glow when, and how the flaps move, is made up.
 */

/** When the heat rises, is greatest, and has gone, in s after the look begins. */
const HEAT = { from: 45, full: 88, falls: 125, until: 235 };
const heatAt = (seconds: number): number =>
  smooth(HEAT.from, HEAT.full, seconds) * (1 - smooth(HEAT.falls, HEAT.until, seconds));

/** Angles of the flaps while they steer, degrees to the back, and how much they move. */
const STEERING = { forward: 26, aft: 16, much: 7 };

/** Each layer of glowing tiles rises faster than the one before, but later, so that it covers that in the end. */
const LAYERS: readonly { color: Triple; rise: number; late: number; reach: number }[] = [
  { color: [0.8, 0.075, 0.02], rise: 0.1, late: 0, reach: 103 },
  { color: [3.6, 0.85, 0.15], rise: 0.24, late: 0.2, reach: 84 },
  { color: [6.5, 2.7, 0.75], rise: 0.44, late: 0.5, reach: 52 },
];
const LIFT = 0.06;

/**
 * Tiles that glow. They lie below the black ones, and the whole layer moves out through the belly as it gets hotter: one
 * tile after the other comes up, first in the middle and at the nose.
 */
const glowingTiles = (): LoosePart[] =>
  LAYERS.map(({ color, rise, late, reach }, i) => {
    const colder = (x: number, azimuth: number, chance: number) => {
      const aside = fromBelly(azimuth) / 105;
      const nose = 0.16 * smooth(36, 50, x) + 0.1 * (1 - smooth(0, 7, x));
      return 0.24 + 0.42 * aside ** 2 + 0.22 * chance + 0.2 * hills(x / 5, azimuth / 25, 91) - nose;
    };
    const layer = tiles({
      ...{ from: 0.05, to: 50.6, size: 1.22, radius: shipRadius, lift: LIFT },
      reach: tileLine,
      color: (_x, azimuth, chance) =>
        fromBelly(azimuth) > reach ? null : shade(color, 0.7 + 0.6 * dice(chance * 57, i)),
      height: (x, azimuth, chance) =>
        rise * (1 - late - colder(x, azimuth, chance)) * Math.cos(azimuth * DEGREE),
    });
    return {
      geometry: build([layer]).hull,
      move: (mesh, seconds) => {
        const heat = heatAt(seconds);
        mesh.position.set(0, 0, rise * (1 - heat));
        return heat > 0.02;
      },
    };
  });

const looseFlaps = once(() =>
  ([1, -1] as const).flatMap((side) =>
    (['forward', 'aft'] as const).map((name) => ({
      ...{ name, side, geometry: looseFlap(name, side) },
    })),
  ),
);

/** All four flaps steer it, each a little for itself. */
export function movingFlaps(
  angles: (name: FlapName, side: Side, seconds: number) => number,
): LoosePart[] {
  return looseFlaps().map(({ name, side, geometry }): LoosePart => {
    const move = flapMover(name, side);
    return {
      geometry,
      move: (mesh, seconds) => {
        move(mesh, angles(name, side, seconds));
        return true;
      },
    };
  });
}

/** Slow waves, never the same for two flaps. */
export function steered(name: FlapName, side: Side, seconds: number): number {
  const k = (name === 'aft' ? 2 : 0) + (side > 0 ? 1 : 0);
  const wave = Math.sin(0.41 * seconds + 1.9 * k) + 0.5 * Math.sin(1.13 * seconds + 2.7 * k);
  return STEERING[name] + STEERING.much * wave;
}

/** They open when it comes to the air. */
const opening = (name: FlapName, side: Side, seconds: number): number => {
  const open = smooth(1, 16, seconds);
  return FOLDED[name] * (1 - open) + steered(name, side, seconds) * open;
};

export const entry = (): MissionModel => ({
  geometry: bareShip(),
  origin: STARSHIP.ship / 2,
  loose: [
    ...glowingTiles(),
    ...movingFlaps(opening),
    // Tiles lose their black coat while they glow, and come out pale.
    wear((seconds) => smooth(HEAT.from + 10, HEAT.falls, seconds)),
  ],
  fires: entryFires(),
});
