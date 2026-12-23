import {
  type BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  PlaneGeometry,
  RingGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  antenna,
  both,
  box,
  GOLD,
  paint,
  SILVER,
  type Triple,
  tube,
  WHITE,
} from '@/scene/spacecraftModels.ts';

/**
 * Models of the craft in the story of DART, in metres on their own axes. Sizes: Daly et al. 2023, Chabot et al. 2024 and
 * the frame kernel of the mission for DART, Dotto et al. 2021 for LICIACube, ESA for Hera. Small parts and the colours of
 * covers are drawn after pictures.
 */

const BLACK: Triple = [0.05, 0.05, 0.07];
const GREY: Triple = [0.34, 0.35, 0.39];
const FOIL: Triple = [0.78, 0.66, 0.46];
const BLUE: Triple = [0.13, 0.17, 0.42];

/** How a part is drawn: smooth, crumpled foil, or solar cells. */
type Cover = 'smooth' | 'foil' | 'cells' | 'small cells';
const COVERS: Readonly<Record<Cover, number>> = { smooth: 0, foil: 1, cells: 2, 'small cells': 3 };
function covered(cover: Cover, ...parts: BufferGeometry[]): BufferGeometry[] {
  for (const part of parts) {
    const { count } = part.getAttribute('position');
    const kind = new Float32Array(count).fill(COVERS[cover]);
    part.setAttribute('aCover', new Float32BufferAttribute(kind, 1));
  }
  return parts;
}

/** A small nozzle that points along x. */
const nozzle = (side: 1 | -1, y: number, z: number): BufferGeometry =>
  paint(
    new ConeGeometry(0.035, 0.09, 8, 1, true).rotateZ((side * Math.PI) / 2),
    ...([GREY, [side * 0.68, y, z]] as const),
  );

/** Half the width of the box of DART across the solar arrays, and how long and wide one of them is. */
export const DART_HALF = 0.65;
export const ROSA = { long: 8.5, wide: 2.3, arm: 0.3 } as const;

/**
 * DART. The end with the telescope is at -z, which flies ahead, and the ion engine at +z. The solar arrays reach out to
 * both sides along y, and the flat antenna sits on +y.
 */
export function dartHull(): BufferGeometry {
  const spiral = [0.27, 0.21, 0.15, 0.09].map((radius) =>
    paint(new RingGeometry(radius - 0.012, radius, 28).rotateX(-Math.PI / 2), GREY, [
      ...([-0.2, 0.79, 0.1] as const),
    ]),
  );
  return mergeGeometries([
    ...covered('foil', box([1.2, 1.3, 1.3], [0, 0, 0], FOIL)),
    ...covered(
      'smooth',
      // Panels on the four long sides, with room between them for the foil.
      ...both((side) => [
        box([0.03, 1.02, 1.06], [side * 0.61, 0, 0], WHITE),
        box([0.94, 0.03, 0.42], [0, side * 0.66, -0.36], WHITE),
        // Tanks and boxes at the end with the engine.
        box([0.24, 0.3, 0.14], [side * 0.36, 0.42, 0.7], GREY),
        box([0.2, 0.34, 0.12], [side * 0.4, -0.36, 0.7], SILVER),
      ]),
      // The telescope with its round door, and the star tracker next to it.
      tube('z', 0.62, 0.36, [0.05, 0.12, -0.92], BLACK),
      tube('z', 0.05, 0.4, [0.05, 0.12, -1.22], SILVER),
      paint(
        new CircleGeometry(0.104, 20).rotateX(Math.PI),
        [0.16, 0.2, 0.34],
        [0.05, 0.12, -1.246],
      ),
      paint(new CylinderGeometry(0.19, 0.19, 0.015, 20).rotateX(1.25), SILVER, [0.05, 0.42, -1.3]),
      tube('z', 0.34, 0.16, [-0.32, -0.5, -0.8], GREY),
      tube('z', 0.05, 0.19, [-0.32, -0.5, -0.99], BLACK),
      // The ion engine.
      tube('z', 0.3, 0.72, [0, 0, 0.8], GREY),
      tube('z', 0.12, 0.62, [0, 0, 0.98], SILVER),
      paint(new CircleGeometry(0.27, 28), [0.24, 0.27, 0.33], [0, 0, 1.045]),
      // The flat antenna on its arm.
      box([0.08, 0.16, 0.08], [-0.2, 0.7, 0.1], GREY),
      tube('y', 0.03, 0.6, [-0.2, 0.775, 0.1], WHITE),
      ...spiral,
      // Twelve small engines, near both ends.
      ...both((side) =>
        both((other) => [
          nozzle(side, other * 0.285, -0.6),
          nozzle(side, other * 0.285, 0.55),
          nozzle(side, other * 0.39, 0.62),
        ]),
      ),
      ...both((side) => [tube('y', 0.24, 0.2, [0, side * (DART_HALF + 0.12), 0], GREY)]),
    ),
    ...covered(
      'foil',
      tube('z', 0.3, 0.44, [0.05, 0.12, -0.76], FOIL),
      box([0.5, 0.4, 0.1], [-0.28, 0.3, 0.69], GOLD),
    ),
  ]);
}

