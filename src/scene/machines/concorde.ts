import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import {
  cover,
  frame,
  type MachineGeometry,
  oval,
  painted,
  pair,
  type Section,
  skin,
  straight,
  stripe,
  type Surface,
  wing,
} from '@/scene/machines/shapes.ts';
import { box, build, lathe, sheet, type Triple } from '@/scene/parts/craft.ts';

/**
 * Concorde of British Airways in metres, as it flew at Mach 2: nose straight, visor up, wheels in. x is the way ahead.
 * Sizes: British Airways, "Celebrating Concorde" (62.1 m long, 25.5 m wide, 11.3 m high) and Smithsonian National Air
 * and Space Museum, "Concorde, Fox Alpha, Air France" (wings of 358.22 square metres). The published height counts from
 * the ground to the fin of an aircraft on its wheels. The rest is drawn after pictures, with the paint of the 1990s.
 */

const LENGTH = 62.1;
const HALF_SPAN = 25.5 / 2;
/** Places along the aircraft are counted from the tip of the nose. */
const at = (station: number): number => LENGTH / 2 - station;

const WHITE: Triple = [0.88, 0.89, 0.93];
const PALE: Triple = [0.72, 0.75, 0.81];
const LINE: Triple = [0.5, 0.54, 0.62];
const NAVY: Triple = [0.1, 0.15, 0.42];
const RED: Triple = [0.88, 0.12, 0.14];
const GLASS: Triple = [0.12, 0.15, 0.22];
const DARK: Triple = [0.1, 0.1, 0.12];
const METAL: Triple = [0.55, 0.52, 0.5];
const BURNT: Triple = [0.36, 0.33, 0.32];

const bodyWide = wayThrough([
  [0, 0],
  [0.6, 0.05],
  [1.4, 0.19],
  [2.5, 0.39],
  [4, 0.63],
  [6, 0.9],
  [8, 1.11],
  [10, 1.27],
  [12.5, 1.39],
  [15.5, 1.44],
  [44, 1.44],
  [48, 1.4],
  [51, 1.27],
  [54, 1.03],
  [57, 0.7],
  [59.5, 0.4],
  [61.6, 0.12],
  [62.3, 0],
]);
const bodyTop = wayThrough([
  [0, -0.64],
  [0.6, -0.58],
  [1.4, -0.4],
  [2.5, -0.15],
  [4, 0.17],
  [6, 0.58],
  [8, 1.02],
  [10, 1.34],
  [12.5, 1.56],
  [15.5, 1.66],
  [46, 1.66],
  [51, 1.6],
  [54, 1.51],
  [57, 1.37],
  [59.5, 1.2],
  [61.6, 1],
  [62.3, 0.9],
]);
const bodyBottom = wayThrough([
  [0, -0.66],
  [0.6, -0.68],
  [1.4, -0.78],
  [2.5, -0.91],
  [4, -1.07],
  [6, -1.24],
  [8, -1.38],
  [10, -1.49],
  [12.5, -1.6],
  [15.5, -1.66],
  [44, -1.66],
  [48, -1.59],
  [50, -1.42],
  [52, -1.1],
  [54, -0.66],
  [57, 0],
  [59.5, 0.47],
  [61.6, 0.8],
  [62.3, 0.88],
]);

const RADIAN = Math.PI / 180;
/** The outline of the body at a station, by the angle in degrees from the left over the top. */
const ringAt = (station: number) => {
  const [x, wide] = [at(station), bodyWide(station)];
  const [top, bottom] = [bodyTop(station), bodyBottom(station)];
  return (degrees: number, lift: number): Triple => [
    x,
    (wide + lift) * Math.cos(degrees * RADIAN),
    (top + bottom) / 2 + ((top - bottom) / 2 + lift) * Math.sin(degrees * RADIAN),
  ];
};
const body: Surface = (station, degrees, lift) => ringAt(station)(degrees, lift);
/** On one side of the body, by the height. */
const flank =
  (side: 1 | -1): Surface =>
  (station, z, lift) => {
    const [top, bottom] = [bodyTop(station), bodyBottom(station)];
    const degrees = Math.asin((2 * z - top - bottom) / (top - bottom)) / RADIAN;
    return body(station, side === 1 ? degrees : 180 - degrees, lift);
  };
/** Under the body, by the place across it. */
const belly: Surface = (station, y, lift) =>
  body(station, -Math.acos(y / bodyWide(station)) / RADIAN, lift);

