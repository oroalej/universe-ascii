import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Reads the file of tools/collisions/pack_fireball.py: gas that a piece of the comet has heated on its way into the air of
 * Jupiter. Places are in km from where the piece went through the cloud tops: x back along the ground to where it came
 * from, y aside and z up. Times are in seconds from that moment.
 */
export interface FireballFilm {
  /** Cells along x, y and z. */
  cells: Readonly<Vec3>;
  frames: readonly FireballFrame[];
  /** From here on every parcel flies as if all of them had left the clouds at once. */
  leaves: number;
  /** Density, heat and gas from the upper clouds of one frame, four numbers for each cell. */
  cellsOf: (frame: number, out: Uint8Array) => void;
}

/** A place that shines, km, its temperature in K, and its share of all the light. */
export interface FireLight {
  at: Vec3;
  kelvin: number;
  share: number;
}

interface FireballFrame {
  time: number;
  low: Vec3;
  high: Vec3;
  /** How far the box leans over along x for each km up: places in it count from there. */
  lean: number;
  /** Density that the largest number stands for, kg/m3. */
  most: number;
  /** How far the wave has got along the clouds, km, and by what share the pressure rises there. */
  wave: readonly [reach: number, strength: number];
  /** The first one lies below the clouds, the others from the clouds to the top. */
  lights: readonly FireLight[];
}

export const FIRE_LIGHTS = 5;
const HEAD = 11 + 5 * FIRE_LIGHTS;
/** Pull of Jupiter at the clouds near 44 degrees south, km/s2: NASA fact sheet, 24.8 m/s2 at the equator. */
export const PULL = 0.0255;
/** Of a piece when it reaches the air, km/s: Chodas & Yeomans 1996. */
export const SPEED = 60.4;

export function parseFireball(data: ArrayBuffer): FireballFilm {
  const [many, nx, ny, nz] = new Uint32Array(data, 0, 4);
  const heads = new Float32Array(data, 16, many * HEAD);
  const [leaves] = new Float32Array(data, 16 + heads.byteLength, 1);
  const blocks = new Uint8Array(data, 20 + heads.byteLength);
  const count = nx * ny * nz;
  const frames = Array.from({ length: many }, (_, i): FireballFrame => {
    const head = [...heads.subarray(i * HEAD, (i + 1) * HEAD)];
    return {
      ...{ time: head[0], low: head.slice(1, 4) as Vec3, high: head.slice(4, 7) as Vec3 },
      ...{ lean: head[7], most: head[8], wave: [head[9], head[10]] },
      lights: Array.from({ length: FIRE_LIGHTS }, (__, k) => {
        const [x, y, z, kelvin, share] = head.slice(11 + 5 * k, 16 + 5 * k);
        return { at: [x, y, z], kelvin, share };
      }),
    };
  });
  return {
    ...{ cells: [nx, ny, nz], frames, leaves },
    cellsOf(frame, out) {
      for (let part = 0; part < 3; part++) {
        const from = (3 * frame + part) * count;
        // Each number is stored as the difference to the one before it.
        let value = 0;
        for (let i = 0; i < count; i++) {
          value = (value + blocks[from + i]) & 255;
          out[4 * i + part] = value;
        }
      }
    },
  };
}

/** What there is of the fireball at a moment. */
export interface FireballNow {
  /** The two frames around it, and how far it is from one to the other. */
  frames: readonly [number, number];
  share: number;
  /** The box of the cells. */
  low: Vec3;
  high: Vec3;
  lean: number;
  /** Around all of it now: the same box, or after the last frame where that has got to. */
  from: Vec3;
  to: Vec3;
  wave: readonly [reach: number, strength: number];
  lights: readonly FireLight[];
  /**
   * After the last frame: seconds that parcels have flown in it and by now. The same way through the air at another time
   * tells where each of them has got.
   */
  flown: readonly [then: number, now: number];
}

/** Of Jupiter, km: enough for a box around everything. */
const RADIUS = 66_000;

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
const mixAll = <T extends readonly number[]>(a: T, b: T, share: number): T =>
  a.map((value, i) => mix(value, b[i], share)) as unknown as T;

/** Where a parcel is after so many seconds that was somewhere in the last frame. */
function carried([x, y, z]: Readonly<Vec3>, then: number, now: number): Vec3 {
  const grown = now / then;
  return [x * grown, y * grown, (z + 0.5 * PULL * then ** 2) * grown - 0.5 * PULL * now ** 2];
}

/** The box around everything, km. Its x counts from the leaning axis, and the ground bends away below it. */
function around(
  low: Readonly<Vec3>,
  high: Readonly<Vec3>,
  lean: number,
  then: number,
  now: number,
): { from: Vec3; to: Vec3 } {
  const from = carried(low, then, now);
  const to = carried(high, then, now);
  const fallen = 0.5 * PULL * now * (then - now);
  for (const corner of [from, to]) corner[0] -= lean * fallen;
  const wide =
    Math.max(...[from[0], to[0], to[1]].map(Math.abs)) + Math.abs(lean) * Math.max(0, to[2]);
  const sinks = wide ** 2 / (2 * RADIUS);
  from[2] = Math.max(from[2], -20) - sinks;
  from[0] -= Math.abs(lean) * sinks;
  to[0] += Math.abs(lean) * sinks;
  return { from, to };
}

/** Null before the first frame. */
export function fireballAt({ frames, leaves }: FireballFilm, since: number): FireballNow | null {
  if (since < frames[0].time) return null;
  const last = frames.length - 1;
  const then = frames[last].time - leaves;
  if (since >= frames[last].time) {
    const { low, high, lean, wave, lights } = frames[last];
    const now = since - leaves;
    return {
      ...{ frames: [last, last], share: 0, wave, flown: [then, now], low, high, lean },
      ...around(low, high, lean, then, now),
      lights: lights.map((light) => ({ ...light, at: carried(light.at, then, now) })),
    };
  }
  let i = 0;
  while (frames[i + 1].time <= since) i++;
  const [a, b] = [frames[i], frames[i + 1]];
  const share = Math.log(since / a.time) / Math.log(b.time / a.time);
  const [low, high] = [mixAll(a.low, b.low, share), mixAll(a.high, b.high, share)];
  const lean = mix(a.lean, b.lean, share);
  return {
    ...{ frames: [i, i + 1], share, flown: [then, then], low, high, lean },
    ...around(low, high, lean, then, then),
    wave: mixAll(a.wave, b.wave, share),
    lights: a.lights.map((light, k) => ({
      at: mixAll(light.at, b.lights[k].at, share),
      kelvin: mix(light.kelvin, b.lights[k].kelvin, share),
      share: mix(light.share, b.lights[k].share, share),
    })),
  };
}
