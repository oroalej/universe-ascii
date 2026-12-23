import { SphereGeometry } from 'three';

/** Three.js builds spheres around y; the body-fixed frame has its pole on z. */
const createSphere = (around: number, down: number): SphereGeometry =>
  new SphereGeometry(1, around, down).rotateX(Math.PI / 2);

/** For whatever fills a good part of the screen. */
export const unitSphere = createSphere(96, 64);

/**
 * Coarser spheres, with the largest radius for which they look just as round: the flat sides then stay
 * within a tenth of a sample of the circle.
 */
const COARSER = [
  { most: 3, sphere: createSphere(12, 8) },
  { most: 12, sphere: createSphere(24, 16) },
  { most: 47, sphere: createSphere(48, 32) },
];

/** A sphere with no more triangles than can be seen, for a radius on the screen in samples. */
export const sphereFor = (radius: number): SphereGeometry =>
  COARSER.find(({ most }) => radius <= most)?.sphere ?? unitSphere;
