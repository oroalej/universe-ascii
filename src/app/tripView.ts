import { earthPlace, shownNow, swaps, TRIP_PLACE } from '@/app/trip.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { BodyDefinition } from '@/core/bodies/index.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import { ramp } from '@/core/stories/stages.ts';
import type { Machine, MachineId } from '@/core/trip/machines.ts';
import type { Film } from '@/core/trip/story.ts';

/** What the scene needs to know about a trip: where the machine is on the screen, and how it is turned. */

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
 * way. A test measures the models.
 */
export const EXTENT: Record<MachineId, { front: number; side: number; down: number }> = {
  starship: { front: 26.05, side: 8.5, down: 4.53 },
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
function axesOf(id: MachineId, ahead: Vec3, up: Vec3): Mat3 {
  const left = cross([0, 0, 0], up, ahead);
  // Its dish is on top, and looks back.
  const [x, y, z] =
    id === 'new-horizons' ? [up, left, scale([0, 0, 0], ahead, -1)] : [ahead, left, up];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** A machine at a place in its film. */
export interface MachineSight {
  machine: Machine;
  film: Film;
  at: number;
  /** Relative to the camera, km. */
  local: Vec3;
  axes: Mat3;
  ahead: Vec3;
  up: Vec3;
  /** Whether it is the one that the camera is with. */
  chosen: boolean;
}

/** The machine, and on the way to another trip also the one that is left behind. */
export function machinesInView({ trip }: Simulation, eyes: TripEyes): MachineSight[] {
  const { picture, move, filmed } = trip;
  if (!picture || !filmed) return [];
  const { craft, left } = picture.shot;
  const sight = ({ machine, film, at }: typeof filmed, from: Vec3, chosen: boolean) => {
    const { ahead, up } = film.way.stance(film.kmAt(at));
    const axes = axesOf(machine.id, ahead, up);
    return { machine, film, at, local: eyes.near(from), axes, ahead, up, chosen };
  };
  // Where both are at one place, only one of them may be there.
  const own = sight(shownNow(trip)!, craft, true);
  const last = move?.leaving;
  return left && last && !swaps(trip) ? [sight(last, left, false), own] : [own];
}

/** Nearer than this to the middle of the Earth, its bright side shines on a machine, km. */
const EARTHLIGHT = 60_000;
/** Light from the camera, where the Sun is behind the machine. */
const LAMP = 0.5;

/** The light on a machine, 0 to 1: from the Sun, from the sunlit Earth below, and from the camera. */
export function lightOn({ local, up }: MachineSight, { views }: Simulation) {
  const [sun, earth] = [views.get('sun')!, views.get('earth')!];
  const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.local, local));
  const sunlight = sunlitFraction(
    ...([local, sun.local, sun.body.radius.mean, earth.local, earth.body.radius.mean] as const),
  );
  const toEarth = sub([0, 0, 0], earth.local, local);
  const low = 1 - ramp(Math.hypot(...toEarth), EARTHLIGHT / 3, EARTHLIGHT);
  // The Sun may light the same side already.
  const facing = (sunlight * Math.max(0, -dot(local, toSun))) / Math.hypot(...local);
  const earthlight = low * Math.max(0, dot(up, toSun));
  return { toSun, sunlight, earthlight, lamp: LAMP * (1 - facing) };
}

/** How much of the picture is the map of all of the way: 1 there, and 0 next to the machine. */
export function mapShare({ out, back }: Film, seconds: number): number {
  const there = ramp(seconds, out.leave + 1.5, out.arrive - 0.5);
  return back ? there * (1 - ramp(seconds, back.leave + 0.5, back.arrive - 1.8)) : there;
}

/** Everything that belongs to the trip in view: whether it is on its map, and which bodies it is about. */
function subject({ trip }: Simulation) {
  const { filmed } = trip;
  if (!trip.active || !filmed) return null;
  const { film, at } = filmed;
  const [out, there] = [at < film.out.arrive, at >= film.there - 0.3];
  return { ...film.way, map: mapShare(film, at), out, there };
}

/** How bright the orbit of a body is drawn. Next to a machine, they would only be lines across the picture. */
export function orbitInTrip(simulation: Simulation, { id, kind }: BodyDefinition): number {
  const about = subject(simulation);
  if (!about) return simulation.trip.active ? 0 : 1;
  const { goal, map } = about;
  if (goal.id === 'moon') return id === 'moon' ? 1.6 * map : 0;
  return kind === 'planet' || id === goal.id ? map : 0;
}

/** How much of each body is there: next to a machine only the closest ones, or marks would fill the sky. */
export function shownInTrip(simulation: Simulation): ((body: BodyDefinition) => number) | null {
  const about = subject(simulation);
  if (!about) return null;
  const { goal, map, out } = about;
  const next = out ? 'earth' : goal.id;
  return ({ id, kind, parent }) => {
    if (kind === 'star' || id === next) return 1;
    if (goal.id === 'moon') return id === 'earth' || id === 'moon' ? 1 : 0;
    if (kind === 'moon' && parent === next) return 1 - map;
    return kind === 'planet' || id === goal.id ? map : 0;
  };
}

/** Which bodies have a name. */
export function namedInTrip(simulation: Simulation): (body: BodyDefinition) => boolean {
  const about = subject(simulation);
  if (!about) return () => false;
  const { goal, map, out, there } = about;
  return ({ id, kind, parent }) => {
    // The headline has its name by then, and it fills the picture.
    if (id === goal.id) return !there;
    if (id === 'earth' || kind === 'star') return true;
    if (map > 0.5) return kind === 'planet' && goal.id !== 'moon';
    return kind === 'moon' && parent === (out ? 'earth' : goal.id);
  };
}
