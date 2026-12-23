import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { gmOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { lagrangePoints, type PointId, POINTS } from '@/core/gravity/lagrange.ts';
import { type TrojanIndex, Trojans } from '@/core/gravity/trojans.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { add, cross, length, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';

/** What the camera shows of the Lagrange points of a body: all, those next to it, or one. */
export const POINT_VIEWS = ['all', 'near', ...POINTS] as const;
export type PointView = (typeof POINT_VIEWS)[number];

/** Where the camera stands, on axes that turn with both bodies. */
interface Stand {
  distance: number;
  yaw: number;
  pitch: number;
  /** Seconds on the clock per second. */
  rate: number;
}

/** A body that has Lagrange points worth a visit, together with the heavier one that it circles. */
interface PointSystem {
  big: 'sun' | 'earth';
  /** What the points that matter here are known for, in a few words. */
  called: Partial<Record<PointId, string>>;
  /** The views on offer, the first of which opens. */
  views: Partial<Record<PointView, Stand>> & { all: Stand };
  first: PointView;
  /** Asteroids that share its orbit and have a card of their own. */
  named: readonly string[];
  /** A spacecraft on its way there. */
  guest?: string;
}

const DAY = SECONDS_PER_DAY;
/** From the side of the planet's way, so that the lighter body is on the right. */
const ABOVE = { yaw: -1.35, pitch: 0.92 };

/** The whole orbit of a planet, from a distance in distances from the Sun. */
const whole = (au: number, rate: number): Stand => ({
  ...ABOVE,
  distance: 3 * au * AU_KM,
  rate,
});
/** One of the swarms, from outside the orbit. */
const swarm = (side: 1 | -1, au: number, rate: number): Stand => ({
  ...{ yaw: side * 0.95, pitch: 0.5, distance: 1.25 * au * AU_KM, rate },
});

const outer = (au: number, called: PointSystem['called']): PointSystem => ({
  ...{ big: 'sun', called, first: 'all', named: [] },
  views: { all: whole(au, 365.25 * DAY), L4: swarm(1, au, 365.25 * DAY) },
});

export const pointSystems = {
  earth: {
    big: 'sun',
    called: {
      L1: 'sentries of the solar wind',
      L2: 'telescopes in the cold',
      L3: 'behind the Sun, empty',
      L4: 'two small asteroids',
      L5: 'nothing found yet',
    },
    first: 'near',
    views: {
      near: { yaw: -1.2, pitch: 0.5, distance: 5.1e6, rate: 5 * DAY },
      all: whole(1, 30 * DAY),
      L1: { yaw: -0.85, pitch: 0.35, distance: 2.6e6, rate: 5 * DAY },
      L2: { yaw: -0.85, pitch: 0.35, distance: 2.6e6, rate: 5 * DAY },
      L4: swarm(1, 1.35, 30 * DAY),
    },
    named: ['2010-tk7', '2020-xl5'],
  },
  moon: {
    big: 'earth',
    called: {
      L1: 'on the way to the Moon',
      L2: 'relay behind the Moon',
      L3: 'behind the Earth',
      L4: 'ahead of the Moon',
      L5: 'behind the Moon’s way',
    },
    first: 'all',
    views: {
      all: { ...ABOVE, distance: 1.08e6, rate: DAY },
      L2: { yaw: -0.7, pitch: 0.28, distance: 3.1e5, rate: DAY / 4 },
      L4: { yaw: 0.95, pitch: 0.55, distance: 4.4e5, rate: DAY },
    },
    named: [],
  },
  mars: {
    ...outer(1.52, { L4: 'one asteroid', L5: 'Eureka and its family' }),
    views: { all: whole(1.52, 30 * DAY), L5: swarm(-1, 1.52, 30 * DAY) },
    named: ['eureka'],
  },
  jupiter: {
    ...outer(5.2, { L4: 'the Greek camp', L5: 'the Trojan camp' }),
    views: {
      all: whole(5.2, 180 * DAY),
      // Lucy is there in 2027 and 2028.
      L4: swarm(1, 5.2, 30 * DAY),
      L5: swarm(-1, 5.2, 180 * DAY),
    },
    named: ['achilles', 'hektor', 'patroclus', 'eurybates'],
    guest: 'lucy',
  },
  saturn: outer(9.54, { L4: 'one asteroid' }),
  uranus: outer(19.2, { L4: 'two asteroids' }),
  neptune: {
    ...outer(30.1, { L4: 'the larger swarm', L5: 'the smaller swarm' }),
    views: {
      all: whole(30.1, 365.25 * DAY),
      L4: swarm(1, 30.1, 365.25 * DAY),
      L5: swarm(-1, 30.1, 365.25 * DAY),
    },
  },
} as const satisfies Record<string, PointSystem>;
export type PointBody = keyof typeof pointSystems;

export const hasPoints = (id: string): id is PointBody => id in pointSystems;
export const pointSystem = (id: PointBody): PointSystem => pointSystems[id];

/** Share of the lighter body in the mass of both. A planet counts with its moons. */
export function massShare(id: PointBody): number {
  if (id === 'moon') return gmOf('moon') / (gmOf('earth') + gmOf('moon'));
  return systemGm(id) / (gmOf('sun') + systemGm(id));
}

const places = new Map<PointBody, ReturnType<typeof lagrangePoints>>();
/** The five points in distances between the bodies, from the heavier one. */
export function pointsOf(id: PointBody): ReturnType<typeof lagrangePoints> {
  let found = places.get(id);
  if (!found) places.set(id, (found = lagrangePoints(massShare(id))));
  return found;
}

/** Two bodies and the axes that turn with them. */
export interface PairFrame {
  /** Columns on ecliptic axes: to the lighter body, along its way, and north. */
  axes: Mat3;
  /** km */
  distance: number;
  /** The heavier body, on ecliptic axes from the centre of the solar system, km. */
  origin: Vec3;
}

const ecliptic = (icrf: Vec3): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);

