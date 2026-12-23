import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { SpacecraftGeometry, Triple } from '@/scene/parts/craft.ts';

/** A machine in metres. Axes: x ahead, y left, z up. The middle of its longest side is at 0. */
export interface MachineGeometry extends SpacecraftGeometry {
  /** Hot gas and flames, which shine by themselves. */
  glow?: BufferGeometry;
}

/** The outline of a hull at a place along x, seen from the front. All of one hull have as many corners. */
export interface Section {
  x: number;
  outline: readonly (readonly [y: number, z: number])[];
}

/** One colour, or one for each place. */
export type Paint = Triple | ((x: number, y: number, z: number) => Triple);

interface Oval {
  x: number;
  y?: number;
  z?: number;
  wide: number;
  high: number;
  /** 2 for an ellipse, and more for something like a box with round corners. */
  square?: number;
}

/** A round outline, `wide` and `high` from side to side. */
export function oval({ x, y = 0, z = 0, wide, high, square = 2 }: Oval, around = 28): Section {
  const part = (value: number, size: number) =>
    (Math.sign(value) * Math.abs(value) ** (2 / square) * size) / 2;
  const outline = Array.from({ length: around }, (_, i) => {
    const angle = (2 * Math.PI * i) / around;
    return [y + part(Math.cos(angle), wide), z + part(Math.sin(angle), high)] as const;
  });
  return { x, outline };
}

interface SkinOptions {
  /** Rounded where faces meet, or with flat sides. */
  smooth?: boolean;
  /** Whether the hull is closed at its first and last section. */
  closed?: boolean;
  /** Smooth steps that are drawn from one section to the next. */
  between?: number;
}

/** A smooth way through four numbers, from the second to the third (Catmull-Rom). */
const through = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** A hull through sections along x, like the skin over the frames of an aircraft. */
export function skin(
  sections: readonly Section[],
  paint: Paint,
  { smooth = true, closed = true, between = 1 }: SkinOptions = {},
): BufferGeometry {
  // From back to front, so that all faces look outwards.
  const rows = [...sections].sort((a, b) => a.x - b.x);
  const around = rows[0].outline.length;
  const at = (i: number) => rows[Math.min(rows.length - 1, Math.max(0, i))];
  const rings: Triple[][] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    for (let k = 0; k < between; k++) {
      const four = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const t = k / between;
      const way = (values: number[]) => through(values[0], values[1], values[2], values[3], t);
      const x = at(i).x + (at(i + 1).x - at(i).x) * t;
      rings.push(
        Array.from({ length: around }, (_, j) => [
          x,
          way(four.map(({ outline }) => outline[j][0])),
          way(four.map(({ outline }) => outline[j][1])),
        ]),
      );
    }
  }
  const last = rows[rows.length - 1];
  rings.push(last.outline.map(([y, z]) => [last.x, y, z]));

  const places: Triple[] = rings.flat();
  const index: number[] = [];
  const corner = (ring: number, j: number) => ring * around + (j % around);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < around; j++) {
      const [a, b, c, d] = [corner(i, j), corner(i, j + 1), corner(i + 1, j), corner(i + 1, j + 1)];
      index.push(a, c, b, b, c, d);
    }
  }
  if (closed) {
    for (const end of [0, rings.length - 1]) {
      const ring = rings[end];
      const middle = [0, 1, 2].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / around);
      // Corners of their own, for a sharp edge.
      const first = places.length;
      places.push([middle[0], middle[1], middle[2]], ...ring);
      for (let j = 0; j < around; j++) {
        const [here, next] = [first + 1 + j, first + 1 + ((j + 1) % around)];
        index.push(first, ...(end === 0 ? [next, here] : [here, next]));
      }
    }
  }
  return painted(places, index, paint, smooth);
}

/** A mesh from corners and triangles, each with a colour. */
export function painted(
  places: readonly Triple[],
  index: readonly number[],
  paint: Paint,
  smooth = false,
): BufferGeometry {
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(places.flat(), 3));
  mesh.setIndex([...index]);
  if (smooth) mesh.computeVertexNormals();
  const geometry = mesh.toNonIndexed();
  if (!smooth) geometry.computeVertexNormals();
  const position = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    // One colour for each face, so that stripes have sharp edges.
    const mean = [0, 1, 2].map(
      (k) =>
        (position.getComponent(i, k) +
          position.getComponent(i + 1, k) +
          position.getComponent(i + 2, k)) /
        3,
    );
    const color = typeof paint === 'function' ? paint(mean[0], mean[1], mean[2]) : paint;
    colors.push(...color, ...color, ...color);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** One end of a wing or a fin: its front edge, how long it is along x, and how thick. */
export interface Rib {
  /** The front edge. */
  at: Triple;
  chord: number;
  thick: number;
}

interface WingOptions {
  /** Where along the chord it is thickest, from 0 at the front edge to 1. */
  thickest?: number;
  /** Thickness of the back edge, as a share of the greatest. 1 for a wedge that ends flat. */
  back?: number;
  /** Which way is thick: up for wings, and to the side for fins. */
  up?: Triple;
}

