import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
  Vector3,
} from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Models built from boxes, cylinders and other simple shapes, in metres. Axes: x forward, y left, z up, away
 * from the ground. Solar panels lie flat in the x-y plane and turn around y to face the Sun.
 */
export interface SpacecraftGeometry {
  hull: BufferGeometry;
  /** Null when there are none to turn. */
  panels: BufferGeometry | null;
}

export type Triple = readonly [number, number, number];

export const WHITE: Triple = [0.92, 0.92, 0.95];
export const SILVER: Triple = [0.62, 0.66, 0.72];
export const GOLD: Triple = [0.95, 0.7, 0.28];
export const COPPER: Triple = [0.98, 0.5, 0.16];
export const BLUE: Triple = [0.2, 0.36, 0.95];

export function paint(source: BufferGeometry, color: Triple, at: Triple): BufferGeometry {
  // Some shapes share corners between faces and others do not, but merging needs one kind.
  const geometry = source.index ? source.toNonIndexed() : source;
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(3 * count);
  for (let i = 0; i < colors.length; i++) colors[i] = color[i % 3];
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry.translate(...at);
}

export const box = (size: Triple, at: Triple, color: Triple) =>
  paint(new BoxGeometry(...size), color, at);

/** A cylinder along one of the axes. */
export function tube(
  axis: 'x' | 'y' | 'z',
  length: number,
  width: number,
  at: Triple,
  color: Triple,
) {
  const geometry = new CylinderGeometry(width / 2, width / 2, length, 20);
  if (axis === 'x') geometry.rotateZ(Math.PI / 2);
  if (axis === 'z') geometry.rotateX(Math.PI / 2);
  return paint(geometry, color, at);
}

/** Something that points along x, moved out to a hull and turned around the axis of that. */
export const aroundHull = (geometry: BufferGeometry, away: number, angle: number): BufferGeometry =>
  geometry.translate(0, 0, away).rotateX(angle);

/** Turns something that lies along x around its middle, so that it goes from one place to another. */
export function along(geometry: BufferGeometry, from: Triple, to: Triple): BufferGeometry {
  const [x, y, z] = to.map((value, i) => value - from[i]);
  geometry.rotateY(-Math.asin(z / Math.hypot(x, y, z)));
  // First up or down, and then around the vertical.
  const flat = Math.hypot(x, y);
  if (flat > 1e-6) geometry.rotateZ(Math.atan2(y, x));
  const [mx, my, mz] = from.map((value, i) => (value + to[i]) / 2);
  return geometry.translate(mx, my, mz);
}

const lengthBetween = (from: Triple, to: Triple) =>
  Math.hypot(...to.map((value, i) => value - from[i]));

/** A thin bar between two places. */
export function beam(from: Triple, to: Triple, width: number, color: Triple): BufferGeometry {
  const bar = new CylinderGeometry(width / 2, width / 2, lengthBetween(from, to), 6);
  return paint(along(bar.rotateZ(-Math.PI / 2), from, to), color, [0, 0, 0]);
}

/**
 * Something round along x, from its radius at each place there. The places go along the outside towards +x, and for a
 * bowl back along the inside, so that the light falls on the right side.
 */
export function lathe(
  profile: readonly (readonly [x: number, radius: number])[],
  color: Triple,
  sides = 20,
): BufferGeometry {
  const points = profile.map(([x, r]) => new Vector2(r, x));
  return paint(new LatheGeometry(points, sides).rotateZ(-Math.PI / 2), color, [0, 0, 0]);
}

/** The bell of an engine, which opens from one place on x to another. */
export function bell(from: number, to: number, width: number, color: Triple, sides = 20) {
  const steps = 7;
  const profile = Array.from({ length: steps + 1 }, (_, i) => {
    const s = i / steps;
    return [from + (to - from) * s, width * (0.17 + 0.33 * s ** 0.62)] as const;
  });
  return lathe(from < to ? profile : profile.reverse(), color, sides);
}

/** The smallest solid without hollows around some places, with flat sides. */
export const solid = (corners: readonly Triple[], color: Triple): BufferGeometry =>
  paint(new ConvexGeometry(corners.map((corner) => new Vector3(...corner))), color, [0, 0, 0]);

/** A flat sheet between corners that go around it. */
export function sheet(corners: readonly Triple[], color: Triple): BufferGeometry {
  const geometry = new BufferGeometry();
  const places = corners
    .slice(2)
    .flatMap((corner, i) => [...corners[0], ...corners[i + 1], ...corner]);
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.computeVertexNormals();
  return paint(geometry, color, [0, 0, 0]);
}

/** Flat sides instead of a smooth curve. */
export function faceted(source: BufferGeometry): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.computeVertexNormals();
  return geometry;
}