/** A dark blue band with a red line above it, as angles down from the middle of the side. */
const BAND = { top: -8, line: -12, bottom: -27, from: 9.4, to: 58 };
const BODY_SEAMS = [3.1, 7.3, 22, 47];

/** The long thin tube, from the needle nose to the tail that points up a little. */
function tube(): BufferGeometry {
  const left = [-72, -56, -41, BAND.bottom, BAND.line, BAND.top, 2, 13, 25, 38, 52, 66, 78];
  const around = [...left, 90, ...left.map((angle) => 180 - angle).reverse(), 270];
  const stations = [
    ...[0.55, 0.9, 1.4, 1.9, 2.5, 3.6, 4.4, 5.2, 6, 6.7, 8, 8.7, BAND.from, 10.2, 11.2],
    ...[12.4, 13.6, 15.5, 30, 38, 44, 45.5, 48.5, 50, 51.5, 53, 54.5, 56, 57, BAND.to],
    ...[59, 60, 61, 61.6, LENGTH],
    ...BODY_SEAMS.flatMap((seam) => [seam - 0.03, seam + 0.03]),
  ];
  const sections = stations.map((station): Section => {
    const ring = ringAt(station);
    const outline = around.map((angle) => {
      const [, y, z] = ring(angle, 0.01);
      return [y, z] as const;
    });
    return { x: at(station), outline };
  });
  return skin(sections, (x, y, z) => {
    const station = at(x);
    if (BODY_SEAMS.some((seam) => Math.abs(station - seam) < 0.03)) return LINE;
    // The cover of the radar is a little darker.
    if (station < 3.1) return PALE;
    if (station < BAND.from || station > BAND.to || z > 0.9) return WHITE;
    const [top, bottom] = [bodyTop(station), bodyBottom(station)];
    const up = (2 * z - top - bottom) / (top - bottom);
    const degrees = Math.atan2(up, Math.abs(y) / bodyWide(station)) / RADIAN;
    if (degrees > BAND.top || degrees < BAND.bottom) return WHITE;
    return degrees > BAND.line ? RED : NAVY;
  });
}

/** Panes on the body between two stations, with angles at the front and at the rear. */
function pane(
  [front, rear]: readonly [number, number],
  low: readonly [number, number],
  high: readonly [number, number],
): BufferGeometry {
  const steps = [0, 0.33, 0.67, 1];
  return cover(
    (s, t, lift) => {
      const bottom = low[0] + (low[1] - low[0]) * s;
      const top = high[0] + (high[1] - high[0]) * s;
      return body(front + (rear - front) * s, bottom + (top - bottom) * t, lift);
    },
    steps,
    steps,
    GLASS,
    0.022,
  );
}

/** The glass visor over the cockpit, and the side windows behind it. */
const windscreen = (): BufferGeometry[] => [
  ...pair(pane([5.75, 7.15], [66, 60], [87, 87])),
  ...pair(pane([5.95, 7.15], [44, 33], [62, 56])),
  ...pair(pane([7.45, 8.05], [38, 34], [62, 58])),
  ...pair(pane([8.15, 8.75], [33, 30], [56, 50])),
  ...pair(pane([8.85, 9.4], [29, 27], [48, 42])),
];

/** Doors on both sides, from their front to their rear. */
const DOORS: readonly (readonly [number, number])[] = [
  [10.55, 11.3],
  [24.1, 24.85],
  [40.4, 41.1],
];

/** Rows of very small windows, each 14 cm wide, as one mesh for a side. */
function windows(): BufferGeometry {
  const stations = Array.from({ length: 67 }, (_, k) => 12.1 + 0.51 * k).filter((station) =>
    DOORS.every(([from, to]) => station < from - 0.2 || station > to + 0.2),
  );
  const side = flank(1);
  const places = stations.flatMap((station) =>
    [
      [-0.07, 0.36],
      [0.07, 0.36],
      [0.07, 0.56],
      [-0.07, 0.56],
    ].map(([along, z]) => side(station + along, z, 0.025)),
  );
  const index = stations.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => 4 * i + k));
  return painted(places, index, GLASS);
}

/** Letters as lines through places on a grid. Each place is a column, from 0 on, and a row, from 0 to 6. */
const LETTERS: Record<string, string> = {
  A: '00 26 40, 12 32',
  B: '00 06 36 45 44 33 03, 33 42 41 30 00',
  H: '00 06, 40 46, 03 43',
  I: '00 06',
  R: '00 06 36 45 44 33 03, 23 40',
  S: '45 36 16 05 04 13 33 42 41 30 10 01',
  T: '06 46, 26 20',
  W: '06 10 36 50 66',
  Y: '06 23 46, 23 20',
};
const [COLUMN, ROW] = [0.092, 0.087];

