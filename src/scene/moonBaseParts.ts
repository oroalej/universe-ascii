import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  type Mesh,
  Object3D,
  Vector3,
} from 'three';
import { DEG } from '@/core/constants.ts';
import { fromSun, type Spot } from '@/core/missions/moonBase.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  along,
  box,
  build,
  crumpled,
  lathe,
  paint,
  sheet,
  type Triple,
} from '@/scene/parts/craft.ts';

/**
 * What all things in the Moon base are made of, in m: x up, y to the east, z to the north, and x = 0 at the ground.
 * Vehicles and buildings are built facing +z, with +y on their right, and are then turned to where they look.
 */

/** Part of the light on the shaded side of a craft next to the Moon, and what the Sun adds on level ground. */
const SHADE_LIGHT = 0.2;
const LOW_SUN = 0.03;

/** The colour of a lamp or a lit window that looks as bright as this from the shaded side. */
export const lamp = (red: number, green: number, blue: number): Triple => [
  red / SHADE_LIGHT,
  green / SHADE_LIGHT,
  blue / SHADE_LIGHT,
];
/** The colour of something flat on the ground that looks as bright as this in the low sunlight. */
export const onGround = (red: number, green = red, blue = red): Triple => [
  red / (SHADE_LIGHT + LOW_SUN),
  green / (SHADE_LIGHT + LOW_SUN),
  blue / (SHADE_LIGHT + LOW_SUN),
];

export const PALE: Triple = [0.86, 0.87, 0.9];
export const GREY: Triple = [0.5, 0.52, 0.56];
export const DARK: Triple = [0.13, 0.13, 0.15];
export const BLACK: Triple = [0.05, 0.05, 0.06];
export const FOIL: Triple = [0.95, 0.7, 0.3];
export const RED: Triple = [0.85, 0.12, 0.1];
export const NAVY: Triple = [0.1, 0.18, 0.62];
export const YELLOW: Triple = [1, 0.72, 0.1];
export const SOIL: Triple = [0.52, 0.51, 0.49];
export const WARM = lamp(1.2, 0.95, 0.55);
export const COLD = lamp(0.85, 1, 1.2);

/** Always the same number from 0 to 1. */
export const chance = (n: number): number => {
  const value = Math.sin(n * 91.7 + 3.1) * 43758.5453;
  return value - Math.floor(value);
};

export const clamp = (value: number): number => Math.min(1, Math.max(0, value));
/** From 0 to 1 between two moments, with a soft start and end. */
export const ease = (seconds: number, from: number, to: number): number => {
  const s = clamp((seconds - from) / (to - from));
  return s * s * (3 - 2 * s);
};
export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/** Something round along x, y or z with as many sides as it needs. */
export function pipe(
  axis: 'x' | 'y' | 'z',
  long: number,
  wide: number,
  at: Triple,
  color: Triple,
  sides = 10,
): BufferGeometry {
  const geometry = new CylinderGeometry(wide / 2, wide / 2, long, sides);
  if (axis === 'x') geometry.rotateZ(Math.PI / 2);
  if (axis === 'z') geometry.rotateX(Math.PI / 2);
  return paint(geometry, color, at);
}

/** A thin bar between two places, with few sides and open ends: there are hundreds of them. */
export function bar(from: Triple, to: Triple, wide: number, color: Triple, sides = 4) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const geometry = new CylinderGeometry(wide / 2, wide / 2, long, sides, 1, true);
  return paint(along(geometry.rotateZ(-Math.PI / 2), from, to), color, [0, 0, 0]);
}

/** A small dish antenna that opens along x. */
export const dish = (wide: number, color: Triple): BufferGeometry =>
  lathe(
    [
      [0.02 * wide, 0],
      [0.06 * wide, 0.28 * wide],
      [0.2 * wide, 0.5 * wide],
      [0.05 * wide, 0.3 * wide],
      [0, 0],
    ],
    color,
    12,
  );

/** Pieces moved, and turned around the way up from north to east, degrees. */
export const moved = (
  parts: BufferGeometry[],
  [up, east, north]: Triple,
  heading = 0,
): BufferGeometry[] => parts.map((part) => part.rotateX(-heading * DEG).translate(up, east, north));

/** The same at a spot of the base. */
export const standing = (parts: BufferGeometry[], spot: Spot, heading = 0, up = 0) =>
  moved(parts, [up, ...fromSun(spot)], heading);

