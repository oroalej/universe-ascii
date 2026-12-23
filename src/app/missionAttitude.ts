import { type CraftView, craftDistance, relativeTo } from '@/app/MissionFlight.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { starshipAxes } from '@/app/starshipAttitude.ts';
import { axesAlong, column } from '@/app/Turning.ts';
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
import { standsAt } from '@/core/missions/index.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';

const NORTH: Readonly<Vec3> = [0, 0, 1];
/** Two craft this close turn towards each other to dock, km. */
const MEETING_KM = 3;
/** A comet pulls on what is close to it, and the instruments of Rosetta look at it, km. */
const AT_COMET_KM = 5000;
/** Speed over the ground from which a rocket leans into its flight, km/s. */
const LEANS_FROM = 0.01;
/**
 * Seconds after the lift-off over which a rocket rolls to the direction of its flight. It begins above the tower.
 * Saturn V: NASA SP-4029. Space Launch System: NASA, live updates of 1 April 2026, and the end of it is an estimate.
 */
const ROLLS = { saturn: [13.2, 31.1], sls: [7, 22] } as const;
/** Seconds after it was let go: Orion turns to its upper stage, and later that shows its side. */
const TURNS_AROUND = 290;
const SHOWS_SIDE = 2150;
/** So long after it left the third stage, Apollo 11 still points at that, seconds. Its next burn came after 23 minutes. */
const LOOKS_BACK = 1200;
/** Stages in which Cassini flies through the plane of the rings, with its dish as a shield. */
const SHIELDED: ReadonlySet<string> = new Set(['arrival', 'first-dive']);

const unit = (v: Readonly<Vec3>): Vec3 => normalize([0, 0, 0], v);
const minus = (v: Readonly<Vec3>): Vec3 => scale([0, 0, 0], v, -1);

/** In the plane of its orbit, with its left side to the same stars wherever in that plane it points. */
const inOrbit = (ahead: Readonly<Vec3>, { position, velocity }: Orbiting): Mat3 =>
  axesAlong(ahead, cross([0, 0, 0], ahead, cross([0, 0, 0], position, velocity)));
type Orbiting = Readonly<Record<'position' | 'velocity', Readonly<Vec3>>>;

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
  const { look, aims } = view;
  const { center } = simulation.mission.stage;
  const own = relativeTo(simulation, view, center);
  if (!own) return null;
  const up = unit(own.position);
  switch (look) {
    case 'saturn-v':
      return climbing(simulation, own.position, own.velocity, up, ROLLS.saturn);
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
      return climbing(simulation, own.position, own.velocity, up, ROLLS.sls);
    case 'icps-orion':
      return axesAlong(own.velocity, up);
    case 'icps': {
      // Later it shows its side to Orion.
      const back = minus(own.velocity);
      return view.age < SHOWS_SIDE ? axesAlong(own.velocity, up) : axesAlong(up, back);
    }
    case 'orion': {
      const stage = simulation.flight.get('icps') ?? simulation.flight.get('moon-starship');
      const near = stage?.available ? craftDistance(stage, view) : Infinity;
      if (!aims && near < MEETING_KM && (view.craft.beside || view.age > TURNS_AROUND)) {
        return inOrbit(sub([0, 0, 0], stage!.position, view.position), own);
      }
      if (aims || near < MEETING_KM) return inOrbit(own.velocity, own);
      // Its engine points at the Sun, and with that the cells of its wings.
      const sun = relativeTo(simulation, view, 'sun');
      return sun && axesAlong(sun.position, NORTH);
    }
    case 'apollo-stack':
      return lookingBack(simulation, own, up);
    case 'apollo-reunited':
      // As they were when they met.
      return axesAlong(minus(own.velocity), up);
    case 'apollo-docked':
    case 'columbia': {
      if (look === 'apollo-docked' && view.age < LOOKS_BACK)
        return lookingBack(simulation, own, up);
      const eagle = simulation.flight.get('eagle');
      const near = eagle?.available ? craftDistance(eagle, view) : Infinity;
      if (look === 'columbia' && near < MEETING_KM) {
        return inOrbit(sub([0, 0, 0], eagle!.position, view.position), own);
      }
      const { stage } = simulation.mission;
      // Around the Moon the engine brakes at first, and pushes on the way home.
      const braking = stage.id === 'arrival' || stage.id === 'orbits';
      if (aims || stage.center === 'moon') {
        return inOrbit(braking ? minus(own.velocity) : own.velocity, own);
      }
      // Between Earth and Moon it lies across the sunlight and turns slowly, like meat on a spit.
      return axesAlong(NORTH, up);
    }
    case 'cassini-breaking':
    case 'orion-capsule':
    case 'orion-burnt':
    case 'capsule': {
      // At the end a capsule falls straight down, where its top points up.
      const over = groundSpeed(center, simulation.snapshot.tdb, own.position, own.velocity);
      return axesAlong(minus(over), look === 'cassini-breaking' ? up : NORTH);
    }
    case 'launch-tower':
    case 'mobile-launcher':
    case 'drogues':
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
      if (aims) return axesAlong(minus(own.velocity), up);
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
    default:
      return starshipAxes(simulation, view);
  }
}

/** On the pad its left side is to the west, and later it flies with its back to the ground. */
function climbing(
  { mission, snapshot }: Simulation,
  place: Readonly<Vec3>,
  velocity: Readonly<Vec3>,
  up: Readonly<Vec3>,
  rolls: readonly [from: number, to: number],
): Mat3 {
  const over = groundSpeed(mission.stage.center, snapshot.tdb, place, velocity);
  const ahead = addScaled([0, 0, 0], over, up, LEANS_FROM);
  const since = (snapshot.tdb - mission.story.launch) * SECONDS_PER_DAY;
  const share = ramp(since, ...rolls);
  if (share === 1) return axesAlong(ahead, up);
  const north = column(bodyAxes(bodyById(mission.stage.center)!, snapshot.tdb), 2);
  const level = addScaled([0, 0, 0], over, up, -dot(over, up));
  const back = length(level) > 1e-6 ? minus(unit(level)) : cross([0, 0, 0], up, unit(north));
  return axesAlong(ahead, lerp([0, 0, 0], unit(north), back, share * share * (3 - 2 * share)));
}

/** Columbia flies backwards, with its nose to the third stage. */
function lookingBack(
  { mission, snapshot }: Simulation,
  { position, velocity }: Orbiting,
  up: Readonly<Vec3>,
): Mat3 {
  return axesAlong(minus(groundSpeed(mission.stage.center, snapshot.tdb, position, velocity)), up);
}

/** Philae falls with its feet ahead. At Abydos it lies on its side, with its lid away from the cliff. */
function philaeAxes({ snapshot }: Simulation, { craft }: CraftView, up: Readonly<Vec3>): Mat3 {
  const comet = bodyById('churyumov-gerasimenko')!;
  if (!standsAt(craft, snapshot.tdb)) return axesAlong(up, NORTH);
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
