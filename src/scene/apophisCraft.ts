import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SpacecraftGeometry } from '@/scene/spacecraftModels.ts';

/**
 * The two probes that visit Apophis, in metres. Axes: z away from the asteroid, y along the solar panels, which lie
 * flat in the x-y plane and turn around y to face the Sun.
 */

type Triple = readonly [number, number, number];
const FOIL: Triple = [0.86, 0.66, 0.36];
const SILVER_FOIL: Triple = [0.7, 0.72, 0.76];
const WHITE: Triple = [0.94, 0.94, 0.95];
const GREY: Triple = [0.46, 0.48, 0.52];
const DARK: Triple = [0.1, 0.1, 0.12];
const CELLS: Triple = [0.13, 0.2, 0.5];
const GRID: Triple = [0.55, 0.57, 0.62];

/** The same random number for the same place, so that sheets that meet stay closed. */
const chance = (x: number, y: number, z: number, seed: number): number => {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 53.3) * 43758.5453;
  return value - Math.floor(value) - 0.5;
};

function finish(source: BufferGeometry, color: Triple, uneven = 0): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  const count = geometry.getAttribute('position').count;
  const colors: number[] = [];
  for (let i = 0; i < count; i++) {
    const tone = 1 + uneven * chance(Math.floor(i / 3), 1, 2, 5);
    colors.push(...color.map((part) => part * tone));
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** A box wrapped in foil: many small flat sides that catch the light one by one. */
function foil(size: Triple, at: Triple, color: Triple, folds = 0.035): BufferGeometry {
  const parts = size.map((side) => Math.max(2, Math.round(side / 0.3))) as [number, number, number];
  const geometry = new BoxGeometry(...size, ...parts);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [a, b, c] = [1, 2, 3].map((seed) => folds * 2 * chance(x, y, z, seed));
    position.setXYZ(i, x + a, y + b, z + c);
  }
  return finish(geometry.translate(...at), color, 0.35);
}

const box = (size: Triple, at: Triple, color: Triple): BufferGeometry =>
  finish(new BoxGeometry(...size).translate(...at), color);

function tube(
  axis: 'x' | 'y' | 'z',
  long: number,
  [from, to]: readonly [number, number],
  at: Triple,
  color: Triple,
) {
  const geometry = new CylinderGeometry(to / 2, from / 2, long, 16);
  if (axis === 'x') geometry.rotateZ(-Math.PI / 2);
  if (axis === 'z') geometry.rotateX(Math.PI / 2);
  return finish(geometry.translate(...at), color);
}

/** A dish that opens along x, with its feed on three legs. */
function dish(width: number, [x, y, z]: Triple): BufferGeometry[] {
  const [radius, depth] = [width / 2, width * 0.17];
  const rim = Array.from({ length: 11 }, (_, i) => i / 10);
  const profile = [
    ...rim.map((t) => new Vector2(radius * t, depth * t * t + 0.02 * width)),
    ...rim.toReversed().map((t) => new Vector2(radius * t, depth * t * t)),
  ];
  const bowl = new LatheGeometry(profile, 30).rotateZ(-Math.PI / 2).translate(x, y, z);
  const legs = [0, 1, 2].map((i) => {
    const angle = (i * 2 * Math.PI) / 3;
    const leg = new BoxGeometry(width * 0.42, 0.03, 0.03)
      .rotateZ(0.62)
      .translate(width * 0.21, 0, 0);
    return finish(
      leg
        .translate(0, radius * 0.32, 0)
        .rotateX(angle)
        .translate(x + 0.04, y, z),
      GREY,
    );
  });
  return [
    finish(bowl, WHITE),
    ...legs,
    tube('x', 0.16, [0.2, 0.14], [x + width * 0.4, y, z], GREY),
  ];
}

