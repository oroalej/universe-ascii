import { Points, Vector3 } from 'three';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { createRandom } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { grainFragment, grainVertex } from '@/render/shaders/winds.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

export const MOST_GRAINS = 5200;
/** Three random numbers for each grain, the same on every visit. */
const random = Float32Array.from({ length: MOST_GRAINS * 3 }, createRandom(20_261_222));
export const [ONE, TWO, THREE] = [0, 1, 2];
export const spread = (index: number, which: number): number => random[index * 3 + which];

/** Position on some axes in its own unit of length, and brightness. */
export type Grain = [x: number, y: number, z: number, light: number];
export type Flow = (index: number, days: number, out: Grain) => void;

const createMaterial = (color: Vec3) =>
  new GlowMaterial({
    vertexShader: grainVertex,
    fragmentShader: grainFragment,
    uniforms: { uColor: new Vector3(...color), uStrength: 0 },
  });

const grain: Grain = [0, 0, 0, 0];

/** Grains that something carries along. */
export class Grains extends Points<
  LiveGeometry<'position' | 'aLight'>,
  ReturnType<typeof createMaterial>
> {
  readonly count: number;

  constructor(count: number, color: Vec3) {
    super(LiveGeometry.ofSize(count, { position: 3, aLight: 1 }), createMaterial(color));
    this.count = count;
    alwaysDrawn(this, 1);
  }

  /**
   * Puts every grain where the flow has taken it.
   * @param unit km per unit of length of the flow
   * @param axes of the flow, on ecliptic axes
   * @param at its centre, relative to the camera
   */
  follow(
    { flow, unit }: { flow: Flow; unit: number },
    days: number,
    axes: Readonly<Mat3>,
    at: Readonly<Vec3>,
  ): void {
    const { position, aLight } = this.geometry.attributes;
    const scaled = axes.map((value) => value * unit) as Mat3;
    const moved: Vec3 = [0, 0, 0];
    for (let i = 0; i < this.count; i++) {
      flow(i, days, grain);
      const [x, y, z] = apply(moved, scaled, [grain[0], grain[1], grain[2]]);
      position.setXYZ(i, x + at[0], y + at[1], z + at[2]);
      aLight.setX(i, grain[3]);
    }
    this.geometry.send();
  }
}
