import { type CraftView, craftDistance, relativeTo } from '@/app/MissionFlight.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import {
  addScaled,
  cross,
  dot,
  length,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { asteroids } from '@/core/missions/asteroids.ts';
import { abydos } from '@/core/missions/cometSites.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';

const NORTH: Readonly<Vec3> = [0, 0, 1];
/** Two craft this close turn towards each other to dock, km. */
const MEETING_KM = 3;
/** A comet pulls on what is close to it, and the instruments of Rosetta look at it, km. */
const AT_COMET_KM = 5000;
/** Speed over the ground from which a rocket leans into its flight, km/s. */
const LEANS_FROM = 0.1;
/** Seconds after the lift-off over which the Space Launch System rolls. */
const ROLLS = [8, 26] as const;
/** Seconds after it was let go: Orion turns to its upper stage, and later that shows its side. */
const TURNS_AROUND = 290;
const SHOWS_SIDE = 2150;
/** Stages in which Cassini flies through the plane of the rings, with its dish as a shield. */
const SHIELDED: ReadonlySet<string> = new Set(['arrival', 'first-dive']);
/** How fast a drawn craft turns to a new direction, per second. */
const TURN_PACE = 3;

const unit = (v: Readonly<Vec3>): Vec3 => normalize([0, 0, 0], v);
const minus = (v: Readonly<Vec3>): Vec3 => scale([0, 0, 0], v, -1);