/**
 * A metal wheel with bars across its tread and spokes, for ground without water. It stands on x = 0.
 * @param plain for vehicles that are only seen from further away
 */
export function wheel(
  wide: number,
  tread: number,
  at: readonly [y: number, z: number],
  plain = false,
): BufferGeometry[] {
  const [r, half, sides] = [wide / 2, tread / 2, plain ? 8 : 12];
  const around = (i: number, out: number, y: number): Triple => {
    const a = (2 * Math.PI * i) / sides;
    return [out * r * Math.cos(a), y, out * r * Math.sin(a)];
  };
  // Along y, from the profile along x.
  const rim = lathe(
    [
      [-half, r * 0.72],
      [-half, r * 0.95],
      [half, r * 0.95],
      [half, r * 0.72],
    ],
    [0.4, 0.4, 0.44],
    sides,
  ).rotateZ(Math.PI / 2);
  const bars = Array.from({ length: plain ? 4 : sides }, (_, i) => {
    const k = plain ? 2 * i : i;
    const color: Triple = [0.68, 0.69, 0.73];
    return bar(around(k, 1, -half * 1.04), around(k, 1, half * 1.04), 0.13 * r, color, 3);
  });
  const spokes = (plain ? [0, 2] : [0, 2, 4]).map((i) =>
    bar(around(i, -0.85, 0), around(i, 0.85, 0), 0.2 * r, GREY, plain ? 3 : 4),
  );
  return [rim, ...bars, ...spokes].map((part) => part.translate(r, at[0], at[1]));
}