/** Always the same number from -1 to 1 for a place. */
const chance = (x: number, y: number, z: number, k: number): number => {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 53.3) * 43758.5453;
  return 2 * (value - Math.floor(value)) - 1;
};

/** Numbers of a corner while a sheet is divided: its place, its normal and its colour. */
const NUMBERS = 9;

/** Square of the distance of two corners. */
const between = (p: number[], q: number[]): number =>
  (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

/** Cuts the longest side of a triangle in half until all of them are short enough. */
function divide(a: number[], b: number[], c: number[], longest: number, out: number[]): void {
  const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
  if (Math.max(ab, bc, ca) <= longest) {
    out.push(...a, ...b, ...c);
    return;
  }
  // Turned so that the longest side comes first.
  if (bc >= ab && bc >= ca) return cut(b, c, a, longest, out);
  if (ca >= ab) return cut(c, a, b, longest, out);
  return cut(a, b, c, longest, out);
}

function cut(a: number[], b: number[], c: number[], longest: number, out: number[]): void {
  const middle: number[] = [];
  for (let i = 0; i < NUMBERS; i++) middle.push((a[i] + b[i]) / 2);
  divide(a, middle, c, longest, out);
  divide(middle, b, c, longest, out);
}

/**
 * Foil and thin sheet metal are never flat. This keeps the shape, and turns the light on it here and there.
 * @param size of the creases, m
 * @param depth how much they turn the light, from 0
 * @param tint how much brighter and darker they are
 */
export function crumpled(
  source: BufferGeometry,
  size = 0.24,
  depth = 0.45,
  tint = 0.2,
): BufferGeometry {
  const plain = source.index ? source.toNonIndexed() : source;
  const lists = ['position', 'normal', 'color'].map((name) => plain.getAttribute(name).array);
  const corner = (i: number): number[] => {
    const numbers: number[] = [];
    for (const list of lists) numbers.push(list[3 * i], list[3 * i + 1], list[3 * i + 2]);
    return numbers;
  };
  const out: number[] = [];
  for (let i = 0; i < lists[0].length / 3; i += 3) {
    divide(corner(i), corner(i + 1), corner(i + 2), size ** 2, out);
  }
  const count = out.length / NUMBERS;
  const place = new Float32Array(3 * count);
  const normal = new Float32Array(3 * count);
  const color = new Float32Array(3 * count);
  const round = (value: number) => Math.round(value * 200) / 200;
  for (let i = 0; i < count; i++) {
    const at = i * NUMBERS;
    // The same for all triangles that meet here.
    const [x, y, z] = [round(out[at]), round(out[at + 1]), round(out[at + 2])];
    const a = out[at + 3] + depth * chance(x, y, z, 1);
    const b = out[at + 4] + depth * chance(x, y, z, 2);
    const c = out[at + 5] + depth * chance(x, y, z, 3);
    const long = Math.sqrt(a * a + b * b + c * c);
    normal[3 * i] = a / long;
    normal[3 * i + 1] = b / long;
    normal[3 * i + 2] = c / long;
    const light = 1 + tint * chance(x, y, z, 4);
    for (let k = 0; k < 3; k++) {
      place[3 * i + k] = out[at + k];
      color[3 * i + k] = out[at + 6 + k] * light;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(place, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  return geometry;
}

export const both = (part: (side: 1 | -1) => BufferGeometry[]) => [...part(1), ...part(-1)];

export function build(hull: BufferGeometry[], panels: BufferGeometry[] = []): SpacecraftGeometry {
  return {
    hull: mergeGeometries(hull),
    panels: panels.length > 0 ? mergeGeometries(panels) : null,
  };
}

/** A dish antenna that opens towards -z, where the Earth is. */
export function antenna(diameter: number, at: Triple, color: Triple): BufferGeometry {
  const radius = diameter / 2;
  const depth = diameter * 0.18;
  const profile: Vector2[] = [];
  // Along the inside to the rim, and back along the outside.
  for (let i = 0; i <= 12; i++) {
    profile.push(new Vector2((radius * i) / 12, depth * (i / 12) ** 2 + 0.02 * diameter));
  }
  for (let i = 12; i >= 0; i--) profile.push(new Vector2((radius * i) / 12, depth * (i / 12) ** 2));
  return paint(new LatheGeometry(profile, 28).rotateX(-Math.PI / 2), color, at);
}

const made = new Map<string, BufferGeometry>();

/** Something that several models show: made once, and copied from then on. */
export function copyOf(name: string, make: () => BufferGeometry[]): BufferGeometry {
  let whole = made.get(name);
  if (!whole) made.set(name, (whole = mergeGeometries(make())));
  return whole.clone();
}
