import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
} from 'three';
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
  const colors = Array.from({ length: count }, () => color).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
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

/** A thin bar between two places. */
export function beam(from: Triple, to: Triple, width: number, color: Triple): BufferGeometry {
  const [x, y, z] = to.map((value, i) => value - from[i]);
  const length = Math.hypot(x, y, z);
  const bar = new CylinderGeometry(width / 2, width / 2, length, 6).rotateZ(-Math.PI / 2);
  bar.rotateY(-Math.asin(z / length));
  // First up or down, and then around the vertical.
  const flat = Math.hypot(x, y);
  if (flat > 1e-6) bar.rotateZ(Math.atan2(y, x));
  return paint(bar, color, [0, 1, 2].map((i) => (from[i] + to[i]) / 2) as unknown as Triple);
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
