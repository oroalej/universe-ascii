import {
  type BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  type Mesh,
  SphereGeometry,
} from 'three';
import type { CraftLook, Mission } from '@/core/missions/index.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { lutetia, steins } from '@/core/missions/asteroids.ts';
import { abydos, abydosRocks, sais, saisRocks } from '@/core/missions/cometSites.ts';
import { COUNTDOWN_SECONDS } from '@/core/missions/launchPad.ts';
import { walkers } from '@/core/missions/moonwalk.ts';
import { astronaut } from '@/scene/astronautModel.ts';
import {
  cassiniBody,
  huygensBody,
  huygensInside,
  huygensLanded,
  huygensParachute,
  philaeBody,
  rosettaBody,
  rosettaWings,
} from '@/scene/probeModels.ts';
import { recovery } from '@/scene/recoveryModel.ts';
import { swaying } from '@/scene/parts/parachute.ts';
import { CABIN, landerBase, landerCabin } from '@/scene/eagleModel.ts';
import { launcherArms, launchPadB } from '@/scene/mobileLauncherModel.ts';
import {
  crewModule,
  drogues,
  mainParachutes,
  openWings,
  serviceModule,
  unfoldingWings,
} from '@/scene/orionModel.ts';
import { pickedUp } from '@/scene/pickedUpModel.ts';
import {
  BESIDE,
  booster,
  boosters,
  coreStage,
  cover,
  escapeSystem,
  holder,
  SLS,
  stageAdapter,
  upperStage,
} from '@/scene/slsModel.ts';
import { launchPad, towerArms } from '@/scene/launchPadModel.ts';
import { asteroidGeometry } from '@/scene/asteroidModel.ts';
import { breakingUp } from '@/scene/breakUpModel.ts';
import { cometRocks, moonRocks } from '@/scene/rockModels.ts';
import { moonwalk } from '@/scene/moonwalkModels.ts';
import {
  antenna,
  aroundHull,
  beam,
  bell,
  both,
  box,
  build,
  crumpled,
  lathe,
  paint,
  SILVER,
  type SpacecraftGeometry,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/**
 * The craft of the missions, in metres. x is the way ahead: the nose, the antenna, or the side that the engine pushes
 * to. Sizes: Wikipedia, "Saturn V", "Apollo command and service module" and "Apollo Lunar Module"; NASA, "Cassini
 * quick facts"; ESA, "Cassini spacecraft" and "Rosetta factsheet".
 */

const BLACK: Triple = [0.07, 0.07, 0.08];
const DARK: Triple = [0.2, 0.2, 0.23];
const SHADE: Triple = [0.5, 0.52, 0.56];
/** Columbia after its way through the air. */
const BURNT: Triple = [0.6, 0.5, 0.42];
const ORANGE: Triple = [1, 0.36, 0.1];

const SIDES = 24;

/** Part of a rocket: a tube or a cone along x, with a colour for each of its sides. */
function stage(
  [from, to]: readonly [number, number],
  [wide, narrow]: readonly [number, number],
  color: Triple | ((side: number) => Triple),
): BufferGeometry {
  const geometry = new CylinderGeometry(narrow / 2, wide / 2, to - from, SIDES, 1, true)
    .toNonIndexed()
    .rotateZ(-Math.PI / 2)
    .translate((from + to) / 2, 0, 0);
  const at = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    // By the middle of the triangle.
    const [y, z] = [0, 1, 2].reduce(
      ([a, b], k) => [a + at.getY(i + k), b + at.getZ(i + k)],
      [0, 0],
    );
    const side = Math.floor(((Math.atan2(z, y) / (2 * Math.PI) + 1) % 1) * SIDES);
    const paintOf = typeof color === 'function' ? color(side) : color;
    colors.push(...paintOf, ...paintOf, ...paintOf);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

/** The roll pattern: black and white fields by which cameras could see how the rocket turns. */
const checks =
  (fields: number, first = 0) =>
  (side: number): Triple =>
    Math.floor((side * fields) / SIDES + first) % 2 === 0 ? BLACK : WHITE;

/** An engine, which opens towards -x. */
const nozzle = (from: number, to: number, width: number, y = 0, z = 0, color: Triple = DARK) =>
  bell(from, to, width, color).translate(0, y, z);
const lid = (x: number, width: number, color: Triple) =>
  paint(new CylinderGeometry(width / 2, width / 2, 0.05, SIDES).rotateZ(Math.PI / 2), color, [
    x,
    0,
    0,
  ]);

// The Saturn V by height above its lower end, m.
const HEIGHTS = {
  first: 0,
  second: 42.1,
  taper: 64,
  third: 70.5,
  unit: 84.9,
  adapter: 85.8,
  service: 94.3,
  capsule: 98.8,
  tower: 102.3,
  top: 110.6,
};
const WIDE = 10.06;
const THIRD = 6.6;
const APOLLO = 3.91;

/** Folds along the hull, which show as thin lines. */
const ribs = ([from, to]: readonly [number, number], wide: number, count: number) =>
  Array.from({ length: count }, (_, k) =>
    aroundHull(
      box([to - from, 0.12, 0.14], [(from + to) / 2, 0, 0], [0.55, 0.56, 0.6]),
      wide / 2,
      ((k + 0.5) * 2 * Math.PI) / count,
    ),
  );

/** Covers over cables and pipes that run along the outside. */
const tunnels = ([from, to]: readonly [number, number], wide: number) =>
  [0.35, 2.9].map((angle) =>
    aroundHull(
      box([to - from, 0.55, 0.3], [(from + to) / 2, 0, 0], [0.74, 0.75, 0.8]),
      wide / 2,
      angle,
    ),
  );

function firstStage(): BufferGeometry[] {
  return [
    stage([2.5, 13], [WIDE, WIDE], checks(8)),
    stage([13, 25], [WIDE, WIDE], WHITE),
    stage([25, 28.5], [WIDE, WIDE], checks(4)),
    stage([28.5, 38], [WIDE, WIDE], WHITE),
    stage([38, HEIGHTS.second], [WIDE, WIDE], checks(4, 1)),
    // The part between its two tanks is folded like corrugated iron.
    ...ribs([25.2, 28.3], WIDE, 48),
    ...ribs([38.4, 41.9], WIDE, 48),
    ...tunnels([13, 38], WIDE),
    lid(2.5, WIDE, DARK),
    lid(41.6, WIDE, SHADE),
    nozzle(3, -1.5, 3.7),
    ...[0, 1, 2, 3].flatMap((i) => {
      const [y, z] = [Math.cos((i + 0.5) * (Math.PI / 2)), Math.sin((i + 0.5) * (Math.PI / 2))];
      const fin = paint(
        new CylinderGeometry(0.2, 3.2, 6, 3, 1).scale(1, 1, 0.12),
        WHITE,
        [0, 0, 0],
      );
      fin
        .rotateZ(-Math.PI / 2)
        .translate(4, 0, 5.8)
        .rotateX(-Math.atan2(y, z));
      const cover = paint(new CylinderGeometry(0.6, 2.1, 7, 12), WHITE, [0, 0, 0]);
      cover.rotateZ(-Math.PI / 2).translate(4.2, y * 4.6, z * 4.6);
      return [nozzle(3, -1.5, 3.7, y * 4.4, z * 4.4), fin, cover];
    }),
  ];
}

/** The ring between the first two stages, which fell off by itself. */
const skirt = () => [stage([HEIGHTS.second, 47.6], [WIDE, WIDE], checks(4, 1))];

function secondStage(): BufferGeometry[] {
  return [
    stage([47.6, HEIGHTS.taper], [WIDE, WIDE], WHITE),
    ...ribs([47.8, 50.5], WIDE, 48),
    ...tunnels([50.5, HEIGHTS.taper], WIDE),
    lid(47.8, WIDE, SHADE),
    nozzle(47.8, 44.4, 2),
    ...[0, 1, 2, 3].map((i) =>
      nozzle(47.8, 44.4, 2, 2.6 * Math.cos((i * Math.PI) / 2), 2.6 * Math.sin((i * Math.PI) / 2)),
    ),
    stage([HEIGHTS.taper, HEIGHTS.third], [WIDE, THIRD], checks(4)),
  ];
}

function thirdStage(): BufferGeometry[] {
  return [
    stage([HEIGHTS.third, 74], [THIRD, THIRD], checks(4)),
    stage([74, HEIGHTS.unit - 1], [THIRD, THIRD], WHITE),
    stage([HEIGHTS.unit - 1, HEIGHTS.adapter], [THIRD, THIRD], checks(4, 1)),
    ...ribs([HEIGHTS.third + 0.2, 73.8], THIRD, 36),
    ...tunnels([74, HEIGHTS.unit - 1], THIRD),
    lid(HEIGHTS.third + 0.1, THIRD, SHADE),
    lid(HEIGHTS.adapter, THIRD, DARK),
    nozzle(HEIGHTS.third, HEIGHTS.third - 3.3, 2),
  ];
}

const adapter = () => [stage([HEIGHTS.adapter, HEIGHTS.service], [THIRD, APOLLO], WHITE)];

/** Four small thrusters on a plate: two along the hull, and two that make it roll. */
function thrusterSet(x: number, angle: number): BufferGeometry[] {
  const small = () => bell(0.1, 0.42, 0.28, [0.5, 0.46, 0.44], 12);
  return [
    box([1.2, 0.8, 0.06], [x, 0, 0], [0.72, 0.74, 0.8]),
    box([0.34, 0.34, 0.16], [x, 0, 0.1], DARK),
    small().translate(x + 0.08, 0, 0.16),
    small()
      .rotateZ(Math.PI)
      .translate(x - 0.08, 0, 0.16),
    small()
      .rotateZ(Math.PI / 2)
      .translate(x, 0.08, 0.16),
    small()
      .rotateZ(-Math.PI / 2)
      .translate(x, -0.08, 0.16),
  ].map((part) => aroundHull(part, APOLLO / 2 + 0.02, angle));
}

/** Command and service module, along x with the nose ahead. `at` is the end of the engine room. */
function commandShip(at: number, capsule = true): BufferGeometry[] {
  const [bottom, top] = [at, at + 4.5];
  const hull = APOLLO / 2;
  // Six sectors around the tanks, with seams between them.
  const seam = (k: number) =>
    aroundHull(box([4.4, 0.05, 0.03], [bottom + 2.25, 0, 0], DARK), hull, (k * Math.PI) / 3);
  const radiator = (x: number, long: number, wide: number, angle: number) =>
    crumpled(
      aroundHull(box([long, wide, 0.03], [x, 0, 0], WHITE), hull * Math.cos(wide / 4.4), angle),
      0.5,
      0.04,
      0.05,
    );
  return [
    crumpled(stage([bottom, top], [APOLLO, APOLLO], [0.7, 0.72, 0.77]), 0.7, 0.05, 0.08),
    ...[0, 1, 2, 3, 4, 5].map(seam),
    ...[0.5, 3.6].map((x) => stage([bottom + x, bottom + x + 0.05], [3.95, 3.95], SHADE)),
    // Radiators of the fuel cells around the front end, and two larger ones that cool the cabin.
    ...Array.from({ length: 8 }, (_, k) =>
      radiator(top - 0.45, 0.7, 1.1, ((k + 0.5) * Math.PI) / 4),
    ),
    radiator(bottom + 1.5, 2.1, 1.6, Math.PI / 2),
    radiator(bottom + 1.5, 2.1, 1.6, -Math.PI / 2),
    lid(bottom, APOLLO, SHADE),
    // The engine that brings them home, behind a shield against its heat.
    crumpled(
      lathe(
        [
          [bottom - 0.32, 0.55],
          [bottom - 0.02, 1.5],
        ],
        [0.76, 0.76, 0.8],
      ),
      0.3,
    ),
    nozzle(bottom, bottom - 2.9, 2.5, 0, 0, [0.44, 0.4, 0.38]),
    stage([bottom - 1.25, bottom - 1.15], [1.95, 1.93], SHADE),
    ...[0, 1, 2, 3].flatMap((i) => thrusterSet(top - 1.55, (i * Math.PI) / 2 + 0.4)),
    // Four dishes on an arm, for the way to the Moon.
    beam([bottom + 0.35, 0, -hull], [bottom + 0.45, 0, -3], 0.12, SILVER),
    box([0.14, 0.9, 0.14], [bottom + 0.45, 0, -3], SILVER),
    box([0.3, 0.3, 0.2], [bottom + 0.45, 0, -3.05], WHITE),
    ...both((side) =>
      [-0.42, 0.42].map((x) =>
        antenna(0.79, [bottom + 0.45 + x, side * 0.42, -3.1], [0.95, 0.95, 0.98]),
      ),
    ),
    // The cover over the pipes between the two parts.
    box([0.9, 0.5, 0.22], [top + 0.05, 0, hull + 0.02], WHITE),
    ...(capsule ? commandModule(top) : []),
  ];
}

/** @param color of its skin: silver foil in space, and burnt after its way through the air */
function commandModule(at: number, color?: Triple): BufferGeometry[] {
  const skin = color ?? [0.82, 0.84, 0.9];
  // Half its width at a height above the heat shield.
  const wide = (x: number) => 1.95 - ((x - 0.4) / 2.6) * 1.4;
  const slope = Math.atan(1.4 / 2.6);
  /** A flat piece on the slanted side, at an angle around the axis. */
  const onSide = (x: number, angle: number, [long, across]: readonly [number, number], c: Triple) =>
    aroundHull(
      box([long, across, 0.03], [0, 0, 0], c)
        .rotateY(slope)
        .translate(at + x, 0, 0),
      wide(x) + 0.012,
      angle,
    );
  return [
    // The heat shield bulges, and its edge is round.
    lathe(
      [
        [at - 0.28, 0],
        [at - 0.24, 0.7],
        [at - 0.1, 1.4],
        [at + 0.08, 1.84],
        [at + 0.22, 1.95],
        [at + 0.4, 1.94],
      ],
      color ? [0.2, 0.15, 0.13] : [0.46, 0.47, 0.51],
      32,
    ),
    crumpled(
      lathe(
        [
          [at + 0.4, 1.95],
          [at + 3, 0.55],
        ],
        skin,
        32,
      ),
      0.35,
      color ? 0.12 : 0.22,
      color ? 0.3 : 0.12,
    ),
    // Strips along the side, where the sheets of foil meet.
    ...Array.from({ length: 8 }, (_, k) =>
      onSide(1.7, ((k + 0.5) * Math.PI) / 4, [2.7, 0.05], color ? [0.3, 0.22, 0.18] : SHADE),
    ),
    // The hatch with its window, a window on both sides, and two in front that look ahead for docking.
    onSide(1.15, 0, [0.95, 0.95], color ? [0.46, 0.37, 0.31] : [0.7, 0.72, 0.78]),
    onSide(1.2, 0, [0.26, 0.26], BLACK),
    ...both((side) => [
      onSide(1.2, side * 0.85, [0.4, 0.42], SHADE),
      onSide(1.2, side * 0.85, [0.3, 0.32], BLACK),
      onSide(1.95, side * 0.42, [0.5, 0.3], SHADE),
      onSide(1.95, side * 0.42, [0.4, 0.2], BLACK),
      // Small thrusters that turn it.
      onSide(2.45, side * 1.6, [0.24, 0.3], DARK),
      onSide(0.6, side * 2.3, [0.16, 0.36], DARK),
    ]),
    stage([at + 3, at + 3.48], [1.1, 0.7], SILVER),
    lathe(
      [
        [at + 3.38, 0.36],
        [at + 3.43, 0.43],
        [at + 3.48, 0.4],
      ],
      WHITE,
    ),
    lid(at + 3.46, 0.7, DARK),
  ];
}

const escapeTower = (): BufferGeometry[] => {
  const { tower, top } = HEIGHTS;
  return [
    // It also covers the capsule.
    stage([98.8, tower], [APOLLO + 0.15, 0.9], WHITE),
    ...[0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2;
      return box([3.2, 0.14, 0.14], [tower + 1.4, 0.45 * Math.cos(a), 0.45 * Math.sin(a)], DARK);
    }),
    tube('x', top - tower - 3, 0.66, [(top + tower + 3) / 2, 0, 0], WHITE),
    stage([top - 0.1, top + 0.6], [0.66, 0.1], WHITE),
  ];
};

/** Three parachutes of 25 m over the capsule, which sway and breathe on lines of their own. */
const parachutes = (): LoosePart[] =>
  [0, 1, 2].map((i) => {
    const a = (i * 2 * Math.PI) / 3;
    const [y, z] = [15 * Math.cos(a), 15 * Math.sin(a)];
    const gores = 48;
    const dome = new SphereGeometry(12.7, gores, 10, 0, Math.PI * 2, 0.07, Math.PI * 0.42)
      .toNonIndexed()
      .rotateZ(-Math.PI / 2)
      .scale(0.8, 1, 1);
    const at = dome.getAttribute('position');
    const colors: number[] = [];
    for (let k = 0; k < at.count; k += 3) {
      const [cx, cy, cz] = [0, 1, 2].reduce(
        ([o, p, q], n) => [o + at.getX(k + n) / 3, p + at.getY(k + n) / 3, q + at.getZ(k + n) / 3],
        [0, 0, 0],
      );
      const around = ((Math.atan2(cz, cy) / (2 * Math.PI) + 1) % 1) * gores;
      const stripe = Math.floor(around) % 8 < 4;
      // Rings of cloth with gaps between them, and seams.
      const ring = Math.floor(cx * 1.4) % 2 ? 1 : 0.84;
      const color = (stripe ? ORANGE : WHITE).map((value) => value * ring);
      for (let n = 0; n < 3; n++) colors.push(...color);
    }
    // The cloth bulges between the lines, and its rim hangs in scallops.
    for (let k = 0; k < at.count; k++) {
      const [x, u, v] = [at.getX(k), at.getY(k), at.getZ(k)];
      const bulge = Math.abs(Math.sin((Math.atan2(v, u) * gores) / 8));
      const out = 1 + 0.05 * bulge * (1 - x / 10.2);
      at.setXYZ(k, x - 0.35 * (1 - bulge) * (1 - x / 10.2), u * out, v * out);
    }
    dome.computeVertexNormals();
    dome.setAttribute('color', new Float32BufferAttribute(colors, 3));
    dome.deleteAttribute('uv');
    // Leaning outwards, each on its own lines.
    dome
      .rotateZ(Math.cos(a) * 0.28)
      .rotateY(-Math.sin(a) * 0.28)
      .translate(38, y, z);
    const lines = Array.from({ length: 12 }, (_, k) => {
      const b = (k * Math.PI) / 6;
      return beam([3.4, 0, 0], [40, y + 12 * Math.cos(b), z + 12 * Math.sin(b)], 0.09, SHADE);
    });
    return {
      geometry: build([dome, ...lines]).hull,
      move: swaying(i, 8),
    } satisfies LoosePart;
  });

/** The fire of an engine, m: where it starts on x, how wide it is, how far it goes towards -x, and its colour. */
export interface Fire {
  at: number;
  width: number;
  length: number;
  color: Triple;
  /** How much wider it gets, which is more in empty space. */
  spread: number;
  /** How much wider still where there is no air around it. */
  unbound?: number;
  /** How much its glowing soot hides what is behind it, 0 to 1. */
  soot?: number;
  /** Some fuels burn with hardly any light. */
  light: number;
  /** For the air in front of a heat shield: the share of the length in which it is round. */
  nose?: number;
  /** How much it is torn instead of smooth, 0 to 1. */
  ragged?: number;
  /** For one that does not go along the axis of the craft: where it starts, and the way it goes, on y and z. */
  aside?: { from: Triple; way: number };
  /** Seconds after the look began at which it starts, and how long it takes to full power. */
  from?: number;
  grows?: number;
}

/** Something that came off a craft, and moves away from it by itself. */
export interface LoosePart {
  geometry: BufferGeometry;
  /**
   * Moves the mesh to where it is so many seconds after the look began. False hides it. `clock` runs with the screen, for
   * what sways or flutters, however fast the story goes.
   */
  move: (mesh: Mesh, seconds: number, clock: number) => boolean;
  /** The glow of a part that burns up in the air, which streams away from it along x. */
  glow?: Fire;
  /** Whether it throws a shadow on the ground, or lies flat on it. */
  casts?: boolean;
  flat?: boolean;
  /** Whether it has left the craft for good. It then goes its own way, and does not turn with the craft. */
  gone?: boolean;
}

export interface MissionModel {
  geometry: SpacecraftGeometry;
  /** Where the place of the craft is in the model, m along x. Looks of the same family measure x from the same end. */
  origin: number;
  /** Level ground below it that shadows fall on, if that is not at right angles to the way up: m, on its own axes. */
  ground?: { normal: Readonly<Vec3>; below: number };
  /** Not a craft at all, but a rock in space, which nothing but the Sun lights up. */
  dusty?: boolean;
  fires?: Fire[];
  loose?: LoosePart[];
}

/** Falls behind a rocket that still pushes, and tumbles slowly. */
const dropped =
  (acceleration: number, spin: number, away = 0) =>
  (mesh: Mesh, seconds: number): boolean => {
    mesh.position.set(
      -0.5 * acceleration * seconds ** 2 - 2 * seconds,
      away * seconds,
      away * seconds,
    );
    mesh.rotation.set(0, spin * seconds, spin * 0.6 * seconds);
    return seconds < 60;
  };

const ease = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

const RP1: Triple = [1, 0.5, 0.13];
const HYDROGEN: Triple = [0.45, 0.62, 1];
const STORABLE: Triple = [0.75, 0.7, 0.72];

const { service, third } = HEIGHTS;
/** Where the lander stands on the third stage, and how high it is, m. */
const LANDER = { at: HEIGHTS.adapter - 0.6, height: CABIN + 2.86 };
/** From the engine room of Columbia to its nose, and to the feet of the lander docked to that. */
const NOSE = 8;
const DOCKED = NOSE + LANDER.height;
const adapterPanels = (): LoosePart[] =>
  [0, 1, 2, 3].map((i) => {
    const a = (i + 0.5) * (Math.PI / 2);
    const panel = new CylinderGeometry(
      APOLLO / 2,
      THIRD / 2,
      8.5,
      6,
      1,
      true,
      i * (Math.PI / 2),
      Math.PI / 2,
    );
    const geometry = paint(panel.rotateZ(-Math.PI / 2), WHITE, [HEIGHTS.adapter + 4.25, 0, 0]);
    return {
      geometry,
      move: (mesh, seconds) => {
        // The turn has made the angle count from z towards -y.
        mesh.position.set(0.5 * seconds, -Math.sin(a) * 1.4 * seconds, Math.cos(a) * 1.4 * seconds);
        return seconds < 200;
      },
    };
  });

/** Columbia pulls away, turns around and comes back to dock with the lander: 520 seconds in all. */
const TURNAROUND = 520;
const turnaround = (mesh: Mesh, seconds: number): boolean => {
  const share = seconds / TURNAROUND;
  const away = 15 * (ease(share / 0.3) - ease((share - 0.6) / 0.4));
  const turn = Math.PI * ease((share - 0.25) / 0.35);
  // It turns around its middle, and ends nose to nose with the lander.
  const middle = 3.5;
  const docked = LANDER.at + LANDER.height + NOSE - middle;
  mesh.position.set(service + middle + (docked - service - middle) * share + away, 0, 0);
  mesh.rotation.set(0, 0, turn);
  return share <= 1;
};

const lander = (at: number): BufferGeometry[] =>
  [...landerBase('folded'), ...landerCabin(CABIN)].map((part) => part.translate(at, 0, 0));

/** The replay of Artemis II begins 60 seconds before the lift-off, and its boosters light at that moment. */
const LIGHTS = 60;
/** What is left of the rocket stays where it is on the axis when something falls off. */
const [FULL, LEFT] = [49.4, 83.2];
/** Hydrogen in the four engines of the core stage burns with little light. */
const CORE_FIRE: Fire = {
  ...{ at: 0.4, width: 6.6, length: 62, color: HYDROGEN, spread: 0.5, unbound: 5, light: 0.75 },
};
const boosterFires = (): Fire[] =>
  [-1, 1].map((side) => ({
    ...{ at: -0.8, width: 4.4, length: 165, color: RP1, spread: 2.5, unbound: 3, light: 1.25 },
    ...{ soot: 0.97, ragged: 0.35, from: LIGHTS },
    aside: { from: [0, side * BESIDE, 0] as const, way: 0 },
  }));
/** All of the rocket above its core stage. */
const orionOnTop = (): BufferGeometry[] => [...upperStage(), ...holder()];
const orion = (state: 'folded' | 'open'): BufferGeometry[] => [
  ...crewModule(SLS.capsule),
  ...serviceModule(SLS.capsule),
  ...(state === 'open' ? openWings(SLS.capsule) : []),
];
/** The air glows in front of its heat shield, and streams past it. */
const ORION_GLOW: Fire = {
  ...{ at: -0.55, width: 6.2, length: -38, color: RP1, spread: 0.55, light: 0.6, nose: 0.07 },
};
/** An empty booster is pushed to the side by small engines, and falls back. */
const fallingBooster = (side: number): LoosePart => ({
  gone: true,
  geometry: build(booster()).hull,
  move: (mesh, seconds) => {
    const out = 7 * ease(seconds / 1.2) * Math.max(0.4, seconds) + 0.4 * seconds;
    mesh.position.set(-4 * seconds - 6 * seconds ** 2, side * (BESIDE + out), 0.6 * seconds);
    mesh.rotation.set(0.05 * seconds, 0, side * -0.045 * seconds);
    return seconds < 60;
  },
});
/** The covers around the service module fall to three sides. */
const fallingCover = (which: 0 | 1 | 2): LoosePart => ({
  gone: true,
  geometry: build(cover(which)).hull,
  move: (mesh, seconds) => {
    const angle = ((which + 0.5) * 2 * Math.PI) / 3;
    const out = 3.2 * seconds;
    const back = -0.8 * seconds - 3.2 * seconds ** 2;
    mesh.position.set(back, out * Math.cos(angle), out * Math.sin(angle));
    mesh.rotation.set(0, 0.03 * seconds * Math.sin(angle), -0.03 * seconds * Math.cos(angle));
    return seconds < 40;
  },
});

const LOOKS: Readonly<Record<CraftLook, () => MissionModel>> = {
  'mobile-launcher': () => ({
    geometry: build(launchPadB()),
    origin: 0,
    loose: launcherArms(LIGHTS),
    // Its trench leads all of the fire to the north.
    fires: [
      {
        ...{ at: 0, width: 12, length: 80, color: [1, 0.72, 0.45], spread: 0.9, light: 0.9 },
        ...{ soot: 0.6, ragged: 0.5, from: LIGHTS, aside: { from: [-4, 0, 4], way: Math.PI / 2 } },
      },
    ],
  }),
  // x counts from the foot of the boosters, and stays so for all that comes later.
  sls: () => ({
    geometry: build(
      [coreStage(), stageAdapter(), orionOnTop(), orion('folded'), boosters()]
        .concat([escapeSystem()], ([0, 1, 2] as const).map(cover))
        .flat(),
    ),
    origin: FULL,
    fires: [CORE_FIRE, ...boosterFires()],
  }),
  'sls-core': () => ({
    geometry: build(
      [coreStage(), stageAdapter(), orionOnTop(), orion('folded')]
        .concat([escapeSystem()], ([0, 1, 2] as const).map(cover))
        .flat(),
    ),
    origin: FULL,
    fires: [CORE_FIRE],
    loose: [-1, 1].map(fallingBooster),
  }),
  'sls-bare': () => ({
    geometry: build([coreStage(), stageAdapter(), orionOnTop(), orion('folded')].flat()),
    origin: FULL,
    fires: [CORE_FIRE],
    loose: [
      ...([0, 1, 2] as const).map(fallingCover),
      {
        // Its engine pulls the tower and the cover of the capsule away.
        geometry: build(escapeSystem()).hull,
        gone: true,
        move: (mesh, seconds) => {
          const s = Math.max(0, seconds - 5);
          mesh.position.set(16 * s + 9 * s ** 2, 0, 3 * s + 2.4 * s ** 2);
          return seconds < 30;
        },
      },
    ],
  }),
  'icps-orion': () => ({
    geometry: build([...orionOnTop(), ...orion('folded')]),
    origin: LEFT - 3,
    fires: [{ at: SLS.bell, width: 2.1, length: 34, color: HYDROGEN, spread: 5, light: 0.8 }],
    loose: [
      {
        geometry: build([...coreStage(), ...stageAdapter()]).hull,
        ...{ move: dropped(0.02, 0.0015), gone: true },
      },
      // They unfold after 20 minutes, and this look begins at 8 minutes 13 seconds.
      ...unfoldingWings(SLS.capsule, 707, 720),
    ],
  }),
  icps: () => ({ geometry: build(orionOnTop()), origin: 70.4 }),
  orion: () => ({
    geometry: build(orion('open')),
    origin: LEFT,
    fires: [
      {
        ...{ at: SLS.capsule - 4.6, width: 1.1, length: 13, color: STORABLE, spread: 2.4 },
        light: 0.5,
      },
    ],
  }),
  'orion-burnt': () => ({
    geometry: build(crewModule(0, true)),
    ...{ origin: 1.2, fires: [ORION_GLOW] },
  }),
  'orion-capsule': () => ({
    geometry: build(crewModule(0)),
    ...{ origin: 1.2, fires: [ORION_GLOW] },
    loose: [
      {
        geometry: build([...serviceModule(0), ...openWings(0)]).hull,
        gone: true,
        move: (mesh, seconds) => {
          mesh.position.set(-0.9 * seconds - 0.004 * seconds ** 2, 0.25 * seconds, 0);
          mesh.rotation.set(0, 0.004 * seconds, 0.006 * seconds);
          return seconds < 700;
        },
      },
    ],
  }),
  'orion-drogues': () => ({
    geometry: build(crewModule(0, true)),
    origin: 12,
    loose: drogues(3.5, ORANGE),
  }),
  'orion-mains': () => ({
    geometry: build(crewModule(0, true)),
    origin: 26,
    loose: mainParachutes(),
  }),
  'orion-afloat': () => ({
    // All of it moves with the waves.
    geometry: build([box([0.02, 0.02, 0.02], [-1, 0, 0], BLACK)]),
    origin: 0,
    loose: pickedUp(() => crewModule(0, true)),
  }),

  'launch-tower': () => ({
    geometry: build(launchPad()),
    origin: 0,
    loose: towerArms(COUNTDOWN_SECONDS),
    // Out of both ends of the trench.
    fires: [-1, 1].map((way) => ({
      ...{
        at: 0,
        width: 12,
        length: 95,
        color: [1, 0.72, 0.45] as const,
        spread: 1,
        light: 0.8,
        ragged: 0.5,
      },
      ...{ soot: 0.85, aside: { from: [-4, 0, way * 4] as const, way: (way * Math.PI) / 2 } },
    })),
  }),
  'saturn-v': () => ({
    geometry: build([
      ...[firstStage(), skirt(), secondStage(), thirdStage(), adapter()].flat(),
      ...[commandShip(service, false), escapeTower()].flat(),
    ]),
    origin: 55.5,
    fires: [
      {
        ...{ at: -1.5, width: 11, length: 230, color: RP1, spread: 1.1, light: 1.1 },
        ...{ unbound: 6, soot: 0.95, ragged: 0.3 },
      },
    ],
  }),
  'saturn-v-upper': () => ({
    geometry: build([
      ...[skirt(), secondStage(), thirdStage(), adapter()].flat(),
      ...[commandShip(service, false), escapeTower()].flat(),
    ]),
    origin: 76,
    fires: [{ at: 44.4, width: 7, length: 70, color: HYDROGEN, spread: 4, light: 0.9 }],
    loose: [{ geometry: build(firstStage()).hull, move: dropped(5, 0.02), gone: true }],
  }),
  'saturn-v-bare': () => ({
    geometry: build([secondStage(), thirdStage(), adapter(), commandShip(service)].flat()),
    origin: 73,
    fires: [{ at: 44.4, width: 7, length: 70, color: HYDROGEN, spread: 4, light: 0.9 }],
    loose: [
      { geometry: build(skirt()).hull, move: dropped(4, 0.05), gone: true },
      {
        // The tower flies ahead and aside with an engine of its own.
        geometry: build(escapeTower()).hull,
        gone: true,
        move: (mesh, seconds) => {
          mesh.position.set(14 * seconds + 6 * seconds ** 2, 0, 5 * seconds + 2 * seconds ** 2);
          return seconds < 30;
        },
      },
    ],
  }),
  'third-stage': () => ({
    geometry: build([thirdStage(), adapter(), commandShip(service)].flat()),
    origin: 85,
    fires: [{ at: third - 3.3, width: 2, length: 42, color: HYDROGEN, spread: 5, light: 0.9 }],
    loose: [{ geometry: build(secondStage()).hull, move: dropped(4, 0.02), gone: true }],
  }),
  turnaround: () => ({
    geometry: build([...thirdStage(), ...lander(LANDER.at)]),
    origin: 96,
    loose: [...adapterPanels(), { geometry: build(commandShip(-3.5)).hull, move: turnaround }],
  }),
  // Columbia now flies backwards: its nose is ahead, and the third stage in front of it.
  'apollo-stack': () => ({ ...docked(true), origin: 13 }),
  'apollo-docked': () => ({
    ...docked(false),
    origin: 6,
    fires: [{ at: -2.9, width: 2.3, length: 22, color: STORABLE, spread: 2, light: 0.42 }],
    loose: [
      {
        geometry: thirdStageAhead(),
        gone: true,
        // Springs push the pair off the third stage.
        move: (mesh, seconds) => {
          mesh.position.set(1 + 0.3 * seconds, 0, 0);
          return seconds < 3000;
        },
      },
    ],
  }),
  // Without the lower half of the lander, which stayed on the Moon.
  'apollo-reunited': () => ({
    geometry: build([...commandShip(0), ...facingColumbia(landerCabin(CABIN))]),
    origin: 6,
  }),
  columbia: () => ({
    geometry: build(commandShip(0)),
    origin: 4,
    fires: [{ at: -2.9, width: 2.3, length: 22, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  capsule: () => ({
    geometry: build(commandModule(0, BURNT)),
    origin: 1.2,
    // Not an engine: the air glows in front of the heat shield, and streams past it.
    fires: [
      { at: -1.15, width: 4.9, length: -30, color: RP1, spread: 0.55, light: 0.6, nose: 0.07 },
    ],
  }),
  drogues: () => ({
    geometry: build(commandModule(0, BURNT)),
    origin: 12,
    loose: drogues(2.5),
  }),
  parachutes: () => ({
    geometry: build(commandModule(0, BURNT)),
    origin: 24,
    loose: parachutes(),
  }),
  afloat: () => ({
    // All of it moves with the waves.
    geometry: build([box([0.02, 0.02, 0.02], [-1, 0, 0], BLACK)]),
    origin: 0,
    loose: recovery(() => commandModule(0, BURNT)),
  }),
  eagle: () => ({
    geometry: build([...landerBase(), ...landerCabin(CABIN)]),
    origin: 0,
    fires: [{ at: 0.55, width: 1.4, length: 9, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  'eagle-upper': () => ({
    geometry: build(landerCabin(CABIN)),
    origin: 4.7,
    fires: [{ at: CABIN - 0.35, width: 0.75, length: 7, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  'eagle-landed': () => ({
    geometry: build([...landerBase('landed'), ...landerCabin(CABIN)]),
    origin: 0,
    loose: moonwalk(),
  }),
  tranquility: () => ({ geometry: build(moonRocks()), origin: 0 }),
  'eagle-base': () => ({ geometry: build(landerBase('landed')), origin: 0, loose: moonwalk(true) }),
  'cassini-huygens': () => ({
    geometry: build([...cassiniBody(), ...huygensBody([0, 1.6, 0])]),
    origin: 0,
    fires: [{ at: -3.3, width: 0.7, length: 7, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  steins: () => ({ geometry: asteroidGeometry(steins), origin: 0, dusty: true }),
  lutetia: () => ({ geometry: asteroidGeometry(lutetia), origin: 0, dusty: true }),
  'cassini-breaking': breakingUp,
  cassini: () => ({
    geometry: build(cassiniBody()),
    origin: 0,
    fires: [{ at: -3.3, width: 0.7, length: 7, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  huygens: () => ({
    // On Cassini it looks to the side, and here ahead.
    geometry: build(huygensBody([0, 0, 0]).map((part) => part.rotateZ(-Math.PI / 2))),
    origin: 0,
    fires: [{ at: 1, width: 3.2, length: 18, color: RP1, spread: 0.55, light: 0.6, nose: 0.08 }],
  }),
  'huygens-parachute': () => ({
    geometry: build(huygensInside()),
    origin: 9,
    loose: [
      {
        geometry: build(huygensParachute()).hull,
        move: (mesh, _, clock) => {
          mesh.rotation.set(
            0.12 * clock,
            0.04 * Math.sin(0.8 * clock),
            0.04 * Math.sin(0.6 * clock),
          );
          const breath = 1 + 0.02 * Math.sin(1.5 * clock);
          mesh.scale.set(1, breath, breath);
          return true;
        },
      },
    ],
  }),
  'huygens-landed': () => ({ geometry: build(huygensLanded()), origin: -0.35 }),
  'rosetta-philae': () => ({
    geometry: build([...rosettaBody(), ...philaeBody([0, 0, -1.55])], rosettaWings()),
    origin: 0,
  }),
  rosetta: () => ({ geometry: build(rosettaBody(), rosettaWings()), origin: 0 }),
  philae: () => ({ geometry: build(philaeBody([0, 0, 0], true)), origin: 0 }),
  abydos: () => ({
    geometry: build(cometRocks(abydos, abydosRocks)),
    ...{ origin: 0, ground: abydos },
  }),
  sais: () => ({ geometry: build(cometRocks(sais, saisRocks)), origin: 0, ground: sais }),
};

const facingColumbia = (lander: BufferGeometry[]): BufferGeometry[] =>
  lander.map((part) => part.rotateY(Math.PI).translate(DOCKED, 0, 0));

/** Columbia nose to nose with the lander, and with the third stage if that is still there. */
function docked(stageToo: boolean): Pick<MissionModel, 'geometry'> {
  const eagle = [...landerBase('folded'), ...landerCabin(CABIN)];
  const geometry = build([...commandShip(0), ...facingColumbia(eagle)]);
  if (stageToo) geometry.hull = build([geometry.hull, thirdStageAhead()]).hull;
  return { geometry };
}

/** The third stage as Columbia sees it when it has docked with the lander inside. */
const thirdStageAhead = (): BufferGeometry =>
  build(thirdStage())
    .hull.rotateZ(Math.PI)
    .translate(LANDER.at + DOCKED, 0, 0);

const known = new Map<CraftLook, MissionModel>();

/** The model of a look, made when it is first seen. */
export function missionModel(look: CraftLook): MissionModel {
  let model = known.get(look);
  if (!model) known.set(look, (model = LOOKS[look]()));
  return model;
}

/**
 * All that a mission will show, in the order in which it is needed, in steps that each take a small part of the time. To
 * make a model only when it comes into view would stop the picture for a moment.
 */
export function preparations({ craft }: Mission): (() => void)[] {
  const phases = craft.flatMap(({ phases }) => phases).sort((a, b) => a.from - b.from);
  const looks = [...new Set(phases.map(({ look }) => look))];
  const steps = looks.map((look) => () => void missionModel(look));
  if (!looks.includes('eagle')) return steps;
  const halves = [
    ...(['folded', 'flying', 'landed'] as const).map((state) => () => void landerBase(state)),
    () => void landerCabin(CABIN),
  ];
  return [
    steps[0],
    ...halves,
    ...walkers.map((walker, i) => () => void astronaut(walker, i)),
    ...steps.slice(1),
  ];
}
