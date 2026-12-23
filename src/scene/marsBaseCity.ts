import type { BufferGeometry } from 'three';
import { marsPlaces, type Spot } from '@/core/missions/marsBase.ts';
import {
  domeFoot,
  garden,
  glassDome,
  greenhouse,
  home,
  lamp,
  node,
  pad,
  rim,
  road,
  soilCover,
  sphere,
  stones,
  tunnel,
  vault,
} from '@/scene/marsBaseHomes.ts';
import { carrier } from '@/scene/marsBaseMachines.ts';
import {
  chance,
  cruise,
  ease,
  following,
  headingTo,
  paneByPane,
  type Piece,
  piledUp,
  RIGHTWARD,
  rolledOut,
  route,
  standing,
} from '@/scene/marsBasePieces.ts';
import { farRow } from '@/scene/marsBasePlant.ts';
import type { Flight } from '@/scene/marsBaseShips.ts';
import { CREW, crane } from '@/scene/marsBaseWorks.ts';

/** Where people live at the Mars base, and the city that SpaceX wants in the end. */

/**
 * Ships that stand far away, about 1 km as Heldmann et al. 2022 ask for, so that their engines throw no stones at the
 * base. Their steel side is towards the camera and the evening Sun, as with the first one.
 */
const FIRST_SHIPS: readonly Flight[] = [
  { at: [-420, 900], turned: 15, lands: 560 },
  { at: [560, -830], turned: 40, lands: 800 },
  { at: [640, 790], turned: 5, lands: 980 },
  { at: marsPlaces.crewPad, turned: 315, lands: CREW.lands, near: true },
  { at: marsPlaces.nextPad, turned: 30, lands: 1500 },
];

const { rows } = marsPlaces;
/** Rows of ships on both sides of the city, more behind it, and a few in front. */
const ROWS: readonly Spot[] = [
  ...[rows.right, rows.left].flatMap(([right, beyond]) =>
    Array.from({ length: 8 }, (_, k): Spot => [right, beyond + rows.apart * k]),
  ),
  ...Array.from({ length: 5 }, (_, k): Spot => [-200 + 112 * k, 790]),
  ...([
    [-470, -600],
    [-350, -640],
    [360, -660],
    [480, -620],
  ] as Spot[]),
];
/** The next one comes to another side of the city, and is the 9th in the list of rows. */
const ORDER = Array.from({ length: ROWS.length }, (_, i) => (9 * i + 8) % ROWS.length);
/** Some leave again, with people who go home. */
const LEAVES: Readonly<Record<number, number>> = { 8: 2090, 2: 2230 };

export const flights: readonly Flight[] = [
  ...FIRST_SHIPS,
  ...ORDER.map((which, i): Flight => {
    const leaves = LEAVES[which];
    return {
      at: ROWS[which],
      turned: 50 * chance(which + 3) - 5,
      lands: 1580 + 30 * i,
      ...(leaves ? { leaves } : {}),
    };
  }),
];

/** Every ship from the third year on has a pad, which is ready before it lands. */
export function pads(): Piece[] {
  const large = marsPlaces.crewPad;
  const wide = { crew: 26, others: 19 };
  const spreads = (corner: { y: number; z: number; x: number }, share: number): void => {
    corner.y *= share;
    corner.z *= share;
  };
  return [
    {
      parts: pad(wide.crew, 26),
      move: standing(large, 0),
      share: (seconds) => cruise(seconds, 900, 1086),
      grow: spreads,
    },
    {
      parts: rim(wide.crew + 14, 2.6),
      move: standing(large, headingTo(large, [-190, 230])),
      share: (seconds) => cruise(seconds, 960, 1100),
      grow: piledUp,
    },
    ...flights
      .filter(({ lands }) => lands > CREW.lands)
      .map(({ at, lands }): Piece => ({
        parts: pad(wide.others, 13),
        move: standing(at, 0),
        share: (seconds) => ease(seconds, lands - 330, lands - 170),
        grow: spreads,
      })),
  ];
}

