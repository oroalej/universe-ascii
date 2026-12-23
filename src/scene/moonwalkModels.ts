import {
  type BufferGeometry,
  ConeGeometry,
  Float32BufferAttribute,
  type Mesh,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { DEG } from '@/core/constants.ts';
import {
  footprints,
  LEAVES,
  paceAt,
  type ThingId,
  things,
  type Walker,
  walkers,
} from '@/core/missions/moonwalk.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  beam,
  box,
  build,
  GOLD,
  paint,
  SILVER,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/** Axes as in the model of Eagle on the ground, in m: x up, y to the north, z to the west. */

const DARK: Triple = [0.16, 0.16, 0.18];
const RED: Triple = [0.85, 0.1, 0.12];
const NAVY: Triple = [0.1, 0.14, 0.5];
/** Dust that their boots turned over is darker than what lies on top. */
const PRINT: Triple = [0.19, 0.19, 0.2];

/** He faces +z: a white suit with its backpack, and a visor covered with gold. */
function astronaut(): BufferGeometry[] {
  return [
    ...([-1, 1] as const).flatMap((side) => [
      box([0.16, 0.17, 0.36], [0.08, side * 0.15, 0.05], SILVER),
      tube('x', 0.72, 0.23, [0.5, side * 0.15, 0], WHITE),
      beam([1.45, side * 0.3, 0], [1.12, side * 0.4, 0.2], 0.16, WHITE),
      beam([1.12, side * 0.4, 0.2], [1.16, side * 0.3, 0.46], 0.14, WHITE),
      box([0.1, 0.1, 0.12], [1.17, side * 0.29, 0.5], DARK),
    ]),
    box([0.62, 0.5, 0.32], [1.14, 0, 0], WHITE),
    box([0.22, 0.3, 0.12], [1.26, 0, 0.2], SILVER),
    box([0.8, 0.5, 0.28], [1.3, 0, -0.3], [0.8, 0.82, 0.86]),
    paint(new SphereGeometry(0.19, 14, 10), WHITE, [1.66, 0, 0]),
    paint(new SphereGeometry(0.15, 12, 8).scale(1, 1, 0.7), GOLD, [1.67, 0, 0.12]),
  ];
}

/** 3 by 5 feet of nylon, held out by a rod along its top. The rod did not come out all the way, so it has waves. */
function flag(): BufferGeometry[] {
  const [high, wide, top] = [0.91, 1.42, 2.15];
  const [rows, columns] = [26, 30];
  // Built hanging down along x, and away from the pole along y.
  const cloth = new PlaneGeometry(high, wide, rows, columns).toNonIndexed();
  const at = cloth.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const along = at.getY(i) + wide / 2;
    at.setZ(i, 0.045 * Math.sin(along * 15) * (0.35 + along / wide));
  }
  for (let i = 0; i < at.count; i += 3) {
    const middle = (get: (k: number) => number) => (get(i) + get(i + 1) + get(i + 2)) / 3;
    const down = high / 2 - middle((k) => at.getX(k));
    const along = middle((k) => at.getY(k)) + wide / 2;
    const stripe = Math.min(12, Math.floor((down / high) * 13));
    const blue = stripe < 7 && along < 0.4 * wide;
    // Stars are far smaller than what can be seen from here, so they only make the blue a little lighter.
    const color = blue ? NAVY : stripe % 2 ? WHITE : RED;
    colors.push(...color, ...color, ...color);
  }
  cloth.setAttribute('color', new Float32BufferAttribute(colors, 3));
  cloth.deleteAttribute('uv');
  cloth.computeVertexNormals();
  cloth.translate(top - high / 2, wide / 2, 0);
  return [
    tube('x', top, 0.05, [top / 2, 0, 0], SILVER),
    beam([top, 0, 0], [top, wide, 0], 0.035, SILVER),
    cloth,
  ];
}

