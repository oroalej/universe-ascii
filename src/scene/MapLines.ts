import { BufferGeometry, LineSegments, Vector3 } from 'three';
import { TAU } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { mapLineFragment, mapLineVertex } from '@/render/shaders/stars.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

const createMaterial = (color: Readonly<Vec3>) =>
  new OverlayMaterial({
    vertexShader: mapLineVertex,
    fragmentShader: mapLineFragment,
    uniforms: { uStrength: 1, uColor: new Vector3(...color) },
  });

/** Thin lines on a map. `lights` holds the brightness of both ends of each line. */
export class MapLines extends LineSegments<BufferGeometry, ReturnType<typeof createMaterial>> {
  constructor(positions: number[], lights: number[], color: Readonly<Vec3>) {
    super(geometryOf({ position: [positions, 3], aLight: [lights, 1] }), createMaterial(color));
    alwaysDrawn(this);
  }

  /** Circles around the middle of the map, each made of a number of steps. */
  static circles(radii: readonly number[], steps: number, color: Readonly<Vec3>): MapLines {
    const positions = radii.flatMap((radius) =>
      Array.from({ length: steps }, (_, i) =>
        [i, i + 1].flatMap((step) => {
          const angle = (TAU * step) / steps;
          return [radius * Math.cos(angle), radius * Math.sin(angle), 0];
        }),
      ).flat(),
    );
    const lights = new Array<number>(positions.length / 3).fill(1);
    return new MapLines(positions, lights, color);
  }
}
