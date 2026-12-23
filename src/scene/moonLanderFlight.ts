import type { BufferGeometry, Mesh } from 'three';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { FIRST_FILL, SECOND_FILL, STAGING } from '@/core/missions/starshipMoon.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { course, follow } from '@/scene/moonLanderCourse.ts';
import { arrayDoor, ARRAYS, LANDER, noseCover } from '@/scene/moonLanderHull.ts';
import { radiusAt } from '@/scene/moonLanderShell.ts';
import { beam, both, box, build, sheet, type Triple } from '@/scene/parts/craft.ts';
import { dockingPorts } from '@/scene/starshipBody.ts';

/**
 * What moves on the lunar Starship between the launch and the landing: its solar arrays, the ports for the depot, and
 * the cover over the port for Orion.
 *
 * Five large arrays: AmericaSpace, "SpaceX's New Design for Lunar Starship Unveiled", 1 December 2023. The same article
 * has a round cover over the nose. Orion docks at the nose: NASA, "NASA, SpaceX Illustrate Key Moments of Artemis Lunar
 * Lander Mission", November 2024.
 *
 * Made up: how the arrays roll out and how long they are, that they roll in again before the engines burn, how the
 * cover opens, that the ports come out of the hull, and all times.
 */

/** Seconds of this look, which begins when the ship leaves its booster. */
const since = (tdb: number): number => (tdb - STAGING) * SECONDS_PER_DAY;
/** The same for the UTC of a day in September 2028, in the example of `core/missions/starshipMoon.ts`. */
const at = (day: number, hour: number, minute: number): number =>
  since(utcMsToTdb(Date.UTC(2028, 8, day, hour, minute)));

/**
 * They are rolled in while the big engines burn: on the 4th at 21:05, the 5th at 7:13, the 6th at 6:06, the 10th at 21:12
 * and the 11th at 4:53. Each way takes one to three seconds of the film, in which hours go by in a second.
 */
const ARRAYS_OUT = course(
  [at(4, 15, 40), 0],
  [at(4, 16, 0), 1],
  [at(4, 20, 0), 1],
  [at(4, 20, 50), 0],
  [at(4, 21, 50), 0],
  [at(5, 0, 10), 1],
  [at(5, 4, 30), 1],
  [at(5, 6, 55), 0],
  [at(5, 7, 15), 0],
  [at(5, 10, 0), 1],
  [at(6, 3, 0), 1],
  [at(6, 5, 45), 0],
  [at(6, 6, 15), 0],
  [at(6, 7, 10), 1],
  [at(10, 9, 0), 1],
  [at(10, 20, 0), 0],
  [at(10, 21, 45), 0],
  [at(11, 0, 15), 1],
  [at(11, 3, 45), 1],
  [at(11, 4, 40), 0],
);
/** For the first and the second filling. */
const PORTS_OUT = course(
  [since(FIRST_FILL.from) - 420, 0],
  [since(FIRST_FILL.from) - 180, 1],
  [since(SECOND_FILL.off) + 240, 1],
  [since(SECOND_FILL.off) + 2700, 0],
);
/** How far the ports for the depot are out, 0 to 1. */
export const portsOut = (seconds: number): number => follow(PORTS_OUT, seconds);
/** Before Orion comes, and after it has left. */
const NOSE_OPEN = course(
  [at(5, 17, 34), 0],
  [at(5, 17, 52), 1],
  [at(11, 3, 0), 1],
  [at(11, 3, 35), 0],
);

/** From the axis of the ship: where an array begins, where its cells begin, and its end when it is rolled out, m. */
const ARRAY = { from: 4.1, cells: 1.7, long: 13, wide: 2.95 };
/** They turn around their own axes towards the Sun once they are out, degrees. */
const TURNED = 38;