/** Axes as columns, from the way ahead and a direction that is about up. */
export function axesAlong(ahead: Readonly<Vec3>, up: Readonly<Vec3>): Mat3 {
  const x = unit(ahead);
  let y = cross([0, 0, 0], up, x);
  if (length(y) < 1e-3 * length(up)) y = cross([0, 0, 0], [0.6, 0.64, 0.48], x);
  normalize(y, y);
  const z = cross([0, 0, 0], x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

const column = (m: Readonly<Mat3>, i: 0 | 1 | 2): Vec3 => [m[i], m[i + 3], m[i + 6]];

/** A step from one attitude to another, so that nothing on the screen turns in a jump. */
export function turnTowards(from: Mat3 | null, to: Mat3, seconds: number): Mat3 {
  if (!from) return to;
  const share = 1 - Math.exp(-TURN_PACE * seconds);
  const ahead = lerp([0, 0, 0], column(from, 0), column(to, 0), share);
  const up = lerp([0, 0, 0], column(from, 2), column(to, 2), share);
  // Half a turn has no shortest way, so it gets a push to one side.
  if (dot(column(from, 0), column(to, 0)) < -0.99) addScaled(ahead, ahead, column(from, 1), 0.05);
  return axesAlong(ahead, up);
}

/** Speed over the turning ground of a body, km/s. */
export function groundSpeed(
  body: string,
  tdb: number,
  place: Readonly<Vec3>,
  velocity: Readonly<Vec3>,
): Vec3 {
  const details = bodyById(body);
  if (!details) return [...velocity];
  const step = 10 / SECONDS_PER_DAY;
  const fixed = applyTranspose([0, 0, 0], bodyAxes(details, tdb), place);
  const later = apply([0, 0, 0], bodyAxes(details, tdb + step), fixed);
  const ground = scale(later, sub(later, later, place), 1 / 10);
  return sub(ground, velocity, ground);
}

/**
 * How a craft is turned: ahead is its nose, or its antenna, and the side from which the engine pushes. Nobody has put
 * the real attitudes into a form that the app could use, so these are what each of them did at such moments.
 */
export function attitude(simulation: Simulation, view: CraftView): Mat3 | null {
  const { look, burning } = view;
  const { center } = simulation.mission.stage;
  const own = relativeTo(simulation, view, center);
  if (!own) return null;
  const up = unit(own.position);
  switch (look) {
    case 'saturn-v':
    case 'saturn-v-upper':
    case 'saturn-v-bare':
    case 'third-stage':
    case 'turnaround': {
      const over = groundSpeed(center, simulation.snapshot.tdb, own.position, own.velocity);
      return axesAlong(addScaled(over, over, up, LEANS_FROM), up);
    }
    case 'sls':
    case 'sls-core':
    case 'sls-bare':
      return boosterAxes(simulation, own.position, own.velocity, up);
    case 'icps-orion':
      return axesAlong(own.velocity, up);
    case 'icps': {
      // Later it shows its side to Orion.
      const back = minus(own.velocity);
      return view.age < SHOWS_SIDE ? axesAlong(own.velocity, up) : axesAlong(up, back);
    }
    case 'orion': {
      const stage = simulation.flight.get('icps');
      const near = stage?.available ? craftDistance(stage, view) : Infinity;
      if (!burning && near < MEETING_KM && view.age > TURNS_AROUND) {
        return axesAlong(sub([0, 0, 0], stage!.position, view.position), up);
      }
      if (burning || near < MEETING_KM) return axesAlong(own.velocity, up);
      // Its engine points at the Sun, and with that the cells of its wings.
      const sun = relativeTo(simulation, view, 'sun');
      return sun && axesAlong(sun.position, up);
    }
    case 'apollo-stack': {
      // Columbia now looks back at the third stage.
      const over = groundSpeed(center, simulation.snapshot.tdb, own.position, own.velocity);
      return axesAlong(minus(addScaled(over, over, up, LEANS_FROM)), up);
    }
    case 'apollo-reunited':
      // As they were when they met.
      return axesAlong(minus(own.velocity), up);
    case 'apollo-docked':
    case 'columbia': {
      const eagle = simulation.flight.get('eagle');
      const near = eagle?.available ? craftDistance(eagle, view) : Infinity;
      if (look === 'columbia' && near < MEETING_KM) {
        return axesAlong(sub([0, 0, 0], eagle!.position, view.position), up);
      }
      const { stage } = simulation.mission;
      // Around the Moon the engine brakes at first, and pushes on the way home.
      const braking = stage.id === 'arrival' || stage.id === 'orbits';
      if (burning || stage.center === 'moon') {
        return axesAlong(braking ? minus(own.velocity) : own.velocity, up);
      }
      // Between Earth and Moon it lies across the sunlight and turns slowly, like meat on a spit.
      return axesAlong(NORTH, up);
    }
    case 'cassini-breaking':
    case 'orion-capsule':
    case 'orion-burnt':
    case 'capsule': {
      const over = groundSpeed(center, simulation.snapshot.tdb, own.position, own.velocity);
      return axesAlong(minus(over), up);
    }
    case 'launch-tower':
    case 'mobile-launcher':
    case 'parachutes':
    case 'orion-drogues':
    case 'orion-mains':
    case 'orion-afloat':
    case 'afloat':
      return axesAlong(up, NORTH);
    case 'eagle':
    case 'eagle-landed':
    case 'eagle-upper':
      return facingWest(simulation, eagleAhead(simulation, view, own.position, own.velocity));
    case 'eagle-base':
    case 'tranquility':
      return facingWest(simulation, up);
    case 'huygens': {
      const cassini = simulation.flight.get('cassini');
      if (cassini?.available && craftDistance(cassini, view) < MEETING_KM) {
        return axesAlong(sub([0, 0, 0], view.position, cassini.position), NORTH);
      }
      return axesAlong(own.velocity, NORTH);
    }
    case 'huygens-parachute':
    case 'huygens-landed':
      return axesAlong(up, NORTH);
    case 'philae':
      return philaeAxes(simulation, view, up);
    case 'abydos':
    case 'sais':
      return bodyAxes(bodyById(center)!, simulation.snapshot.tdb);
    case 'steins':
    case 'lutetia':
      return bodyAxes(asteroids[look], simulation.snapshot.tdb);
    case 'cassini':
    case 'cassini-huygens': {
      if (burning) return axesAlong(minus(own.velocity), up);
      // The dish goes first through the plane of the rings, as a shield.
      if (SHIELDED.has(simulation.mission.stage.id)) return axesAlong(own.velocity, up);
      const earth = relativeTo(simulation, view, 'earth');
      if (!earth) return null;
      const home = minus(unit(earth.position));
      if (simulation.mission.stage.id === 'release') return towardsHuygens(simulation, home);
      return axesAlong(home, NORTH);
    }
    case 'rosetta':
    case 'rosetta-philae': {
      const comet = relativeTo(simulation, view, 'churyumov-gerasimenko');
      const sun = relativeTo(simulation, view, 'sun');
      if (!sun) return null;
      const close = comet && length(comet.position) < AT_COMET_KM;
      const ahead = close ? minus(comet.position) : [...NORTH];
      // The axis of the wings lies across the sunlight, so that they can face it.
      return axesAlong(ahead as Vec3, minus(sun.position));
    }
  }
}

/** The boosters stand to the east and west of the core stage, and later fly at its left and its right. */
function boosterAxes(
  { mission, snapshot }: Simulation,
  place: Readonly<Vec3>,
  velocity: Readonly<Vec3>,
  up: Readonly<Vec3>,
): Mat3 {
  const over = groundSpeed(mission.stage.center, snapshot.tdb, place, velocity);
  const ahead = addScaled([0, 0, 0], over, up, LEANS_FROM);
  const since = (snapshot.tdb - mission.story.launch) * SECONDS_PER_DAY;
  const share = ramp(since, ROLLS[0], ROLLS[1]);
  if (share === 1) return axesAlong(ahead, up);
  const north = column(bodyAxes(bodyById(mission.stage.center)!, snapshot.tdb), 2);
  const level = addScaled([0, 0, 0], over, up, -dot(over, up));
  const back = length(level) > 1e-6 ? minus(unit(level)) : cross([0, 0, 0], up, unit(north));
  return axesAlong(ahead, lerp([0, 0, 0], unit(north), back, share * share * (3 - 2 * share)));
}

/** Philae falls with its feet ahead. At Abydos it lies on its side, with its lid away from the cliff. */
function philaeAxes({ snapshot }: Simulation, { craft }: CraftView, up: Readonly<Vec3>): Mat3 {
  const comet = bodyById('churyumov-gerasimenko')!;
  if (!craft.rest || snapshot.tdb < craft.rest.from) return axesAlong(up, NORTH);
  const { normal, sun } = abydos;
  const top = addScaled([0, 0, 0], scale([0, 0, 0], normal, 0.45 + dot(normal, sun)), sun, -1);
  const axes = bodyAxes(comet, snapshot.tdb);
  return axesAlong(apply(top, axes, top), apply([0, 0, 0], axes, normal));
}

/** Cassini turns the side with Huygens to where it lets it go, with the dish as near to the Earth as that allows. */
function towardsHuygens(simulation: Simulation, earth: Readonly<Vec3>): Mat3 | null {
  const [cassini, huygens] = ['cassini', 'huygens'].map(
    (id) => simulation.store.flight('cassini', id).find(({ center }) => center === 'saturn')?.track,
  );
  const from = createState();
  const to = createState();
  if (!cassini || !huygens) return null;
  const soon = huygens.start + 60 / SECONDS_PER_DAY;
  if (!cassini.stateAt(soon, from) || !huygens.stateAt(soon, to)) return null;
  const side = sub([0, 0, 0], to.position, from.position);
  normalize(side, apply(side, ICRF_TO_ECLIPTIC, side));
  const ahead = addScaled([0, 0, 0], earth, side, -dot(earth, side));
  return axesAlong(ahead, cross([0, 0, 0], ahead, side));
}

/** The windows and the ladder of Eagle looked up while it braked, and to the west when it stood on the Moon. */
function facingWest({ snapshot }: Simulation, ahead: Readonly<Vec3>): Mat3 {
  const north = column(bodyAxes(bodyById('moon')!, snapshot.tdb), 2);
  return axesAlong(ahead, cross([0, 0, 0], ahead, north));
}

/** Half the time over which the push of the engine is averaged, seconds. */
const PUSH_SECONDS = 9;

/** Eagle stands on its engine: its top points where the engine pushes, or to Columbia when they meet. */
function eagleAhead(
  simulation: Simulation,
  view: CraftView,
  place: Readonly<Vec3>,
  velocity: Readonly<Vec3>,
): Vec3 {
  const up = unit(place);
  const columbia = simulation.flight.get('apollo-11');
  if (columbia?.available && craftDistance(columbia, view) < MEETING_KM) {
    return sub([0, 0, 0], columbia.position, view.position);
  }
  const { store, snapshot, mission } = simulation;
  const { tdb } = snapshot;
  if (!view.burning) {
    const still = length(groundSpeed('moon', tdb, place, velocity)) < 0.01;
    // Before the landing it flies with the engine ahead, and later with the engine behind.
    return still ? up : view.look === 'eagle' ? minus(velocity) : [...velocity];
  }
  const leg = store
    .flight(mission.story.id, 'eagle')
    .find(({ track }) => tdb >= track.start && tdb <= track.end)?.track;
  const [on, off] = view.craft.burns.find(([from, to]) => tdb >= from && tdb <= to)!;
  const half = PUSH_SECONDS / SECONDS_PER_DAY;
  const from = Math.max(on, tdb - half);
  const to = Math.min(off - 0.5 / SECONDS_PER_DAY, tdb + half);
  const [a, b] = [createState(), createState()];
  if (!leg?.stateAt(from, a) || !leg.stateAt(to, b) || to <= from) return up;
  const change = sub(a.velocity, b.velocity, a.velocity);
  const push = apply([0, 0, 0], ICRF_TO_ECLIPTIC, change);
  scale(push, push, 1 / ((to - from) * SECONDS_PER_DAY));
  // The engine also holds up what the Moon pulls down.
  return addScaled(push, push, up, gmOf('moon') / dot(place, place));
}
