import { earthPlace, TRIP_PLACE } from '@/app/trip.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { TripTime } from '@/app/TripTime.ts';
import type { BodyDefinition } from '@/core/bodies/index.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import { craftAt, TRACKS } from '@/core/trip/craft.ts';
import type { Machine, MachineId } from '@/core/trip/machines.ts';
import { PASSED, rightOf } from '@/core/trip/road.ts';
import { BEATS, COAST, dateAt, kmAt, passing, PAST, type TripStageId } from '@/core/trip/story.ts';
import { ramp } from '@/core/stories/stages.ts';

/** What the scene needs to know about the trip: where the machine is on the screen, and how it is turned. */

/** Turns places into ones relative to the camera, km on ecliptic axes. */
export interface TripEyes {
  /** From what the camera circles. This stays exact next to a machine. */
  near: (place: Readonly<Vec3>) => Vec3;
  fromSun: (place: Readonly<Vec3>) => Vec3;
  fromEarth: (place: Readonly<Vec3>) => Vec3;
}

/** Null before the camera has joined the trip. */
export function tripEyes(simulation: Simulation): TripEyes | null {
  const { trip, rig } = simulation;
  const { picture } = trip;
  const camera = rig.focusId === TRIP_PLACE ? rig.offsetFrom(TRIP_PLACE) : null;
  if (!trip.active || !picture || !camera) return null;
  const { anchor, center } = picture.shot;
  const earth = earthPlace(simulation);
  const near = (place: Readonly<Vec3>): Vec3 => sub([0, 0, 0], place, camera);
  const fromSun = (place: Readonly<Vec3>): Vec3 => {
    const out = sub([0, 0, 0], place, center);
    if (anchor === 'earth') sub(out, out, earth);
    return sub(out, out, camera);
  };
  const fromEarth = (place: Readonly<Vec3>): Vec3 =>
    anchor === 'earth'
      ? near(sub([0, 0, 0], place, center))
      : fromSun(add([0, 0, 0], place, earth));
  return { near, fromSun, fromEarth };
}

/**
 * How far each model reaches from its middle, m: to the front, to either side and down, turned as it is on the
 * road. A test measures the models.
 */
export const EXTENT: Record<MachineId, { front: number; side: number; down: number }> = {
  parker: { front: 3.28, side: 2.24, down: 2.01 },
  voyager: { front: 2.81, side: 10.07, down: 5.83 },
  'new-horizons': { front: 1.1, side: 1.35, down: 1.6 },
  apollo: { front: 1.61, side: 1.96, down: 1.96 },
  station: { front: 39.81, side: 54.5, down: 21.75 },
  x43: { front: 1.88, side: 0.76, down: 0.34 },
  x15: { front: 8, side: 3.38, down: 1.86 },
  blackbird: { front: 16.37, side: 8.47, down: 1.05 },
  concorde: { front: 31.05, side: 12.75, down: 3.02 },
  thrust: { front: 8.25, side: 1.86, down: 1.08 },
  maglev: { front: 88.75, side: 1.47, down: 1.56 },
  car: { front: 2.48, side: 1.01, down: 0.65 },
};

