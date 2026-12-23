import { type BufferGeometry, SphereGeometry } from 'three';
import {
  bank,
  BLACK,
  blueCells,
  chance,
  COLD,
  copperBack,
  DARK,
  GREY,
  lamp,
  moved,
  NAVY,
  onGround,
  PALE,
  panes,
  pipe,
  RED,
  SOIL,
  WARM,
  wheel,
  bar,
} from '@/scene/moonBaseParts.ts';
import { shell } from '@/scene/moonBaseShips.ts';
import {
  both,
  box,
  crumpled,
  lathe,
  paint,
  sheet,
  solid,
  type Triple,
} from '@/scene/parts/craft.ts';

/**
 * Where people live and work in the Moon base, in m: x up from the ground, and the doors look along +z.
 *
 * - The habitation module that the Italian Space Agency and Thales Alenia Space build for NASA: a tank of metal on
 *   wheels, 6 m long and 3 m wide, 15 t, with two radiators like wings and a tall solar panel, for two people and 7 to
 *   30 days (europeanspaceflight.com, "Thales Program Manager Shares Italian Lunar Habitat Details").
 * - The inflatable house for four people and 28 days, with an airlock of cloth, is one of NASA's studies ("Inflatable
 *   Lunar Habitat", ntrs.nasa.gov/citations/20205008605). Its size and look here are made up.
 * - Landing pads made of tiles that a machine lays: NASA, technology.nasa.gov/patent/KSC-TOPS-89. Banks of dust around
 *   them, and roads and pads baked with microwaves: rdw.com, "Redwire's Innovative Construction Technology".
 * - Houses and halls that are printed from dust: nasa.gov, "NASA, ICON Advance Lunar Construction Technology for Moon
 *   Missions". What the halls look like is made up: SpaceX has only said that it wants factories on the Moon that make
 *   satellites (sec.gov, SpaceX's slides for investors of June 2026).
 */

/** Sizes of the module, m: half its length without the ends, its radius, and its middle above the ground. */
const MODULE = { half: 2.35, radius: 1.5, middle: 2.6 } as const;
/** Where the doors look, degrees from north over east, and its solar panel, which has to see the Sun. */
export const MODULE_LOOKS = 188;
const PANEL_LOOKS = 75;

/** Something round along z, with the middle of the module as its axis. */
const lying = (
  profile: readonly (readonly [number, number])[],
  color: Triple,
  sides: number,
  up: number = MODULE.middle,
): BufferGeometry =>
  lathe(profile, color, sides)
    .rotateY(-Math.PI / 2)
    .translate(up, 0, 0);
/** A plate on its side, between two places on z and two angles from the side upwards. */
const onSide = (
  side: 1 | -1,
  [from, to]: readonly [number, number],
  [low, high]: readonly [number, number],
  color: Triple,
): BufferGeometry => {
  const { radius, middle } = MODULE;
  const place = (z: number, a: number): Triple => [
    middle + (radius + 0.05) * Math.sin(a),
    side * (radius + 0.05) * Math.cos(a),
    z,
  ];
  const corners = [place(from, low), place(from, high), place(to, high), place(to, low)];
  return sheet(side > 0 ? corners : corners.reverse(), color);
};
const ITALY: readonly Triple[] = [[0.05, 0.5, 0.2], [0.95, 0.95, 0.95], RED];
const AMERICA: readonly Triple[] = [NAVY, RED, [0.95, 0.95, 0.95]];

