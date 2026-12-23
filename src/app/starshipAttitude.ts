import { type CraftView, craftDistance, relativeTo } from '@/app/MissionFlight.ts';
import { groundSpeed } from '@/app/missionAttitude.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { axesAlong } from '@/app/Turning.ts';
import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import {
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { TOWER } from '@/core/missions/starship.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';

/** The side of a landed ship with the lift, or with the crane, looks this way: degrees from north over east. */
const FACES = { moon: 350, mars: 200 } as const;
/** Its nose points this far from the way it falls through the air, belly first, degrees. */
const BELLY_FIRST = 65;
/** Seconds after its landing engines light in which it swings from its belly on to its tail. */
const FLIP = [0.2, 5.5] as const;
/** Seconds after that in which it rolls, so that its hatch looks the right way on the ground. */
const ROLL = [9, 31] as const;
/** High up the air is too thin to tell from the path how it is rolled. It comes in like this, degrees. */
const COMES_IN_ROLLED = 130;
/** The lift is felt from here on, and says how the ship is rolled from there on, km/s2. */
const FEELS = [0.8e-3, 2.4e-3] as const;
/** Speed that keeps the booster upright at the top of its way, km/s. */
const UPRIGHT = 0.35;
/** Two ships this close are docking, km. */
const MEETING_KM = 5;

const unit = (v: Readonly<Vec3>): Vec3 => normalize([0, 0, 0], v);
const minus = (v: Readonly<Vec3>): Vec3 => scale([0, 0, 0], v, -1);
/** What is left of a direction at right angles to another one. */
const across = (v: Readonly<Vec3>, way: Readonly<Vec3>): Vec3 =>
  addScaled([0, 0, 0], v, way, -dot(v, way));

/** Up at a place on flattened ground, and north there. */
export function uprightOn(
  { snapshot }: Simulation,
  id: string,
  place: Readonly<Vec3>,
): { up: Vec3; north: Vec3 } {
  const body = bodyById(id)!;
  const axes = bodyAxes(body, snapshot.tdb);
  const radii = semiAxes(body.radius);
  const up = applyTranspose([0, 0, 0], axes, place);
  up.forEach((value, i) => (up[i] = value / radii[i] ** 2));
  normalize(up, up);
  const north = unit(across([0, 0, 1], up));
  return { up: apply(up, axes, up), north: apply(north, axes, north) };
}

/** Level on the ground, so many degrees from north over east. */
function facing(simulation: Simulation, place: Readonly<Vec3>, turned: number): Vec3 {
  const { up, north } = uprightOn(simulation, simulation.mission.stage.center, place);
  const east = cross([0, 0, 0], north, up);
  const way = scale([0, 0, 0], north, Math.cos(turned * DEG));
  return addScaled(way, way, east, Math.sin(turned * DEG));
}

/** Something that stands on the ground: x up, y east and z north, or turned by so many degrees from north over east. */
const standing = (simulation: Simulation, place: Readonly<Vec3>, turned = 0): Mat3 =>
  axesAlong(
    uprightOn(simulation, simulation.mission.stage.center, place).up,
    facing(simulation, place, turned),
  );

/** What the path of a craft says about a moment, in km and km/s from the middle of the body, on ecliptic axes. */
interface Moment {
  position: Vec3;
  velocity: Vec3;
  /** All that pushes it besides gravity: its engines and the air, km/s2. */
  felt: Vec3;
}

/**
 * @param half seconds before and after it over which the change of its speed is measured
 * @param within dates between which nothing jumps
 */
function momentOf(
  { store, mission }: Simulation,
  { craft }: CraftView,
  tdb: number,
  half: number,
  within: readonly [number, number],
): Moment | null {
  const track = store
    .flight(mission.story.id, craft.id)
    .find(({ track: one }) => tdb >= one.start && tdb <= one.end)?.track;
  if (!track) return null;
  const step = half / SECONDS_PER_DAY;
  const from = Math.max(within[0], track.start, tdb - step);
  const to = Math.min(within[1], track.end, tdb + step);
  const [now, a, b] = [createState(), createState(), createState()];
  if (to - from < 0.2 * step) return null;
  if (!track.stateAt(tdb, now) || !track.stateAt(from, a) || !track.stateAt(to, b)) return null;
  const position = apply([0, 0, 0], ICRF_TO_ECLIPTIC, now.position);
  const felt = sub([0, 0, 0], b.velocity, a.velocity);
  apply(felt, ICRF_TO_ECLIPTIC, felt);
  scale(felt, felt, 1 / ((to - from) * SECONDS_PER_DAY));
  // They also hold up what the body pulls down.
  const pull = (gmOf(mission.stage.center) ?? 0) / length(position) ** 3;
  addScaled(felt, felt, position, pull);
  return { position, velocity: apply([0, 0, 0], ICRF_TO_ECLIPTIC, now.velocity), felt };
}

/** The way that its engines push, or will push in a moment. Null as long as they rest. */
function pushOf(simulation: Simulation, view: CraftView, half: number): Vec3 | null {
  const { tdb } = simulation.snapshot;
  const burn = view.aims && view.craft.burns.find(([, to]) => tdb <= to);
  if (!burn) return null;
  const moment = Math.max(tdb, burn[0] + (0.5 * half) / SECONDS_PER_DAY);
  return momentOf(simulation, view, moment, half, burn)?.felt ?? null;
}

/** Belly first through the air, and rolled so that the lift points where the path says. Nose first, then its back. */
function falling(simulation: Simulation, { position, velocity, felt }: Moment): [Vec3, Vec3] {
  const { snapshot, mission } = simulation;
  const up = unit(position);
  const way = unit(groundSpeed(mission.stage.center, snapshot.tdb, position, velocity));
  const high = unit(across(up, way));
  const side = cross([0, 0, 0], way, high);
  const lift = across(felt, way);
  const known = ramp(length(lift), ...FEELS);
  const roll = COMES_IN_ROLLED * DEG;
  const raised = scale([0, 0, 0], high, (1 - known) * Math.cos(roll));
  addScaled(raised, raised, side, (1 - known) * Math.sin(roll));
  addScaled(raised, raised, lift, known / Math.max(1e-9, length(lift)));
  normalize(raised, raised);
  const [sin, cos] = [Math.sin(BELLY_FIRST * DEG), Math.cos(BELLY_FIRST * DEG)];
  const nose = scale([0, 0, 0], way, cos);
  const back = scale([0, 0, 0], way, -sin);
  return [addScaled(nose, nose, raised, sin), addScaled(back, back, raised, cos)];
}

/** Turned around an axis, by so many radians. */
function turned(v: Readonly<Vec3>, axis: Readonly<Vec3>, angle: number): Vec3 {
  const out = scale([0, 0, 0], v, Math.cos(angle));
  addScaled(out, out, cross([0, 0, 0], axis, v), Math.sin(angle));
  return addScaled(out, out, axis, dot(axis, v) * (1 - Math.cos(angle)));
}

/** From its belly on to its tail, and then around until its hatch looks the right way. */
function landing(simulation: Simulation, view: CraftView, position: Readonly<Vec3>): Mat3 | null {
  const lit = simulation.snapshot.tdb - view.age / SECONDS_PER_DAY;
  const before = momentOf(simulation, view, lit - 1.5 / SECONDS_PER_DAY, 1, [0, lit]);
  if (!before) return null;
  const [nose, back] = falling(simulation, before);
  const push = unit(pushOf(simulation, view, 1) ?? position);
  const axis = unit(cross([0, 0, 0], nose, push));
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(nose, push))));
  const share = ramp(view.age, ...FLIP);
  const swing = angle * share * share * (3 - 2 * share);
  const ahead = turned(nose, axis, swing);
  const leeward = turned(back, axis, swing);
  const flat = unit(across(facing(simulation, position, FACES.mars), ahead));
  const between = Math.atan2(dot(cross([0, 0, 0], leeward, flat), ahead), dot(leeward, flat));
  const around = ramp(view.age, ...ROLL);
  return axesAlong(ahead, turned(leeward, ahead, between * around * around * (3 - 2 * around)));
}