/** Null while there is no position for that date. */
export function pairFrame({ system }: Simulation, id: PointBody, tdb: number): PairFrame | null {
  const { big } = pointSystem(id);
  const [heavy, light] = [createState(), createState()];
  // The common path of a planet and its moons, because the planet itself sways with them.
  const found =
    id === 'moon'
      ? system.stateAt('earth', tdb, heavy) && system.stateAt('moon', tdb, light)
      : system.barycenterStateAt(big, tdb, heavy) && system.barycenterStateAt(id, tdb, light);
  if (!found) return null;
  const out = ecliptic(sub([0, 0, 0], light.position, heavy.position));
  const along = ecliptic(sub([0, 0, 0], light.velocity, heavy.velocity));
  const distance = length(out);
  const x = normalize([0, 0, 0], out);
  const z = normalize([0, 0, 0], cross([0, 0, 0], x, along));
  const y = cross([0, 0, 0], z, x);
  return {
    axes: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
    distance,
    origin: ecliptic(heavy.position),
  };
}

/** A place on the axes of two bodies, in distances between them, relative to the heavier one: km. */
export const inFrame = ({ axes, distance }: PairFrame, x: number, y: number, z = 0): Vec3 =>
  apply([0, 0, 0], axes, [x * distance, y * distance, z * distance]);

/** Where the camera looks: ids for `Simulation.locate`. */
const PIVOT = /^points:([a-z]+):(.+)$/;
export const pivotId = (id: PointBody, view: PointView): string => `points:${id}:${view}`;

/** The place that a camera in one of the views circles, km from the centre of the solar system. */
export function locatePivot(simulation: Simulation, pivot: string, out: Vec3): boolean | null {
  const [, id = '', view = ''] = PIVOT.exec(pivot) ?? [];
  if (!hasPoints(id)) return null;
  const frame = pairFrame(simulation, id, simulation.snapshot.tdb);
  if (!frame) return false;
  const [x, y] =
    view === 'all'
      ? [id === 'moon' ? 0.28 : 0.14, 0]
      : view === 'near'
        ? [1, 0]
        : pointsOf(id)[view as PointId];
  add(out, frame.origin, inFrame(frame, x, y));
  return true;
}

/** Days for one lap of a body. */
export function lapDays(simulation: Simulation, id: PointBody): number {
  const { distance } = pairFrame(simulation, id, simulation.snapshot.tdb) ?? { distance: AU_KM };
  const mass = id === 'moon' ? gmOf('earth') + gmOf('moon') : gmOf('sun') + systemGm(id);
  return (TAU * Math.sqrt(distance ** 3 / mass)) / SECONDS_PER_DAY;
}

/** The asteroids that share the orbit of a planet, once their orbits have arrived. */
export class TrojanModel {
  data: Trojans | null = null;
  private asked = false;

  /** Starts the download on the first call; later calls cost nothing. */
  load(): void {
    if (this.asked) return;
    this.asked = true;
    Promise.all([
      fetchJson<TrojanIndex>(dataUrl('trojans/index.json')),
      fetchBinary(dataUrl('trojans/orbits.bin')),
    ])
      .then(([index, values]) => {
        this.data = new Trojans(index, new Int16Array(values));
      })
      .catch((error: unknown) => console.warn('Could not load the Trojans', error));
  }
}

/** Which system of points is in view, if any. */
export function pointsInView(settings: {
  points: PointView | null;
  focusId: string;
}): PointBody | null {
  return settings.points !== null && hasPoints(settings.focusId) ? settings.focusId : null;
}

/**
 * In a view of Lagrange points or radiation belts, small bodies that have nothing to do with them are left
 * without a name and a path.
 */
export function isAside(
  settings: { points: PointView | null; focusId: string; belts?: boolean },
  { id, kind, spacecraft }: BodyDefinition,
): boolean {
  if (settings.belts) return spacecraft !== undefined;
  const pair = pointsInView(settings);
  if (!pair) return false;
  if (spacecraft) return pair !== 'earth' && pointSystem(pair).guest !== id;
  const small = kind === 'asteroid' || kind === 'comet' || kind === 'dwarf-planet';
  return small && !pointSystem(pair).named.includes(id);
}

/** A spacecraft that belongs to the view, although it is far from where the camera is. */
export function guestOf(settings: { points: PointView | null; focusId: string }): string | null {
  const pair = pointsInView(settings);
  return (pair && pointSystem(pair).guest) ?? null;
}

/** A place relative to the camera. */
export const fromCamera = ({ rig }: Simulation, place: Readonly<Vec3>): Vec3 =>
  sub([0, 0, 0], place, rig.position);

export const scaled = (v: Readonly<Vec3>, by: number): Vec3 => scale([0, 0, 0], v, by);