/** The name above the windows. It reads from the left on both sides. */
function lettering(side: 1 | -1): BufferGeometry[] {
  const [low, front, rear] = [0.8, 12.3, 19.9];
  let start = 0;
  return [...'BRITISH AIRWAYS'].flatMap((letter) => {
    if (letter === ' ') {
      start += 3 * COLUMN;
      return [];
    }
    const lines = LETTERS[letter].split(', ').map((line) => line.split(' '));
    const from = start;
    start += COLUMN * (1.7 + Math.max(...lines.flat().map((place) => Number(place[0]))));
    return lines.map((line) => {
      const points = line.map((place) => {
        const along = from + COLUMN * Number(place[0]);
        return [side === 1 ? front + along : rear - along, low + ROW * Number(place[1])] as const;
      });
      return stripe(flank(side), points, 0.085, NAVY, 0.2, 0.025);
    });
  });
}

const bodyDetails = (): BufferGeometry[] => [
  ...lettering(1),
  ...lettering(-1),
  ...pair(
    mergeGeometries([
      windows(),
      ...DOORS.flatMap((door) => frame(flank(1), door, [-0.42, 1.12], 0.05, LINE)),
    ]),
  ),
  // Doors of the nose wheels, and the small wheels under the tail.
  ...frame(belly, [17.3, 21], [-0.45, 0.45], 0.05, LINE),
  straight(belly, [17.3, 0], [21, 0], 0.05, LINE),
  blister([53.4, 0, -0.62], 2.6, 0.42, 0.36, WHITE),
  // Two small ledges below the cockpit, which keep the air on the fin when it flies slowly.
  ...pair(
    wing(
      [
        { at: [at(7.7), 0.98, -0.42], chord: 1.5, thick: 0.05 },
        { at: [at(8.4), 1.4, -0.44], chord: 0.75, thick: 0.03 },
      ],
      PALE,
    ),
  ),
  // The probe in the tip of the nose.
  lathe(
    [
      [at(0.6), 0.055],
      [at(0.15), 0.03],
      [at(0), 0],
    ],
    METAL,
    10,
  ).translate(0, 0, bodyTop(0)),
];

/** A smooth bump with a point at both ends, for example over a jack. */
function blister(
  [station, y, z]: Triple,
  long: number,
  wide: number,
  high: number,
  color: Triple,
): BufferGeometry {
  const sections = [
    [-0.5, 0.05],
    [-0.3, 0.75],
    [-0.05, 1],
    [0.25, 0.7],
    [0.5, 0.05],
  ].map(([share, size]) =>
    oval({ x: at(station + share * long), y, z, wide: wide * size, high: high * size }, 10),
  );
  return skin(sections, color);
}

/** Front edge of the left wing: the station for a place along y. The famous line, bent both ways like an S. */
const wingFront = wayThrough([
  [0.9, 18.9],
  [1.2, 20.1],
  [1.5, 21.3],
  [2, 23.95],
  [2.6, 27.05],
  [3.4, 30.4],
  [4.3, 33.35],
  [5.4, 36.1],
  [7, 39.05],
  [8.9, 41.85],
  [10.8, 44.55],
  [11.8, 46.15],
  [12.35, 47.3],
  [12.65, 48.3],
  [HALF_SPAN, 49.1],
  [HALF_SPAN + 0.02, 49.6],
]);
const wingBack = (y: number): number => 49.9 - 0.06 * Math.max(0, y - 7.4);

/** A side of the thin wing, 1 for above and -1 for below. It is bent down in front, and more so outside. */
const wingSide =
  (side: 1 | -1): Surface =>
  (station, y, lift) => {
    const [front, rear] = [wingFront(y), wingBack(y)];
    const chord = rear - front;
    const share = Math.min(1, Math.max(0, (station - front) / chord));
    const end = Math.sqrt(Math.min(1, Math.max(0, HALF_SPAN - y) / 0.25));
    const thick = (0.012 + 0.0135 * chord) * (4 * share * (1 - share)) ** 0.85 * end;
    const camber = 0.42 * (1 - share) ** 2 * Math.min(1, Math.max(0, (y - 1.5) / 7));
    const middle = -0.6 - 0.022 * (station - 21) - 0.3 * (y / HALF_SPAN) ** 2 - camber;
    return [at(station), y, middle + side * (thick + lift)];
  };
