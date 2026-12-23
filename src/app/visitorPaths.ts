import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { length, lerp, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { indexAt } from '@/core/stories/stages.ts';
import { type DayMark, dayMarks } from '@/core/visitors/dates.ts';
import { dateOf, pathEvents, type VisitorId } from '@/core/visitors/index.ts';
import { gapsWithoutPush } from '@/core/visitors/push.ts';

/** Points per polynomial of the track, which gets shorter where the path bends. */
const POINTS_PER_SEGMENT = 24;

/** The path of a visitor from 1800 to 2200, on ecliptic axes. */
export interface VisitorPath {
  days: readonly number[];
  /** From the solar system barycentre, km, and km/s. */
  places: readonly Vec3[];
  velocities: readonly Vec3[];
}

/** Null until its data has arrived. */
export function visitorPath({ store }: Simulation, id: VisitorId): VisitorPath | null {
  const track = store.ownTrack(id);
  if (!track) return null;
  const days = track.sampleTimes(POINTS_PER_SEGMENT);
  const states = days.map((tdb) => {
    const state = createState();
    track.stateAt(tdb, state);
    return state;
  });
  const turned = (v: Vec3): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, v);
  return {
    days,
    places: states.map(({ position }) => turned(position)),
    velocities: states.map(({ velocity }) => turned(velocity)),
  };
}

const state = createState();
/** Where a visitor is on a date, from the solar system barycentre on ecliptic axes, km. */
export function visitorPlace({ store }: Simulation, id: VisitorId, tdb: number): Vec3 | null {
  if (!store.ownTrack(id)?.stateAt(tdb, state)) return null;
  return apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position);
}

/** The first and the last day on which ’Oumuamua was measured. Only in between is the push known. */
export const SEEN = (['found', 'last'] as const).map((event) =>
  dateOf(pathEvents.oumuamua.find(({ id }) => id === event)!.date),
);
const GAP_STEP = 1;
let gaps: readonly Vec3[] | null = null;

/**
 * Where ’Oumuamua would be if only gravity had acted on it since the day when it was found, from
 * where it is, km on ecliptic axes. Null outside of the days on which it was seen.
 */
export function gapWithoutPush({ store, system }: Simulation, tdb: number): Vec3 | null {
  const [from, to] = SEEN;
  const track = store.ownTrack('oumuamua');
  if (!track || tdb < from || tdb > to || !store.hasPlanets(from) || !store.hasPlanets(to))
    return null;
  if (!gaps) {
    const [own, sun] = [createState(), createState()];
    const days = Array.from(
      { length: Math.ceil((to - from) / GAP_STEP) + 1 },
      (_, i) => from + i * GAP_STEP,
    );
    gaps = gapsWithoutPush((day) => {
      track.stateAt(day, own);
      system.stateAt('sun', day, sun);
      return {
        position: sub([0, 0, 0], own.position, sun.position),
        velocity: sub([0, 0, 0], own.velocity, sun.velocity),
      };
    }, days).map((gap) => apply([0, 0, 0], ICRF_TO_ECLIPTIC, gap));
  }
  const place = (tdb - from) / GAP_STEP;
  const i = Math.min(gaps.length - 2, Math.floor(place));
  return lerp([0, 0, 0], gaps[i], gaps[i + 1], place - i);
}

/** The point of a path that is closest in time. */
export function nearestPoint({ days }: VisitorPath, tdb: number): number {
  const i = Math.max(0, Math.min(days.length - 2, indexAt(days, tdb)));
  return tdb - days[i] < days[i + 1] - tdb ? i : i + 1;
}

/** The direction from which it came, and the one in which it goes, far from the Sun. */
export const comesFrom = ({ velocities }: VisitorPath): Vec3 => scale([0, 0, 0], velocities[0], -1);
export const goesTo = ({ velocities }: VisitorPath): Vec3 => velocities[velocities.length - 1];

const known = new Map<VisitorId, VisitorPath>();
/** The path once its data has arrived, worked out only once. */
export function knownPath(simulation: Simulation, id: VisitorId): VisitorPath | null {
  let path = known.get(id) ?? null;
  if (!path) {
    path = visitorPath(simulation, id);
    if (path) known.set(id, path);
  }
  return path;
}

/** Where a round date is on a path, and how far it goes until the next one of that kind, km. */
interface PlacedDate extends DayMark {
  place: Vec3;
  step: Vec3;
}
const marks = new Map<VisitorId, readonly PlacedDate[]>();
/** Round dates on the path, with where it is on each of them. */
export function datesOn(simulation: Simulation, id: VisitorId): readonly PlacedDate[] {
  let dates = marks.get(id);
  if (dates) return dates;
  const track = simulation.store.ownTrack(id);
  if (!track) return [];
  dates = dayMarks((tdb) => {
    track.stateAt(tdb, state);
    // The Sun is never far from the barycentre.
    return { distance: length(state.position) / AU_KM, speed: length(state.velocity) };
  }).map((mark) => {
    const place = visitorPlace(simulation, id, mark.tdb)!;
    const next = visitorPlace(simulation, id, mark.tdb + 1)!;
    const step = sub([0, 0, 0], next, place);
    return { ...mark, place, step: scale(step, step, mark.gap / length(step)) };
  });
  marks.set(id, dates);
  return dates;
}
