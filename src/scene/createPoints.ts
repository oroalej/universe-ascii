import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import type { ExampleStars } from '@/core/cosmos/exampleStars.ts';
import { dotVertex } from '@/render/shaders/blackHole.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { keepSize } from '@/scene/createMark.ts';
import { OVERLAY } from '@/scene/volumes.ts';

/** Glowing points of a fixed size on the screen. */
export function createPoints({ positions, colors, sizes }: ExampleStars) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
  const points = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: dotVertex,
      fragmentShader: galaxyFragment,
      uniforms: { uStrength: { value: 1 }, uLarger: { value: 1 } },
      ...OVERLAY,
    }),
  );
  points.frustumCulled = false;
  keepSize(points);
  return points;
}
