import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';
import type { AuroraModel } from '@/app/AuroraModel.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DAYS_PER_JULIAN_YEAR, DEG } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { length, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { type BeltIndex, EARTH_REACH, EarthBelts } from '@/core/physics/earthBelts.ts';
import { TYPICAL_KP } from '@/core/physics/aurora.ts';
import { dipoleOf } from '@/core/physics/magneticField.ts';
import { harmonicsOf, isFlipped, modelRadius } from '@/core/physics/planetFields.ts';
import { CYCLE, PERIOD, plasmapause } from '@/core/physics/radialDiffusion.ts';
import {
  type BeltPlanet,
  beltShapes,
  type BeltTable,
  type Kind,
  type OffsetDipole,
  offsetDipole,
  planetTable,
  type Times,
  timesOf,
} from '@/core/physics/radiationBelts.ts';

export const hasBelts = (id: string): id is BeltPlanet => id === 'earth' || id in beltShapes;
export const beltReach = (id: BeltPlanet): number =>
  id === 'earth' ? EARTH_REACH : beltShapes[id].reach;

const yearOf = (tdb: number): number => 2000 + tdb / DAYS_PER_JULIAN_YEAR;
/** The field of the Earth changes slowly. */
const ERA_YEARS = 1;

/** Kp that the belts of the Earth follow, and the date it was measured on. */
export interface Storminess {
  kp: number;
  /** The same as the date where the record has it, otherwise one or more cycles of the Sun away. */
  measuredOn: number;
}

/** Belts of particles that are trapped in magnetic fields. */
export class RadiationModel {
  /** Protons over the map of the Earth, with the numbers to read them by. */
  anomaly: { bytes: Uint8Array; columns: number; rows: number; index: BeltIndex } | null = null;
  earth: EarthBelts | null = null;
  /** How far the belts are cut open, 0 to 1. */
  opened = 0;
  /** Where the edge of the cold plasma is drawn, Earth radii. It follows `plasmaEdgeAt` without a jump. */
  edge = 0;
  /** Where the single particles are drawn whose spirals can be seen, on the axes of the magnet. */
  readonly singles: { kind: Kind; place: Vec3 }[] = [];
  private readonly tables = new Map<BeltPlanet, BeltTable>();
  private dipole: { id: BeltPlanet; era: number; value: OffsetDipole } | null = null;
  private asked = false;

  constructor(private readonly aurora: AuroraModel) {}

  /** Starts the download on the first call; later calls cost nothing. */
  load(): void {
    this.aurora.load();
    if (this.asked) return;
    this.asked = true;
    Promise.all([
      fetchJson<BeltIndex>(dataUrl('radiation/earth.json')),
      fetchBinary(dataUrl('radiation/earth.bin')),
    ])
      .then(([index, buffer]) => {
        const bytes = new Uint8Array(buffer);
        const { offset, columns, rows } = index.parts.find(({ name }) => name === 'anomaly')!;
        const map = bytes.subarray(offset, offset + columns * rows);
        this.anomaly = { bytes: map, columns, rows, index };
        this.earth = new EarthBelts(index, bytes, (tdb) => this.storminessAt(tdb).kp);
      })
      .catch((error: unknown) => console.warn('Could not load the radiation belts', error));
  }

  /** Outside the record, the storms of the same time in another cycle of the Sun serve as an example. */
  storminessAt(tdb: number): Storminess {
    const record = this.aurora.data?.record;
    if (!record) return { kp: TYPICAL_KP, measuredOn: tdb };
    const [first, last] = [record.start, record.end - 1 / 8];
    let on = tdb;
    if (on > last) on -= Math.ceil((on - last) / CYCLE) * CYCLE;
    if (on < first) on += Math.ceil((first - on) / CYCLE) * CYCLE;
    return { kp: record.kpAt(on) ?? TYPICAL_KP, measuredOn: on };
  }

  /** Field line at the Earth where the cold plasma ends, by the strongest activity of the last day. */
  plasmaEdgeAt(tdb: number): number {
    let highest = 0;
    for (let i = 0; i < 1 / PERIOD; i++) {
      highest = Math.max(highest, this.storminessAt(tdb - i * PERIOD).kp);
    }
    return plasmapause(highest);
  }

  /** The levels around a planet on a date, once they are there. */
  tableOf(id: BeltPlanet, tdb: number): BeltTable | null {
    if (id === 'earth') {
      if (!this.earth || !this.aurora.data) return null;
      this.earth.moveTo(tdb);
      return this.earth.table;
    }
    let table = this.tables.get(id);
    if (!table) this.tables.set(id, (table = planetTable(id)));
    return table;
  }

  /** The magnet that holds them, on the axes of the field model. */
  dipoleOf(id: BeltPlanet, tdb: number): OffsetDipole {
    const era = id === 'earth' ? Math.round(yearOf(tdb) / ERA_YEARS) : 0;
    if (this.dipole?.id !== id || this.dipole.era !== era) {
      this.dipole = { id, era, value: offsetDipole(harmonicsOf(id, yearOf(tdb))) };
    }
    return this.dipole.value;
  }
}