const wingTop = wingSide(1);
const wingBelow = wingSide(-1);

const RIBS = [
  0.4, 1.2, 1.45, 1.75, 2.15, 2.65, 3.25, 3.9, 4.6, 5.4, 6.2, 7, 7.9, 8.8, 9.7, 10.6, 11.3, 11.8,
  12.15, 12.4, 12.57, 12.68, 12.73, 12.75,
];
const SHARES = [0, 0.012, 0.045, 0.1, 0.18, 0.28, 0.4, 0.53, 0.66, 0.79, 0.9, 1];

const wingSkin = (surface: Surface, color: Triple): BufferGeometry =>
  cover(
    (share, y, lift) => {
      const front = wingFront(y);
      return surface(front + share * (wingBack(y) - front), y, lift);
    },
    SHARES,
    RIBS,
    color,
  );

/** The outer end of a line across the wing: the front edge at a station. */
function edgeAt(station: number): number {
  let [low, high] = [1.2, HALF_SPAN];
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (wingFront(middle) < station) low = middle;
    else high = middle;
  }
  return low;
}

/** Three flaps on the back edge of each side: one inside of the engines, and two outside. */
const flapLines = (surface: Surface): BufferGeometry[] => [
  straight(surface, [47.7, 1.3], [47.7, 4.1], 0.07, LINE),
  straight(surface, [47.7, 7.4], [47.75, 12.45], 0.07, LINE),
  ...[4.1, 7.4, 9.9].map((y) => straight(surface, [47.7, y], [49.8, y], 0.07, LINE)),
];

const wingLines = (): BufferGeometry[] => [
  ...flapLines(wingTop),
  ...flapLines(wingBelow),
  ...[29, 34, 38.5, 43].map((station) =>
    straight(wingTop, [station, 1.4], [station, edgeAt(station) - 0.25], 0.05, LINE),
  ),
  ...[29, 34].map((station) =>
    straight(wingBelow, [station, 1.4], [station, edgeAt(station) - 0.25], 0.05, LINE),
  ),
  straight(wingTop, [38.5, 6.1], [47.7, 6.1], 0.05, LINE),
  straight(wingTop, [43, 9.1], [47.7, 9.1], 0.05, LINE),
  // Doors of the main wheels, which fold in towards the body.
  ...frame(wingBelow, [35.2, 38.6], [1.7, 3.9], 0.06, LINE),
  // Jacks that move the flaps.
  ...[2.7, 8.2, 9.2, 10.6, 11.4].map((y) =>
    blister([47.6, y, wingBelow(47.6, y, 0.04)[2]], 1.9, 0.2, 0.26, PALE),
  ),
];

/** The housing of two engines under the left wing. */
const POD = { inner: 4.15, outer: 7.35, middle: 5.75, top: -1.5, bottom: -3 };
const POD_FRONT = 39.9;
/** How much farther back the lower lip of the intakes is than their roof. */
const RAKE = 1.1;

/** A box with round corners, seen from the front. */
function roundBox(x: number, wide: number, top: number, bottom: number, radius: number): Section {
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  const outline = corners.flatMap(([right, up], i) =>
    [0, 1, 2, 3].map((k) => {
      const angle = (i + k / 3) * (Math.PI / 2);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      return [
        POD.middle + right * (wide / 2 - radius) + radius * cos,
        (up > 0 ? top - radius : bottom + radius) + radius * sin,
      ] as const;
    }),
  );
  return { x, outline };
}

/** Cuts the front of the intakes at a slant. */
function slanted(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const station = at(position.getX(i));
    const near = Math.min(1, Math.max(0, 1 - (station - POD_FRONT) / 3.4));
    const down = (POD.top - position.getZ(i)) / (POD.top - POD.bottom);
    position.setX(i, position.getX(i) - RAKE * near * down);
  }
  return geometry;
}

const POD_SEAMS = [42.6, 45.2, 47.3];