export function habitationModule(): BufferGeometry[] {
  const { half, radius, middle } = MODULE;
  const end = half + 0.65;
  return [
    crumpled(
      lying(
        [
          [-end, 0.7],
          [-half - 0.35, 1.2],
          [-half, radius],
          [half, radius],
          [half + 0.35, 1.2],
          [end, 0.8],
        ],
        PALE,
        20,
      ),
      1.2,
      0.08,
      0.06,
    ),
    ...[-half, -half / 3, half / 3, half].map((z) =>
      lying(
        [
          [z - 0.07, radius + 0.06],
          [z + 0.07, radius + 0.06],
        ],
        GREY,
        20,
      ),
    ),
    // The hatch, a lamp above it, and a stair.
    pipe('z', 0.2, 2, [middle - 0.2, 0, end], [0.76, 0.77, 0.81], 14),
    box([1.5, 1, 0.08], [middle - 0.25, 0, end + 0.14], [0.5, 0.52, 0.57]),
    pipe('z', 0.05, 0.36, [middle + 0.1, 0, end + 0.2], WARM, 8),
    box([0.2, 1.4, 0.3], [middle + 1.05, 0, end], COLD),
    solid(
      [
        [1.6, 0.6, end + 0.2],
        [1.6, -0.6, end + 0.2],
        [1.45, 0.6, end + 0.2],
        [1.45, -0.6, end + 0.2],
        [0, 0.6, end + 2.2],
        [0, -0.6, end + 2.2],
      ],
      GREY,
    ),
    ...both((side) => [
      bar([2.5, side * 0.62, end + 0.2], [0.9, side * 0.62, end + 2.2], 0.07, PALE),
      bar([0, side * 0.62, end + 2.2], [0.9, side * 0.62, end + 2.2], 0.07, PALE),
      // Windows, with light behind them.
      ...[-1.5, 0, 1.5].map((z) =>
        onSide(side, [z - 0.34, z + 0.34], [0.12, 0.58], lamp(1.25, 1, 0.62)),
      ),
      // The flags of Italy and of the United States.
      ...(side > 0 ? ITALY : AMERICA).map((color, i) =>
        onSide(side, [-1 + 0.24 * i, -0.76 + 0.24 * i], [-0.34, -0.06], color),
      ),
      ...[-1.75, 1.75].flatMap((z) => [
        ...wheel(1.1, 0.42, [side * 1.5, z], true),
        bar([1.5, side * 0.9, z], [0.55, side * 1.4, z], 0.22, GREY),
      ]),
      // The radiators, spread like wings.
      box([0.06, 1.7, 3.8], [0, 0, 0], [0.96, 0.96, 0.98])
        .rotateZ(side * 0.5)
        .translate(middle + 1.55, side * 1.75, 0),
      ...[-1.3, 1.3].map((z) =>
        bar([middle + 1.1, side * 1, z], [middle + 1.5, side * 1.75, z], 0.12, GREY),
      ),
    ]),
    box([0.4, 1.3, 4.6], [0.95, 0, 0], DARK),
    bar([middle + 1.4, 0.4, -2.1], [middle + 3, 0.4, -2.1], 0.08, GREY),
    box([0.24, 0.24, 0.24], [middle + 3.1, 0.4, -2.1], lamp(1.2, 0.25, 0.15)),
  ];
}

/** Banks of dust around the module and bags of dust on its roof, against radiation, and its solar panel, which rises. */
export function moduleCover(): BufferGeometry[] {
  const { half, radius, middle } = MODULE;
  const out = radius + 2.5;
  const line = Array.from({ length: 17 }, (_, i) => {
    // Along one side, around the back, and along the other side.
    const s = i / 16;
    const wobble = 0.35 * Math.sin(i * 2.1);
    if (s < 0.3) return [out + wobble, half + 1 - (s / 0.3) * (2 * half)] as const;
    if (s > 0.7) return [-out + wobble, half + 1 - ((1 - s) / 0.3) * (2 * half)] as const;
    const a = ((s - 0.3) / 0.4) * Math.PI;
    return [out * Math.cos(a) + wobble, 1 - half - 2.7 * Math.sin(a)] as const;
  });
  const bags = [-1, 0, 1].flatMap((row) =>
    Array.from({ length: 6 }, (_, i) => {
      const angle = row * 0.42 + 0.03 * chance(i);
      const r = radius + 0.26;
      const tone = 0.95 + 0.35 * chance(i * 3 + row);
      const color: Triple = [SOIL[0] * tone, SOIL[1] * tone, SOIL[2] * tone * 0.96];
      return box([0.42, 0.72, 0.66], [0, 0, 0], color)
        .rotateZ(-angle)
        .translate(
          middle + r * Math.cos(angle),
          r * Math.sin(angle),
          -half + 0.5 + i * 0.74 + (row ? 0.2 : 0),
        );
    }),
  );
  const roof = middle + radius;
  return [
    bank(line, 2.2, 4.4),
    ...bags,
    ...moved(
      [
        panes([1, 6.4], [-1.7, 1.7], [6, 4], blueCells, copperBack),
        bar([-0.6, 0, -0.08], [6.5, 0, -0.08], 0.2, PALE),
        bar([1, -1.7, 0], [1, 1.7, 0], 0.16, PALE),
        bar([6.4, -1.7, 0], [6.4, 1.7, 0], 0.16, PALE),
      ],
      [roof, 0, half - 0.35],
      PANEL_LOOKS - MODULE_LOOKS,
    ),
  ];
}

