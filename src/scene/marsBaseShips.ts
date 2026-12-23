import { BufferGeometry, Float32BufferAttribute, type Mesh } from 'three';
import { DEG } from '@/core/constants.ts';
import { siteToGround, type Spot } from '@/core/missions/marsBase.ts';
import { LEGS, STARSHIP } from '@/core/missions/starship.ts';
import { bar, drum, GREY } from '@/scene/marsBaseMachines.ts';
import {
  chance,
  DUST,
  ease,
  type Move,
  type Piece,
  riding,
  rolledOut,
  stand,
} from '@/scene/marsBasePieces.ts';
import type { Fire, LoosePart } from '@/scene/missionModels.ts';
import { bell, both, box, build, sheet, type Triple } from '@/scene/parts/craft.ts';

/**
 * Starships that stand around the Mars base, with fewer details than the one of the mission, because there are dozens of
 * them. Shape, tiles and flaps: spacecraft-models/starship, "Starship and Super Heavy dimensions": a nose of 13.7 m,
 * tiles as far as 105 degrees from the middle of that side on the hull and 128 degrees on the nose, rings of 1.83 m.
 */

const STEEL: Triple = [0.74, 0.75, 0.78];
const TILE: Triple = [0.075, 0.075, 0.085];

const [RADIUS, HIGH] = [STARSHIP.wide / 2, STARSHIP.ship];
const NOSE = { from: 38.4, tiles: 39.5 };

/** Half the width at some height: the nose is a pointed arch that is rounded at its end. */
function radiusAt(x: number): number {
  if (x <= NOSE.from) return RADIUS;
  const long = HIGH + 1.1 - NOSE.from;
  const bow = (RADIUS ** 2 + long ** 2) / (2 * RADIUS);
  const pointed = Math.sqrt(bow ** 2 - (x - NOSE.from) ** 2) + RADIUS - bow;
  const tip = Math.sqrt(Math.max(0, 1 - ((x - (HIGH - 2)) / 2) ** 2));
  return x > HIGH - 2 ? Math.max(0.001, pointed * tip) : pointed;
}