/** One array along +z, with x across it. Its front looks ahead. */
function blanket(): BufferGeometry[] {
  const { cells, long, wide } = ARRAY;
  const rows = 12;
  const row = (long - cells - 0.15) / rows;
  const metal: Triple = [0.78, 0.79, 0.83];
  const face = (y: readonly [number, number], z: readonly [number, number], x: number, c: Triple) =>
    sheet(
      [
        [x, y[0], z[0]],
        [x, y[1], z[0]],
        [x, y[1], z[1]],
        [x, y[0], z[1]],
      ],
      c,
    );
  return [
    ...Array.from({ length: rows }, (_, k) => {
      const z = cells + k * row;
      const tone: Triple = k % 2 ? [0.13, 0.2, 0.6] : [0.1, 0.155, 0.5];
      return both((side) => [
        face([side * 0.07, side * (wide / 2 - 0.12)], [z + 0.04, z + row - 0.04], 0.02, tone),
      ]);
    }).flat(),
    // Its back is a golden foil, which also shows between the cells.
    face([-wide / 2, wide / 2], [cells, long - 0.1], 0, [0.72, 0.5, 0.24]),
    ...both((side) => [
      beam([-0.03, side * (wide / 2), cells], [-0.03, side * (wide / 2), long], 0.1, metal),
      beam([-0.03, 0, 0], [-0.03, side * (wide / 2), cells], 0.09, metal),
    ]),
    beam([-0.03, 0, 0], [-0.03, 0, long], 0.12, metal),
    beam([-0.03, -wide / 2, cells], [-0.03, wide / 2, cells], 0.14, metal),
  ];
}

const loose = (
  pieces: BufferGeometry[],
  place: (mesh: Mesh, seconds: number) => boolean,
): LoosePart => ({ geometry: build(pieces).hull, move: place });

/** Moves something that was made at the lift to an angle around the ship, and away from its axis. */
function around(mesh: Mesh, angle: number, x: number, away: number): void {
  mesh.rotation.set(angle, 0, 0);
  mesh.position.set(x, -away * Math.sin(angle), away * Math.cos(angle));
}

/** The array rolls out behind the door of its compartment, which it carries at its end. */
const solarArrays = (): LoosePart[] =>
  ARRAYS.at.flatMap((degrees) => {
    const angle = degrees * DEG;
    const state = (seconds: number) => {
      const out = follow(ARRAYS_OUT, seconds);
      return { long: Math.min(1, out / 0.75), turn: Math.max(0, (out - 0.75) / 0.25) };
    };
    return [
      loose(blanket(), (mesh, seconds) => {
        const { long, turn } = state(seconds);
        around(mesh, angle, ARRAYS.x, ARRAY.from);
        mesh.rotation.z = TURNED * turn * DEG;
        mesh.scale.z = Math.max(0.001, long);
        return long > 0;
      }),
      loose([arrayDoor().translate(-ARRAYS.x, 0, 0)], (mesh, seconds) => {
        const { long, turn } = state(seconds);
        around(mesh, angle, ARRAYS.x, long * (ARRAY.from + ARRAY.long - 4.45));
        mesh.rotation.z = TURNED * turn * DEG;
        return true;
      }),
    ];
  });

/** How far the ports go back into the hull, so that nothing of them is left outside, m. */
const HIDDEN = 2.7;

/** The cover over the docking port turns away from the side with the lift. */
const NOSE_ANGLE = 125 * DEG;

export const flightParts = (): LoosePart[] => [
  ...solarArrays(),
  // Of the kind that goes into those of the depot.
  loose(dockingPorts('probes'), (mesh, seconds) => {
    const out = portsOut(seconds);
    mesh.position.z = -HIDDEN * (1 - out);
    return out > 0;
  }),
  loose(
    [
      ...noseCover().map((part) => part.translate(0, 0, radiusAt(LANDER.cover))),
      box([0.16, 0.5, 0.2], [0, 0, 0], [0.5, 0.51, 0.55]),
    ],
    (mesh, seconds) => {
      mesh.position.set(LANDER.cover, 0, -radiusAt(LANDER.cover));
      mesh.rotation.y = NOSE_ANGLE * follow(NOSE_OPEN, seconds);
      return true;
    },
  ),
];
