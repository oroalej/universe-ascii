import {
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
} from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { shapeModels } from '@/app/shapeModels.ts';
import type { BodyAppearance } from '@/core/bodies/types.ts';
import { HORIZON_DIRECTIONS, parseShape, type ShapeModel } from '@/core/bodies/shapeModel.ts';

const cache = new Map<string, BufferGeometry | null>();

/** Returns the measured shape in km once it has loaded. Starts loading on the first call. */
export function shapeGeometry({
  file,
  step,
}: NonNullable<BodyAppearance['shape']>): BufferGeometry | null {
  const cached = cache.get(file);
  if (cached !== undefined) return cached;
  cache.set(file, null);
  fetchBinary(dataUrl(`shapes/${file}`)).then(
    (data) => {
      const shape = parseShape(data, step);
      shapeModels.set(file, shape);
      cache.set(file, build(shape));
    },
    () => console.warn(`Could not load ${file}; using a simple shape`),
  );
  return null;
}

function build({ positions, corners, horizons }: ShapeModel): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(corners, 1));
  geometry.computeVertexNormals();
  const buffer = new InterleavedBuffer(horizons, HORIZON_DIRECTIONS);
  for (let i = 0; i < HORIZON_DIRECTIONS / 4; i++) {
    geometry.setAttribute(`aHorizon${i}`, new InterleavedBufferAttribute(buffer, 4, i * 4, true));
  }
  return geometry;
}
