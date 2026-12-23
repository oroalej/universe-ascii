import type { BufferGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import { COMES, fromSun, PLACES, type Spot } from '@/core/missions/moonBase.ts';
import {
  habitationModule,
  inflatable,
  landingPad,
  MODULE_LOOKS,
  moduleCover,
  padBank,
} from '@/scene/moonBaseHabitat.ts';
import {
  type Chapter,
  closed,
  glides,
  landerLanding,
  landerLands,
  LIFT_AHEAD,
  liftOf,
  type Move,
  rises,
  type Span,
  starshipLanding,
  starshipLands,
  stays,
  unloaded,
} from '@/scene/moonBaseMoves.ts';
import { ahead } from '@/scene/moonBaseOutpost.ts';
import {
  chance,
  clamp,
  COLD_POOL,
  ease,
  follow,
  onAndOn,
  pool,
  Route,
  type Shine,
  standing,
  type Thing,
  tracks,
  WARM_POOL,
} from '@/scene/moonBaseParts.ts';
import { lampPost } from '@/scene/moonBasePower.ts';
import { BLUE_MOON_FIRE, blueMoonTwo } from '@/scene/moonBaseShips.ts';
import {
  craneFoot,
  craneJib,
  hauler,
  HIPS,
  walkersBody,
  walkersLeg,
} from '@/scene/moonBaseVehicles.ts';
import { build } from '@/scene/parts/craft.ts';

/**
 * The Moon base from 2032 on: houses, lamps, landing pads and people. NASA wants people to stay from its third phase on,
 * with 28 landings that bring 150 t (payloadspace.com, "NASA Shares Details of Its Moon Base Buildout Plan"). Which ship
 * brings what is made up.
 */

/** The second ship with cargo: its lift brings the module, a crane, the folded house and four trucks. */
export const SHIP = {
  ...{ spot: PLACES.houses, heading: 143 },
  lift: [
    [1232, 1262],
    [1322, 1344],
    [1404, 1426],
    [1486, 1508],
    [1566, 1588],
    [1648, 1670],
    [1730, 1752],
  ],
} as const;
export const BELOW = ahead(SHIP.spot, SHIP.heading, LIFT_AHEAD);

const HOUSE_LOOKS = 205;

function houses(): Thing[] {
  const [builds, built] = COMES.cover;
  const [blows, blown] = COMES.inflatable;
  const drives = unloaded(
    SHIP,
    2,
    [0, 0],
    glides(BELOW, PLACES.inflatable, [SHIP.heading, HOUSE_LOOKS], [1433, blows - 3]),
  );
  return [
    {
      geometry: build(habitationModule()).hull,
      casts: true,
      rests: COMES.module[1],
      move: unloaded(
        SHIP,
        0,
        [0, 0],
        glides(BELOW, PLACES.module, [SHIP.heading, MODULE_LOOKS], [1269, COMES.module[1]]),
      ),
    },
    {
      geometry: build(moduleCover()).hull,
      casts: true,
      rests: built,
      move: (mesh, seconds, clock) => {
        const here = stays(PLACES.module, MODULE_LOOKS, builds)(mesh, seconds, clock);
        mesh.scale.set(Math.max(0.01, ease(seconds, builds, built)), 1, 1);
        return here;
      },
    },
    {
      // Folded up it is a drum of 3 m, and then air makes it a house.
      geometry: build(inflatable()).hull,
      casts: true,
      rests: blown,
      move: (mesh, seconds, clock) => {
        const here = drives(mesh, seconds, clock);
        const share = ease(seconds, blows, blown);
        // The cloth goes out first, and then up.
        const wide = 0.4 + 0.6 * ease(share, 0, 0.8);
        mesh.scale.set(0.55 + 0.45 * ease(share, 0.25, 1), wide, wide);
        return here;
      },
    },
  ];
}

/** The crane lifts bags of dust on to the module, and boxes later. */
function crane(): Thing[] {
  const works = 1402;
  const drive = unloaded(
    SHIP,
    1,
    [0, 0],
    glides(BELOW, PLACES.crane, [SHIP.heading, 300], [1351, works - 2]),
  );
  return [
    { geometry: build(craneFoot()).hull, casts: true, rests: works, move: drive },
    {
      geometry: build(craneJib()).hull,
      casts: true,
      move: (mesh, seconds, clock) => {
        const here = drive(mesh, seconds, clock);
        const share = ease(seconds, works, works + 24);
        mesh.rotateX(-share * (0.5 + 0.7 * Math.sin((seconds - works) / 24)));
        return here;
      },
    },
  ];
}

const PAD = 19;
/** Which way the road leaves each pad, degrees. */
const OPENS = [20, 60, 300, 130] as const;

/** Robots lay the pads tile by tile, and push up a bank around each of them. */
function pads(): Thing[] {
  const tiles = landingPad(PAD).flatMap((tile) =>
    PLACES.pads.flatMap((spot, k) => standing([tile.clone()], spot, 15 * k)),
  );
  const geometry = build(tiles).hull;
  const total = geometry.getAttribute('position').count;
  const [from, to] = COMES.pads;
  const banks = PLACES.pads.flatMap((spot, k) => standing(padBank(PAD, 0), spot, OPENS[k]));
  return [
    {
      geometry,
      move: (_, seconds) => {
        const share = ease(seconds, from, to);
        // Whole triangles only.
        geometry.setDrawRange(0, 3 * Math.floor((total * share) / 3));
        return share > 0;
      },
    },
    {
      geometry: build(banks).hull,
      move: (mesh, seconds) => {
        const share = ease(seconds, from + 20, to);
        mesh.scale.set(Math.max(0.01, share), 1, 1);
        return share > 0;
      },
    },
  ];
}

/** Lamps next to the ways between the houses, the crane and the ship. */
const LAMPS: readonly Spot[] = [
  [26, 24],
  [57, 26],
  [62, 62],
  [96, 38],
  [30, 52],
  [-8, 38],
  [80, 4],
  [36, -26],
  [69, -62],
  [-34, -22],
];
export const lampPosts = (spots: readonly Spot[]): BufferGeometry[] =>
  spots.flatMap((spot, i) => standing(lampPost(i % 3 ? 1 : 2), spot, 40 + 70 * i));
/** They go on when they stand. */
export const lampShine = (spots: readonly Spot[], [, to]: Span, wide: number): Shine => ({
  from: to - 6,
  pools: spots.map((spot, i) =>
    pool(
      wide * (0.85 + 0.3 * chance(i)),
      [0.002, ...fromSun(spot)],
      i % 4 === 3 ? COLD_POOL : WARM_POOL,
    ),
  ),
});

/** Light from the windows and doors of the houses. */
function windows(): Shine[] {
  const { module, inflatable: house } = PLACES;
  return [
    {
      from: COMES.module[1],
      pools: [pool(6, [0, ...fromSun(ahead(module, MODULE_LOOKS, 7))], WARM_POOL, 1.2)],
    },
    {
      from: COMES.inflatable[1],
      pools: [
        pool(12, [0.004, ...fromSun(house)], WARM_POOL),
        pool(6, [0.008, ...fromSun(ahead(house, HOUSE_LOOKS, 11))], COLD_POOL),
      ],
    },
  ];
}

/** Metres of one stride of somebody who walks on the Moon, and how far the legs swing, radians. */
const STRIDE = { long: 1.7, swing: 0.55 } as const;

/** Where a way out of a house begins, m from its middle: inside, where nobody sees them come. */
interface Door {
  inside: number;
  /** The stairs: how high they begin, and between which places in front of the house they go down, m. */
  stairs?: { high: number; from: number; to: number };
}
/** Two people in suits next to each other. They come out of a door, and walk around for as long as they are seen. */
export function walkers(
  route: Route,
  { inside, stairs = { high: 0, from: 0, to: 1 } }: Door,
  from: number,
  pace: number,
): Thing[] {
  const [count, apart] = [2, 1.5];
  const metres = onAndOn(from, pace);
  const place =
    (up: number): Move =>
    (mesh, seconds) => {
      const far = metres(seconds);
      follow(mesh, route, far, 0);
      // They hop more than they walk.
      const hop = Math.abs(Math.sin((2 * Math.PI * far) / STRIDE.long));
      const step = clamp((far + inside - stairs.from) / (stairs.to - stairs.from));
      mesh.position.x = up + 0.07 * hop + stairs.high * (1 - step);
      return seconds >= from;
    };
  return [
    { geometry: build(walkersBody(count, apart)).hull, casts: true, move: place(0) },
    ...([1, -1] as const).map((first): Thing => ({
      geometry: build(walkersLeg(count, apart, first)).hull,
      casts: true,
      move: (mesh, seconds, clock) => {
        const here = place(HIPS)(mesh, seconds, clock);
        const phase = (2 * Math.PI * metres(seconds)) / STRIDE.long;
        mesh.rotateY(-first * STRIDE.swing * Math.sin(phase));
        return here;
      },
    })),
  ];
}

const people = (): Thing[] => [
  ...walkers(
    new Route([
      ahead(PLACES.module, MODULE_LOOKS, 1.4),
      ahead(PLACES.module, MODULE_LOOKS, 6),
      [34, 46],
      [30, 58],
      [16, 64],
      [0, 60],
      [-14, 52],
      [-30, 54],
      [-38, 66],
      [-30, 78],
      [-14, 82],
      [0, 72],
      [14, 60],
      [24, 40],
    ]),
    { inside: 1.4, stairs: { high: 1.6, from: 3.2, to: 5.2 } },
    1412,
    0.17,
  ),
  ...walkers(
    new Route([
      ahead(PLACES.inflatable, HOUSE_LOOKS, 2),
      ahead(PLACES.inflatable, HOUSE_LOOKS, 8.5),
      [66, 60],
      [66, 70],
      [80, 72],
      [94, 62],
      [92, 44],
      [78, 34],
      [68, 24],
      [54, 12],
      [38, 14],
      [30, 6],
    ]),
    { inside: 2, stairs: { high: 0.4, from: 6.6, to: 8 } },
    1596,
    0.16,
  ),
];

/** A truck without a driver. It comes from the ship, and then goes around on a route again and again. */
export function truck(
  load: Parameters<typeof hauler>[0],
  route: Route,
  { from, pace, comes }: { from: number; pace: number; comes: Move },
): Thing {
  const metres = onAndOn(from, pace);
  return {
    geometry: build(hauler(load)).hull,
    casts: true,
    move: (mesh, seconds, clock) => {
      if (seconds < from) return comes(mesh, seconds, clock);
      follow(mesh, route, metres(seconds), 0.006);
      return true;
    },
  };
}

/** Between the second ship, the houses and the crane. */
const SUPPLIES = new Route(
  [
    [46, -94],
    [55, -76],
    [58, -48],
    [50, -16],
    [32, 4],
    [17, 34],
    [20, 74],
    [56, 90],
    [84, 84],
    [106, 62],
    [110, 26],
    [98, -8],
    [84, -44],
    [72, -84],
    [60, -98],
  ],
  true,
);
/** The first truck brings boxes from the ship to the houses. */
function supplies(): Thing[] {
  const starts = 1552;
  const pace = 0.62;
  const looks = SUPPLIES.at(0).heading / DEG;
  return [
    truck('boxes', SUPPLIES, {
      ...{ from: starts, pace },
      comes: unloaded(
        SHIP,
        3,
        [0, 0],
        glides(BELOW, [46, -94], [SHIP.heading, looks], [1515, starts]),
      ),
    }),
    tracks(SUPPLIES, 2.6, 0.42, onAndOn(starts, pace)),
  ];
}

/** @param ship the hull of a Starship with cargo */
export function living(ship: BufferGeometry): Chapter {
  const { spot, heading, lift } = SHIP;
  return {
    things: [
      ...starshipLands({ hull: ship, spot, heading, span: COMES.houses }),
      { ...liftOf(spot, heading, COMES.houses, lift), rests: closed(lift) },
      ...houses(),
      ...crane(),
      ...pads(),
      landerLands(
        {
          ...{ hull: build(blueMoonTwo()).hull, spot: PLACES.pads[0], heading: 150 },
          span: COMES.blueMoon,
        },
        { ...BLUE_MOON_FIRE, width: 4.4, length: 44 },
      ),
      {
        geometry: build(lampPosts(LAMPS)).hull,
        casts: true,
        rests: COMES.lamps[1],
        move: rises(0, COMES.lamps),
      },
      ...people(),
      ...supplies(),
    ],
    landings: [
      starshipLanding(spot, COMES.houses),
      landerLanding(PLACES.pads[0], COMES.blueMoon, 34),
    ],
    shines: [...windows(), lampShine(LAMPS, COMES.lamps, 9)],
  };
}
