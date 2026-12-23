import { type BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { LEGS, MARS_LANDING, STARSHIP } from '@/core/missions/starship.ts';
import type { LoosePart, MissionModel } from '@/scene/missionModels.ts';
import { beam, box, build, copyOf, lathe, type Triple } from '@/scene/parts/craft.ts';
import { bareShip, CARGO_DOOR, leaf, shipParts } from '@/scene/starshipBody.ts';
import { movingFlaps, steered } from '@/scene/starshipEntry.ts';
import { marsFires } from '@/scene/starshipFires.ts';
import { flap, type FlapName, type Side } from '@/scene/starshipFlaps.ts';
import { around, DEGREE, HULL, smooth } from '@/scene/starshipHull.ts';
import { dirt, wear } from '@/scene/starshipWear.ts';

/**
 * Starship lands on Mars, and stands there on its legs, m and s. What SpaceX says: it swings from its belly on to its
 * tail and lands on its engines, as on its flights since 2021, but on legs instead of in the arms of a tower. No picture
 * of them, or of how cargo gets down on Mars, was found. So the six legs that fold out of the skirt, the rails that come
 * out of the hold, and all times are made up.
 */

const GREY: Triple = [0.36, 0.36, 0.39];
const LIGHT: Triple = [0.55, 0.55, 0.58];
const YELLOW: Triple = [0.85, 0.6, 0.12];

/** The hinge of a leg inside of the skirt, how far it reaches out below it, and when it folds out. */
const LEG = { x: 0.2, away: 4.12, reach: 5.75, from: 24, takes: 4 };
/** Between the engines with the long bells. */
const LEG_AZIMUTHS = [30, 90, 150, 210, 270, 330];
/** From the hinge to the ankle, which is 0.3 m above the ground. */
const DOWN = LEGS.mars + LEG.x - 0.3;
const LONG = Math.hypot(DOWN, LEG.reach - LEG.away);
/** Its angle at the end, from straight up over the inside of the ship. */
const OPEN = 180 + Math.atan2(LEG.reach - LEG.away, DOWN) / DEGREE;

/** A leg that stands up along x from its hinge, with its outside towards +z. */
const legParts = (): BufferGeometry[] => {
  const pad = lathe(
    [
      [0.02, 0],
      [0.02, 0.72],
      [0.16, 0.74],
      [0.34, 0.24],
      [0.44, 0],
    ],
    GREY,
    12,
  );
  // The pad lies flat on the ground when the leg is out.
  pad.translate(-0.3, 0, 0).rotateY(OPEN * DEGREE);
  return [
    box([LONG, 0.62, 0.3], [LONG / 2, 0, 0], GREY),
    box([LONG * 0.8, 0.3, 0.2], [LONG * 0.45, 0, 0.2], LIGHT),
    box([0.4, 0.95, 0.42], [0, 0, 0], LIGHT),
    beam([0.05, -0.62, 0.1], [LONG * 0.82, -0.1, 0.05], 0.16, LIGHT),
    beam([0.05, 0.62, 0.1], [LONG * 0.82, 0.1, 0.05], 0.16, LIGHT),
    pad.translate(LONG, 0, 0),
  ];
};

const turn = new Matrix4();
/** Where a leg is at some angle: 0 folded up inside of the skirt. */
function legPlace(azimuth: number, angle: number): Matrix4 {
  const [x, y, z] = around(LEG.x, LEG.away, azimuth);
  return new Matrix4()
    .makeTranslation(x, y, z)
    .multiply(turn.makeRotationX((azimuth - 180) * DEGREE))
    .multiply(new Matrix4().makeRotationY(-angle * DEGREE));
}

const legs = (): BufferGeometry[] =>
  LEG_AZIMUTHS.map((azimuth) =>
    copyOf('leg for Mars', legParts).applyMatrix4(legPlace(azimuth, OPEN)),
  );

/** They fall out of the skirt over the inside, one shortly after the other, and swing a little before they lock. */
const unfoldingLegs = (): LoosePart[] =>
  LEG_AZIMUTHS.map((azimuth, k) => {
    const place = new Matrix4();
    return {
      geometry: copyOf('leg for Mars', legParts),
      move: (mesh, seconds) => {
        const since = seconds - LEG.from - 0.35 * ((k * 5) % 6);
        const share = smooth(0, LEG.takes, since);
        const swing =
          since > LEG.takes
            ? 3 * Math.exp(LEG.takes - since) * Math.sin(4 * (since - LEG.takes))
            : 0;
        place.copy(legPlace(azimuth, OPEN * share + swing));
        place.decompose(mesh.position, mesh.quaternion, mesh.scale);
        return true;
      },
    };
  });

/** The aft flaps fold and the forward ones spread to turn it upright. After that all four stand out to the sides. */
const LANDED_FLAPS = { forward: 24, aft: 18 };
function flipping(name: FlapName, side: Side, seconds: number): number {
  const upright = MARS_LANDING.upright;
  // The slow waves go on from the look before.
  const steer = steered(name, side, MARS_LANDING.fall + seconds) * (1 - smooth(0, 1.2, seconds));
  const flip = (name === 'aft' ? 78 : 4) * smooth(0, 1.2, seconds);
  const back = smooth(upright, upright + 6, seconds);
  return (steer + flip) * (1 - back) + LANDED_FLAPS[name] * back;
}

/** Dust and soot settle on it from the last seconds of the landing on. */
const DIRTY = { from: MARS_LANDING.touchdown - 7, half: 0.6, later: 24 };

export const landing = (): MissionModel => ({
  geometry: bareShip(),
  origin: STARSHIP.ship / 2,
  loose: [
    ...movingFlaps(flipping),
    ...unfoldingLegs(),
    wear(() => 1),
    dirt((seconds) => DIRTY.half * smooth(DIRTY.from, MARS_LANDING.touchdown + 1, seconds)),
  ],
  fires: marsFires([
    [0.9, 31],
    [0, MARS_LANDING.touchdown],
    [1.8, 20],
  ]),
});

/** When the door opens and the rails come out, in s of the story after the touchdown. */
const UNLOADING = { opens: 12, open: 34, rails: 36, out: 60 };
/** The rails end so far from the axis of the ship, m, and hang so high above its skirt. */
export const RAILS = { reach: 13.15, x: CARGO_DOOR.high - 0.5 };

const upright = new Vector3(1, 0, 0);
/** The two halves of the door swing out around their outer edges. */
const doorLeaves = (): LoosePart[] =>
  ([1, -1] as const).map((side) => {
    const [, y, z] = around(0, HULL + 0.06, 180 + side * 22);
    const swing = new Quaternion();
    return {
      geometry: build(leaf(side)).hull.translate(0, -y, -z),
      casts: true,
      move: (mesh, seconds) => {
        const share = smooth(UNLOADING.opens, UNLOADING.open, seconds + 2 * side);
        mesh.position.set(0, y, z);
        // The azimuth goes from the back towards -y, so this side opens the other way.
        mesh.quaternion.copy(swing.setFromAxisAngle(upright, side * 128 * DEGREE * share));
        return true;
      },
    };
  });

/** Two pairs of rails, one inside of the other, from which cargo goes down on cables. */
const rails = (): BufferGeometry[][] => {
  const long = 6.3;
  const pair = (wide: number, thick: number, color: Triple) => [
    ...[-1, 1].map((side) => box([thick, 0.22, long], [0, side * wide, long / 2], color)),
    ...[0.12, long / 2, long - 0.12].map((z) => box([0.14, 2 * wide, 0.16], [0.1, 0, z], GREY)),
  ];
  return [
    pair(1.05, 0.36, YELLOW),
    [
      ...pair(0.82, 0.28, LIGHT),
      // A lamp on both sides at the end, which shines on the place below.
      ...[-1, 1].map((side) =>
        box([0.16, 0.24, 0.2], [-0.2, side * 0.82, long - 0.2], [5, 4, 2.4]),
      ),
      box([0.4, 1.9, 0.3], [0, 0, long - 0.1], YELLOW),
    ],
  ];
};
const RETRACTED = [-2.15, -2.1];
const EXTENDED = [2, RAILS.reach - 6.3];
const railParts = (): LoosePart[] =>
  rails().map((parts, i) => ({
    geometry: build(parts).hull,
    casts: true,
    move: (mesh, seconds) => {
      const share = smooth(UNLOADING.rails, UNLOADING.out, seconds);
      mesh.position.set(RAILS.x, 0, RETRACTED[i] + (EXTENDED[i] - RETRACTED[i]) * share);
      return seconds > UNLOADING.opens;
    },
  }));

/** The ship as it stood right after the touchdown, whose door opens later. */
export const landed = (): MissionModel => ({
  geometry: build([
    ...shipParts({ forward: null, aft: null, door: 'behind' }),
    ...legs(),
    ...([1, -1] as const).flatMap((side) => [
      flap('forward', side, LANDED_FLAPS.forward),
      flap('aft', side, LANDED_FLAPS.aft),
    ]),
  ]),
  origin: STARSHIP.ship / 2,
  loose: [
    ...doorLeaves(),
    ...railParts(),
    wear(() => 1),
    dirt((seconds) => DIRTY.half + (1 - DIRTY.half) * smooth(-1, DIRTY.later, seconds)),
  ],
});
