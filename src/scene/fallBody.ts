import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '@/core/math/vec3.ts';

type Triple = readonly [number, number, number];

const WHITE: Triple = [0.95, 0.96, 1];
const GREY: Triple = [0.5, 0.55, 0.63];
const GOLD: Triple = [1.35, 0.85, 0.25];
const ORANGE: Triple = [1.4, 0.42, 0.1];
/** Says in `aCenter` that a point belongs to a body that is stretched as a whole. */
const WHOLE: Vec3 = [100, 0, 0];

/** One part, painted and moved to its place. `center` is what the tide moves, if the part keeps its shape. */
function part(
  source: BufferGeometry,
  color: Triple,
  at: Triple,
  center: Readonly<Vec3> = WHOLE,
): BufferGeometry {
  const geometry = (source.index ? source.toNonIndexed() : source).translate(...at);
  const count = geometry.getAttribute('position').count;
  const repeat = (values: readonly number[]) => Array.from({ length: count }, () => values).flat();
  geometry.setAttribute('aColor', new Float32BufferAttribute(repeat(color), 3));
  geometry.setAttribute('aCenter', new Float32BufferAttribute(repeat(center), 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

const both = (build: (side: 1 | -1) => BufferGeometry[]) => [...build(1), ...build(-1)];
const limb = (width: number, length: number, tilt: number) =>
  new CapsuleGeometry(width, length, 4, 12).rotateX(Math.PI / 2).rotateY(tilt);

/** The helmet of somebody in a spacesuit. It is left out when you look out of it. */
export const createHelmet = (): BufferGeometry =>
  mergeGeometries([
    part(new SphereGeometry(0.165, 24, 16), WHITE, [0, 0, 0.72]),
    part(new SphereGeometry(0.14, 20, 14).scale(1, 0.8, 0.86), GOLD, [0, -0.075, 0.72]),
  ]);

/** Somebody in a spacesuit, 1.8 m tall. Metres, with z from the feet to the head and the face towards -y. */
export function createAstronaut(): BufferGeometry {
  return mergeGeometries([
    part(new TorusGeometry(0.135, 0.028, 8, 24), GREY, [0, 0, 0.56]),
    part(
      new CapsuleGeometry(0.2, 0.3, 6, 18).rotateX(Math.PI / 2).scale(1.12, 0.82, 1),
      WHITE,
      [0, 0, 0.27],
    ),
    part(new BoxGeometry(0.2, 0.09, 0.15), GREY, [0, -0.18, 0.33]),
    part(new BoxGeometry(0.4, 0.2, 0.56), GREY, [0, 0.22, 0.32]),
    part(new BoxGeometry(0.3, 0.05, 0.1), ORANGE, [0, 0.33, 0.45]),
    part(new TorusGeometry(0.2, 0.025, 8, 24).scale(1.08, 0.86, 1), ORANGE, [0, 0, 0.0]),
    ...both((side) => [
      part(new SphereGeometry(0.095, 14, 10), WHITE, [side * 0.27, 0, 0.44]),
      part(limb(0.068, 0.22, -side * 0.55), WHITE, [side * 0.36, 0, 0.29]),
      part(limb(0.058, 0.2, -side * 0.3), WHITE, [side * 0.47, -0.03, 0.05]),
      part(new TorusGeometry(0.06, 0.016, 6, 16), ORANGE, [side * 0.5, -0.03, -0.05]),
      part(new SphereGeometry(0.062, 12, 8), GREY, [side * 0.515, -0.03, -0.12]),
      part(limb(0.092, 0.26, -side * 0.1), WHITE, [side * 0.115, 0, -0.22]),
      part(new TorusGeometry(0.085, 0.016, 6, 18), ORANGE, [side * 0.14, 0, -0.42]),
      part(limb(0.076, 0.24, -side * 0.06), WHITE, [side * 0.145, 0.01, -0.58]),
      part(new CapsuleGeometry(0.07, 0.14, 4, 10).scale(1, 1, 0.8), GREY, [
        side * 0.155,
        -0.05,
        -0.82,
      ]),
    ]),
  ]);
}

/** Radius of the rings of beads, m. */
export const RING = 1.45;
const BEADS = 44;
/** Two rings of loose beads around you: an upright one, and one that lies level. */
export function createBeads(): BufferGeometry {
  const beads: BufferGeometry[] = [];
  const add = (color: Triple, at: (cos: number, sin: number) => Vec3) => {
    for (let i = 0; i < BEADS; i++) {
      const turn = (2 * Math.PI * i) / BEADS;
      const center = at(RING * Math.cos(turn), RING * Math.sin(turn));
      beads.push(part(new IcosahedronGeometry(0.045, 1), color, [0, 0, 0], center));
    }
  };
  add([0.35, 1, 1.25], (a, b) => [a, 0, b]);
  add([0.7, 0.42, 1.3], (a, b) => [a, b, 0]);
  return mergeGeometries(beads);
}

/** An arrow of length 1 along z, from the middle out. */
export function createArrow(color: Triple): BufferGeometry {
  return mergeGeometries([
    part(new CylinderGeometry(0.026, 0.026, 0.8, 10).rotateX(Math.PI / 2), color, [0, 0, 0.4]),
    part(new ConeGeometry(0.09, 0.22, 14).rotateX(Math.PI / 2), color, [0, 0, 0.89]),
  ]);
}
