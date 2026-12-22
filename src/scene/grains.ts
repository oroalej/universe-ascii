import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { grainFragment, grainVertex } from '@/render/shaders/winds.ts';

export const MOST_GRAINS = 5200;
/** Three random numbers for each grain, the same on every visit (mulberry32). */
const random = (() => {
  let state = 20_261_222;
  return Float32Array.from({ length: MOST_GRAINS * 3 }, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  });
})();
export const [ONE, TWO, THREE] = [0, 1, 2];
export const spread = (index: number, which: number): number => random[index * 3 + which];

/** Position on some axes in its own unit of length, and brightness. */
export type Grain = [x: number, y: number, z: number, light: number];
export type Flow = (index: number, days: number, out: Grain) => void;

export type GrainPoints = Points<BufferGeometry, ShaderMaterial>;

export function createGrains({ count, color }: { count: number; color: Vec3 }): GrainPoints {
  const geometry = new BufferGeometry();
  const attribute = (size: number) =>
    new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', attribute(3));
  geometry.setAttribute('aLight', attribute(1));
  const material = new ShaderMaterial({
    vertexShader: grainVertex,
    fragmentShader: grainFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: new Vector3(...color) }, uStrength: { value: 0 } },
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}

const grain: Grain = [0, 0, 0, 0];

/**
 * Puts every grain where the flow has taken it.
 * @param unit km per unit of length of the flow
 * @param m axes of the flow, on ecliptic axes
 * @param at its centre, relative to the camera
 */
export function moveGrains(
  points: Points,
  { flow, count, unit }: { flow: Flow; count: number; unit: number },
  days: number,
  m: Readonly<Mat3>,
  at: Readonly<Vec3>,
): void {
  const position = points.geometry.getAttribute('position');
  const light = points.geometry.getAttribute('aLight');
  const scaled = m.map((value) => value * unit) as Mat3;
  const moved: Vec3 = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    flow(i, days, grain);
    const [x, y, z] = apply(moved, scaled, [grain[0], grain[1], grain[2]]);
    position.setXYZ(i, x + at[0], y + at[1], z + at[2]);
    light.setX(i, grain[3]);
  }
  position.needsUpdate = true;
  light.needsUpdate = true;
}