/** Homes come from a ship 1 km away, are put together, and get their cover of soil. */
export function homes(): Piece[] {
  const [right, beyond] = marsPlaces.homes;
  const from: Spot = [-405, 870];
  const spots: { at: Spot; by: Spot }[] = [
    { at: [right, beyond + 15.5], by: [right - 6, beyond + 60] },
    { at: [right + 15.5, beyond], by: [right + 44, beyond + 36] },
    { at: [right - 15.5, beyond], by: [right - 40, beyond + 34] },
  ];
  const pieces = spots.flatMap(({ at, by }, i): Piece[] => {
    const leaves = 575 + 48 * i;
    const there = 1240 + 48 * i;
    const way = route([
      {
        from: leaves,
        to: there,
        through: [from, [-330, 560], [-110, 260], [by[0] - 30, by[1] + 30], by, at],
      },
    ]);
    const lies = headingTo(by, at);
    const settled = i === 0 ? headingTo([0, 0], [0, 1]) : RIGHTWARD;
    return [
      {
        // It is short on the way, and blown up to its full length at its place.
        ...{ parts: home(), move: following(way, leaves) },
        share: (seconds) => Math.max(0.001, ease(seconds, there + 6, there + 80)),
        grow: (corner, share) => {
          corner.z *= 0.52 + 0.48 * share;
          const wide = 0.72 + 0.28 * share;
          corner.y *= wide;
          corner.x *= wide;
        },
      },
      {
        parts: soilCover(12.6),
        move: standing(at, way(there).heading || lies || settled),
        share: (seconds) => cruise(seconds, 1400 + 30 * i, 1580 + 30 * i),
        grow: piledUp,
      },
    ];
  });
  return [
    ...pieces,
    {
      // It comes folded, and is blown up between the homes.
      parts: node(),
      move: standing([right, beyond], 0),
      share: (seconds) => ease(seconds, 1360, 1420),
      grow: (corner, share) => {
        const wide = 0.3 + 0.7 * share;
        corner.y *= wide;
        corner.z *= wide;
        corner.x *= share;
      },
    },
  ];
}

/** Two tunnels with plants, which come rolled up on a rover and are blown up. */
export function greenhouses(): Piece[] {
  const [right, beyond] = marsPlaces.greenhouse;
  return [0, 1].flatMap((i): Piece[] => {
    const at: Spot = [right, beyond + 17 * i];
    const begins = 1455 + 50 * i;
    return [
      {
        parts: greenhouse(33, 10),
        move: standing(at, RIGHTWARD),
        share: (seconds) => cruise(seconds, begins, begins + 120),
        // First along the ground, and then up.
        grow: (corner, share) => {
          corner.z *= Math.min(1, 0.12 + share * 1.8);
          corner.x *= 0.12 + 0.88 * ease(share, 0.4, 1);
        },
      },
      {
        parts: carrier(6),
        move: following(
          route([
            {
              from: 770 + 36 * i,
              to: begins - 8,
              through: [
                [-405 + 14 * i, 868],
                [-330, 560],
                [-60, 200],
                [120, 124],
                [right + 26, at[1] + 12],
                [right + 6, at[1] + 7.6],
              ],
            },
            {
              from: begins + 10,
              to: begins + 420,
              through: [
                [right + 6, at[1] + 7.6],
                [right - 24, at[1] + 10 + 8 * i],
                [60, 118 + 5 * i],
                [-20, 126 + 5 * i],
                [-150, 128 + 5 * i],
                [-300, 128 + 5 * i],
              ],
            },
          ]),
          770 + 36 * i,
        ),
      },
    ];
  });
}