/** A house of strong cloth, which is blown up when it stands: a core of metal, and rings of straps around it. */
export function inflatable(): BufferGeometry[] {
  const [radius, high] = [4.1, 8.4];
  const sides = 20;
  const cloth = lathe(
    [
      [0.7, 1.9],
      [0.95, 3.1],
      [1.7, 3.85],
      [2.6, radius],
      [4.2, radius * 1.02],
      [5.8, radius],
      [6.9, 3.7],
      [7.8, 2.7],
      [high, 1.5],
    ],
    [0.93, 0.92, 0.88],
    sides,
  );
  const straps = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return shell(
      [2.4, 6.1],
      [radius + 0.07, radius + 0.07],
      [a - 0.03, a + 0.03],
      1,
      [0.62, 0.6, 0.56],
    );
  });
  const window = (a: number, x: number) => [
    shell([x - 0.62, x + 0.62], [radius + 0.1, radius + 0.1], [a - 0.2, a + 0.2], 3, GREY),
    shell(
      [x - 0.46, x + 0.46],
      [radius + 0.14, radius + 0.14],
      [a - 0.15, a + 0.15],
      3,
      lamp(1.3, 1, 0.58),
    ),
  ];
  return [
    crumpled(cloth, 2.4, 0.07, 0.05),
    ...straps,
    ...[2.4, 4.2, 6].map((x) =>
      shell(
        [x, x + 0.14],
        [radius + 0.1, radius + 0.1],
        [0, 2 * Math.PI],
        sides,
        [0.62, 0.6, 0.56],
      ),
    ),
    ...[0.7, 1.75, 2.8, 3.8, 4.9].flatMap((a, i) => window(a, i % 2 ? 5.1 : 3.3)),
    // The core, with lamps and antennas on top.
    pipe('x', 0.6, 3.2, [high + 0.1, 0, 0], GREY, 16),
    ...[0, 1, 2, 3].map((k) => {
      const a = (k * Math.PI) / 2 + 0.6;
      return box([0.3, 0.5, 0.3], [high + 0.5, 1.4 * Math.sin(a), 1.4 * Math.cos(a)], COLD);
    }),
    bar([high, 0, 0], [high + 2.6, 0, 0], 0.09, GREY),
    box([0.24, 0.24, 0.24], [high + 2.7, 0, 0], lamp(1.2, 0.25, 0.15)),
    pipe('x', 1.5, 3.6, [0.25, 0, 0], DARK, 16),
    // Its airlock.
    crumpled(
      lathe(
        [
          [3.4, 1.35],
          [6.4, 1.35],
          [6.6, 1],
          [6.6, 0],
        ],
        PALE,
        16,
      )
        .rotateY(-Math.PI / 2)
        .translate(1.75, 0, 0),
      0.8,
      0.08,
      0.06,
    ),
    box([1.8, 1.1, 0.08], [1.55, 0, 6.64], [0.5, 0.52, 0.57]),
    pipe('z', 0.05, 0.4, [2, 0, 6.7], WARM, 12),
    box([0.2, 1.4, 0.24], [3, 0, 6.5], COLD),
    box([0.3, 1.8, 1.6], [0.12, 0, 7.4], GREY),
  ];
}

/** A tank that lies on two feet, for oxygen, water or fuel. */
export function tank(long: number, wide: number, color: Triple): BufferGeometry[] {
  const [half, r] = [long / 2, wide / 2];
  const up = r + 0.6;
  const band = (z: number, wider: number, tone: Triple) =>
    lying(
      [
        [z - 0.15, r + wider],
        [z + 0.15, r + wider],
      ],
      tone,
      14,
      up,
    );
  return [
    lying(
      [
        [-half - 0.45 * r, 0],
        [-half - 0.32 * r, 0.6 * r],
        [-half, r],
        [half, r],
        [half + 0.32 * r, 0.6 * r],
        [half + 0.45 * r, 0],
      ],
      color,
      14,
      up,
    ),
    ...[-0.6, 0.6].flatMap((s) => [
      box([up + 0.6, wide * 0.8, 0.35], [(up - 0.2) / 2 - 0.3, 0, s * half], GREY),
      band(s * half, 0.05, GREY),
    ]),
    band(0, 0.04, NAVY),
  ];
}