/** The axes of a model as columns. */
function stance(id: MachineId, ahead: Vec3, up: Vec3): Mat3 {
  const left = cross([0, 0, 0], up, ahead);
  // Its dish is on top, and looks back.
  const [x, y, z] =
    id === 'new-horizons' ? [up, left, scale([0, 0, 0], ahead, -1)] : [ahead, left, up];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

export interface MachineSight {
  machine: Machine;
  /** Relative to the camera, km. */
  local: Vec3;
  axes: Mat3;
  /** Away from the ground, or from the floor of the road. */
  up: Vec3;
  /** Whether it flies next to the Earth, which then shines on it. */
  low: boolean;
  /** Whether it is the one that the camera is with, on the way that it is going. */
  chosen: boolean;
  /** 1 as long as it is fully there, 0 when it is gone. */
  strength: number;
}

const onRoad = (seconds: number): boolean => seconds >= BEATS.line.to;

/** Which way a machine points at a place in the film. */
function directions(simulation: Simulation, machine: Machine, seconds: number) {
  const { trip, system } = simulation;
  if (onRoad(seconds)) {
    const ahead = trip.road!.ahead(kmAt(seconds));
    return { ahead, up: cross([0, 0, 0], rightOf(ahead), ahead), low: false };
  }
  const craft = craftAt(system, machine, dateAt(machine, seconds, trip.today));
  return craft && { ahead: craft.ahead, up: craft.up, low: craft.anchor === 'earth' };
}

/** On the road both machines are at one place. There they change half way, or one would stand inside the other. */
const swaps = ({ move, machine, seconds }: TripTime): boolean =>
  move !== null &&
  move.leaving !== machine &&
  [move.at, seconds].every(onRoad) &&
  kmAt(move.at) === kmAt(seconds);

/** The machine that can be seen, which is still the last one for a while after another was chosen. */
export const machineInView = (trip: TripTime): Machine =>
  trip.move && trip.move.share < 0.5 && swaps(trip) ? trip.move.leaving : trip.machine;

/** The machine, and on the way to another one also the one that is left behind. */
export function machinesInView(simulation: Simulation, eyes: TripEyes): MachineSight[] {
  const { trip } = simulation;
  const { picture, move, seconds, machine: chosen } = trip;
  if (!picture || !trip.road) return [];
  const { craft, left } = picture.shot;
  const { reach } = BEATS;
  const sights: MachineSight[] = [];
  const only = swaps(trip) ? machineInView(trip) : null;
  const show = (machine: Machine, from: Vec3, at: number, own: boolean): void => {
    const way = directions(simulation, machine, at);
    if (!way) return;
    const { ahead, up, low } = way;
    const axes = stance(machine.id, ahead, up);
    let strength = own || move ? 1 : 1 - ramp(at, reach.arrive - 2.5, reach.arrive - 0.5);
    if (only && machine !== only) strength = 0;
    sights.push({ machine, local: eyes.near(from), axes, up, low, chosen: own, strength });
  };
  if (left) show(move?.leaving ?? chosen, left, move?.at ?? seconds, false);
  show(chosen, craft, seconds, true);
  return sights;
}

/** 1 while the camera is next to the machine on the road, with soft ends. */
const riding = (seconds: number): number =>
  ramp(seconds, BEATS.start.leave + 1, BEATS.start.leave + 3) *
  (1 - ramp(seconds, COAST.from + 2, COAST.from + 4.5));

/** Light from the camera on the road, where the Sun is behind the machine. */
const LAMP = 0.55;

/** The light on a machine, 0 to 1: from the Sun, from the sunlit Earth below, and from the camera. */
export function lightOn({ local, up, low }: MachineSight, { views, trip }: Simulation) {
  const [sun, earth] = [views.get('sun')!, views.get('earth')!];
  const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.local, local));
  const sunlight = sunlitFraction(
    ...([local, sun.local, sun.body.radius.mean, earth.local, earth.body.radius.mean] as const),
  );
  const earthlight = low ? Math.max(0, dot(up, toSun)) : 0;
  return { toSun, sunlight, earthlight, lamp: LAMP * riding(trip.seconds) };
}

/** The craft of this app whose way through space is drawn in the first parts of the film. */
export function trackInTrip({ trip }: Simulation): string | null {
  if (!trip.active || trip.seconds > BEATS.start.leave) return null;
  return TRACKS[trip.machine.id] ?? null;
}

/** How bright the orbit of a body is drawn. Next to the road, all of them would only be one line. */
export function orbitInTrip(simulation: Simulation, { id, kind }: BodyDefinition): number {
  const { trip } = simulation;
  if (!trip.active) return 1;
  const { seconds, stage, machine } = trip;
  // Next to the machine they would all be seen from the edge, as lines across the picture.
  const { leave } = BEATS.reach;
  const out = ramp(seconds, leave + 1.5, leave + 4);
  if (id === trackInTrip(simulation)) {
    return out * (1 - ramp(seconds, BEATS.line.leave, BEATS.line.from));
  }
  if (kind === 'planet') return out * (1 - riding(seconds));
  if (id !== 'moon') return 0;
  if (stage.id === 'pair') return 1.6;
  return machine.id === 'apollo' && stage.id === 'reach' ? 2.4 : 0;
}

/**
 * How much of each body is there. On the road only the last and the next one are: the marks for the others would
 * make space look full.
 */
export function shownInTrip({ trip }: Simulation): ((body: BodyDefinition) => number) | null {
  if (!trip.active) return null;
  const ride = riding(trip.seconds);
  if (ride === 0) return null;
  return ({ id, kind, parent }) => {
    if (kind === 'star') return 1;
    const about = PASSED.find((passed) => passed === id || passed === parent);
    let near = 0;
    if (about) {
      const before = PASSED[PASSED.indexOf(about) - 1];
      const from = before ? passing(before) + PAST : 0;
      near = ramp(trip.seconds, from, from + 1.5);
      near *= 1 - ramp(trip.seconds, passing(about) + 4, passing(about) + 5.5);
    } else if (id === 'earth') {
      near = 1 - ramp(trip.seconds, passing('moon'), passing('moon') + 1.5);
    }
    return near * ride + (1 - ride);
  };
}

/** Which bodies have a name. */
export function namedInTrip({ trip }: Simulation): (body: BodyDefinition) => boolean {
  if (!trip.active) return () => true;
  const stage: TripStageId = trip.stage.id;
  return ({ id, kind, parent }) => {
    // They have names of their own next to the row of Earths.
    if (stage === 'pair') return kind === 'star';
    if (kind === 'star' || kind === 'planet') return true;
    if (id === 'moon') {
      return trip.seconds < BEATS.line.leave || ['start', 'moon'].includes(stage);
    }
    // Next to a planet, its large moons.
    return kind === 'moon' && parent === stage;
  };
}
