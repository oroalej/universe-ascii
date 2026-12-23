import type { Fire } from '@/scene/missionModels.ts';
import type { Triple } from '@/scene/parts/craft.ts';
import {
  boosterEngine,
  flame,
  METHANE,
  METHANE_CORE,
  METHANE_SPACE,
  SEA_LEVEL,
  VACUUM,
} from '@/scene/starshipEngines.ts';
import { shipRadius } from '@/scene/starshipHull.ts';

/**
 * The fires of Starship and its booster. Methane with oxygen burns clear blue and violet, and orange-pink where it is
 * dense: photos of launches and landings of Starship by SpaceX. In empty space hardly any light of it is left, and it
 * spreads far to the sides. How long and how bright each fire is drawn is made up.
 */

/** Thirteen engines turn the booster around, high above most of the air. */
export const boostbackFires = (from: number, until: number): Fire[] => {
  const when = { from, until, grows: 0.8 };
  return [
    {
      ...{
        at: -0.6,
        width: 6,
        length: 46,
        color: METHANE_SPACE,
        spread: 1.6,
        unbound: 2.4,
        light: 0.5,
      },
      ...when,
    },
    ...[...boosterEngine('middle'), ...boosterEngine('inner')].map((at) =>
      flame(at, {
        ...{ width: 1.15, length: 9, color: METHANE, spread: 0.5, unbound: 0.9, light: 0.9 },
        ...when,
      }),
    ),
  ];
};

/** All thirteen slow it down at first, and then three let it down into the arms of the tower. */
export const catchFires = (three: number, until: number): Fire[] => [
  // The dense fire of all of them together.
  {
    ...{
      at: -1.2,
      width: 5.2,
      length: 44,
      color: METHANE_CORE,
      spread: 0.45,
      unbound: 3,
      light: 0.62,
    },
    ...{ until: three, grows: 0.6 },
  },
  {
    ...{
      at: -1.2,
      width: 2.6,
      length: 34,
      color: METHANE_CORE,
      spread: 0.4,
      unbound: 3,
      light: 0.6,
    },
    ...{ from: three - 0.6, until, grows: 0.6 },
  },
  ...boosterEngine('inner').map((at) =>
    flame(at, {
      ...{ width: 1.2, length: 17, color: METHANE, spread: 0.4, unbound: 3, light: 0.95 },
      ...{ until: three, grows: 0.5 },
    }),
  ),
  ...boosterEngine('middle').map((at) =>
    flame(at, {
      ...{ width: 1.25, length: 21, color: METHANE, spread: 0.45, unbound: 3, light: 1.05 },
      ...{ until, grows: 0.5 },
    }),
  ),
];

/** All six engines in empty space. */
export const spaceFires = (): Fire[] => [
  { at: 0.1, width: 6.4, length: 60, color: METHANE_SPACE, spread: 4.2, light: 0.3 },
  ...VACUUM.map((at) =>
    flame(at, { width: 2.1, length: 22, color: METHANE_SPACE, spread: 1.4, light: 0.75 }),
  ),
  ...SEA_LEVEL.map((at) =>
    flame(at, { width: 1.15, length: 13, color: METHANE, spread: 1.9, light: 0.7 }),
  ),
];

/** The engines for the air light one after the other, and go out again as less and less push is needed. */
export const marsFires = (times: readonly (readonly [from: number, until: number])[]): Fire[] =>
  SEA_LEVEL.flatMap((at, k) => {
    const [from, until] = times[k];
    return [
      flame(at, {
        ...{ width: 1.2, length: 24, color: METHANE, spread: 1.2, unbound: 0.6, light: 0.95 },
        ...{ from, until, grows: 0.5 },
      }),
      flame(at, {
        ...{ width: 1.6, length: 38, color: METHANE_CORE, spread: 2.2, unbound: 1, light: 0.38 },
        ...{ from: from + 0.1, until, grows: 0.7 },
      }),
    ];
  });

/** Glow of air of carbon dioxide: orange with some pink. */
const HOT: Triple = [1, 0.4, 0.2];
const PALE: Triple = [1, 0.46, 0.3];
/** How far its nose points away from the way it falls, degrees, as in `starshipAxes`. */
const TILT = 65;

/**
 * The air in front of the belly glows all along the ship, and streams away past its sides and flaps. Two long fires along
 * the ship, one from each end, lie around the belly like a glove. The streams begin inside of the hull, so that only
 * what comes out behind its sides shows, and they overlap too much to be told apart.
 */
export function entryFires(): Fire[] {
  const way = (TILT * Math.PI) / 180;
  const ragged = 0.55;
  const glove: Fire[] = [
    {
      ...{ at: 0, width: 10.4, length: 62, color: HOT, spread: 0.12, light: 0.75, nose: 0.27 },
      ...{ ragged, aside: { from: [53, 0, -1.7], way: 0 } },
    },
    {
      ...{ at: 0, width: 10.8, length: 64, color: HOT, spread: 0.1, light: 1, nose: 0.06 },
      ...{ ragged, aside: { from: [-1.5, 0, -1.7], way: Math.PI } },
    },
    {
      ...{ at: 0, width: 11.5, length: 74, color: PALE, spread: 0.3, light: 0.45, nose: 0.2 },
      ...{ ragged: 0.8, aside: { from: [54, 0, -2.4], way: 0 } },
    },
  ];
  const streams = Array.from({ length: 10 }, (_, k): Fire => {
    const x = 3 + 4.6 * k;
    return {
      ...{ at: 0, width: 1.24 * shipRadius(x), length: 42 + 24 * ((k * 0.37) % 1) },
      ...{ color: k % 3 === 1 ? PALE : HOT, spread: 3.1, light: 0.62, ragged: 0.4 },
      aside: { from: [x, 0, 0.1 - 0.58 * shipRadius(x)], way },
    };
  });
  // The edges of the flaps are the hottest places behind the belly.
  const edges = [-1, 1].flatMap((side) =>
    (
      [
        [3.2, 6.9, 0.6],
        [7.2, 6.6, 0.6],
        [44, 6.2, 1.4],
      ] as const
    ).map(([x, y, z]): Fire => ({
      ...{ at: 0, width: 2.6, length: 34, color: PALE, spread: 1, light: 0.95, ragged: 0.6 },
      aside: { from: [x, side * y, z], way },
    })),
  );
  return [...glove, ...streams, ...edges];
}