/**
 * A landing pad: hardened tiles in rings around a cross, with lamps along the edge. The ground is not level so far
 * out, so it is a thick plate.
 */
export function landingPad(radius: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    lathe(
      [
        [-1.6, radius + 1.8],
        [0.1, radius],
        [0.12, 0],
      ],
      onGround(0.3),
      32,
    ),
  ];
  const rings = 4;
  for (let r = 0; r < rings; r++) {
    const [from, to] = [
      radius * (0.06 + (0.9 * r) / rings),
      radius * (0.04 + (0.9 * (r + 1)) / rings),
    ];
    const count = 8 + 6 * r;
    for (let i = 0; i < count; i++) {
      const [a, b] = [i + 0.04, i + 0.96].map((k) => (k * 2 * Math.PI) / count);
      const tone = 0.46 + 0.12 * chance(r * 50 + i);
      const at = (d: number, angle: number): Triple => [
        0.22,
        d * Math.sin(angle),
        d * Math.cos(angle),
      ];
      parts.push(sheet([at(from, b), at(to, b), at(to, a), at(from, a)], onGround(tone)));
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    parts.push(
      box(
        [0.7, 0.7, 0.7],
        [0.5, radius * 0.985 * Math.sin(a), radius * 0.985 * Math.cos(a)],
        i % 4 ? COLD : lamp(1.3, 0.4, 0.15),
      ),
    );
  }
  return parts;
}
/** The bank around a pad, against stones that the engines throw. It is open where the road comes in. */
export function padBank(radius: number, opening: number): BufferGeometry[] {
  const count = 26;
  const line = Array.from({ length: count }, (_, i) => {
    const a = opening + 0.32 + ((2 * Math.PI - 0.64) * i) / (count - 1);
    const r = radius + 7 + 1.4 * Math.sin(a * 3);
    return [r * Math.sin(a), r * Math.cos(a)] as const;
  });
  return [bank(line, 3.6, 8.5)];
}

/** Sizes of a factory hall, m. */
export const HALL = { long: 58, wide: 24, high: 12.5 } as const;
/** A factory hall, printed from dust by robots: a long arch with ribs, open to the front, with light inside. */
export function hall(seed: number): BufferGeometry[] {
  const { long, wide, high } = HALL;
  const arch = (i: number, steps: number, out = 0): readonly [number, number] => {
    const a = (i / steps - 0.5) * Math.PI;
    return [Math.cos(a) ** 0.75 * (high + out), Math.sin(a) * (wide / 2 + out)];
  };
  const parts: BufferGeometry[] = [];
  const [steps, bays] = [10, 8];
  for (let bay = 0; bay < bays; bay++) {
    const [z, next] = [bay, bay + 1].map((k) => (k / bays - 0.5) * long);
    for (let i = 0; i < steps; i++) {
      const [[x, y], [x2, y2]] = [arch(i, steps), arch(i + 1, steps)];
      const tone = 0.42 + 0.1 * chance(seed * 97 + bay * 13 + i);
      // The layers of the printer show as bands.
      parts.push(
        sheet(
          [
            [x, y, z],
            [x, y, next],
            [x2, y2, next],
            [x2, y2, z],
          ],
          [tone, tone * 0.985, tone * 0.96],
        ),
      );
    }
    for (let i = 0; i < steps; i++) {
      const [[x, y], [x2, y2]] = [arch(i, steps, 0.35), arch(i + 1, steps, 0.35)];
      parts.push(bar([x, y, z], [x2, y2, z], 0.8, [0.6, 0.6, 0.6], 3));
    }
    // Windows in the roof.
    if (bay % 2 === 0) {
      const [x, y] = arch(steps * 0.72, steps, 0.12);
      const [x2, y2] = arch(steps * 0.8, steps, 0.12);
      for (const side of [1, -1]) {
        parts.push(
          sheet(
            [
              [x, side * y, z + 1.4],
              [x, side * y, next - 1.4],
              [x2, side * y2, next - 1.4],
              [x2, side * y2, z + 1.4],
            ],
            lamp(0.95, 0.85, 0.62),
          ),
        );
      }
    }
  }
  // Both ends: a wall with a wide gate that is lit from inside.
  for (const side of [1, -1]) {
    const z = (side * long) / 2;
    const wall = Array.from({ length: steps + 1 }, (_, i): Triple => {
      const [x, y] = arch(i, steps);
      return [x, y, z];
    });
    parts.push(sheet(side > 0 ? wall : [...wall].reverse(), [0.4, 0.4, 0.41]));
    parts.push(
      box([7, 11, 0.2], [3.5, 0, z + side * 0.06], lamp(0.8, 0.72, 0.5)),
      box([7.4, 0.5, 0.5], [3.7, 5.8, z + side * 0.2], GREY),
      box([7.4, 0.5, 0.5], [3.7, -5.8, z + side * 0.2], GREY),
      box([0.5, 12, 0.6], [7.5, 0, z + side * 0.2], [0.7, 0.71, 0.74]),
      box([0.5, 7, 0.5], [8.6, 0, z + side * 0.4], COLD),
      // What is made there stands in the light.
      box([3, 2.4, 0.2], [1.5, -2.6, z + side * 0.3], BLACK),
      box([4.4, 1.6, 0.2], [2.2, 2.4, z + side * 0.3], DARK),
    );
  }
  // Radiators on the roof.
  for (const z of [-0.3, 0.02, 0.34]) {
    parts.push(
      ...moved(
        [
          box([4.6, 0.16, 8], [high + 2.4, 0, z * long], [0.92, 0.92, 0.95]),
          bar([high - 0.4, 0, z * long - 3], [high + 0.6, 0, z * long - 3], 0.3, GREY),
          bar([high - 0.4, 0, z * long + 3], [high + 0.6, 0, z * long + 3], 0.3, GREY),
        ],
        [0, 0, 0],
      ),
    );
  }
  return parts;
}

