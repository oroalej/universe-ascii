import { zoomAndPan } from '@/app/CameraRig.ts';
import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { TripMove, TripPicture, TripShot, TripTime } from '@/app/TripTime.ts';
import { AU_KM, DEG, TAU } from '@/core/constants.ts';
import { MPC_KM, OLDEST_LIGHT_MPC } from '@/core/cosmos/cosmology.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { across, turnBetween } from '@/core/math/turn.ts';
import {
  add,
  addScaled,
  cross,
  distance,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { earthRotationAngle } from '@/core/orientation/earth.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { ramp, smootherstep } from '@/core/stories/stages.ts';
import { ut1Days } from '@/core/time/scales.ts';
import type { FarId } from '@/core/trip/goals.ts';
import type { MachineId } from '@/core/trip/machines.ts';
import { type Film, GO } from '@/core/trip/story.ts';
import { farPlace, rightOf } from '@/core/trip/way.ts';

/** The camera of a trip with one vehicle, and everything that has to move with it. */

/** What the camera circles. */
export const TRIP_PLACE = 'trip-place';

const NORTH: Readonly<Vec3> = [0, 0, 1];
const METRE = 1e-3;

/** Distances of the camera from a machine, m: at first, and on the way. */
interface CloseUp {
  near: number;
  ride: number;
  /** What the camera looks at first, ahead of the middle of the model, to its left and above it. */
  aim?: Readonly<Vec3>;
}
const CLOSE_UPS: Record<MachineId, CloseUp> = {
  starship: { near: 56, ride: 78 },
  parker: { near: 8, ride: 11 },
  voyager: { near: 13, ride: 24, aim: [-0.9, 4.2, 2.2] },
  'new-horizons': { near: 6, ride: 9 },
  apollo: { near: 8, ride: 12 },
  station: { near: 125, ride: 190 },
  x43: { near: 7, ride: 11 },
  x15: { near: 23, ride: 36 },
  blackbird: { near: 46, ride: 70 },
  concorde: { near: 78, ride: 125 },
  thrust: { near: 23, ride: 36 },
  maglev: { near: 70, ride: 130, aim: [62, 0, 0] },
  car: { near: 8.5, ride: 12.5 },
};

/** The part of a flight that has been covered after a share of its time: an even pace, with a soft start and end. */
function cruise(share: number, soft = 0.3): number {
  const t = Math.min(1, Math.max(0, share));
  const covered = (x: number): number => soft * (x ** 3 - x ** 4 / 2);
  const whole = 1 - soft;
  if (t < soft) return covered(t / soft) / whole;
  if (t > 1 - soft) return 1 - covered((1 - t) / soft) / whole;
  return (t - soft / 2) / whole;
}

/** Where a body is on the screen, from the Sun, km. */
function placeOf({ views }: Simulation, id: string): Vec3 {
  return sub([0, 0, 0], views.get(id)!.position, views.get('sun')!.position);
}
export const earthPlace = (simulation: Simulation): Vec3 => placeOf(simulation, 'earth');

/** The same shot with its center measured from the Sun. */
const inSpace = (shot: TripShot, earth: Readonly<Vec3>): TripShot =>
  shot.anchor === 'sun'
    ? shot
    : { ...shot, anchor: 'sun', center: add([0, 0, 0], shot.center, earth) };

/**
 * On the way from one shot to another: out, across and in again, at an even pace for the eye.
 * @param same whether both show the machine at one place. Otherwise the first one is left behind.
 */
function fly(
  first: TripShot,
  second: TripShot,
  share: number,
  earth: Readonly<Vec3>,
  same: boolean,
): TripShot {
  const alike = first.anchor === second.anchor;
  const [a, b] = alike ? [first, second] : [inSpace(first, earth), inSpace(second, earth)];
  const way = sub([0, 0, 0], b.center, a.center);
  const separation = Math.max(length(way), 1e-7 * Math.max(a.distance, b.distance));
  const step = zoomAndPan(a.distance, b.distance, separation, share);
  // Counted from the closer end, or the machine there would shake.
  const early = step.share < 0.5;
  const center = early
    ? addScaled([0, 0, 0], a.center, way, step.share)
    : addScaled([0, 0, 0], b.center, way, -step.rest);
  const left = addScaled([0, 0, 0], a.craft, way, -step.share);
  const craft = addScaled([0, 0, 0], b.craft, way, step.rest);
  const turned = turnBetween(
    { ahead: a.backward, up: a.up },
    { ahead: b.backward, up: b.up },
    share,
  );
  return {
    ...{ anchor: a.anchor, center, distance: step.width },
    ...{ craft: same && early ? left : craft, left: same ? null : left },
    ...{ backward: turned.ahead, up: turned.up },
  };
}

type Axes = readonly [ahead: Vec3, left: Vec3, up: Vec3];
const towards = ([ahead, left, up]: Axes, yaw: number, pitch: number): Vec3 => {
  const out = scale([0, 0, 0], ahead, Math.cos(pitch) * Math.cos(yaw));
  addScaled(out, out, left, Math.cos(pitch) * Math.sin(yaw));
  addScaled(out, out, up, Math.sin(pitch));
  return normalize(out, out);
};

/** Where the camera looks as the Earth falls behind, degrees to the left of the way, for log10 of the km so far. */
const lookBack = wayThrough([
  [0, 112],
  [1.3, 120],
  [3.6, 131],
  [4.4, 146],
  [5, 153],
]);
/** And before that, seconds before it leaves. */
const lookFirst = wayThrough([
  [-GO, 158],
  [0, 112],
]);

/** Next to the machine: with the Earth behind it at first, and with the goal in front of it at the end. */
function rideShot(simulation: Simulation, film: Film, seconds: number): TripShot {
  const { way } = film;
  const km = film.kmAt(seconds);
  const { ahead, up } = way.stance(km);
  const axes: Axes = [ahead, cross([0, 0, 0], up, ahead), up];
  const leaving = !film.back || seconds < (film.out.arrive + film.back.leave) / 2;
  const nearEarth = km < 1e6 && leaving;
  const place = nearEarth ? way.fromEarth(km) : way.fromSun(km);

  let yaw: number;
  let pitch: number;
  let low: number;
  if (leaving) {
    const far = Math.log10(Math.max(km, 1));
    yaw = (seconds < GO ? lookFirst(seconds - GO) : lookBack(far)) * DEG;
    // Down to the Earth at first, and level once it is behind.
    const level = smootherstep(ramp(far, 3, 4.7));
    pitch = (36 - 25 * level) * DEG;
    low = 0.17 * level - 0.05;
  } else {
    const toGoal = sub([0, 0, 0], placeOf(simulation, way.goal.id), place);
    normalize(toGoal, toGoal);
    const [along, aside, above] = axes.map((axis) => dot(toGoal, axis));
    // On which side of it the goal will be at the end.
    const last = way.stance(way.km);
    const side = dot(way.beside, cross([0, 0, 0], last.up, last.ahead)) > 0 ? -1 : 1;
    const bearing = Math.atan2(side * aside, along);
    // Beside the goal while that is ahead, so that the machine does not hide it.
    const turned = smootherstep(ramp(bearing / DEG, 4, 70));
    const beside = 15 - 10 * turned;
    yaw = side * (bearing + beside * DEG);
    pitch = Math.max(-50, Math.min(60, 12 - Math.asin(above) / DEG)) * DEG;
    // It goes on around the machine, slowly, when that is there.
    yaw += side * 1.2 * DEG * Math.max(0, seconds - film.there);
    // Seen from behind, its near end reaches further down.
    low = 0.02 + 0.11 * turned;
  }
  const backward = towards(axes, yaw + Math.PI, pitch);
  const { near, ride, aim = [0, 0, 0] } = CLOSE_UPS[simulation.trip.machine.id];
  const room = near * (ride / near) ** smootherstep(ramp(seconds, 0.5, GO + 2)) * METRE;
  const offset = scale([0, 0, 0], ahead, aim[0] * METRE);
  addScaled(offset, offset, axes[1], aim[1] * METRE);
  addScaled(offset, offset, up, aim[2] * METRE);
  // The machine is above the Earth, and later below the middle, so that a planet has room above it.
  addScaled(offset, offset, across(up, backward), low * room);
  return {
    ...{ anchor: nearEarth ? 'earth' : 'sun', center: add([0, 0, 0], place, offset) },
    ...{ craft: scale([0, 0, 0], offset, -1), backward, up: across(up, backward) },
    ...{ left: null, distance: room },
  };
}

/** The Earth, the Moon and the way in between. */
function moonMap(simulation: Simulation, film: Film, seconds: number): TripShot {
  const { way } = film;
  // Where the Moon is at the end, or the picture would turn along with it.
  const target = way.coast
    ? way.fromEarth(way.km)
    : sub([0, 0, 0], placeOf(simulation, 'moon'), earthPlace(simulation));
  const flat = normalize([0, 0, 0], [target[0], target[1], 0]);
  const share = ramp(seconds, film.out.leave, film.back!.arrive);
  const backward = towards([rightOf(flat), flat, [...NORTH]], 0.16 - 0.4 * share, 48 * DEG);
  const center = scale([0, 0, 0], target, 0.5);
  // The Moon comes along from the right of the way there.
  if (way.coast) addScaled(center, center, rightOf(flat), 0.24 * length(target));
  const room = way.coast ? 6e5 : 5.1e5;
  return {
    ...{ anchor: 'earth', center, backward, up: across(NORTH, backward) },
    craft: sub([0, 0, 0], way.fromEarth(film.kmAt(seconds)), center),
    ...{ left: null, distance: simulation.fitBetween(room) },
  };
}

/** The orbits of the planets from above, with the Sun, the Earth and the goal. */
function planetMap(simulation: Simulation, film: Film, seconds: number): TripShot {
  const { way } = film;
  const [start, end] = [way.fromSun(0), way.end];
  const far = Math.max(length(start), length(end));
  const share = ramp(seconds, film.out.leave, film.back!.arrive);
  let line = normalize([0, 0, 0], sub([0, 0, 0], end, start));
  let center = scale([0, 0, 0], length(end) > length(start) ? end : start, 0.5);
  let room = 1.5 * far;
  let pitch = 50;
  if (way.coast) {
    // On its curve around the Sun: all of it in the picture, and the Sun as well.
    const middle = way.fromSun(way.km / 2);
    center = scale(middle, add(middle, middle, add([0, 0, 0], start, end)), 0.16);
    room = 2.25 * far;
    pitch = 62;
  }
  line = normalize(line, [line[0], line[1], 0]);
  const backward = towards(
    [rightOf(line), line, [...NORTH]],
    0.2 - 0.4 * share,
    (pitch - 6 * share) * DEG,
  );
  return {
    ...{ anchor: 'sun', center, backward, up: across(NORTH, backward) },
    craft: sub([0, 0, 0], way.fromSun(film.kmAt(seconds)), center),
    ...{ left: null, distance: simulation.fitBetween(room) },
  };
}

/** Room for each of the far goals, km, and what is in the middle, as a share of the way there. */
const FAR_ROOM: Record<FarId, { room: number; middle: number; pitch: number }> = {
  edge: { room: 262 * AU_KM, middle: 0.45, pitch: 22 },
  star: { room: 7 * LIGHT_YEAR_KM, middle: 0.5, pitch: 16 },
  galaxy: { room: 118_000 * LIGHT_YEAR_KM, middle: 0.82, pitch: 47 },
  all: { room: 2.9 * OLDEST_LIGHT_MPC * MPC_KM, middle: 0, pitch: 38 },
};

/** The bubble of the solar wind, the next star, the whole Milky Way, or all that can be seen. */
function farMap(simulation: Simulation, film: Film, seconds: number, id: FarId): TripShot {
  const { way } = film;
  const target = farPlace(id);
  const { room, middle, pitch } = FAR_ROOM[id];
  const flat = normalize([0, 0, 0], target);
  // Upright on the way, which runs across the picture then.
  const upright = id === 'edge' || id === 'star' ? NORTH : GALACTIC_NORTH;
  const north = across(upright, flat);
  const right = cross([0, 0, 0], flat, north);
  const drift = 0.02 * (seconds - film.out.leave);
  const backward = towards([right, flat, [...north]], 0.35 - drift, pitch * DEG);
  const center = scale([0, 0, 0], target, middle);
  return {
    ...{ anchor: 'sun', center, backward, up: across(north, backward) },
    craft: sub([0, 0, 0], way.fromSun(film.kmAt(seconds)), center),
    ...{ left: null, distance: simulation.fitBetween(room) },
  };
}
const GALACTIC_NORTH: Readonly<Vec3> = (() => {
  // At a right angle to the ways that lie in the plane of the Milky Way.
  const out = cross([0, 0, 0], farPlace('galaxy'), farPlace('all'));
  return normalize(out, out);
})();

/** What the camera shows at a place in the film. */
function filmShot(simulation: Simulation, film: Film, seconds: number): TripShot {
  const { out, back, way } = film;
  const ride = () => rideShot(simulation, film, seconds);
  if (seconds <= out.leave || (back && seconds >= back.arrive)) return ride();
  const { id } = way.goal;
  const map = () => {
    if (id === 'edge' || id === 'star' || id === 'galaxy' || id === 'all') {
      return farMap(simulation, film, seconds, id);
    }
    return id === 'moon'
      ? moonMap(simulation, film, seconds)
      : planetMap(simulation, film, seconds);
  };
  const earth = earthPlace(simulation);
  if (seconds < out.arrive) {
    return fly(ride(), map(), cruise(ramp(seconds, out.leave, out.arrive)), earth, true);
  }
  if (!back || seconds <= back.leave) return map();
  return fly(map(), ride(), cruise(ramp(seconds, back.leave, back.arrive)), earth, true);
}

/** Turns of the Earth against the stars: how long one is in days, and how many make a year, almost. */
const DAY_TURN = 0.99726966;
const YEAR_TURNS = 366;
const turnAt = (tdb: number): number => earthRotationAngle(ut1Days(tdb));

/**
 * A date on the way from one to another, next to the Earth. Years may lie between them, but it only turns as far as it
 * has to: the date moves on by whole turns, so that the sunlight wanders, and by whole years at once, which look alike.
 */
export function dateBetween(from: number, to: number, share: number): number {
  if (Math.abs(to - from) < 1.5) return from + (to - from) * share;
  const turn = (((turnAt(to) - turnAt(from)) % TAU) + 1.5 * TAU) % TAU;
  const rest = (turn / TAU - 0.5) * DAY_TURN;
  const turns = Math.round((to - from - rest) / DAY_TURN);
  const years = YEAR_TURNS * Math.round(turns / YEAR_TURNS);
  const days = DAY_TURN * (Math.round((turns - years) * share) + (share < 0.5 ? 0 : years));
  // The end is exact, whatever the length of a turn is in that year.
  return share < 0.5
    ? from + rest * share + days
    : to - rest * (1 - share) - DAY_TURN * turns + days;
}

/**
 * Shortest and longest time to another part of the film, seconds, how much of it a factor of e takes, and how much
 * a turn by a radian.
 */
const MOVE = { shortest: 1.3, longest: 9, zoom: 0.2, turn: 1.4 };
/** The film picks up its speed again in this time after a move, seconds. */
const PICK_UP = 0.8;
/** Pulling the slider goes through the film. A click further away than this moves the camera there, seconds. */
const JUMP_SECONDS = 2.5;

/** On the way both machines are at one place. There they change half way, or one would stand inside the other. */
export const swaps = ({ move, filmed }: TripTime): boolean =>
  !!move?.leaving &&
  !!filmed &&
  move.leaving.machine !== filmed.machine &&
  move.leaving.film === filmed.film &&
  Math.abs(move.leaving.at - filmed.at) < 1e-6;

/** The trip that can be seen, which is still the last one for a while after another vehicle was chosen. */
export const shownNow = (trip: TripTime): TripTime['filmed'] =>
  trip.move?.leaving && trip.move.share < 0.5 && swaps(trip) ? trip.move.leaving : trip.filmed;

/** Next to the Earth the camera moves along with it, wherever it is on the next date, km. */
const AT_EARTH = 2e6;
function atEarth(shot: TripShot, simulation: Simulation): TripShot {
  if (shot.anchor === 'earth') return shot;
  const center = sub([0, 0, 0], shot.center, earthPlace(simulation));
  return length(center) < AT_EARTH ? { ...shot, anchor: 'earth', center } : shot;
}

/** Goes on from what is on the screen now to another place in the film, or to another trip. */
function leadOver(simulation: Simulation): void {
  const { trip } = simulation;
  const { picture, move } = trip;
  if (!picture || prefersReducedMotion()) return;
  let [{ shot }, leaving] = [picture, shownNow(trip)];
  // The last choice was changed at once: the camera is still next to the vehicle from before that.
  if (move?.leaving && !swaps(trip) && shot.left && length(shot.left) < length(shot.craft)) {
    leaving = move.leaving;
    shot = { ...shot, craft: shot.left };
  }
  const from = { ...picture, shot: atEarth(shot, simulation) };
  trip.move = { from, leaving, share: 0, elapsed: 0, seconds: 0, window: [0, 1] };
}

/** How long the camera takes for a way, so that it is never a blur. */
function secondsOf(a: TripShot, b: TripShot, earth: Vec3): number {
  const [from, to] = a.anchor === b.anchor ? [a, b] : [inSpace(a, earth), inSpace(b, earth)];
  const separation = distance(from.center, to.center);
  const top = Math.max(from.distance, to.distance, separation);
  const folds = Math.log(top / from.distance) + Math.log(top / to.distance);
  const { shortest, longest, zoom, turn } = MOVE;
  const swing = turn * Math.acos(Math.min(1, dot(from.backward, to.backward)));
  return Math.min(longest, Math.max(shortest, 0.8 + zoom * folds, 0.8 + swing));
}

const matrixOf = ({ backward: b, up: u }: TripShot): Mat3 => {
  const r = cross([0, 0, 0], u, b);
  return [b[0], r[0], u[0], b[1], r[1], u[1], b[2], r[2], u[2]];
};
/** How close the user can zoom, in distances of the shot, and how far out, km. */
const ZOOM = { closest: 0.4, farthest: 4e11 };

/** What the camera shows before the story takes it over. */
function currentPicture({ rig, views, clock }: Simulation): TripPicture | null {
  const sun = views.get('sun');
  if (!sun?.available) return null;
  const { backward } = rig;
  return {
    tdb: clock.tdb,
    shot: {
      ...{ anchor: 'sun', center: sub([0, 0, 0], rig.focusPosition, sun.position) },
      ...{ craft: [0, 0, 0], left: null, backward },
      ...{ up: across(rig.up, backward), distance: rig.distance },
    },
  };
}

/** Gives the clock back before another view looks at it. */
export function leaveTrip({ trip, clock }: Simulation): void {
  trip.giveClockBack(clock);
}

/** Moves the film, the clock and the camera on by one frame. */
export function advanceTrip(simulation: Simulation, seconds: number): void {
  const { trip, rig, clock, navigator } = simulation;
  if (!trip.active) return;
  const ready = trip.prepare();
  if (rig.focusId !== TRIP_PLACE) {
    // The camera leaves from where it is once everything is there.
    const now = ready && currentPicture(simulation);
    if (!now) return;
    trip.picture = now;
    trip.filmed = null;
    leadOver(simulation);
    navigator.standAtTrip(matrixOf(now.shot), now.shot.distance);
  }
  const { film, machine } = trip;
  if (!ready || !film || !trip.picture) return;
  trip.seek(trip.seconds);
  const { filmed } = trip;
  if (filmed) {
    const other = filmed.film !== film || filmed.machine !== machine;
    if (other || Math.abs(trip.seconds - filmed.at) > JUMP_SECONDS) leadOver(simulation);
  }
  if (!trip.move) {
    trip.sinceMove += seconds;
    trip.advance(seconds * Math.min(1, trip.sinceMove / PICK_UP));
  }
  trip.filmed = { machine, film, at: trip.seconds };

  const tdb = film.dateAt(trip.seconds);
  const { move } = trip;
  if (move) move.elapsed += seconds;
  const time = move && move.seconds > 0 ? Math.min(1, move.elapsed / move.seconds) : 0;
  const share = cruise(time, 0.45);
  // The date changes while the camera is far from both ends.
  const shown = move ? dateOnTheWay(move, tdb, share, trip) : tdb;
  clock.set(shown);
  simulation.refresh();
  const earth = earthPlace(simulation);
  const wanted = filmShot(simulation, film, trip.seconds);
  if (move && move.seconds === 0) {
    move.seconds = secondsOf(move.from.shot, wanted, earth);
    move.window = windowOf(move.from.shot, wanted, earth);
  }
  const shot = move ? fly(move.from.shot, wanted, share, earth, false) : wanted;
  const before = trip.picture.shot.distance;
  trip.picture = { tdb: shown, shot };
  trip.shot = shot.distance;
  rig.followAxes(matrixOf(shot));
  rig.maxDistance = Math.max(ZOOM.farthest, shot.distance);
  rig.carry(shot.distance / before, ZOOM.closest * shot.distance);
  if (move) move.share = share;
  if (time >= 1) {
    trip.move = null;
    trip.sinceMove = 0;
  }
}

function dateOnTheWay(
  { from, window }: TripMove,
  to: number,
  share: number,
  { film, seconds }: TripTime,
): number {
  const done = smootherstep(ramp(share, ...window));
  const next = film !== null && seconds < film.out.leave && from.shot.anchor === 'earth';
  if (next) return dateBetween(from.tdb, to, done);
  // Or the files with the planets for all the years in between would be loaded.
  if (Math.abs(to - from.tdb) > YEARS_AT_ONCE * 365.25) return done < 0.5 ? from.tdb : to;
  return from.tdb + (to - from.tdb) * done;
}
const YEARS_AT_ONCE = 25;

/** The part of the way on which the camera is far enough for the date to change. */
function windowOf(a: TripShot, b: TripShot, earth: Vec3): readonly [number, number] {
  // From one place at the Earth to another, only the sunlight changes.
  if (a.anchor === 'earth' && b.anchor === 'earth') return [0, 1];
  const [from, to] = [inSpace(a, earth), inSpace(b, earth)];
  let widest = 0;
  let at = 0;
  for (let i = 0; i <= 40; i++) {
    const { distance: room } = fly(from, to, i / 40, earth, false);
    if (room > widest) [widest, at] = [room, i / 40];
  }
  return [Math.max(0, at - 0.16), Math.min(1, at + 0.16)];
}

/** Where the camera looks: for `Simulation.locate`. */
export function locateTrip({ trip, views }: Simulation, out: Vec3): boolean {
  const { picture } = trip;
  const anchor = views.get(picture?.shot.anchor ?? 'sun');
  if (!picture || !anchor?.available) return false;
  add(out, anchor.position, picture.shot.center);
  return true;
}