/** A thin wing or fin through ribs from the root to the tip, with sharp edges. */
export function wing(
  ribs: readonly Rib[],
  paint: Paint,
  { thickest = 0.4, back = 0.08, up = [0, 0, 1] }: WingOptions = {},
): BufferGeometry {
  // Around the profile: front edge, along the top to the back, and along the bottom to the front.
  const profile = (thick: number): readonly (readonly [along: number, height: number])[] => {
    const half = thick / 2;
    const swell = (s: number) =>
      s <= thickest ? s / thickest : 1 - ((s - thickest) / (1 - thickest)) * (1 - back);
    const steps = [0.08, 0.2, thickest, 0.7, 1].map((s) => [s, half * swell(s)] as const);
    return [[0, 0], ...steps, ...steps.map(([s, h]) => [s, -h] as const).reverse()];
  };
  const rings = ribs.map(({ at, chord, thick }) =>
    profile(thick).map(([s, h]): Triple => [
      at[0] - s * chord + h * up[0],
      at[1] + h * up[1],
      at[2] + h * up[2],
    ]),
  );
  const around = rings[0].length;
  const places = rings.flat();
  const index: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < around; j++) {
      const next = (j + 1) % around;
      const [a, b] = [i * around + j, i * around + next];
      index.push(a, b, a + around, b, b + around, a + around);
    }
  }
  for (let j = 1; j < around - 1; j++) {
    const end = (ribs.length - 1) * around;
    index.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  return facingOut(painted(places, index, paint));
}

/** Turns a closed mesh inside out if its faces look inwards. */
export function facingOut(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const at = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)];
  let volume = 0;
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    volume +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) +
      a[1] * (b[2] * c[0] - b[0] * c[2]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return volume < 0 ? flipped(geometry) : geometry;
}

function flipped(geometry: BufferGeometry): BufferGeometry {
  for (const name of ['position', 'normal', 'color']) {
    const attribute = geometry.getAttribute(name);
    const sign = name === 'normal' ? -1 : 1;
    for (let i = 0; i < attribute.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const [b, c] = [attribute.getComponent(i + 1, k), attribute.getComponent(i + 2, k)];
        attribute.setComponent(i, k, sign * attribute.getComponent(i, k));
        attribute.setComponent(i + 1, k, sign * c);
        attribute.setComponent(i + 2, k, sign * b);
      }
    }
  }
  return geometry;
}

/** The same on the other side, with left and right swapped. */
export function mirrored(source: BufferGeometry): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  for (const name of ['position', 'normal', 'color']) {
    const attribute = geometry.getAttribute(name);
    const sign = name === 'color' ? 1 : -1;
    for (let i = 0; i < attribute.count; i += 3) {
      attribute.setY(i, sign * attribute.getY(i));
      for (let k = 0; k < 3; k++) {
        const [b, c] = [attribute.getComponent(i + 1, k), attribute.getComponent(i + 2, k)];
        const other = k === 1 ? sign : 1;
        attribute.setComponent(i + 1, k, other * c);
        attribute.setComponent(i + 2, k, other * b);
      }
    }
  }
  return geometry;
}

/** Something on the left, and the same on the right. */
export const pair = (part: BufferGeometry): BufferGeometry[] => [part, mirrored(part)];

/** A place on the outside of a part. u and v say where, and lift how far above it. */
export type Surface = (u: number, v: number, lift: number) => Triple;

/** The part of a surface between lines of u and lines of v. */
export function cover(
  surface: Surface,
  us: readonly number[],
  vs: readonly number[],
  paint: Paint,
  lift = 0,
): BufferGeometry {
  const places = us.flatMap((u) => vs.map((v) => surface(u, v, lift)));
  const index: number[] = [];
  for (let i = 0; i < us.length - 1; i++) {
    for (let j = 0; j < vs.length - 1; j++) {
      const a = i * vs.length + j;
      index.push(a, a + vs.length, a + 1, a + 1, a + vs.length, a + vs.length + 1);
    }
  }
  return painted(places, index, paint, true);
}

/** On a surface. */
export type Point = readonly [u: number, v: number];

/** A line painted on a surface through some points, in steps that are short enough to follow it. */
export function stripe(
  surface: Surface,
  points: readonly Point[],
  width: number,
  color: Triple,
  step = 0.8,
  lift = 0.015,
): BufferGeometry {
  const line = points.slice(1).flatMap((end, i): Point[] => {
    const start = points[i];
    const count = Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / step);
    return Array.from({ length: count }, (_, k) => [
      start[0] + ((end[0] - start[0]) * k) / count,
      start[1] + ((end[1] - start[1]) * k) / count,
    ]);
  });
  line.push(points[points.length - 1]);
  const places = line.flatMap(([u, v], i) => {
    const before = line[Math.max(0, i - 1)];
    const after = line[Math.min(line.length - 1, i + 1)];
    const [du, dv] = [after[0] - before[0], after[1] - before[1]];
    const half = width / 2 / Math.hypot(du, dv);
    return [
      surface(u - dv * half, v + du * half, lift),
      surface(u + dv * half, v - du * half, lift),
    ];
  });
  const index = line.slice(1).flatMap((_, i) => [0, 1, 2, 2, 1, 3].map((k) => 2 * i + k));
  return painted(places, index, color, true);
}

/** A straight line painted on a surface. */
export const straight = (
  surface: Surface,
  from: Point,
  to: Point,
  width: number,
  color: Triple,
  step?: number,
  lift?: number,
): BufferGeometry => stripe(surface, [from, to], width, color, step, lift);

/** The outline of a rectangle on a surface: a door or a hatch. */
export const frame = (
  surface: Surface,
  [u0, u1]: Point,
  [v0, v1]: Point,
  width: number,
  color: Triple,
): BufferGeometry[] => {
  const half = width / 2;
  return [
    straight(surface, [u0 - half, v0], [u1 + half, v0], width, color),
    straight(surface, [u0 - half, v1], [u1 + half, v1], width, color),
    straight(surface, [u0, v0 + half], [u0, v1 - half], width, color, 0.2),
    straight(surface, [u1, v0 + half], [u1, v1 - half], width, color, 0.2),
  ];
};