/** Many small flat panes in one plane, each with its own colour, seen from both sides. They look along +z. */
export function panes(
  [low, high]: readonly [number, number],
  [left, right]: readonly [number, number],
  [rows, columns]: readonly [number, number],
  front: (n: number) => Triple,
  back: (n: number) => Triple,
): BufferGeometry {
  const places: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const [tall, wide] = [(high - low) / rows, (right - left) / columns];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [x, next] = [low + tall * (r + 0.05), low + tall * (r + 0.95)];
      const [y, beside] = [left + wide * (c + 0.05), left + wide * (c + 0.95)];
      for (const side of [1, -1]) {
        const z = 0.02 * side;
        const around = [
          [x, y, z],
          [next, y, z],
          [next, beside, z],
          [x, beside, z],
        ];
        // x up and y to the right: counted from x to y, the front looks along +z.
        const order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        const color = (side > 0 ? front : back)(r * columns + c);
        for (const k of order) {
          places.push(...around[k]);
          normals.push(0, 0, side);
          colors.push(...color);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}
export const blueCells = (n: number): Triple => {
  const b = 0.8 + 0.45 * chance(n);
  return [0.12 * b, 0.2 * b, 0.62 * b];
};
export const copperBack = (n: number): Triple => {
  const b = 0.8 + 0.3 * chance(n + 5);
  return [0.42 * b, 0.27 * b, 0.14 * b];
};

/** A small panel of solar cells in a frame, which looks along +z. */
export const cells = (
  high: number,
  wide: number,
  rows: number,
  columns: number,
): BufferGeometry[] => [
  box([high, wide, 0.05], [0, 0, 0], [0.55, 0.57, 0.62]),
  panes(
    [-0.48 * high, 0.48 * high],
    [-0.48 * wide, 0.48 * wide],
    [rows, columns],
    blueCells,
    () => DARK,
  ).scale(1, 1, 2),
];

/** Something flat on the ground, from triangles with a colour at each corner. */
type Corner = readonly [place: Triple, color: Triple];
function flatShape(corners: readonly Corner[]): BufferGeometry {
  const places: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = corners.slice(i, i + 3);
    // Its front has to look up.
    const up =
      (b[0][1] - a[0][1]) * (c[0][2] - a[0][2]) - (b[0][2] - a[0][2]) * (c[0][1] - a[0][1]) > 0;
    for (const [place, color] of up ? [a, b, c] : [a, c, b]) {
      places.push(...place);
      colors.push(...color);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Shadows on the ground lie 0.06 m above it. What lamps light up is above them, and what only the Sun lights is below. */
const [LIT, SUNLIT] = [0.1, 0.045];
/** Dust in the low sunlight, as bright as the ground around the landing place. */
const DUST = onGround(0.27, 0.267, 0.26);
/**
 * Light of a lamp on the ground. Nothing here can be half clear, so it gets darker from ring to ring until it looks like
 * dust in the sunlight. In a shadow only the bright middle is seen.
 * @param tones how bright the ground looks in the middle, and halfway out
 * @param long how much longer it is than wide, along z
 */
export function pool(
  radius: number,
  [up, east, north]: Triple,
  tones: readonly [Triple, Triple],
  long = 1,
): BufferGeometry {
  const sides = 14;
  const corners: Corner[] = [];
  const place = (i: number, share: number, x: number): Triple => {
    const angle = (i * 2 * Math.PI) / sides;
    const r = radius * share;
    return [x, Math.sin(angle) * r, Math.cos(angle) * r * long];
  };
  const [middle, half] = tones;
  const inner = 0.5;
  for (let i = 0; i < sides; i++) {
    const [a, b] = [place(i, inner, SUNLIT), place(i + 1, inner, SUNLIT)];
    const [far, next] = [place(i, 1, SUNLIT), place(i + 1, 1, SUNLIT)];
    corners.push([[LIT, 0, 0], middle], [place(i, inner, LIT), half]);
    corners.push([place(i + 1, inner, LIT), half]);
    corners.push([a, half], [far, DUST], [b, half], [b, half], [far, DUST], [next, DUST]);
  }
  return flatShape(corners).translate(up, east, north);
}
/** Warm and cold light on grey dust. */
export const WARM_POOL = [onGround(0.95, 0.8, 0.55), onGround(0.5, 0.45, 0.37)] as const;
export const COLD_POOL = [onGround(0.8, 0.88, 1), onGround(0.42, 0.45, 0.5)] as const;

/** Light of two headlights on the ground ahead, which starts at a place on z. */
export function beams(from: number, long: number, wide: number, up = LIT): BufferGeometry {
  const [near, far] = [onGround(0.85, 0.82, 0.7), onGround(0.36, 0.35, 0.33)];
  const corners: Corner[] = [];
  const rays = 9;
  for (let i = 0; i < rays; i++) {
    const side = (k: number) => (2 * k) / rays - 1;
    const [a, b] = [side(i), side(i + 1)];
    const middle = from + long * 0.5;
    const tip = from + long * (0.8 + 0.2 * chance(i));
    const w = (s: number) => wide * (0.3 + 0.7 * s);
    corners.push(
      ...([
        [[up, a * w(0), from], near],
        [[up, a * w(0.5), middle], far],
        [[up, b * w(0), from], near],
        [[up, b * w(0), from], near],
        [[up, a * w(0.5), middle], far],
        [[up, b * w(0.5), middle], far],
        [[up, a * w(0.5), middle], far],
        [[up, ((a + b) / 2) * w(1), tip], far],
        [[up, b * w(0.5), middle], far],
      ] as const),
    );
  }
  return flatShape(corners);
}

/** A bank of dust along x and y in cross section, which follows a line on the ground. It reaches below the ground. */
export function bank(
  line: readonly (readonly [y: number, z: number])[],
  high: number,
  wide: number,
  closed = false,
): BufferGeometry {
  const corners: number[] = [];
  const count = line.length;
  const at = (i: number) =>
    line[closed ? (i + count) % count : Math.min(count - 1, Math.max(0, i))];
  const ring = (i: number): Triple[] => {
    const [before, here, after] = [at(i - 1), at(i), at(i + 1)];
    const [dy, dz] = [after[0] - before[0], after[1] - before[1]];
    const far = Math.hypot(dy, dz) || 1;
    // Lower at the ends of an open one.
    const end = !closed && (i === 0 || i === count - 1) ? 0.12 : 1;
    const top = high * end * (0.86 + 0.28 * chance(i * 1.7 + high));
    return (
      [
        [-0.5, -0.62],
        [0.45 * top, -0.3],
        [top, 0.02],
        [0.5 * top, 0.28],
        [-0.5, 0.6],
      ] as const
    ).map(([x, s]) => {
      const out = s * wide * (0.9 + 0.2 * chance(i + 9 * s));
      return [x, here[0] + (dz / far) * out, here[1] - (dy / far) * out];
    });
  };
  const rings = line.map((_, i) => ring(i));
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [a, b] = [rings[i], rings[(i + 1) % count]];
    for (let k = 0; k < a.length - 1; k++) {
      corners.push(...a[k], ...b[k], ...a[k + 1], ...a[k + 1], ...b[k], ...b[k + 1]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  return crumpled(paint(geometry, SOIL, [0, 0, 0]), 1.6 + 0.9 * wide, 0.28, 0.16);
}

/** A cable that lies on the ground. */
export const cable = (
  line: readonly (readonly [y: number, z: number])[],
  wide: number,
  color: Triple,
): BufferGeometry[] =>
  line.slice(1).map((to, i) => {
    const from = line[i];
    const [dy, dz] = [to[0] - from[0], to[1] - from[1]];
    const far = Math.hypot(dy, dz) || 1;
    const [oy, oz] = [((dz / far) * wide) / 2, ((-dy / far) * wide) / 2];
    return sheet(
      [
        [0.07, from[0] - oy, from[1] - oz],
        [0.07, to[0] - oy, to[1] - oz],
        [0.07, to[0] + oy, to[1] + oz],
        [0.07, from[0] + oy, from[1] + oz],
      ],
      color,
    );
  });

/** A mast of three or four poles with bars between them, from x = 0 up. */
export function lattice(high: number, wide: number, steps: number, color: Triple, sides = 3) {
  const corner = (i: number, x: number): Triple => {
    const a = (i * 2 * Math.PI) / sides;
    const r = (wide / 2) * (1 - 0.35 * (x / high));
    return [x, r * Math.sin(a), r * Math.cos(a)];
  };
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < sides; i++) {
    parts.push(bar(corner(i, 0), corner(i, high), 0.09 * wide, color, 3));
    for (let k = 0; k < steps; k++) {
      const [x, next] = [(high * k) / steps, (high * (k + 1)) / steps];
      parts.push(bar(corner(i, x), corner(i + 1, next), 0.05 * wide, color, 3));
    }
  }
  return parts;
}

/** A way over the ground through some spots, which can be followed by the metres driven. */
export class Route {
  readonly long: number;
  private readonly curve: CatmullRomCurve3;

  constructor(
    spots: readonly Spot[],
    readonly closed = false,
  ) {
    const places = spots.map((spot) => new Vector3(0, ...fromSun(spot)));
    this.curve = new CatmullRomCurve3(places, closed, 'centripetal');
    this.curve.arcLengthDivisions = 40 * spots.length;
    this.long = this.curve.getLength();
  }

  /** East and north, m, and the way ahead there, from north over east in radians. */
  at(metres: number): { east: number; north: number; heading: number } {
    const round = this.closed ? ((metres % this.long) + this.long) % this.long : metres;
    const share = clamp(round / this.long);
    const place = this.curve.getPointAt(share);
    const ahead = this.curve.getTangentAt(share);
    return { east: place.y, north: place.z, heading: Math.atan2(ahead.y, ahead.z) };
  }

  /** Metres along it to where it comes closest to a spot. */
  near(spot: Spot): number {
    const [east, north] = fromSun(spot);
    const away = (metres: number) => {
      const here = this.at(metres);
      return Math.hypot(here.east - east, here.north - north);
    };
    let best = 0;
    for (let metres = 1; metres < this.long; metres++) {
      if (away(metres) < away(best) - 0.01) best = metres;
    }
    return best;
  }
}

/** Metres driven at a time: between the moments of a list, softly from each stop to the next. */
export type Timetable = readonly (readonly [seconds: number, metres: number])[];
export function driven(times: Timetable, seconds: number): number {
  if (seconds <= times[0][0]) return times[0][1];
  for (let i = 1; i < times.length; i++) {
    const [from, to] = [times[i - 1], times[i]];
    if (seconds < to[0]) return mix(from[1], to[1], ease(seconds, from[0], to[0]));
  }
  return times[times.length - 1][1];
}
/** Without an end: it speeds up within some seconds, and goes on at the same pace. */
export const onAndOn =
  (from: number, pace: number, soft = 40) =>
  (seconds: number) => {
    const t = Math.max(0, seconds - from);
    return pace * (t < soft ? (t * t) / (2 * soft) : t - soft / 2);
  };

/** Puts something on its route, and lets it rock a little on uneven ground. */
export function follow(mesh: Object3D, route: Route, metres: number, rocks = 0.012): void {
  const { east, north, heading } = route.at(metres);
  mesh.position.set(0.02, east, north);
  mesh.rotation.order = 'XYZ';
  mesh.rotation.set(
    -heading,
    rocks * Math.sin(metres * 1.9) + rocks * 0.6 * Math.sin(metres * 0.83),
    rocks * Math.sin(metres * 1.3 + 2),
  );
}

/** The two tracks that something leaves, which grow behind it. */
export function tracks(
  route: Route,
  gauge: number,
  wide: number,
  metres: (seconds: number) => number,
  from = 0,
): LoosePart {
  const step = 3;
  const count = Math.floor((route.long - from) / step);
  const parts: BufferGeometry[] = [];
  const edge = (at: number, side: number, out: number): Triple => {
    const { east, north, heading } = route.at(at);
    const off = side * (gauge / 2) + out;
    return [0.035, east + Math.cos(heading) * off, north - Math.sin(heading) * off];
  };
  for (let i = 0; i < count; i++) {
    const [a, b] = [from + i * step, from + (i + 1.02) * step];
    // Every other piece is a little darker, like the print of a tread.
    const color = onGround(i % 2 ? 0.15 : 0.2);
    for (const side of [-1, 1]) {
      parts.push(
        sheet(
          [
            edge(a, side, -wide / 2),
            edge(b, side, -wide / 2),
            edge(b, side, wide / 2),
            edge(a, side, wide / 2),
          ],
          color,
        ),
      );
    }
  }
  const geometry = build(parts).hull;
  const each = geometry.getAttribute('position').count / count;
  return {
    geometry,
    flat: true,
    move: (_, seconds) => {
      const made = Math.min(count, Math.floor((metres(seconds) - from) / step));
      geometry.setDrawRange(0, Math.max(0, made) * each);
      return made > 0;
    },
  };
}

/** Light on the ground from lamps and windows, and when they go on. */
export interface Shine {
  from: number;
  pools: BufferGeometry[];
}
/** All of this light is one thing, of which more and more is drawn. */
export function shine(list: readonly Shine[]): Thing {
  const sorted = [...list].sort((a, b) => a.from - b.from);
  const geometry = build(sorted.flatMap(({ pools }) => pools)).hull;
  let corners = 0;
  const steps = sorted.map(({ from, pools }) => {
    for (const part of pools) corners += part.getAttribute('position').count;
    return { from, corners };
  });
  return {
    geometry,
    flat: true,
    move: (_, seconds) => {
      let on = 0;
      for (const step of steps) if (seconds >= step.from) on = step.corners;
      geometry.setDrawRange(0, on);
      return on > 0;
    },
  };
}

/** Something of the base: how it gets to where it stays, and from when on it does not move any more. */
export interface Thing extends LoosePart {
  /** Seconds after which it is at rest, and can be drawn together with others. */
  rests?: number;
}

/**
 * Everything that is at rest is drawn as one thing from some moments on, which saves most of the work. The picture does
 * not change, because each piece is taken from exactly where it stood.
 * @param moments seconds at which they are put together
 */
export function settled(things: readonly Thing[], moments: readonly number[]): LoosePart[] {
  const when = (rests: number) => moments.find((moment) => rests <= moment) ?? Infinity;
  const parts: LoosePart[] = things.map(
    ({ geometry, move, glow, casts, flat, rests = Infinity }) => {
      const until = when(rests);
      return {
        ...{ geometry, casts, flat },
        ...(glow ? { glow } : {}),
        move: (mesh, seconds, clock) => seconds < until && move(mesh, seconds, clock),
      };
    },
  );
  for (const moment of moments) {
    for (const flat of [false, true]) {
      const here = things.filter(
        ({ rests = Infinity, flat: lies = false }) => when(rests) === moment && lies === flat,
      );
      const still = here.flatMap(({ geometry, move }) => {
        const mesh = new Object3D() as Mesh;
        if (!move(mesh, moment, 0)) return [];
        mesh.updateMatrix();
        return [geometry.clone().applyMatrix4(new Matrix4().copy(mesh.matrix))];
      });
      if (still.length === 0) continue;
      parts.push({
        ...{ geometry: build(still).hull, casts: !flat, flat },
        move: (_, seconds) => seconds >= moment,
      });
    }
  }
  return parts;
}