/** The blanket of one solar array, from its arm outwards along y, and the two booms that hold it. */
export function rosaBlanket(): BufferGeometry {
  const { long, wide } = ROSA;
  const sheet = new PlaneGeometry(wide - 0.16, long, 1, 24);
  return mergeGeometries([
    ...covered('cells', paint(sheet, BLUE, [0, long / 2, 0])),
    ...covered(
      'smooth',
      ...both((side) => [tube('y', long, 0.055, [side * (wide / 2), long / 2, -0.02], SILVER)]),
    ),
  ]);
}
/** The end that the blanket unrolls from: a cylinder across it. */
export const rosaRoll = (): BufferGeometry =>
  mergeGeometries(
    covered(
      'foil',
      tube('x', ROSA.wide + 0.14, 1, [0, 0, 0], GOLD),
      tube('x', ROSA.wide + 0.22, 0.4, [0, 0, 0], SILVER),
    ),
  );
export const rosaArm = (): BufferGeometry =>
  mergeGeometries(
    covered(
      'smooth',
      box([0.12, ROSA.arm, 0.12], [0, -ROSA.arm / 2, 0], SILVER),
      box([ROSA.wide + 0.1, 0.07, 0.07], [0, 0, 0], SILVER),
    ),
  );

/** The spring-loaded box that LICIACube sits in. Which side of DART it was on is not published. */
export const cubeCase = (): BufferGeometry =>
  mergeGeometries(
    covered(
      'smooth',
      ...both((side) => [
        box([0.42, 0.02, 0.3], [-0.82, side * 0.16, -0.05], GREY),
        box([0.42, 0.32, 0.02], [-0.82, 0, -0.05 + side * 0.15], GREY),
      ]),
    ),
  );

/** LICIACube: its cameras look along +z, and its two wings reach out along y. */
export function cubeHull(): BufferGeometry {
  return mergeGeometries([
    ...covered('foil', box([0.1, 0.2, 0.3], [0, 0, 0], FOIL)),
    ...covered(
      'smooth',
      box([0.104, 0.2, 0.02], [0, 0, 0.145], GREY),
      tube('z', 0.05, 0.07, [0, 0.05, 0.16], BLACK),
      tube('z', 0.03, 0.036, [0.01, -0.05, 0.155], BLACK),
      box([0.006, 0.12, 0.14], [0.052, 0, -0.03], WHITE),
      tube('z', 0.03, 0.05, [0, 0.05, -0.16], GREY),
    ),
  ]);
}
export const cubeWings = (): BufferGeometry =>
  mergeGeometries([
    ...covered(
      'small cells',
      ...both((side) => [
        paint(new PlaneGeometry(0.2, 0.3), BLUE, [0, side * 0.27, 0]),
        paint(new PlaneGeometry(0.2, 0.3), BLUE, [0, side * 0.585, 0]),
      ]),
    ),
    ...covered(
      'smooth',
      ...both((side) => [box([0.02, 0.04, 0.006], [0, side * 0.11, 0], SILVER)]),
    ),
  ]);

/** Hera: a cube with an antenna 1.13 m wide, and two solar wings of three panels each. */
export function heraHull(): BufferGeometry {
  return mergeGeometries([
    ...covered('foil', box([1.6, 1.6, 1.7], [0, 0, 0], FOIL)),
    ...covered(
      'smooth',
      ...both((side) => [box([1.1, 0.03, 1.2], [0, side * 0.81, 0], WHITE)]),
      antenna(1.13, [1.0, 0, 0.1], WHITE).rotateY(0),
      // The deck with the cameras looks down.
      tube('z', 0.36, 0.2, [0.25, 0.3, -0.98], GREY),
      tube('z', 0.36, 0.2, [0.25, -0.1, -0.98], GREY),
      box([0.4, 0.3, 0.24], [-0.4, 0.3, -0.95], GREY),
      box([0.36, 0.24, 0.12], [-0.4, -0.4, -0.9], WHITE),
      tube('z', 0.2, 0.34, [0, 0, 0.95], GREY),
    ),
  ]);
}
export const heraWings = (): BufferGeometry =>
  mergeGeometries([
    ...covered(
      'cells',
      ...both((side) =>
        [0, 1, 2].map((i) =>
          paint(new PlaneGeometry(1.24, 1.42), BLUE, [0, side * (1.62 + 1.49 * i), 0]),
        ),
      ),
    ),
    ...covered('smooth', ...both((side) => [box([0.06, 0.2, 0.05], [0, side * 0.88, 0], SILVER)])),
  ]);
