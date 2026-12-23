import { type BufferGeometry, CylinderGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import {
  aroundHull,
  beam,
  box,
  crumpled,
  GOLD,
  lathe,
  paint,
  SILVER,
  type Triple,
} from '@/scene/parts/craft.ts';
import { DOCKING_PORTS } from '@/scene/starshipBody.ts';
import {
  chance,
  degrees,
  lay,
  noseHeights,
  onHull,
  outline,
  type Patch,
  patch,
  rounded,
  SHOULDER,
  Skin,
  steps,
  stroke,
} from '@/scene/moonLanderShell.ts';

/**
 * The hull of the Starship that lands on the Moon, m. x counts from the lower edge of its skirt.
 *
 * Published: 52.1 m tall and 9 m wide (spacex.com, "Starship"; NASA Office of Inspector General, IG-26-004, March 2026:
 * 171 feet); the lift starts about 115 feet above the ground, just below the cabin (the same report); two airlocks
 * (spacex.com, "To the Moon and beyond", 30 October 2025); tiles against heat and small meteoroids, and landing engines
 * in the middle of the ship so that less dust flies (NASA, "Human Landing System Program Status", IEEE Aerospace, 2025).
 *
 * Measured in the picture that NASA and SpaceX published in November 2024 ("NASA, SpaceX Illustrate Key Moments of
 * Artemis Lunar Lander Mission"), within half a metre: the nose, ten lit windows, the door with the flag and the
 * letters, the rails, the black band with three round openings on each side of the rails, the black hollows for four
 * legs, and the lamps. The door and the band stand 2.5 m lower here than there, so that the lift is where the report
 * has it.
 *
 * Six pods with three landing engines each, and five large solar arrays around the ship, with none on the side of the
 * windows and the lift: AmericaSpace, "SpaceX's New Design for Lunar Starship Unveiled", 1 December 2023, after pictures
 * that SpaceX has not confirmed. In the newer picture, on the Moon, the arrays are stowed behind doors below the windows.
 *
 * Made up: the sizes and tones of the tiles, the side that nobody has seen yet, how the five doors and six pods share
 * what is there, what is behind the door of the garage, and where the ports are.
 */

/** Its white coat is not the same everywhere. */
const WHITES: readonly Triple[] = [
  [0.93, 0.93, 0.95],
  [0.94, 0.925, 0.895],
  [0.89, 0.905, 0.94],
  [0.91, 0.91, 0.915],
  [0.84, 0.85, 0.88],
];
const SEAM: Triple = [0.66, 0.67, 0.71];
const BLACK: Triple = [0.05, 0.05, 0.058];
const SOOT: Triple = [0.018, 0.018, 0.022];
const DARK: Triple = [0.16, 0.16, 0.18];
const GREY: Triple = [0.5, 0.51, 0.55];
const RED: Triple = [0.86, 0.07, 0.05];
const NAVY: Triple = [0.08, 0.13, 0.5];
/** Light from inside of the cabin, and of lamps outside. */
const LIT: Triple = [4.7, 4.3, 3.5];
const LAMP: Triple = [5, 5, 4.8];
const SIGNAL: Triple = [0.5, 3.4, 5.4];

/** Heights, m. The door reaches from the floor of the garage to its ceiling. */
export const LANDER = {
  /** The black ring at its lower end, and the tops of the hollows for the legs. */
  ring: 1.3,
  hollow: 7.5,
  band: [28.8, 30.8],
  door: [32.1, 35.25],
  windows: 40.85,
  /** The cover over the docking port ends here. */
  cover: 50.9,
} as const;
/** Half as wide as the door, in degrees around the hull. */
export const DOOR = 20;
/** Legs stand at these angles from the lift. */
export const LEG_ANGLES = [45, 135, 225, 315] as const;

/** How far around the hull from the nearest leg, degrees. */
const fromLeg = (angle: number): number => Math.abs((((angle % 90) + 90) % 90) - 45);
/** Half the width of a hollow at its top and at its foot, degrees. */
const HOLLOW = { top: 13, foot: 23.5 };
/** Where the white coat begins above the black base. */
const coatFrom = (angle: number): number => {
  const beside = (fromLeg(angle) - HOLLOW.top) / (HOLLOW.foot - HOLLOW.top);
  const { ring, hollow } = LANDER;
  return hollow + (ring - hollow) * Math.min(1, Math.max(0, beside)) ** 0.92;
};
/** Angles around the hull, close together where the edge of a hollow goes down. */
const AROUND = LEG_ANGLES.flatMap((leg) =>
  [-45, -35, -28, -23.5, -20.9, -18.2, -15.6, -13, 0, 13, 15.6, 18.2, 20.9, 23.5, 28, 35].map(
    (a) => leg + a,
  ),
);
const WHOLE = [...AROUND, AROUND[0] + 360];

/** Sheets of the white coat, from below: where each row begins, and how many go around. */
function rows(): { low: number; high: number; heights: number[] }[] {
  const barrel = Array.from({ length: 14 }, (_, k) => 8.22 + (k * (32.1 - 8.22)) / 13);
  const edges = [...barrel, 33.675, 35.25, 36.8, 38.35, SHOULDER];
  const nose = noseHeights(SHOULDER, LANDER.cover);
  const tops = [...nose.filter((_, i) => i % 2 === 1), LANDER.cover];
  return [...edges, ...tops].slice(0, -1).map((low, i, all) => {
    const high = all[i + 1] ?? LANDER.cover;
    return { low, high, heights: [low, ...noseHeights(low, high), high] };
  });
}

/** The coat of one sheet, and how it is turned, always the same for the same sheet. */
const sheetOf = (row: number, i: number): Pick<Patch, 'color' | 'lean' | 'tip'> => {
  const tone = 0.95 + 0.07 * chance(i, row + 9);
  const [r, g, b] = WHITES[Math.floor(chance(row, i) ** 1.5 * WHITES.length)];
  return {
    color: [r * tone, g * tone, b * tone],
    lean: 5 * (chance(row + 3, i) - 0.5),
    tip: 0.05 * (chance(row, i + 5) - 0.5),
  };
};

/** @param open whether the garage has a hole instead of a door */
function coat(open: boolean): BufferGeometry {
  const skin = new Skin();
  const wide = 20;
  // The lowest row follows the hollows of the legs.
  for (let i = 0; i < AROUND.length; i++) {
    const [from, to] = [WHOLE[i], WHOLE[i + 1]];
    lay(skin, {
      ...{ angles: [from, to], low: coatFrom, high: 8.22, rows: 2, out: 0 },
      ...sheetOf(0, Math.floor(i / 4)),
    });
  }
  rows().forEach(({ low, high, heights }, row) => {
    const shift = row % 2 === 0 || (low > 32 && low < 35) ? 0 : 10;
    const behindDoor = low >= LANDER.door[0] - 0.01 && high <= LANDER.door[1] + 0.01;
    for (let i = 0; i < 18; i++) {
      const from = i * wide + shift;
      if (open && behindDoor && (i === 0 || i === 17)) continue;
      const looks = sheetOf(row + 1, i);
      const angles = steps(from, from + wide);
      heights.slice(1).forEach((top, k) => {
        lay(skin, { angles, low: heights[k], high: top, out: 0, ...looks });
        lay(skin, {
          ...{ angles: [from - 0.35, from + 0.35], low: heights[k], high: top },
          ...{ out: 0.02, color: SEAM },
        });
      });
    }
    const line = { angles: steps(0, 360, 10), out: 0.025, color: SEAM };
    if (!(open && behindDoor)) lay(skin, { ...line, low: low - 0.03, high: low + 0.03 });
  });
  return skin.done();
}

/** Where a lamp shines on the hull below it, brightest right under it. */
function shine(skin: Skin, x: number, angle: number, [high, half]: readonly [number, number]) {
  // Over the strip between the rails, if they are here.
  const out = angle === 0 ? 0.055 : 0.035;
  const [down, across] = [7, 8];
  const at = (row: number, i: number) => {
    const [t, s] = [row / down, (2 * i) / across - 1];
    const light = 1 + 1.7 * (1 - t) ** 1.4 * (1 - s ** 2);
    const [r, g, b] = WHITES[0];
    return {
      x: x - high * t,
      angle: angle + s * half * (0.12 + 0.88 * t ** 0.8),
      color: [r * light, g * light, b * light] as Triple,
    };
  };
  for (let row = 0; row < down; row++) {
    for (let i = 0; i < across; i++) {
      const four = [at(row + 1, i), at(row + 1, i + 1), at(row, i + 1), at(row, i)];
      const places = four.map((one) => onHull(one.x, one.angle, out));
      const normals = four.map(({ angle: a }): Triple => [
        0,
        -Math.sin(a * DEG),
        Math.cos(a * DEG),
      ]);
      const colors = four.map(({ color }) => color);
      type Four = [Triple, Triple, Triple, Triple];
      skin.quad(places as Four, normals as Four, colors as Four);
    }
  }
}

/** Ten windows next to each other above the lift, each with a bar across its middle. */
function windows(): BufferGeometry {
  const skin = new Skin();
  const count = 10;
  for (let i = 0; i < count; i++) {
    const angle = (i - (count - 1) / 2) * 8.1;
    lay(skin, rounded(LANDER.windows, angle, [1.24, 0.6], 0.2, DARK, 0.03));
    for (const side of [-1, 1]) {
      // Brighter where the lamps of the cabin are.
      const glow = 0.7 + 0.45 * chance(i, side);
      const light = LIT.map((value) => value * glow) as [number, number, number];
      lay(skin, rounded(LANDER.windows + side * 0.285, angle, [0.52, 0.48], 0.13, light, 0.045));
    }
  }
  return skin.done();
}

const oval = (angle: number, size: readonly [number, number], color: Triple, out: number) => {
  const half = degrees(size[1]) / 2;
  const edge = (a: number) => (size[0] / 2) * Math.sqrt(Math.max(0, 1 - ((a - angle) / half) ** 2));
  const x = (LANDER.band[0] + LANDER.band[1]) / 2;
  const angles = [-1, -0.92, -0.7, -0.38, 0, 0.38, 0.7, 0.92, 1].map((s) => angle + s * half);
  return {
    ...{ angles, low: (a: number) => x - edge(a), high: (a: number) => x + edge(a) },
    ...{ color, out },
  };
};

/**
 * Six groups of three engines for the landing. The picture shows three on each side of the lift, and the next ones a
 * sixth of the way further around.
 */
export const LANDING_ENGINES: readonly number[] = [30, 90, 150, 210, 270, 330].flatMap((middle) =>
  [-11, 0, 11].map((a) => middle + a),
);
/** They push down and a little outwards, so that their fire does not touch the hull, degrees. */
export const TILT = 18;

/** The black band with the landing engines behind round openings. */
function band(): BufferGeometry[] {
  const skin = new Skin();
  const [low, high] = LANDER.band;
  const middle = (low + high) / 2;
  const wide = 4.5 * DEG * (360 - 16);
  lay(skin, { ...rounded(middle, 180, [high - low, wide], 0.25, BLACK, 0.04) });
  for (const angle of LANDING_ENGINES) {
    lay(skin, oval(angle, [1.62, 0.72], [0.24, 0.24, 0.27], 0.055));
    lay(skin, oval(angle, [1.46, 0.58], SOOT, 0.07));
  }
  const bells = LANDING_ENGINES.map((angle) =>
    aroundHull(
      lathe(
        [
          [-0.62, 0.27],
          [-0.4, 0.23],
          [-0.12, 0.13],
          [0, 0.1],
        ],
        [0.42, 0.4, 0.4],
        10,
      )
        .rotateY(TILT * DEG)
        .translate(middle - 0.05, 0, 0),
      4.33,
      angle * DEG,
    ),
  );
  // Blue lights between the groups.
  const lights = [60, 180, 300].flatMap((angle) => [
    aroundHull(box([0.62, 0.2, 0.05], [middle, 0, 0], SOOT), 4.55, angle * DEG),
    aroundHull(box([0.5, 0.1, 0.06], [middle, 0, 0], SIGNAL), 4.57, angle * DEG),
  ]);
  return [skin.done(), ...bells, ...lights];
}

/** The hollows for the legs in the black base. */
function base(): BufferGeometry {
  const skin = new Skin();
  const { ring, hollow } = LANDER;
  lay(skin, { angles: steps(0, 360), low: 0, high: ring, out: 0, color: BLACK });
  lay(skin, { angles: steps(0, 360), low: 0, high: 0.12, out: 0.03, color: DARK });
  const deep = -0.45;
  for (const leg of LEG_ANGLES) {
    const angles = AROUND.filter((a) => Math.abs(a - leg) <= HOLLOW.foot + 0.1);
    lay(skin, { angles, low: ring, high: coatFrom, rows: 3, out: deep, color: BLACK });
    // Ribs across its floor.
    for (const x of [2.6, 3.9, 5.2, 6.5]) {
      const half = HOLLOW.top - 1 + ((hollow - x) / (hollow - ring)) * 9;
      lay(skin, {
        ...{ angles: steps(leg - half, leg + half, 8), low: x, high: x + 0.12 },
        ...{ out: deep + 0.03, color: DARK },
      });
    }
    // Its walls, from the edge of the white coat down to its floor.
    for (let i = 0; i + 1 < angles.length; i++) {
      const [a, b] = [angles[i], angles[i + 1]];
      const [xa, xb] = [coatFrom(a), coatFrom(b)];
      const side: Triple = Math.abs(xa - xb) < 0.01 ? [-1, 0, 0] : [0, 0, 0];
      const inwards = Math.sign(leg - (a + b) / 2) * DEG * 90;
      const turn = ((a + b) / 2) * DEG + inwards;
      const normal: Triple = side[0] ? side : [0, -Math.sin(turn), Math.cos(turn)];
      skin.quad(
        [onHull(xa, a, 0), onHull(xb, b, 0), onHull(xb, b, deep), onHull(xa, a, deep)],
        [normal, normal, normal, normal],
        [DARK, DARK, BLACK, BLACK],
      );
    }
  }
  return skin.done();
}

/** Strokes of the letters N, A, S and A without the bars of the As: from 0 to 1 to the right and up. */
const LETTERS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [
    [0, 0, 0, 1],
    [0, 1, 1, 0],
    [1, 0, 1, 1],
  ],
  [
    [0, 0, 0.5, 1],
    [0.5, 1, 1, 0],
  ],
  [
    [0, 0, 1, 0],
    [1, 0, 1, 0.5],
    [1, 0.5, 0, 0.5],
    [0, 0.5, 0, 1],
    [0, 1, 1, 1],
  ],
  [
    [0, 0, 0.5, 1],
    [0.5, 1, 1, 0],
  ],
];