const MODELS: Readonly<Record<ThingId, () => BufferGeometry[]>> = {
  flag,
  // On its tripod, and looking along +z.
  television: () => [
    ...[0, 120, 240].map((angle) => {
      const [y, z] = [Math.sin(angle * DEG) * 0.5, Math.cos(angle * DEG) * 0.5];
      return beam([0, y, z], [1.35, 0, 0], 0.05, SILVER);
    }),
    box([0.16, 0.18, 0.32], [1.45, 0, 0], WHITE),
    tube('z', 0.12, 0.1, [1.45, 0, 0.2], DARK),
  ],
  // A sheet of aluminium foil on a pole, across the wind from the Sun.
  foil: () => [
    tube('x', 1.55, 0.05, [0.78, 0, 0], SILVER),
    box([1.4, 0.3, 0.015], [0.8, 0, -0.04], [0.98, 0.98, 1]),
  ],
  seismometer: () => [
    box([0.2, 0.6, 0.55], [0.12, 0, 0], SILVER),
    tube('x', 0.32, 0.3, [0.34, 0, 0], [0.9, 0.62, 0.25]),
    ...([-1, 1] as const).map((side) =>
      paint(
        box([0.03, 0.55, 1], [0, 0, 0], [0.12, 0.18, 0.5]).rotateZ(side * 50 * DEG),
        [0.14, 0.2, 0.55],
        [0.42, side * 0.55, 0],
      ),
    ),
    tube('x', 0.7, 0.03, [0.7, 0, 0.2], WHITE),
  ],
  // A hundred prisms in a square of 46 cm, tilted towards the Earth, which stands 23.5 degrees west of the zenith.
  reflector: () => {
    const [size, count] = [0.46, 10];
    const cell = size / count;
    const prisms = Array.from({ length: count ** 2 }, (_, i) =>
      box(
        [0.02, cell * 0.8, cell * 0.8],
        [0.06, ((i % count) - 4.5) * cell, (Math.floor(i / count) - 4.5) * cell],
        [0.55, 0.75, 1],
      ),
    );
    const panel = [box([0.09, 0.56, 0.56], [0, 0, 0], SILVER), ...prisms];
    return [
      box([0.06, 0.65, 0.65], [0.04, 0, 0], WHITE),
      beam([0.06, 0, 0], [0.32, 0, 0], 0.12, SILVER),
      ...panel.map((part) => part.rotateY(23.5 * DEG).translate(0.34, 0, 0)),
    ];
  },
};

/** Angles from west to north at which they were put up, degrees. The camera looks at Eagle. */
const FACES: Readonly<Record<ThingId, number>> = {
  flag: -65,
  television: 180 + Math.atan2(17, 12.5) / DEG,
  foil: 0,
  seismometer: 0,
  reflector: 0,
};

/** The cable of the camera lay on the ground between the two, m to the north and to the west. */
const CABLE = [
  [1.6, 2.6],
  [4.2, 5.2],
  [6.2, 6],
  [9.6, 9.6],
  [12.5, 9.8],
  [15, 12],
  [17, 12.5],
] as const;

/** The blast of the upper half blew the flag over: from when, and for how long, seconds after the start. */
const FALLS = { after: 0.6, for: 1.4 };

const moveThing =
  (
    id: ThingId,
    [north, west]: readonly [number, number],
    from: number,
    to: number,
    later: number,
  ) =>
  (mesh: Mesh, age: number): boolean => {
    const at = age + later;
    if (at < from || at >= to) return false;
    mesh.position.set(0, north, west);
    // From z towards y is backwards around x.
    mesh.rotation.set(-FACES[id] * DEG, 0, 0);
    if (id === 'flag' && later > 0) {
      // Away from Eagle, to the north-west.
      const s = Math.min(1, Math.max(0, (age - FALLS.after) / FALLS.for));
      const tilt = s * s * 87 * DEG;
      mesh.rotation.order = 'XYZ';
      mesh.quaternion.setFromEuler(mesh.rotation);
      mesh.rotateY(tilt);
    }
    return true;
  };

const moveWalker =
  (walker: Walker) =>
  (mesh: Mesh, age: number): boolean => {
    const pace = paceAt(walker, age);
    if (!pace) return false;
    mesh.position.set(...pace.place);
    mesh.rotation.set(-pace.heading, 0, 0);
    return true;
  };

/** The prints of one of them. They stay, so more and more of them are drawn. */
function trail(walker: Walker, later: number): LoosePart {
  const prints = footprints(walker);
  const geometry = build(
    prints.map(({ place: [north, west], heading }) =>
      paint(
        new ConeGeometry(0.15, 0.02, 6, 1)
          .rotateZ(-Math.PI / 2)
          .scale(1, 0.55, 1)
          .rotateX(-heading),
        PRINT,
        [0.012, north, west],
      ),
    ),
  ).hull;
  const each = geometry.getAttribute('position').count / prints.length;
  return {
    geometry,
    flat: true,
    move: (_, age) => {
      const made = prints.findIndex(({ at }) => at > age + later);
      geometry.setDrawRange(0, (made === -1 ? prints.length : made) * each);
      return made !== 0;
    },
  };
}

/**
 * Everything next to Eagle from the moment that its hatch opened, or that its upper half left.
 * @param left whether the crew has left
 */
export function moonwalk(left = false): LoosePart[] {
  const later = left ? LEAVES : 0;
  const cable = build(
    CABLE.slice(1).map((to, i) =>
      beam(
        [0.03, ...CABLE[i]] as unknown as Triple,
        [0.03, ...to] as unknown as Triple,
        0.05,
        WHITE,
      ),
    ),
  ).hull;
  const camera = things.find(({ id }) => id === 'television')!;
  return [
    ...things.map(({ id, place, from, to }) => ({
      geometry: build(MODELS[id]()).hull,
      casts: true,
      move: moveThing(id, place, from, to, later),
    })),
    { geometry: cable, flat: true, move: (_: Mesh, age: number) => age + later >= camera.from },
    ...walkers.map((walker) => trail(walker, later)),
    ...(left
      ? []
      : walkers.map((walker) => ({
          geometry: build(astronaut()).hull,
          casts: true,
          move: moveWalker(walker),
        }))),
  ];
}
