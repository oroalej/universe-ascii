import {
  BufferGeometry,
  Float32BufferAttribute,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { markFragment, markVertex } from '@/render/shaders/galaxy.ts';

/** A ring that keeps its size on the screen, to mark a place. `size` is in samples of the picture. */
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
  return mark;
}