const ROADS: readonly { from: Spot; to: Spot; begins: number; ends: number }[] = [
  { from: [2, 46], to: [2, 128], begins: 1560, ends: 1640 },
  { from: [2, 128], to: [-388, 128], begins: 1650, ends: 1880 },
  { from: [2, 128], to: [438, 128], begins: 1650, ends: 1900 },
  { from: [2, 132], to: [2, 780], begins: 1720, ends: 2060 },
  { from: [-388, 10], to: [-388, 640], begins: 1860, ends: 2140 },
  { from: [438, 10], to: [438, 640], begins: 1880, ends: 2160 },
];

export function roads(): Piece[] {
  return ROADS.map(({ from, to, begins, ends }, i): Piece => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return {
      parts: road(long, i < 4 ? 8 : 6),
      move: standing(from, headingTo(from, to)),
      share: (seconds) => cruise(seconds, begins, ends),
      grow: rolledOut(long),
    };
  });
}

/** Lamps along the roads and around the homes. Their poles come out of the ground like those of a telescope. */
export function lamps(): Piece[] {
  const [right, beyond] = marsPlaces.homes;
  const near: Spot[] = [
    [right - 26, beyond - 16],
    [right, beyond - 20],
    [right + 26, beyond - 16],
    [right + 40, beyond + 14],
    [right - 30, beyond + 22],
    [-55, 18],
    [-60, 58],
  ];
  const spots = near.map((at, i) => ({ at, up: 1420 + 24 * i, heading: i }));
  for (const { from, to, begins, ends } of ROADS.slice(0, 4)) {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const heading = headingTo(from, to);
    const [right2, beyond2] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    for (let gone = 24; gone < long - 20; gone += 62) {
      spots.push({
        at: [from[0] + right2 * gone - beyond2 * 5.4, from[1] + beyond2 * gone + right2 * 5.4],
        ...{ up: begins + ((ends - begins) * gone) / long + 20, heading: heading - Math.PI / 2 },
      });
    }
  }
  return spots.map(({ at, up, heading }): Piece => ({
    parts: lamp(),
    move: standing(at, heading),
    share: (seconds) => ease(seconds, up, up + 30),
    grow: (corner, share) => {
      corner.x *= share;
      corner.z *= share;
      corner.y *= share;
    },
  }));
}

/** When each of the domes is built. */
const DOMES = [1720, 1830, 1770, 1930, 2010];

export function domes(): Piece[] {
  return marsPlaces.domes.flatMap(({ at, radius }, i): Piece[] => {
    const begins = DOMES[i];
    const low = radius * 0.24;
    const wide = Math.sqrt(radius ** 2 - low ** 2);
    const across = (corner: { y: number; z: number }, share: number): void => {
      corner.y *= share;
      corner.z *= share;
    };
    return [
      {
        parts: garden(wide - 1, 5 * i + 2),
        move: standing(at, 0.3 * i),
        share: (seconds) => cruise(seconds, begins + 40, begins + 250),
        // The ground first, and then houses and trees.
        grow: (corner, share) => {
          across(corner, Math.min(1, share * 3));
          if (corner.x > 0.7) corner.x = 0.7 + (corner.x - 0.7) * ease(share, 0.3, 1);
        },
      },
      {
        parts: domeFoot(wide),
        move: standing(at, 0.3 * i),
        share: (seconds) => ease(seconds, begins, begins + 60),
        grow: piledUp,
      },
      {
        parts: glassDome(radius, low, i === 0 ? 5 : 3, i),
        move: standing(at, 0),
        share: (seconds) => cruise(seconds, begins + 70, begins + 300, 0.1),
        // The dome was moved down so that it stands on its foot.
        grow: paneByPane(radius, 1.4 - low, [1.4, 1.4 + radius - low]),
      },
    ];
  });
}

