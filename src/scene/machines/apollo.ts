import { type BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { beam, both, box, build, crumpled, lathe, type Triple, tube } from '@/scene/parts/craft.ts';
import {
  facingOut,
  type MachineGeometry,
  oval,
  type Paint,
  painted,
  type Section,
  skin,
} from '@/scene/machines/shapes.ts';

/**
 * The command module of Apollo 10 as it comes back: the blunt heat shield is ahead at +x, and the tip points back.
 * Height 3.226 m and width 3.912 m: Smithsonian National Air and Space Museum, "Command Module, Apollo 10". Windows,
 * hatches and thrusters: NASA, "Command Module Overview" for the press. The rest is drawn after pictures, and so are
 * the curve of the shield and the slope of the wall. The hatch at the side is up.
 */

const HEIGHT = 3.226;
const WIDTH = 3.912;
/** Where the heat shield ends in front. */
const FRONT = HEIGHT / 2;
/** Radius of the ball that the heat shield is cut from, and of its round edge. */
const SHIELD = 4.694;
const EDGE = 0.196;
/** Angle between the wall and the axis. */
const LEAN = (32.5 * Math.PI) / 180;

/** From the front of the shield back to the middle of its round edge. */
const EDGE_RADIUS = WIDTH / 2 - EDGE;
const EDGE_TURN = Math.asin(EDGE_RADIUS / (SHIELD - EDGE));
const EDGE_BACK = SHIELD - (SHIELD - EDGE) * Math.cos(EDGE_TURN);
/** Where the straight wall starts behind the edge. */
const WALL_BACK = EDGE_BACK + EDGE * Math.sin(LEAN);
const WALL_RADIUS = EDGE_RADIUS + EDGE * Math.cos(LEAN);

const FOIL: Triple = [0.88, 0.91, 0.96];
const LINE: Triple = [0.52, 0.55, 0.61];
const SEAM: Triple = [0.36, 0.38, 0.43];
const STEEL: Triple = [0.5, 0.52, 0.57];
const DARK: Triple = [0.17, 0.18, 0.21];
const GLASS: Triple = [0.12, 0.17, 0.28];
const RESIN: Triple = [0.62, 0.45, 0.31];
const CREAM: Triple = [0.9, 0.86, 0.74];

/** Always the same number from 0 to 1 for a whole number. */
const chance = (k: number): number => (((k * 0.7548776662) % 1) + 1) % 1;

const tinted = (color: Triple, light: number): Triple => [
  color[0] * light,
  color[1] * light,
  color[2] * light,
];

/** Radius of the wall at a distance behind the front of the shield. */
const wallAt = (back: number): number => WALL_RADIUS - (back - WALL_BACK) * Math.tan(LEAN);

// The skin

/** Strips of foil around the capsule. */
const STRIPS = 48;
const STRIP = (2 * Math.PI) / STRIPS;
/** Share of a strip that its dark seam takes. */
const GAP = 0.09;

/** A ring with a corner on both sides of each seam. */
const stripRing = (back: number, radius: number): Section => ({
  x: FRONT - back,
  outline: Array.from({ length: 2 * STRIPS }, (_, i) => {
    const angle = (Math.floor(i / 2) + (i % 2 ? 1 - GAP : 0)) * STRIP;
    return [radius * Math.cos(angle), radius * Math.sin(angle)] as const;
  }),
});

/** Where the parts of the wall meet, measured from the front of the shield. */
const CABIN = 0.76;
const COVER = 2.28;
const TIP = 3.03;

const foil: Paint = (x, y, z) => {
  const back = FRONT - x;
  if (Math.abs(back - COVER) < 0.02 || Math.abs(back - CABIN) < 0.02) return SEAM;
  const strip = (Math.atan2(z, y) / STRIP + STRIPS) % STRIPS;
  if (strip % 1 > 1 - GAP) return LINE;
  // Each strip mirrors another part of the sky. The cover over the parachutes has strips of its own.
  const light = chance(Math.floor(strip) + (back > COVER ? 100 : 0));
  return tinted(FOIL, 0.66 + 0.5 * light);
};

function wall(): BufferGeometry {
  const rows = [0.68, CABIN - 0.02, CABIN + 0.02, 1.5, COVER - 0.02, COVER + 0.02, TIP] as const;
  const sections = rows.map((back) => stripRing(back, wallAt(back) - 0.012));
  return crumpled(skin(sections, foil, { closed: false }), 0.9, 0.24, 0.1);
}

/** The shield in front. It goes around the edge to the wall. */
function shield(): BufferGeometry {
  const rows: Section[] = [];
  const ring = (back: number, radius: number) =>
    rows.push(oval({ x: FRONT - back, wide: 2 * radius, high: 2 * radius }, 56));
  for (let i = 0; i <= 7; i++) {
    const turn = 0.02 + (EDGE_TURN - 0.02) * (i / 7);
    ring(i ? SHIELD * (1 - Math.cos(turn)) : 0, SHIELD * Math.sin(turn));
  }
  for (let i = 1; i <= 6; i++) {
    const turn = EDGE_TURN + (Math.PI / 2 + LEAN - EDGE_TURN) * (i / 6);
    ring(EDGE_BACK - EDGE * Math.cos(turn), EDGE_RADIUS + EDGE * Math.sin(turn));
  }
  ring(0.72, wallAt(0.72));
  ring(0.722, wallAt(0.722) - 0.04);
  const colors: Paint = (x, y, z) => {
    if (FRONT - x > 0.7) return SEAM;
    // Laid in rings of blocks, with more of them further out.
    const ring = Math.floor((7 * Math.asin(Math.hypot(y, z) / SHIELD)) / EDGE_TURN);
    const blocks = [7, 14, 14, 28][Math.min(3, ring)];
    const block = Math.floor((Math.atan2(z, y) / (2 * Math.PI) + 1) * blocks) % blocks;
    return tinted(RESIN, 0.8 + 0.32 * chance(block * 5 + ring * 17));
  };
  return skin(rows, colors, { closed: true });
}

// Windows, hatches and thrusters lie on the skin

/** A place on the hull: metres across and towards the tip from a middle, and above the hull. */
type Surface = (across: number, along: number, lift: number) => Triple;

/** @param turn degrees around the axis, from the top to the left @param back of the middle, from the front of the shield */
const onWall =
  (turn: number, back: number): Surface =>
  (across, along, lift) => {
    const behind = back + along * Math.cos(LEAN);
    const radius = wallAt(behind);
    const angle = (turn * Math.PI) / 180 + across / radius;
    const out = radius + lift * Math.cos(LEAN);
    return [FRONT - behind - lift * Math.sin(LEAN), out * Math.sin(angle), out * Math.cos(angle)];
  };

/** The same on the heat shield, at a distance from its middle. */
const onShield =
  (turn: number, away: number): Surface =>
  (across, along, lift) => {
    const angle = (turn * Math.PI) / 180;
    const [side, up] = [across, away + along];
    const y = side * Math.cos(angle) + up * Math.sin(angle);
    const z = up * Math.cos(angle) - side * Math.sin(angle);
    return [FRONT - SHIELD + Math.sqrt(SHIELD ** 2 - y * y - z * z) + lift, y, z];
  };

type Outline = readonly (readonly [across: number, along: number])[];

/** An oval, or a box with round corners. */
const round = (wide: number, high: number, square = 2, corners = 24): Outline =>
  oval({ x: 0, wide, high, square }, corners).outline;

/** Rings from the outside to the middle: size as a share of the outline, height above the hull, and colour. */
type Ring = readonly [share: number, lift: number, color: Triple];

/** Something that follows the curve of the hull: a hatch with its frame, a window or a thruster. */
function fitting(surface: Surface, outline: Outline, rings: readonly Ring[]): BufferGeometry[] {
  const place = (share: number, lift: number) =>
    outline.map(([across, along]) => surface(share * across, share * along, lift));
  let before = place(rings[0][0], -0.03);
  return rings.map(([share, lift, color]) => {
    const ring = share > 0 ? place(share, lift) : [surface(0, 0, lift)];
    const places = [...before, ...ring];
    const count = before.length;
    const index = before.flatMap((_, i) => {
      const next = (i + 1) % count;
      if (share === 0) return [i, next, count];
      return [i, next, count + i, next, count + next, count + i];
    });
    before = ring;
    // Seen from the middle of the capsule, everything faces away.
    return facingOut(painted(places, index, color));
  });
}

/** Glass deep inside a frame. */
const windowIn = (surface: Surface, outline: Outline): BufferGeometry[] =>
  fitting(surface, outline, [
    [1.42, 0.02, SEAM],
    [1.36, 0.04, STEEL],
    [1.06, 0.045, FOIL],
    [1, 0.012, DARK],
    [0.86, 0.014, GLASS],
    [0, 0.016, tinted(GLASS, 1.5)],
  ]);

/** A window with three sides, which looks towards the tip where the lander docks. */
const rendezvous = (side: 1 | -1): Outline =>
  (
    [
      [-0.11, -0.15],
      [0.08, -0.17],
      [0.12, -0.13],
      [0.02, 0.15],
      [-0.03, 0.18],
      [-0.08, 0.16],
      [-0.12, -0.11],
    ] as const
  ).map(([across, along]) => [side * across, along] as const);

const thruster = (surface: Surface, wide: number, high: number): BufferGeometry[] =>
  fitting(surface, round(wide, high, 2, 16), [
    [1.45, 0.03, CREAM],
    [1, 0.034, STEEL],
    [0.9, 0.012, DARK],
    [0, 0.01, DARK],
  ]);

/** A bar that follows the hull, on two feet. */
function handrail(surface: Surface, path: Outline): BufferGeometry[] {
  const at = path.map(([across, along]) => surface(across, along, 0.085));
  const last = path.length - 1;
  return [
    ...at.slice(1).map((place, i) => beam(at[i], place, 0.032, CREAM)),
    ...[0, last].map((i) => beam(surface(...path[i], -0.02), at[i], 0.032, CREAM)),
  ];
}

/** The hatch over the middle seat, with its round window, its lock and the hole for the handle. */
function sideHatch(): BufferGeometry[] {
  const middle = onWall(0, 1.43);
  const part = (across: number, along: number): Surface => {
    return (a, b, lift) => middle(across + a, along + b, lift);
  };
  return [
    ...fitting(middle, round(0.86, 0.74, 5, 32), [
      [1.1, 0.014, DARK],
      [1.03, 0.014, DARK],
      [1, 0.036, STEEL],
      [0.9, 0.04, FOIL],
      [0.45, 0.04, tinted(FOIL, 1.1)],
      [0, 0.04, tinted(FOIL, 1.1)],
    ]),
    ...fitting(part(0, 0.1), round(0.23, 0.23), [
      [1.6, 0.055, SEAM],
      [1.5, 0.065, CREAM],
      [1.08, 0.065, STEEL],
      [1, 0.054, DARK],
      [0, 0.054, GLASS],
    ]),
    ...fitting(part(-0.27, -0.12), round(0.12, 0.12, 2, 12), [
      [1.2, 0.055, SEAM],
      [0.8, 0.055, DARK],
      [0, 0.054, DARK],
    ]),
    ...fitting(part(0.1, -0.22), round(0.42, 0.07, 6, 12), [
      [1, 0.055, STEEL],
      [0, 0.057, STEEL],
    ]),
    beam(middle(0.28, -0.05, 0.06), middle(0.28, 0.2, 0.07), 0.035, SEAM),
  ];
}

/** The round end of the tunnel to the lander, with the hatch inside it. */
const tunnel = (): BufferGeometry[] => {
  const end = -HEIGHT / 2;
  const base = FRONT - TIP;
  const radius = wallAt(TIP);
  return [
    // A rounded shoulder, the ring where the lander was, and its inside.
    lathe(
      [
        [end + 0.1, 0.415],
        [end + 0.125, 0.43],
        [base - 0.03, radius - 0.018],
        [base + 0.02, radius - 0.02],
      ],
      STEEL,
      40,
    ),
    lathe(
      [
        [end + 0.14, 0.375],
        [end + 0.012, 0.375],
        [end, 0.385],
        [end, 0.41],
        [end + 0.012, 0.42],
        [end + 0.105, 0.42],
      ],
      CREAM,
      40,
    ),
    tube('x', 0.03, 0.76, [end + 0.145, 0, 0], tinted(FOIL, 1.05)),
    tube('x', 0.05, 0.3, [end + 0.11, 0, 0], STEEL),
    ...[0, 1, 2].map((k) =>
      box([0.03, 0.56, 0.045], [end + 0.115, 0, 0], SEAM).rotateX((k * Math.PI) / 3),
    ),
    // Twelve locks around the ring.
    ...Array.from({ length: 12 }, (_, k) =>
      box([0.06, 0.05, 0.03], [end + 0.06, 0, 0.43], SEAM).rotateX((k * Math.PI) / 6),
    ),
  ];
};

const details = (): BufferGeometry[] => [
  ...sideHatch(),
  ...both((side) => [
    ...windowIn(onWall(side * 33, 1.95), rendezvous(side)),
    ...windowIn(onWall(side * 62, 1.55), round(0.33, 0.33, 5)),
    // Bars to hold on to outside, next to the hatch and near the tip.
    ...handrail(onWall(side * 24, 1.35), [
      [0, -0.35],
      [0, 0],
      [-side * 0.03, 0.36],
    ]),
    ...handrail(onWall(side * 26, 2.62), [
      [0, -0.14],
      [0, 0.14],
    ]),
    // Ten thrusters near the edge and two at the tip, always in pairs.
    ...thruster(onWall(side * 9, 2.72), 0.09, 0.12),
    ...thruster(onWall(180 + side * 5, 1.02), 0.1, 0.14),
    ...[-0.12, 0.12].flatMap((across) => [
      ...thruster(onWall(side * 90 + across * 30, 1), 0.13, 0.1),
      ...thruster(onWall(side * 112 + across * 30, 1), 0.1, 0.15),
    ]),
    // Flat antennas.
    ...[45, 142].flatMap((turn) =>
      fitting(onWall(side * turn, 0.98), round(0.2, 0.26, 3, 16), [
        [1.1, 0.014, SEAM],
        [1, 0.026, CREAM],
        [0, 0.03, CREAM],
      ]),
    ),
    // Small holes for steam and air.
    ...fitting(onWall(side * 77, 1.15), round(0.07, 0.07, 2, 10), [
      [1.5, 0.02, STEEL],
      [0.9, 0.02, DARK],
      [0, 0.02, DARK],
    ]),
  ]),
  // Where the cables and pipes to the service module were cut.
  ...fitting(onWall(158, 1.05), round(0.4, 0.34, 6), [
    [1.12, 0.02, SEAM],
    [1, 0.05, STEEL],
    [0.84, 0.05, FOIL],
    [0.8, 0.014, DARK],
    [0, 0.014, DARK],
  ]),
  // Six pads that carried it on top of the service module. Three also held it with a bolt.
  ...Array.from({ length: 6 }, (_, k) =>
    fitting(onShield(k * 60 + 30, 1.5), round(0.3, 0.3, 2, 20), [
      [1.08, 0.014, DARK],
      [0.94, 0.02, STEEL],
      [k % 2 ? 0.4 : 0.86, 0.02, CREAM],
      [0, 0.016, k % 2 ? DARK : tinted(CREAM, 0.9)],
    ]),
  ).flat(),
];

// The hot air

/** From nothing over dark red and orange to almost white. */
const HEAT: readonly Triple[] = [
  [0, 0, 0],
  [0.2, 0.02, 0.008],
  [0.58, 0.11, 0.02],
  [0.95, 0.34, 0.07],
  [1, 0.6, 0.24],
  [1, 0.84, 0.6],
];

function glowing(heat: number, strength: number): Triple {
  const at = Math.min(0.999, Math.max(0, heat)) * (HEAT.length - 1);
  const i = Math.floor(at);
  const mix = (k: number) => strength * (HEAT[i][k] + (HEAT[i + 1][k] - HEAT[i][k]) * (at - i));
  return [mix(0), mix(1), mix(2)];
}

interface Flow {
  /** Distance to the hull at the shield, m. */
  off: number;
  /** How far it streams back, and how wide it is there. */
  length: number;
  end: number;
  /** How hot it is in front, from 0 to 1, and how bright. */
  heat: number;
  strength: number;
}

/** Corners around the axis. */
const AROUND = 42;

/** One layer of hot air: a cap in front of the shield that streams back past the wall, and fades. */
function flow({ off, length, end, heat, strength }: Flow): BufferGeometry {
  const profile: Vector2[] = [];
  const ball = SHIELD + off;
  for (let i = 0; i <= 5; i++) {
    const turn = (EDGE_TURN * i) / 5;
    profile.push(new Vector2(ball * Math.sin(turn), FRONT - SHIELD + ball * Math.cos(turn)));
  }
  for (let i = 1; i <= 3; i++) {
    const turn = EDGE_TURN + (Math.PI / 2 - EDGE_TURN) * (i / 3);
    const bend = EDGE + off * (1 + 0.12 * i);
    const out = EDGE_RADIUS + bend * Math.sin(turn);
    profile.push(new Vector2(out, FRONT - EDGE_BACK + bend * Math.cos(turn)));
  }
  const { x: wide, y: from } = profile[profile.length - 1];
  for (let i = 1; i <= 12; i++) {
    const s = (i / 12) ** 1.5;
    // Drawn in behind the capsule.
    const waist = 1 - 0.17 * Math.sin(Math.PI * Math.min(1, s * 1.9)) ** 2;
    profile.push(new Vector2((wide + (end - wide) * s) * waist, from - s * length));
  }
  const shell = new LatheGeometry(profile, AROUND).rotateZ(-Math.PI / 2);
  const place = shell.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < place.count; i++) {
    const back = Math.max(0, from - place.getX(i));
    const s = back / length;
    // Streaks along the flow, which end sooner and later.
    const angle = Math.atan2(place.getZ(i), place.getY(i));
    const wave = 0.56 * Math.sin(5 * angle + off * 40) + 0.44 * Math.sin(11 * angle + off * 90);
    const streak = 0.5 + 0.5 * wave;
    const heatHere = s < 0.99 ? heat * (1 - s) ** 1.2 - 0.5 * s * (1 - streak) : 0;
    // Thin beside the wall, so that the capsule shows, and brighter where the streams meet behind it.
    const beside = Math.min(1, back / 0.6) * Math.max(0, 1 - Math.max(0, back - 1.5) / 1.8);
    const out = Math.hypot(place.getY(i), place.getZ(i)) / wide;
    const light = back > 0 ? (1 - 0.78 * beside) * (0.6 + 0.4 * streak) : 0.55 + 0.45 * out ** 3;
    colors.push(...glowing(heatHere, strength * light));
  }
  shell.setAttribute('color', new Float32BufferAttribute(colors, 3));
  shell.deleteAttribute('uv');
  return shell.toNonIndexed();
}

const hotAir = (): BufferGeometry =>
  mergeGeometries([
    flow({ off: 0.09, length: 10, end: 0.5, heat: 1, strength: 0.24 }),
    flow({ off: 0.22, length: 16, end: 1.2, heat: 0.9, strength: 0.22 }),
    flow({ off: 0.4, length: 23, end: 2.1, heat: 0.74, strength: 0.2 }),
  ]);

export const apolloCapsule = (): MachineGeometry => ({
  ...build([shield(), wall(), ...tunnel(), ...details()]),
  glow: hotAir(),
});