/** The door of the garage, with a flag and red letters. */
export function door(): BufferGeometry {
  const skin = new Skin();
  const [low, high] = LANDER.door;
  const middle = (low + high) / 2;
  const angles = steps(-DOOR, DOOR);
  const size = [high - low, 2 * 4.5 * Math.PI * (DOOR / 180)] as const;
  lay(skin, { angles, low, high, out: 0.05, color: [0.9, 0.9, 0.92] });
  // Its edge is as thick as it stands out of the hull.
  for (const line of outline(middle, 0, size, 0.07, [0.36, 0.37, 0.41], 0.06)) lay(skin, line);
  const flag = { x: middle + 0.62, wide: 1.5, high: 0.84 };
  for (let i = 0; i < 7; i++) {
    const x = flag.x + flag.high * (0.5 - (i + 0.5) / 7);
    stroke(
      skin,
      0,
      [-flag.wide / 2, x],
      [flag.wide / 2, x],
      flag.high / 7,
      i % 2 ? WHITES[0] : RED,
      0.07,
    );
  }
  const corner = flag.x + flag.high * 0.27;
  stroke(skin, 0, [-0.75, corner], [-0.1, corner], flag.high * 0.46, NAVY, 0.08);
  LETTERS.forEach((strokes, i) => {
    const [left, foot] = [-1.32 + i * 0.7, middle - 0.95];
    for (const [a0, x0, a1, x1] of strokes) {
      stroke(
        skin,
        0,
        [left + a0 * 0.52, foot + x0 * 0.78],
        [left + a1 * 0.52, foot + x1 * 0.78],
        0.14,
        RED,
        0.07,
      );
    }
  });
  return skin.done();
}