/** Two wings of solar cells, on arms that start at the sides of the body. */
function wings(
  from: number,
  panels: number,
  [long, wide]: readonly [number, number],
): BufferGeometry[] {
  return [1, -1].flatMap((side) => {
    const parts: BufferGeometry[] = [box([0.07, 0.5, 0.07], [0, side * (from + 0.2), 0], GREY)];
    for (let p = 0; p < panels; p++) {
      const middle = from + 0.42 + (p + 0.5) * (long + 0.06);
      parts.push(box([wide, long, 0.03], [0, side * middle, 0], GRID));
      const [across, along] = [Math.round(wide / 0.32), Math.round(long / 0.32)];
      for (let i = 0; i < across; i++) {
        for (let j = 0; j < along; j++) {
          const at: Triple = [
            ((i + 0.5) / across - 0.5) * wide,
            side * (middle + ((j + 0.5) / along - 0.5) * long),
            0.02,
          ];
          const tone = 1 + 0.5 * chance(i, j, p, 7);
          const color = CELLS.map((part) => part * tone) as unknown as Triple;
          parts.push(box([(wide / across) * 0.9, (long / along) * 0.9, 0.012], at, color));
        }
      }
    }
    return parts;
  });
}

/**
 * OSIRIS-APEX, which was OSIRIS-REx: a body of 2.4 by 2.4 by 3.2 m, 6.2 m from tip to tip, as NASA has it. The dish, the
 * arm and the instruments are where pictures of it show them.
 */
export function osirisApex(): SpacecraftGeometry {
  const hull = [
    foil([2.1, 2.1, 2.2], [0, 0, 0.1], FOIL),
    box([2.44, 2.44, 0.12], [0, 0, -1.05], GREY),
    box([2.2, 2.2, 0.08], [0, 0, 1.25], SILVER_FOIL),
    ...dish(2.1, [1.2, 0, 0.25]),
    // Cameras and lasers on the deck that looks at the asteroid.
    tube('z', 0.7, [0.34, 0.34], [-0.55, 0.6, -1.45], WHITE),
    tube('z', 0.5, [0.26, 0.26], [-0.5, -0.05, -1.35], GREY),
    foil([0.5, 0.45, 0.42], [-0.55, -0.7, -1.32], SILVER_FOIL, 0.02),
    tube('z', 0.12, [0.22, 0.22], [-0.55, 0.6, -1.85], DARK),
    // The arm that touched Bennu in 2020, folded out, with its round head.
    box([0.1, 0.1, 1.5], [0.55, 0.55, -1.8], GREY),
    tube('z', 0.12, [0.34, 0.3], [0.55, 0.55, -2.6], WHITE),
    // The engines at the back.
    ...[-0.6, -0.2, 0.2, 0.6].map((x) => tube('z', 0.26, [0.12, 0.26], [x, 0, 1.42], GREY)),
  ];
  return { hull: mergeGeometries(hull), panels: mergeGeometries(wings(1.15, 1, [1.7, 2.1])) };
}

/** Ramses, drawn like Hera, from which ESA builds it: a cube of 1.6 m between two wings. */
export function ramses(): SpacecraftGeometry {
  const hull = [
    foil([1.6, 1.6, 1.7], [0, 0, 0], SILVER_FOIL),
    box([1.7, 1.7, 0.08], [0, 0, -0.88], GREY),
    ...dish(1.13, [0.85, 0, 0.1]),
    tube('z', 0.42, [0.3, 0.3], [-0.4, 0.35, -1.1], WHITE),
    tube('z', 0.42, [0.3, 0.3], [-0.4, -0.35, -1.1], WHITE),
    tube('z', 0.05, [0.2, 0.2], [-0.4, 0.35, -1.33], DARK),
    tube('z', 0.05, [0.2, 0.2], [-0.4, -0.35, -1.33], DARK),
    foil([0.5, 0.4, 0.3], [0.35, 0.4, -1.05], FOIL, 0.02),
    // Two boxes with a small satellite each.
    foil([0.42, 0.5, 0.44], [0.35, -0.45, -1.1], FOIL, 0.02),
    tube('z', 0.36, [0.2, 0.42], [0, 0, 1.02], GREY),
    ...[-0.62, 0.62].flatMap((x) =>
      [-0.62, 0.62].map((y) => tube('z', 0.14, [0.05, 0.11], [x, y, 0.92], GREY)),
    ),
  ];
  return { hull: mergeGeometries(hull), panels: mergeGeometries(wings(0.8, 2, [1.6, 1.25])) };
}