/** How Starship, its booster and its tankers are turned. All of it is worked out from their paths. */
export function starshipAxes(simulation: Simulation, view: CraftView): Mat3 | null {
  const { look } = view;
  const { mission, snapshot, flight } = simulation;
  const { center } = mission.stage;
  const own = relativeTo(simulation, view, center);
  if (!own) return null;
  const { position, velocity } = own;
  const up = unit(position);
  const over = (): Vec3 => groundSpeed(center, snapshot.tdb, position, velocity);
  /** The back of the ship and of the booster looks to the tower, whose arms hold them there. */
  const toTower = (): Vec3 => facing(simulation, position, TOWER.azimuth);
  switch (look) {
    case 'starship-tower':
    case 'moon-base':
    case 'mars-base':
      return standing(simulation, position);
    case 'moon-starship-landed':
      return standing(simulation, position, FACES.moon);
    case 'starship-landed':
      return standing(simulation, position, FACES.mars);
    case 'moon-stack': {
      const push = view.burning ? pushOf(simulation, view, 2) : null;
      return axesAlong(push ?? uprightOn(simulation, center, position).up, toTower());
    }
    case 'super-heavy':
    case 'super-heavy-landing': {
      const push = pushOf(simulation, view, 1.5);
      return axesAlong(push ?? addScaled([0, 0, 0], minus(over()), up, UPRIGHT), toTower());
    }
    case 'moon-starship-landing': {
      // Turned around itself as it is going to stand.
      const push = pushOf(simulation, view, 6);
      return axesAlong(push ?? minus(velocity), facing(simulation, position, FACES.moon));
    }
    case 'depot':
    case 'tanker': {
      // Its back looks at the one that it fills or is filled by, above or below it.
      const other = view.craft.beside && flight.get(view.craft.beside.of);
      const above = other ? dot(sub([0, 0, 0], other.position, view.position), up) > 0 : false;
      return axesAlong(velocity, above ? up : minus(up));
    }
    case 'moon-starship':
    case 'starship': {
      const push = pushOf(simulation, view, 20);
      if (push) return axesAlong(push, up);
      const partner = flight.list.find(
        (one) => one !== view && one.available && craftDistance(one, view) < MEETING_KM,
      );
      const sun = relativeTo(simulation, view, 'sun');
      // On its way the engines and the tanks behind them look at the Sun, which keeps the crew cool.
      return partner || !sun || center !== 'sun'
        ? axesAlong(velocity, up)
        : axesAlong(sun.position, up);
    }
    case 'starship-entry': {
      const { tdb } = snapshot;
      const lights = view.craft.burns.find(([from]) => from > tdb)?.[0] ?? Infinity;
      const from = tdb - view.age / SECONDS_PER_DAY;
      const now = momentOf(simulation, view, tdb, 1, [from, lights]);
      return now && axesAlong(...falling(simulation, now));
    }
    case 'starship-landing':
      return landing(simulation, view, position);
  }
  return null;
}