/** What is painted on the hull, and the lamps that light it up. */
function marks(): BufferGeometry[] {
  const skin = new Skin();
  // Lamps over the door, and between the legs.
  shine(skin, 36.35, 0, [1.05, 15]);
  for (const angle of [0, 90, 180, 270]) shine(skin, 7.35, angle, [4.6, 19]);
  // Lids where the upper two docking ports for the depot come out. The lower two are next to the hollows for the legs.
  for (const { x, azimuth } of DOCKING_PORTS) {
    if (x < LANDER.hollow) continue;
    lay(skin, rounded(x, azimuth - 180, [1.8, 1.8], 0.8, [0.5, 0.51, 0.55], 0.033));
    lay(skin, rounded(x, azimuth - 180, [1.7, 1.7], 0.75, WHITES[1], 0.037));
  }
  // The sign of the company: a cross with a long swing to the right.
  const sign: Triple = [0.03, 0.03, 0.035];
  stroke(skin, 0, [-0.42, 2.72], [0.42, 1.92], 0.2, sign, 0.065);
  stroke(skin, 0, [-0.42, 1.92], [0.12, 2.4], 0.2, sign, 0.065);
  stroke(skin, 0, [0.12, 2.4], [0.62, 2.72], 0.14, sign, 0.065);
  stroke(skin, 0, [0.62, 2.72], [1.45, 2.95], 0.08, sign, 0.065);
  const bars = [0, 90, 180, 270].map((angle) =>
    aroundHull(box([0.16, 0.8, 0.1], [7.5, 0, 0], LAMP), 4.52, angle * DEG),
  );
  return [
    skin.done(),
    ...bars,
    aroundHull(box([0.1, 0.34, 0.14], [36.42, 0, 0], LAMP), 4.53, 0),
    aroundHull(box([0.09, 0.5, 0.2], [36.52, 0, 0], GREY), 4.55, 0),
    // A small light above the windows.
    aroundHull(box([0.12, 0.12, 0.08], [42.4, 0, 0], LAMP), 4.42, 0),
  ];
}

