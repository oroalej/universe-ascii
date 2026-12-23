import {
  type BufferGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Vector3,
} from 'three';
import { crumbFragment, crumbVertex } from '@/render/shaders/cometCrash.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';

/** Rocks of the comet. */
export const createRocks = (defines: Record<string, number>) =>
  new SceneMaterial({
    defines,
    vertexShader: crumbVertex,
    fragmentShader: crumbFragment,
    uniforms: {
      ...{ uSample: 1e-3, uSize: 1.25, uLoose: 0, uStrength: 1, uTurned: 0 },
      ...{ uSunView: new Vector3(), uPlanetView: new Vector3(), uPlanetshine: 0 },
      ...{ uFireView: new Vector3(), uFire: 0, uSky: 0 },
    },
  });

/** Grains of the pile, each with several smaller things around it. */
export function aroundGrains(
  shape: BufferGeometry,
  grains: Float32Array,
  radii: Float32Array,
  each: number,
) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', shape.getAttribute('position'));
  const places = new InstancedBufferAttribute(grains, 4, false, each);
  geometry.setAttribute('aGrain', places);
  geometry.setAttribute('aRadius', new InstancedBufferAttribute(radii, 1, false, each));
  geometry.instanceCount = radii.length * each;
  return { geometry, places };
}
