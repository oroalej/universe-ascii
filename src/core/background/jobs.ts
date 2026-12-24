import {
  drawOtherGalaxy,
  type GalaxyLook,
  layPicture,
  type MapPicture,
} from '@/core/cosmos/galaxyMaps.ts';
import { drawNebula, FULLEST, type NebulaId } from '@/core/cosmos/nebulaShapes.ts';
import { columnsOf, discToPicture } from '@/core/cosmos/pictures.ts';
import { unpackStars } from '@/core/galaxy/meeting.ts';
import { drawCoreGas } from '@/core/galaxy/coreGas.ts';
import { drawArms } from '@/core/galaxy/miniSpiral.ts';
import { drawGalaxyMap, type GalaxyMap } from '@/core/galaxy/galaxyMap.ts';
import { drawNearGas } from '@/core/galaxy/nearGas.ts';
import { type BarMap, drawBarMap } from '@/core/galaxy/structure.ts';
import { drawGravityMap } from '@/core/gravity/lagrange.ts';
import { halfFloats } from '@/core/math/halfFloat.ts';
import { castShadows } from '@/core/math/shadows.ts';
import { type BirthRecord, parseBirth } from '@/core/moon/record.ts';
import { drawGrain, drawNoise } from '@/core/math/noiseVolumes.ts';

/**
 * Work that takes too long for the time between two frames. `app/background.ts` hands it to another
 * thread, so whatever goes in or comes out is plain data. Each job pauses now and then: where there is
 * no other thread, it runs bit by bit between the frames.
 */

/** Share of a nebula that is not overexposed. */
const EXPOSED_FOR = 0.97;

/**
 * Light along the line of sight that only few places in a nebula exceed. Nebulae differ a lot in how
 * bright they are, and each is exposed for this, like a photo.
 */
function fullestColumn(size: number, values: Uint8Array): number {
  const columns = new Float64Array(size * size);
  const light = Float64Array.from({ length: 256 }, (_, v) => (v / 255) ** 2 * FULLEST);
  for (let i = 0; i < size ** 3; i++) {
    const strongest = Math.max(values[i * 4], values[i * 4 + 1], values[i * 4 + 2]);
    columns[i % columns.length] += (light[strongest] * 2) / size;
  }
  const lit = columns.filter((column) => column > 1e-3).sort();
  return lit[Math.floor(lit.length * EXPOSED_FOR)] ?? 1;
}

/** `meet` is where the lines of sight of its picture meet, see `columnsOf`; null without a picture. */
function* nebula({ id, size, meet }: { id: NebulaId; size: number; meet: number | null }) {
  const { values } = yield* drawNebula(id, size);
  const fullest = fullestColumn(size, values);
  yield;
  const columns = meet === null ? null : halfFloats(columnsOf(size, values, FULLEST, meet));
  return { values, fullest, columns };
}

/** The maps of the Milky Way, also as half floats for the graphics card. */
export interface MilkyWayMaps {
  map: GalaxyMap;
  bar: BarMap;
  mapHalves: Uint16Array<ArrayBuffer>;
  barHalves: Uint16Array<ArrayBuffer>;
}
function* milkyWay({ size }: { size: number }): Generator<void, MilkyWayMaps, void> {
  const bar = yield* drawBarMap();
  const map = yield* drawGalaxyMap(size);
  return { map, bar, mapHalves: halfFloats(map.values), barHalves: halfFloats(bar.values) };
}

const galaxy = ({ look, size }: { look: GalaxyLook; size: number }) => drawOtherGalaxy(look, size);

const galaxyPicture = ({
  size,
  picture,
  placement,
}: {
  size: number;
  picture: Omit<MapPicture, 'toPicture'>;
  /** Where the picture lies on the disc. */
  placement: Parameters<typeof discToPicture>;
}) => layPicture(size, { ...picture, toPicture: discToPicture(...placement) });

const gravityMap = ({ mu }: { mu: number }) => drawGravityMap(mu);

/** The computed birth of the Moon, unpacked. */
function* moonBirth({ data }: { data: ArrayBuffer }): Generator<void, BirthRecord, void> {
  yield;
  return parseBirth(data);
}

export const jobs = {
  gravityMap,
  nebula,
  milkyWay,
  coreGas: drawCoreGas as (order: null) => ReturnType<typeof drawCoreGas>,
  nearGas: drawNearGas as (order: null) => ReturnType<typeof drawNearGas>,
  miniSpiral: drawArms as (order: null) => ReturnType<typeof drawArms>,
  galaxy,
  galaxyPicture,
  meetingStars: unpackStars,
  shadows: castShadows,
  moonBirth,
  noise: drawNoise as (order: null) => ReturnType<typeof drawNoise>,
  grain: drawGrain as (order: null) => ReturnType<typeof drawGrain>,
};
export type Jobs = typeof jobs;
export type JobName = keyof Jobs;
export type Order<N extends JobName> = Parameters<Jobs[N]>[0];
export type Outcome<N extends JobName> =
  ReturnType<Jobs[N]> extends Generator<void, infer Result, void> ? Result : never;

/** Starts a job. TypeScript cannot see that the order fits the job. */
export const start = <N extends JobName>(name: N, order: Order<N>) =>
  (jobs[name] as (order: Order<N>) => Generator<void, Outcome<N>, void>)(order);