/** Hull and nose out of flat pieces, each with its own shade: rings of steel on one side, and tiles on the other. */
function hull(sides: number, bands: readonly number[]): BufferGeometry {
  const [places, normals, colors] = [[] as number[], [] as number[], [] as number[]];
  const corner = (x: number, i: number): void => {
    const a = (i * 2 * Math.PI) / sides;
    const r = radiusAt(x);
    places.push(x, r * Math.sin(a), -r * Math.cos(a));
    const slope = (radiusAt(x - 0.05) - radiusAt(Math.min(HIGH, x + 0.05))) / 0.1;
    const long = Math.hypot(1, slope);
    normals.push(slope / long, Math.sin(a) / long, -Math.cos(a) / long);
  };
  for (let k = 0; k + 1 < bands.length; k++) {
    const [x, next] = [bands[k], bands[k + 1]];
    for (let i = 0; i < sides; i++) {
      const middle = Math.abs(((((i + 0.5) / sides) * 360 + 180) % 360) - 180);
      const high = (x + next) / 2;
      const tiled = middle < (high > NOSE.tiles ? 128 : 105) || high > HIGH - 1.6;
      const shade = tiled
        ? 0.7 + 0.7 * chance(17 * k + i)
        : 0.84 + 0.3 * chance(17 * k + Math.floor(i / 3));
      // It has been through the air of Mars, and dust lies on its lower end.
      const dust = Math.max(0, 0.5 - high / 14);
      const color = (tiled ? TILE : STEEL).map(
        (value, j) => value * shade * (1 - dust) + DUST[j] * dust,
      );
      corner(x, i);
      corner(next, i + 1);
      corner(next, i);
      corner(x, i);
      corner(x, i + 1);
      corner(next, i + 1);
      for (let j = 0; j < 6; j++) colors.push(...color);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** A flap by its outline, as heights and distances from the hull, m: tiles on one side, and steel or tiles behind. */
function flap(
  outline: readonly (readonly [x: number, out: number])[],
  {
    hinge,
    angle,
    plane,
    back,
  }: { hinge: (x: number) => number; angle: number; plane: number; back: Triple },
): BufferGeometry[] {
  return both((side) => {
    const [a, b] = [side * angle * DEG, side * plane * DEG];
    const at = ([x, out]: readonly [number, number], shift: number): Triple => {
      const r = hinge(x) - 0.25;
      return [
        x,
        r * Math.sin(a) + out * Math.sin(b) - shift * side * Math.cos(b),
        -r * Math.cos(a) - out * Math.cos(b) - shift * side * Math.sin(b) * side,
      ];
    };
    const front = outline.map((place) => at(place, side * 0.2));
    const behind = outline.map((place) => at(place, -side * 0.2));
    return [
      sheet(front, TILE),
      sheet(behind, back),
      ...front.map((place, i) => {
        const next = (i + 1) % front.length;
        return sheet([place, front[next], behind[next], behind[i]], TILE);
      }),
    ];
  });
}

const flaps = (): BufferGeometry[] => [
  // The two at the lower end reach 4 m out, from 15 m down to the skirt.
  ...flap(
    [
      [0.8, 0],
      [0.8, 4],
      [8.6, 4],
      [15, 0.2],
    ],
    { hinge: () => RADIUS, angle: 90, plane: 90, back: TILE },
  ),
  ...flap(
    [
      [43.3, 0],
      [42.4, 3.7],
      [44.4, 3.9],
      [48.6, 0.2],
    ],
    { hinge: radiusAt, angle: 98, plane: 112, back: STEEL },
  ),
];

/** Six short legs, which fold out of the skirt. SpaceX has not shown those for Mars in detail: they are made up. */
const legs = (near: boolean): BufferGeometry[] =>
  Array.from({ length: 6 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 3;
    const out = (r: number, x: number): Triple => [x, r * Math.sin(a), r * Math.cos(a)];
    return [
      bar(out(RADIUS - 0.5, 1.4), out(RADIUS + 1.1, -LEGS.mars + 0.2), 0.7, GREY),
      ...(near
        ? [
            drum(
              out(RADIUS + 1.1, -LEGS.mars - 0.1),
              out(RADIUS + 1.1, -LEGS.mars + 0.2),
              1.5,
              GREY,
              6,
            ),
          ]
        : []),
    ];
  }).flat();

/** Three engines for the air, and three with wide bells for space. */
const engines = (sides: number): BufferGeometry[] =>
  [0, 1, 2].flatMap((i) => {
    const [a, b] = [(i * 2 * Math.PI) / 3, ((i + 0.5) * 2 * Math.PI) / 3];
    return [
      bell(2.6, 0.7, 1.3, GREY, sides).translate(0, 1.05 * Math.sin(a), 1.05 * Math.cos(a)),
      bell(3, 0.2, 2.4, GREY, sides).translate(0, 2.9 * Math.sin(b), 2.9 * Math.cos(b)),
    ];
  });

/** The door of the hold, on the side without tiles. SpaceX has not shown it: it is where the first ship has it. */
const DOOR = { low: 33.6, high: 38.1, half: 22 * DEG };

/** Half of the hull there, or of what one sees behind it. Its upper edge is at the height 0. */
function doorPatch(side: number, away: number, color: Triple): BufferGeometry[] {
  const at = (x: number, i: number): Triple => {
    const a = (i / 2) * DOOR.half;
    return [x, (RADIUS + away) * Math.sin(a), (RADIUS + away) * Math.cos(a)];
  };
  const low = DOOR.low - DOOR.high;
  return [side < 0 ? -2 : 0, side < 0 ? -1 : 1].map((i) =>
    sheet([at(0, i), at(low, i), at(low, i + 1), at(0, i + 1)], color),
  );
}
const HINGE = {
  y: (RADIUS + 0.12) * Math.sin(DOOR.half),
  z: (RADIUS + 0.12) * Math.cos(DOOR.half),
};
const RAILS: Triple = [0.85, 0.6, 0.12];

/** The door of the ship with people opens after the landing, and rails come out from which things are let down. */
export function openHold(flight: Flight): Piece[] {
  const ship: Move = (place, seconds) => {
    if (seconds < flight.lands) return false;
    stand(place, siteToGround(flight.at), headingOf(flight));
    return true;
  };
  const top = LEGS.mars + DOOR.high;
  const opens = (seconds: number) => ease(seconds, flight.lands + 6, flight.lands + 30);
  return [
    {
      parts: [
        ...both((side) => doorPatch(side, 0.05, [0.05, 0.045, 0.045])),
        ...[-1, 0, 1].map((side) =>
          box([0.3, 0.9, 0.08], [-0.5, side * 1.1, RADIUS + 0.1], [4, 3.4, 2.4]),
        ),
      ],
      move: riding(ship, (place) => {
        place.makeTranslation(top, 0, 0);
      }),
      share: (seconds) => (seconds > flight.lands + 6 ? 1 : 0),
    },
    // The two halves of the door swing out around their outer edges.
    ...[-1, 1].map((side): Piece => ({
      parts: doorPatch(side, 0.12, STEEL).map((part) =>
        part.translate(0, -side * HINGE.y, -HINGE.z),
      ),
      move: riding(ship, (place, seconds) => {
        place
          .makeRotationX(-side * 128 * DEG * opens(seconds))
          .setPosition(top, side * HINGE.y, HINGE.z);
      }),
    })),
    {
      parts: both((side) => [bar([0, side * 0.9, 0], [0, side * 0.9, 9.6], 0.34, RAILS)]),
      move: riding(ship, (place) => {
        place.makeTranslation(top - 0.4, 0, RADIUS - 0.4);
      }),
      share: (seconds) => ease(seconds, flight.lands + 24, flight.lands + 50),
      grow: rolledOut(9.6),
    },
  ];
}

/** @param near whether somebody may look at it from close by */
function standingShip(near: boolean): BufferGeometry[] {
  const nose = near
    ? [40.4, 42.4, 44.4, 46.4, 48.2, 49.7, 50.8, 51.6, HIGH]
    : [41.6, 45, 48.4, 50.8, HIGH];
  const rings = near ? 12 : 5;
  const barrel = Array.from({ length: rings + 1 }, (_, i) => (NOSE.from * i) / rings);
  return [
    hull(near ? 30 : 16, [...barrel, NOSE.tiles, ...nose]),
    ...flaps(),
    ...legs(near),
    ...(near ? engines(9) : []),
  ].map((geometry) => geometry.translate(LEGS.mars, 0, 0));
}

/** Methane with oxygen burns blue-violet, and in thin air the fire is wide and faint. */
const LANDS: Fire = {
  ...{ at: LEGS.mars + 0.8, width: 4.6, length: 62, color: [0.66, 0.5, 1], light: 1.5 },
  spread: 1.5,
};

export interface Flight {
  /** Where it stands, and which way its tiles look: degrees from north over east. */
  at: Spot;
  turned: number;
  /** It touches down at this time. */
  lands: number;
  /** And leaves again. */
  leaves?: number;
  near?: boolean;
}

/** A landing takes so long in the film that it can be followed: eight seconds of it, from 3 km above the ground. */
const LANDING = { for: 160, from: 3000 };
/** The start: the ship is out of sight after ten seconds of the film. */
const START = { for: 200, to: 4200 };

const headingOf = ({ turned }: Flight) => turned * DEG + Math.PI;

/** What is there while it stands on the ground. */
export const landedShip = (flight: Flight): Piece => ({
  parts: standingShip(flight.near ?? false),
  move: (place, seconds) => {
    const { at, lands, leaves = Infinity } = flight;
    if (seconds < lands || seconds >= leaves) return false;
    stand(place, siteToGround(at), headingOf(flight));
    return true;
  },
});

/** How high a ship is above its pad while it flies. Null when it does not. */
function heightOf({ lands, leaves = Infinity }: Flight, seconds: number): number | null {
  if (seconds >= lands - LANDING.for && seconds < lands) {
    // The engines slow it down all the way, and it touches the ground softly.
    return LANDING.from * ((lands - seconds) / LANDING.for) ** 2;
  }
  if (seconds >= leaves && seconds < leaves + START.for) {
    return START.to * ((seconds - leaves) / START.for) ** 2;
  }
  return null;
}

/** One ship with a fire, which flies all of these flights one after another. In between it cannot be seen. */
export function flying(flights: readonly Flight[]): LoosePart {
  const near = flights.some((flight) => flight.near);
  return {
    geometry: build(standingShip(near)).hull,
    casts: true,
    glow: LANDS,
    move: (mesh: Mesh, seconds) => {
      for (const flight of flights) {
        const high = heightOf(flight, seconds);
        if (high === null) continue;
        const [y, z] = siteToGround(flight.at);
        mesh.position.set(high, y, z);
        // From z towards y is backwards around x.
        mesh.rotation.set(-headingOf(flight), 0, 0);
        return true;
      }
      return false;
    },
  };
}

/** Which flights one model of a ship can show one after another, so that few models are enough. */
export function schedules(flights: readonly Flight[]): Flight[][] {
  const ships: { near: boolean; flights: Flight[]; free: number }[] = [];
  const parts = flights.flatMap((flight) => [
    {
      flight: { ...flight, leaves: undefined },
      begins: flight.lands - LANDING.for,
      ends: flight.lands,
    },
    ...(flight.leaves === undefined
      ? []
      : [
          {
            flight: { ...flight, lands: -Infinity },
            ...{ begins: flight.leaves, ends: flight.leaves + START.for },
          },
        ]),
  ]);
  for (const { flight, begins, ends } of parts.sort((a, b) => a.begins - b.begins)) {
    const near = flight.near ?? false;
    let ship = ships.find((one) => one.near === near && one.free <= begins);
    if (!ship) ships.push((ship = { near, flights: [], free: 0 }));
    ship.flights.push(flight);
    ship.free = ends;
  }
  return ships.map((ship) => ship.flights);
}