/** What else a city needs: covered ways from dome to dome, large greenhouses, and round tanks for the ships. */
export function works(): Piece[] {
  const [first, second, third, fourth, fifth] = marsPlaces.domes;
  const ways = [
    { from: first, to: second, begins: 1900 },
    { from: first, to: fourth, begins: 1990 },
    { from: third, to: fifth, begins: 2040 },
  ].map(({ from, to, begins }): Piece => {
    const [a, b] = [from.radius * 0.97 + 1, to.radius * 0.97 + 1];
    const [right, beyond] = [to.at[0] - from.at[0], to.at[1] - from.at[1]];
    const far = Math.hypot(right, beyond);
    const long = far - a - b;
    return {
      parts: tunnel(long),
      move: standing(
        [from.at[0] + (right * a) / far, from.at[1] + (beyond * a) / far],
        headingTo(from.at, to.at),
      ),
      share: (seconds) => cruise(seconds, begins, begins + 130),
      grow: rolledOut(long),
    };
  });
  const [right, beyond] = marsPlaces.farm;
  const farm = [0, 1, 2, 3, 4].map((i): Piece => ({
    parts: vault(92),
    move: standing([right, beyond + 17 * i], RIGHTWARD),
    share: (seconds) => cruise(seconds, 1860 + 40 * i, 2020 + 40 * i),
    grow: rolledOut(92),
  }));
  const [tanksRight, tanksBeyond] = marsPlaces.tanks;
  const tanks = [0, 1, 2, 3, 4, 5].map((i): Piece => {
    const wide = 19;
    const middle = wide / 2 + 2;
    return {
      parts: sphere(wide, i),
      move: standing([tanksRight - 28 * (i % 3), tanksBeyond + 30 * Math.floor(i / 3)], 0.4),
      share: (seconds) => cruise(seconds, 1740 + 34 * i, 1880 + 34 * i),
      grow: paneByPane(wide / 2, middle, [-0.6, wide + 5]),
    };
  });
  return [...ways, ...farm, ...tanks];
}

export function cranes(): Piece[] {
  const [first, second, third] = marsPlaces.domes;
  return [
    ...crane([640, 760], [400, 230], [first.at[0] + 70, first.at[1] - 42], 1716, 2),
    ...crane([-410, 870], [-260, 380], [third.at[0] + 8, third.at[1] + 52], 1750, 1),
    ...crane([615, 775], [250, 400], [second.at[0] - 4, second.at[1] + 50], 1810, 3),
  ];
}

/** Fields of cells that grow while the city does. One roll there is as long as two near the ship. */
const FAR_FIELDS: readonly { from: Spot; long: number; rows: number; begins: number }[] = [
  { from: [-430, -190], long: 190, rows: 13, begins: 1360 },
  { from: [135, -190], long: 280, rows: 13, begins: 1640 },
  { from: [-430, -350], long: 190, rows: 13, begins: 1760 },
  { from: [135, 640], long: 280, rows: 12, begins: 1800 },
  { from: [135, -360], long: 280, rows: 13, begins: 1900 },
  { from: [-385, 705], long: 270, rows: 11, begins: 1960 },
];

export const farFields = (): Piece[] =>
  FAR_FIELDS.flatMap(({ from, long, rows, begins }) =>
    Array.from({ length: rows }, (_, k): Piece => {
      const right = k % 2 === 0;
      const start = begins + 17 * k;
      return {
        parts: farRow(right ? 7.4 : -7.4, long),
        move: standing(
          [from[0] + (right ? 0 : long), from[1] - 11.5 * k],
          right ? RIGHTWARD : RIGHTWARD + Math.PI,
        ),
        share: (seconds) => cruise(seconds, start, start + 170),
        grow: rolledOut(long),
      };
    }),
  );

/** Stones that lay there before, away from everything that is built later. */
export function field(): BufferGeometry[] {
  const places: [number, number][] = [];
  for (let i = 0; places.length < 60; i++) {
    const [a, r] = [i * 2.399, 34 + 420 * chance(i) ** 1.5];
    places.push([r * Math.sin(a), r * Math.cos(a)]);
  }
  return stones(places);
}
