import {
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inBackground } from '@/app/background.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { astronaut, KEY_LIGHT, MADE_OF } from '@/scene/astronaut.ts';

type Triple = readonly [number, number, number];

/** Says in `aCenter` that a point belongs to a body that is stretched as a whole. */
const WHOLE: Vec3 = [100, 0, 0];

/** You, in your suit. The helmet is apart: it is left out when you look out of it. The shadows take a moment. */
export function createYou(): { body: BufferGeometry; helmet: BufferGeometry } {
  const { body, helmet, balls } = astronaut();
  for (const geometry of [body, helmet]) {
    const { position, normal } = geometry.attributes;
    const fill = (value: number, size: number) =>
      new Float32BufferAttribute(new Float32Array(position.count * size).fill(value), size);
    geometry.setAttribute('aCenter', fill(WHOLE[0], 3));
    const shade = fill(1, 2);
    geometry.setAttribute('aShade', shade);
    void inBackground('shadows', {
      positions: position.array as Float32Array,
      normals: normal.array as Float32Array,
      balls,
      lamp: KEY_LIGHT,
    }).then((shades) => {
      shade.copyArray(shades);
      shade.needsUpdate = true;
    });
  }
  return { body, helmet };
}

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
  // In plain light.
  geometry.setAttribute('aStuff', new Float32BufferAttribute(repeat([MADE_OF.plain]), 1));
  geometry.setAttribute('aShade', new Float32BufferAttribute(repeat([1, 1]), 2));
  geometry.deleteAttribute('uv');
  return geometry;
}

/** Radius of the rings of beads, m. */
export const RING = 1.3;
const BEADS = 44;
/** Two rings of loose beads around you: an upright one, and one that lies level. */
export function createBeads(): BufferGeometry {
  const beads: BufferGeometry[] = [];
  const add = (color: Triple, at: (cos: number, sin: number) => Vec3) => {
    for (let i = 0; i < BEADS; i++) {
      const turn = (2 * Math.PI * i) / BEADS;
      const center = at(RING * Math.cos(turn), RING * Math.sin(turn));
      beads.push(part(new IcosahedronGeometry(0.032, 1), color, [0, 0, 0], center));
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
