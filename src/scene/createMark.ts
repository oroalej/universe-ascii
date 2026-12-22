import {
  BufferGeometry,
  Float32BufferAttribute,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { markFragment, markVertex } from '@/render/shaders/galaxy.ts';

const canvas = new Vector2();

/** Samples of the picture per CSS pixel: sharp screens get more and smaller characters. */
export const sampleDensity = (renderer: WebGLRenderer): number =>
  (renderer.getRenderTarget() ?? renderer.domElement).height / renderer.getSize(canvas).y;

/** Density of an ordinary screen, for which the points are sized. */
const USUAL_DENSITY = 0.6;

/** How much larger points have to be on this screen to keep their size. */
export const largerPoints = (renderer: WebGLRenderer): number =>
  Math.max(1, sampleDensity(renderer) / USUAL_DENSITY);

/** Lets points keep their size on sharp screens, with the uniform `uLarger`. */
export function keepSize(points: Points<BufferGeometry, ShaderMaterial>): void {
  points.onBeforeRender = (renderer) => {
    points.material.uniforms.uLarger.value = largerPoints(renderer);
  };
}

/** A ring that keeps its size on the screen, to mark a place. `size` is in CSS pixels. */
export function createMark(place: Readonly<Vec3>, color: Readonly<Vec3>, size: number) {
  const mark = new Points(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(place, 3)),
    new ShaderMaterial({
      vertexShader: markVertex,
      fragmentShader: markFragment,
      uniforms: {
        uSize: { value: size },
        uColor: { value: new Vector3(...color) },
        uStrength: { value: 1 },
      },
      blending: NormalBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mark.frustumCulled = false;
  mark.onBeforeRender = (renderer) => {
    mark.material.uniforms.uSize.value = size * sampleDensity(renderer);
  };
  return mark;
}