/** A round tank for gas, white and with a ring of lamps, on short legs. */
export const ball = (wide: number, color: Triple): BufferGeometry[] => [
  paint(new SphereGeometry(wide / 2, 12, 8), color, [wide / 2 + 1.2, 0, 0]),
  ...[0, 1, 2, 3].map((k) => {
    const a = (k * Math.PI) / 2 + 0.78;
    const [y, z] = [Math.sin(a) * wide * 0.4, Math.cos(a) * wide * 0.4];
    return bar([wide / 2 + 0.6, y, z], [-0.5, y * 1.15, z * 1.15], 0.3, GREY);
  }),
];

/** A round house, printed from dust in layers, with lit windows and a door. Robots build it while nobody is there. */
export function printedHouse(seed: number, wide = 13): BufferGeometry[] {
  const layers = 9;
  const profile = (i: number): readonly [number, number] => {
    const s = i / layers;
    return [7.2 * s - 0.4, (wide / 2) * Math.sqrt(1 - (0.86 * s) ** 2.4)];
  };
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < layers; i++) {
    const [[x, r], [x2, r2]] = [profile(i), profile(i + 1)];
    const tone = 0.42 + 0.07 * (i % 2) + 0.05 * chance(seed * 9 + i);
    parts.push(
      shell([x, x2], [r + 0.12, r2 + 0.12], [0, 2 * Math.PI], 20, [
        tone,
        tone * 0.985,
        tone * 0.96,
      ]),
    );
  }
  const [top, last] = profile(layers);
  return [
    ...parts,
    pipe('x', 0.7, 2 * last, [top, 0, 0], GREY, 16),
    box([0.4, 0.4, 0.4], [top + 0.6, 0, 0], COLD),
    ...[0.9, 1.9, 3.1, 4.4, 5.4].map((a) =>
      shell([2.4, 3.7], [wide * 0.492, wide * 0.474], [a - 0.13, a + 0.13], 2, lamp(1.25, 1, 0.6)),
    ),
    pipe('z', 4, 3.2, [1.3, 0, wide / 2 + 0.6], [0.5, 0.49, 0.48], 14),
    box([2, 1.3, 0.1], [1.2, 0, wide / 2 + 2.65], lamp(1, 0.85, 0.55)),
    box([0.24, 1.8, 0.3], [2.7, 0, wide / 2 + 2.7], COLD),
  ];
}