/** Two square intakes side by side, each with a ramp in its roof, in front of the dark inside. */
function intakes(): BufferGeometry[] {
  const half = 0.035;
  const ducts = [
    [POD.inner, POD.middle - half],
    [POD.middle + half, POD.outer],
  ].flatMap(([y0, y1]) => {
    const ring = (station: number, top: number, side: number): Section => ({
      x: at(station),
      outline: [
        [y0 + side, POD.bottom + side],
        [y1 - side, POD.bottom + side],
        [y1 - side, top],
        [y0 + side, top],
      ],
    });
    return [
      skin(
        [
          ring(POD_FRONT, POD.top, 0),
          ring(POD_FRONT + 1.3, POD.top - 0.14, 0.06),
          ring(POD_FRONT + 2.6, POD.top - 0.4, 0.08),
          ring(POD_FRONT + 3.6, POD.top - 0.3, 0.08),
        ],
        (x) => (at(x) < POD_FRONT + 1.3 ? METAL : at(x) < POD_FRONT + 2.6 ? BURNT : DARK),
        { smooth: false, closed: false },
      ),
      box(
        [0.04, y1 - y0 - 0.12, POD.top - POD.bottom - 0.3],
        [at(POD_FRONT + 3.55), (y0 + y1) / 2, (POD.top + POD.bottom) / 2 - 0.1],
        DARK,
      ),
    ];
  });
  // The edge of the wall between them stands out a little.
  const edge = box(
    [0.45, 0.1, POD.top - POD.bottom - 0.04],
    [at(POD_FRONT), POD.middle, (POD.top + POD.bottom) / 2],
    PALE,
  );
  return [...ducts, edge].map(slanted);
}

/** One nozzle: a short tube with two lids, which close behind the jet to brake after the landing. */
function nozzle(y: number): BufferGeometry[] {
  const z = -1.86;
  const ring = (station: number, radius: number) =>
    oval({ x: at(station), y, z, wide: 2 * radius, high: 2 * radius }, 24);
  return [
    skin(
      [
        ring(45.6, 0.56),
        ring(46.6, 0.68),
        ring(47.7, 0.74),
        ring(48.95, 0.77),
        ring(49.02, 0.77),
        ring(49.9, 0.755),
        ring(50.95, 0.67),
      ],
      (x, py, pz) => {
        const station = at(x);
        if (station > 48.95 && station < 49.02) return DARK;
        // In front of the lids it is part of the wing.
        if (station < 48.95) return WHITE;
        const beside = Math.abs(pz - z) < 0.18;
        return beside ? BURNT : Math.abs(py - y) < 0.18 ? PALE : METAL;
      },
      { closed: false },
    ),
    lathe(
      [
        [at(50.95), 0.67],
        [at(50.3), 0.6],
        [at(49.4), 0.62],
      ],
      BURNT,
      24,
    ).translate(0, y, z),
    // The inner nozzle, deep inside.
    lathe(
      [
        [at(49.4), 0.62],
        [at(49.85), 0.46],
        [at(49.4), 0.42],
        [at(49.1), 0.2],
        [at(49.3), 0],
      ],
      [0.24, 0.2, 0.19],
      24,
    ).translate(0, y, z),
  ];
}

/** On the floor of the housing, by the place across it. */
const podFloor: Surface = (station, y, lift) => [at(station), y, POD.bottom - lift];

const engines = (): BufferGeometry[] => [
  slanted(
    skin(
      [
        roundBox(at(POD_FRONT), 3.2, POD.top, POD.bottom, 0.01),
        roundBox(at(40.7), 3.21, POD.top + 0.01, POD.bottom, 0.04),
        roundBox(at(41.5), 3.23, -1.44, POD.bottom, 0.12),
        ...[42.57, 42.63].map((station) => roundBox(at(station), 3.24, -1.3, POD.bottom, 0.22)),
        ...[45.17, 45.23].map((station) => roundBox(at(station), 3.24, -1.26, POD.bottom, 0.26)),
        ...[47.27, 47.33].map((station) =>
          roundBox(at(station), 3.24, -1.24, POD.bottom + 0.06, 0.4),
        ),
        roundBox(at(48.3), 3.2, -1.26, POD.bottom + 0.25, 0.6),
      ],
      (x) => (POD_SEAMS.some((seam) => Math.abs(at(x) - seam) < 0.03) ? LINE : PALE),
      { closed: false },
    ),
  ),
  // It ends between the nozzles.
  skin(
    [
      roundBox(at(48.3), 3.2, -1.26, POD.bottom + 0.25, 0.6),
      roundBox(at(48.8), 3.1, -1.28, POD.bottom + 0.34, 0.66),
    ],
    BURNT,
  ),
  ...intakes(),
  ...nozzle(5.05),
  ...nozzle(6.45),
  // Doors below the engines, and two vents in front of them.
  straight(podFloor, [42.7, POD.middle], [47.1, POD.middle], 0.06, LINE, 5),
  ...[POD.inner + 0.75, POD.outer - 0.75].map((y) =>
    sheet(
      [
        [at(41.8), y - 0.2, POD.bottom - 0.02],
        [at(41.8), y + 0.2, POD.bottom - 0.02],
        [at(42.3), y + 0.2, POD.bottom - 0.02],
        [at(42.3), y - 0.2, POD.bottom - 0.02],
      ],
      BURNT,
    ),
  ),
];

