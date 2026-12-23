import { Vector2, type WebGLRenderer } from 'three';

const canvas = new Vector2();

/** Samples of the picture per CSS pixel: sharp screens get more and smaller characters. */
export const sampleDensity = (renderer: WebGLRenderer): number =>
  samplesDown(renderer) / renderer.getSize(canvas).y;

/** Height of the picture in samples. */
export const samplesDown = (renderer: WebGLRenderer): number =>
  (renderer.getRenderTarget() ?? renderer.domElement).height;

/** Density of an ordinary screen, for which the points are sized. */
const USUAL_DENSITY = 0.6;

/** How much larger points have to be on this screen to keep their size. */
export const largerPoints = (renderer: WebGLRenderer): number =>
  Math.max(1, sampleDensity(renderer) / USUAL_DENSITY);