/** Solar arrays are stowed behind these doors, so many degrees around the hull from the lift, at this height, m. */
export const ARRAYS = { at: [60, 120, 180, 240, 300], x: 37.75, high: 1.5, wide: 3.25 } as const;

/** One of the doors, at the angle 0. */
export function arrayDoor(): BufferGeometry {
  const { x, high, wide } = ARRAYS;
  const skin = new Skin();
  lay(skin, {
    ...{ angles: steps(-degrees(wide, x) / 2, degrees(wide, x) / 2, 6), out: 0.03 },
    ...{ low: x - high / 2, high: x + high / 2, color: WHITES[1] },
  });
  for (const line of outline(x, 0, [high, wide], 0.055, [0.3, 0.31, 0.35], 0.037)) lay(skin, line);
  return skin.done();
}

/** The dark room behind such a door. */
const arrayHole = (angle: number): Patch => {
  const { x, high, wide } = ARRAYS;
  return rounded(x, angle, [high - 0.05, wide - 0.05], 0.05, SOOT, 0.012);
};

/** Two rails, on which the lift runs, with ties between them. */
export const RAIL = { side: 0.575, away: 4.64 };
function rails(): BufferGeometry[] {
  const top = LANDER.door[0];
  const rail: Triple = [0.74, 0.75, 0.8];
  return [
    patch({
      ...{ angles: [-degrees(1.0) / 2, 0, degrees(1.0) / 2], low: 0, high: top, rows: 13 },
      ...{ out: 0.04, color: [0.78, 0.785, 0.81] },
    }),
    ...[-1, 1].flatMap((side) => [
      box([top, 0.1, 0.24], [top / 2, side * RAIL.side, 4.55], rail),
      box([top, 0.2, 0.05], [top / 2, side * RAIL.side, RAIL.away + 0.04], rail),
    ]),
    ...Array.from({ length: 17 }, (_, k) =>
      box([0.1, 1.15, 0.06], [0.7 + k * 1.93, 0, 4.57], [0.45, 0.46, 0.5]),
    ),
  ];
}

