import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  LineSegments,
  ShaderMaterial,
} from 'three';
import { threadFragment, threadVertex } from '@/render/shaders/magnetism.ts';

export type Threads = LineSegments<BufferGeometry, ShaderMaterial>;

/** Lines of equal length whose points change all the time. Positions are relative to the camera. */
export function createThreads(lines: number, points: number): Threads {
  const geometry = new BufferGeometry();
  for (const name of ['position', 'aColor']) {
    const values = new Float32Array(lines * points * 3);
    geometry.setAttribute(name, new BufferAttribute(values, 3).setUsage(DynamicDrawUsage));
  }
  const pairs: number[] = [];
  for (let line = 0; line < lines; line++) {
    for (let i = 1; i < points; i++) pairs.push(line * points + i - 1, line * points + i);
  }
  geometry.setIndex(pairs);
  const material = new ShaderMaterial({
    vertexShader: threadVertex,
    fragmentShader: threadFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: { uStrength: { value: 0 } },
  });
  const object = new LineSegments(geometry, material);
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = 1;
  return object;
}