/** The fin, by the height: its front edge runs out into the back of the body. */
const FIN_TOP = 6.78;
const finFront = wayThrough([
  [1, 41.6],
  [1.5, 43.4],
  [1.8, 45],
  [2.3, 46.6],
  [3, 48.1],
  [4, 49.95],
  [5, 51.8],
  [6, 53.6],
  [6.45, 54.5],
  [6.68, 55.2],
  [FIN_TOP, 55.9],
  [FIN_TOP + 0.02, 56.3],
]);
const finBack = (z: number): number => 56.5 + 0.27 * (z - 1.4);

const fin: Surface = (station, z, lift) => {
  const [front, rear] = [finFront(z), finBack(z)];
  const share = Math.min(1, Math.max(0, (station - front) / (rear - front)));
  const end = Math.sqrt(Math.min(1, Math.max(0, FIN_TOP - z) / 0.12));
  const thick = (0.02 + 0.0125 * (rear - front)) * (4 * share * (1 - share)) ** 0.85 * end;
  return [at(station), thick + lift, z];
};
const finByShare: Surface = (share, z, lift) => {
  const front = finFront(z);
  return fin(front + share * (finBack(z) - front), z, lift);
};

/** Borders of the colours on the fin: dark blue below, and a part of the British flag above. */
const FLAG = { bottom: 2.15, white: 3.85, red: 4, redTop: 4.42, whiteTop: 4.57 };

/** A band of the flag that rises to the back, between shares of the fin at its lower and its upper end. */
const ray = (low: readonly [number, number], high: readonly [number, number], lift: number) => {
  const [from, to] = [FLAG.whiteTop, 6.6];
  return cover(
    (s, z, up) => {
      const t = (z - from) / (to - from);
      const front = low[0] + (high[0] - low[0]) * t;
      const rear = low[1] + (high[1] - low[1]) * t;
      return finByShare(front + (rear - front) * s, z, up);
    },
    [0, 0.5, 1],
    [from, 5, 5.5, 6, to],
    lift > 0.03 ? RED : WHITE,
    lift,
  );
};

/** Where the rudder begins: farther ahead at its foot. */
const hinge = (z: number): number => finBack(z) - 2.15 + 0.18 * (z - 1.7);

const finSide = (): BufferGeometry[] => [
  cover(
    finByShare,
    [0, 0.02, 0.07, 0.15, 0.28, 0.45, 0.62, 0.8, 1],
    [1.2, 1.5, 1.8, ...Object.values(FLAG), 3, 5.1, 5.7, 6.3, 6.55, 6.7, 6.76, FIN_TOP].sort(
      (a, b) => a - b,
    ),
    (_, __, z) => {
      if (z < FLAG.bottom) return WHITE;
      if (z > FLAG.white && z < FLAG.whiteTop) return z > FLAG.red && z < FLAG.redTop ? RED : WHITE;
      return NAVY;
    },
  ),
  ray([0.12, 0.42], [0.5, 1], 0.02),
  ray([0.19, 0.35], [0.64, 0.9], 0.035),
  // The rudder in two parts, and the covers of their jacks.
  straight(fin, [hinge(1.7), 1.7], [hinge(6.6), 6.6], 0.07, LINE, 0.8, 0.05),
  straight(fin, [hinge(3.7), 3.7], [finBack(3.7) - 0.05, 3.7], 0.07, LINE, 0.8, 0.05),
  ...[2.75, 5.05].map((z) => blister([hinge(z), fin(hinge(z), z, 0)[1], z], 1.5, 0.22, 0.2, PALE)),
];

const both = (parts: BufferGeometry[]): BufferGeometry[] => pair(mergeGeometries(parts));

export const concorde = (): MachineGeometry =>
  build([
    tube(),
    ...windscreen(),
    ...bodyDetails(),
    ...both([
      wingSkin(wingTop, WHITE),
      wingSkin(wingBelow, PALE),
      ...wingLines(),
      ...engines(),
      ...finSide(),
    ]),
  ]);