/** A plate for the pipes of the tower, and covers over cables, on the side away from the lift. */
function cables(): BufferGeometry[] {
  return [
    aroundHull(box([1.1, 1, 0.1], [3.1, 0, 0], GREY), 4.5, Math.PI),
    ...[-0.24, 0.24].map((y) =>
      aroundHull(box([0.9, 0.3, 0.14], [3.1, y, 0], DARK), 4.52, Math.PI),
    ),
    // Covers over cables along the hull.
    ...[172, 188].map((angle) =>
      aroundHull(box([23, 0.34, 0.16], [16, 0, 0], [0.7, 0.71, 0.75]), 4.5, angle * DEG),
    ),
  ];
}

/** Small thrusters that turn it, antennas, cameras, and radars that look for the ground. */
function fittings(): BufferGeometry[] {
  const thrusters = [68, 112, 248, 292].flatMap((angle) =>
    [10.2, 39.2].flatMap((x) => [
      aroundHull(box([0.62, 0.5, 0.1], [x, 0, 0], GREY), 4.5, angle * DEG),
      ...[-0.15, 0.15].map((up) =>
        aroundHull(
          paint(new CylinderGeometry(0.13, 0.07, 0.16, 8).rotateX(Math.PI / 2), SOOT, [
            x + up,
            up * 0.6,
            0,
          ]),
          4.6,
          angle * DEG,
        ),
      ),
    ]),
  );
  const antennas = [75, 105, 255, 285].map((angle) =>
    aroundHull(box([0.75, 0.5, 0.08], [25.2, 0, 0], [0.62, 0.63, 0.67]), 4.52, angle * DEG),
  );
  const radars = [22, 158, 202, 338].map((angle) =>
    aroundHull(box([0.3, 0.4, 0.26], [0.65, 0, 0], GREY), 4.55, angle * DEG),
  );
  const cameras = [-9, 9, 171, 189].map((angle) =>
    aroundHull(box([0.2, 0.16, 0.2], [31.6, 0, 0], DARK), 4.58, angle * DEG),
  );
  return [...thrusters, ...antennas, ...radars, ...cameras];
}

