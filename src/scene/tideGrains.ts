import { BufferAttribute, BufferGeometry, Points, type WebGLRenderer } from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { fallOf } from '@/core/tides/fall.ts';
import { between, parseRecord, smoothWeights, type TideRecord } from '@/core/tides/record.ts';
import { HOLE, starAt, TORN } from '@/core/tides/tornStar.ts';
import type { LiveGeometry } from '@/scene/parts/geometry.ts';
import { samplesDown } from '@/scene/screenSize.ts';
import type { SceneMaterial } from '@/scene/parts/materials.ts';

/** The computed places of all pieces, once they have been loaded. Loads on the first call. */
export function loadRecord(name: 'star' | 'moon'): () => TideRecord | null {
  let record: TideRecord | null = null;
  let asked = false;
  return () => {
    if (!asked) {
      asked = true;
      fetchBinary(dataUrl(`tides/${name}.bin`))
        .then((data) => (record = parseRecord(data)))
        .catch((error: unknown) => console.warn(`Could not load the torn ${name}`, error));
    }
    return record;
  };
}

/** Points whose shader works out their size on the screen from their size in space. */
export class Grains<
  Geometry extends BufferGeometry,
  Uniforms extends { uHeight: number },
> extends Points<Geometry, SceneMaterial<Uniforms>> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.uniforms.uHeight.value = samplesDown(renderer);
  }
}

/** The four moments around a time, and how much each of them counts. */
export function around({ moments }: TideRecord, time: number) {
  const { index, share } = between(moments, time);
  const last = moments.length - 1;
  const four = [index - 1, index, index + 1, index + 2].map((i) =>
    Math.min(last, Math.max(0, i)),
  ) as [number, number, number, number];
  // A moment before the first or after the last one, so that no two are at the same time.
  const times = four.map((i) => moments[i].time) as [number, number, number, number];
  if (index === 0) times[0] = 2 * times[1] - times[2];
  if (index === last - 1) times[3] = 2 * times[2] - times[1];
  return { four, weights: smoothWeights(times, share) };
}

/** Three numbers for each piece at a time, smoothly from moment to moment, without the middles. */
export function placesAt(record: TideRecord, time: number, out: Float32Array): void {
  const { four, weights } = around(record, time);
  const [a, b, c, d] = four.map((i) => record.moments[i].places);
  const [p, q, r, s] = four.map((i, k) => record.moments[i].step * weights[k]);
  for (let i = 0; i < out.length; i++) out[i] = a[i] * p + b[i] * q + c[i] * r + d[i] * s;
}

/** The middle of the torn star, in its radii from the hole. */
export function middleAt(record: TideRecord, time: number): Vec3 {
  const { four, weights } = around(record, time);
  // Told from the way of the star, which is smoother than a few moments of it.
  const place = starAt(time);
  four.forEach((i, k) => {
    const moment = record.moments[i];
    const way = starAt(moment.time);
    for (let axis = 0; axis < 3; axis++)
      place[axis] += weights[k] * (moment.middle[axis] - way[axis]);
  });
  return place;
}

/** What the file of the star holds for each piece besides its places. */
export function readGas(record: TideRecord) {
  const { count, rest, moments } = record;
  const bytes = new Uint8Array(rest);
  const row = (index: number) => bytes.subarray(index * count, (index + 1) * count);
  const from = new Float32Array(count * 3);
  placesAt(record, moments[0].time, from);
  return {
    /** Its place in the whole star, in radii of it. */
    from,
    /** 0 in the middle of the star and 1 at its surface. */
    depth: Float32Array.from(row(0), (value) => value / 255),
    /** Whether what is left of the star keeps it. */
    stays: row(1),
    /** Distance to its neighbours at each moment, 16 steps for each factor of 2. */
    spacing: moments.map((_, i) => row(2 + i)),
  };
}
export type Gas = ReturnType<typeof readGas>;

export const spacingOf = (step: number): number => 2 ** ((step - 128) / 16);

/** Fills in how far each piece is from its neighbours, next to how deep it was in the star. */
export function spacingAt(record: TideRecord, gas: Gas, time: number, grains: Float32Array): void {
  const { index, share } = between(record.moments, time);
  const [from, to] = [gas.spacing[index], gas.spacing[index + 1]];
  for (let i = 0; i < record.count; i++) {
    grains[2 * i + 1] = spacingOf(from[i] + (to[i] - from[i]) * share);
  }
}

/** The orbits of all pieces that leave the star. */
export function fallsOf(record: TideRecord, gas: Gas): BufferGeometry {
  const { ending, count } = record;
  const last = gas.spacing[gas.spacing.length - 1];
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !gas.stays[i]);
  const falls = new Float32Array(free.length * 4);
  const axes = new Float32Array(free.length * 3);
  const sides = new Float32Array(free.length * 3);
  const grains = new Float32Array(free.length * 2);
  const left = new Float32Array(free.length);
  const from = new Float32Array(free.length * 3);
  free.forEach((i, k) => {
    const [x, y, z, u, v, w] = ending.subarray(6 * i, 6 * i + 6);
    const fall = fallOf([x, y, z], [u, v, w], TORN.end, HOLE);
    falls.set([fall.closest, fall.bound, fall.at, fall.turn], 4 * k);
    axes.set(fall.axis, 3 * k);
    sides.set(fall.side, 3 * k);
    grains.set([gas.depth[i], spacingOf(last[i])], 2 * k);
    left[k] = Math.hypot(x, y, z);
    from.set(gas.from.subarray(3 * i, 3 * i + 3), 3 * k);
  });
  const geometry = new BufferGeometry();
  const add = (name: string, values: Float32Array, size: number) =>
    geometry.setAttribute(name, new BufferAttribute(values, size));
  // Three.js takes the number of points from "position", which the shader does not use.
  add('position', axes, 3);
  add('aFall', falls, 4);
  add('aAxis', axes, 3);
  add('aSide', sides, 3);
  add('aGrain', grains, 2);
  add('aLeft', left, 1);
  add('aFrom', from, 3);
  return geometry;
}

export type GasGeometry = LiveGeometry<'position' | 'aGrain'>;