/** Particles whose motion is shown: MeV, and how far out. */
export interface Example {
  kind: Kind;
  energy: number;
  l: number;
}
export const EXAMPLES: Record<BeltPlanet, readonly [ions: Example, electrons: Example]> = {
  earth: [
    { kind: 'ions', energy: 10, l: 1.8 },
    { kind: 'electrons', energy: 1, l: 4.8 },
  ],
  jupiter: [
    { kind: 'ions', energy: 100, l: 2 },
    { kind: 'electrons', energy: 20, l: 3 },
  ],
  saturn: [
    { kind: 'ions', energy: 20, l: 2.75 },
    { kind: 'electrons', energy: 1, l: 4 },
  ],
  uranus: [
    { kind: 'ions', energy: 5, l: 6.2 },
    { kind: 'electrons', energy: 1, l: 6.3 },
  ],
  neptune: [
    { kind: 'ions', energy: 5, l: 7 },
    { kind: 'electrons', energy: 1, l: 7 },
  ],
};

export function exampleTimes(id: BeltPlanet, { kind, energy, l }: Example, tdb: number): Times {
  const { strength } = dipoleOf(harmonicsOf(id, yearOf(tdb)));
  return timesOf(kind, energy, l, { strength, radius: modelRadius(id) });
}

/** From 0 at one value to 1 at another, smoothly. */
function ramp(value: number, from: number, to: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** How the belts stand to the camera. */
export interface BeltFrame {
  /** Axes of the magnet as columns, on ecliptic axes. The third is where a compass points. */
  axes: Mat3;
  /** Km per radius. */
  size: number;
  /** The middle of the magnet, from the camera, km. */
  at: Vec3;
  /** On the axes of the magnet, in radii: the camera, the middle of the planet and its axis. */
  eye: Vec3;
  planet: Vec3;
  spin: Vec3;
  /** 1 up close, and 0 where the belts would only be a dot. */
  near: number;
  /** The belts are cut open towards the camera: half the angle, and where its middle is. */
  opening: number;
  facing: number;
}

const OPENING = 52 * DEG;
/** They fade between these distances, in radii of the belts. */
const FAR = [5, 11] as const;

/** Null while the planet is not there. */
export function beltFrame(simulation: Simulation, id: BeltPlanet): BeltFrame | null {
  const view = simulation.views.get(id);
  if (!view?.available || !view.body.rotation) return null;
  const { tdb } = simulation.snapshot;
  const { center, axes: magnet } = simulation.radiation.dipoleOf(id, tdb);
  const size = modelRadius(id) * view.enlargement;
  const body = bodyAxes(view.body, tdb);
  // The model of Uranus stands on its head.
  const turned = ([x, y, z]: Readonly<Vec3>): Vec3 =>
    apply([0, 0, 0], body, isFlipped(id) ? [x, -y, -z] : [x, y, z]);
  const [a, b, c] = magnet.map(turned);
  const axes: Mat3 = [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
  const offset = turned(center);
  const at = view.local.map((v, i) => v + offset[i] * size) as Vec3;
  const inside = (vector: Readonly<Vec3>) => applyTranspose([0, 0, 0], axes, vector);
  const eye = inside(at.map((v) => -v / size) as Vec3);
  // From above a pole there is no side to open.
  const slant = Math.abs(eye[2]) / (length(eye) || 1);
  const share = ramp(slant, 0.97, 0.77);
  const reach = beltReach(id) * size;
  return {
    ...{ axes, size, at, eye },
    planet: inside(offset.map((v) => -v) as Vec3),
    spin: inside(turned([0, 0, 1])),
    near: view.enlargement > 1.5 ? 0 : ramp(length(at) / reach, FAR[1], FAR[0]),
    opening: OPENING * share * simulation.radiation.opened,
    facing: Math.atan2(eye[1], eye[0]),
  };
}

/** A place on the axes of the magnet as seen from the camera, km. */
export function fromMagnet({ axes, size, at }: BeltFrame, place: Readonly<Vec3>): Vec3 {
  return apply([0, 0, 0], axes, place).map((v, i) => v * size + at[i]) as Vec3;
}

/** The faces of the cut: electrons are on the first and ions on the second, or both on both at the Earth. */
export type Face = 0 | 1;

/** A place on a face, on the axes of the magnet. `l` is where its field line crosses the equator. */
export function onFace({ facing, opening }: BeltFrame, face: Face, l: number, latitude = 0): Vec3 {
  const around = facing + (face === 0 ? opening : -opening);
  const [c, s] = [Math.cos(latitude), Math.sin(latitude)];
  return [l * c ** 3 * Math.cos(around), l * c ** 3 * Math.sin(around), l * c * c * s];
}

/** Whether particles drift eastwards. Electrons go around the compass needle like the fingers of a right hand. */
export function driftsEast(id: BeltPlanet, kind: Kind): boolean {
  const { pole } = dipoleOf(harmonicsOf(id, 2000));
  const north = isFlipped(id) ? -pole[2] : pole[2];
  return (kind === 'electrons') === north > 0;
}