/** The plate that holds the engines, under silver foil, with the ring of gold around it. */
const thrustPlate = (): BufferGeometry[] => [
  crumpled(
    lathe(
      [
        [2.5, 0.2],
        [2.5, 1.6],
        [2.25, 3.94],
      ],
      [0.45, 0.45, 0.48],
      16,
    ),
    1.6,
    0.5,
    0.25,
  ),
  lathe(
    [
      [1.24, 4.47],
      [1.3, 3.9],
      [2.3, 3.94],
    ],
    [0.55, 0.42, 0.2],
    32,
  ),
];

/** The docking port under the cover of the nose: a soft ring on six struts, in gold foil. */
function dockingPort(): BufferGeometry[] {
  const { cover } = LANDER;
  return [
    lathe(
      [
        [cover - 0.02, 1.16],
        [cover + 0.02, 1.16],
        [cover + 0.02, 0.85],
      ],
      GREY,
      28,
    ),
    crumpled(
      lathe(
        [
          [cover - 0.1, 1.02],
          [cover + 0.16, 0.84],
        ],
        GOLD,
        20,
      ),
      0.35,
      0.4,
      0.25,
    ),
    lathe(
      [
        [cover, 0.8],
        [cover + 0.26, 0.8],
        [cover + 0.26, 0.6],
        [cover - 0.1, 0.56],
      ],
      SILVER,
      28,
    ),
    // The hatch inside of it.
    lathe(
      [
        [cover + 0.02, 0.58],
        [cover + 0.08, 0.3],
        [cover + 0.1, 0],
      ],
      [0.34, 0.35, 0.38],
      20,
    ),
    lathe(
      [
        [cover + 0.4, 0.72],
        [cover + 0.46, 0.74],
        [cover + 0.46, 0.62],
        [cover + 0.4, 0.62],
      ],
      [0.72, 0.73, 0.78],
      24,
    ),
    ...Array.from({ length: 6 }, (_, k) => {
      const [a, b] = [k * 60 * DEG, (k * 60 + (k % 2 ? 26 : -26)) * DEG];
      return beam(
        [cover + 0.2, 0.7 * Math.cos(a), 0.7 * Math.sin(a)],
        [cover + 0.42, 0.67 * Math.cos(b), 0.67 * Math.sin(b)],
        0.05,
        SILVER,
      );
    }),
  ];
}

/** The tip of the nose, with x = 0 at its lower edge. */
export function noseCover(): BufferGeometry[] {
  const { cover } = LANDER;
  const heights = [cover, ...noseHeights(cover, 52.1), 52.095];
  const skin = new Skin();
  heights.slice(1).forEach((high, k) => {
    lay(skin, {
      ...{ angles: steps(0, 360, 15), low: heights[k], high, out: 0 },
      color: k > 2 ? [0.7, 0.71, 0.75] : WHITES[0],
    });
  });
  const inside = lathe(
    [
      [0.8, 0.02],
      [0.75, 0.6],
      [0.02, 1.1],
    ],
    GOLD,
    20,
  );
  return [skin.done().translate(-cover, 0, 0), crumpled(inside, 0.45, 0.4, 0.25)];
}

interface HullState {
  /** The garage without its door, and the nose without its cover, which then move by themselves. */
  garage?: 'open';
  nose?: 'open';
  /** The same for the doors of the solar arrays. */
  arrays?: 'open';
}

/** Everything on the ship that does not move: without its engines and legs. */
export const hullParts = ({ garage, nose, arrays }: HullState = {}): BufferGeometry[] => [
  coat(garage === 'open'),
  windows(),
  ...band(),
  base(),
  ...marks(),
  ...rails(),
  ...cables(),
  ...fittings(),
  ...thrustPlate(),
  ...(garage === 'open' ? [] : [door()]),
  ...ARRAYS.at.map((angle) =>
    arrays === 'open' ? patch(arrayHole(angle)) : arrayDoor().rotateX(angle * DEG),
  ),
  ...(nose === 'open'
    ? dockingPort()
    : noseCover().map((part) => part.translate(LANDER.cover, 0, 0))),
];
