import { zoomAndPan } from '@/app/CameraRig.ts';
import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import type { TripPicture, TripShot } from '@/app/TripTime.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, TAU } from '@/core/constants.ts';
import { MPC_KM, OLDEST_LIGHT_MPC } from '@/core/cosmos/cosmology.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION } from '@/app/galaxy.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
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
import { bodyAxes } from '@/core/orientation/index.ts';
import {
  above,
  across,
  craftAt,
  fromSun,
  groundOf,
  overGround,
  poleOf,
} from '@/core/trip/craft.ts';
import { between, IN_LINE, LINE, realLongitudes } from '@/core/trip/lineUp.ts';
import type { MachineId } from '@/core/trip/machines.ts';
import { rightOf, type Road } from '@/core/trip/road.ts';
import {
  BEATS,
  COAST,
  BACK_OUT,
  FAR,
  farBeats,
  farShare,
  type FarId,
  flown,
  kmAt,
  lineShare,
  lookAngle,
  ROAD_KM,
  startOf,
} from '@/core/trip/story.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { ramp, smootherstep } from '@/core/stories/stages.ts';

/** The camera of the trip through space with one vehicle, and everything that has to move with it. */

/** What the camera circles. */
export const TRIP_PLACE = 'trip-place';

const NORTH: Readonly<Vec3> = [0, 0, 1];
const EARTH_KM = bodyById('earth')!.radius.mean;
const METRE = 1e-3;

/** Distances of the camera from a machine, m: at first, once all of it is in view, and on the road. */
interface CloseUp {
  near: number;
  far: number;
  ride: number;
  /** What the camera looks at first, ahead of the middle of the model, to its left and above it. */
  aim?: Readonly<Vec3>;
}
const CLOSE_UPS: Record<MachineId, CloseUp> = {
  parker: { near: 6, far: 11, ride: 11 },
  voyager: { near: 8.5, far: 24, ride: 24, aim: [-0.9, 4.2, 2.2] },
  'new-horizons': { near: 5, far: 9, ride: 9 },
  apollo: { near: 7, far: 12, ride: 12 },
  station: { near: 100, far: 185, ride: 190 },
  x43: { near: 6, far: 11, ride: 11 },
  x15: { near: 19, far: 36, ride: 36 },
  blackbird: { near: 38, far: 70, ride: 70 },
  concorde: { near: 62, far: 125, ride: 125 },
  thrust: { near: 18, far: 36, ride: 36 },
  maglev: { near: 48, far: 215, ride: 120, aim: [72, 0, 0] },
  car: { near: 7, far: 13, ride: 12.5 },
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

/** Turns one pair of directions into another, the short way round. */
function turned(a: TripShot, b: TripShot, share: number): Pick<TripShot, 'backward' | 'up'> {
  if (share <= 0) return { backward: [...a.backward], up: [...a.up] };
  if (share >= 1) return { backward: [...b.backward], up: [...b.up] };
  const [from, to] = [a, b].map(({ backward, up }) => [
    cross([0, 0, 0], up, backward),
    up,
    backward,
  ]);
  // The rotation that takes all axes of one to those of the other, as an angle around an axis.
  const m = (i: number, j: number) => from.reduce((sum, axis, k) => sum + to[k][i] * axis[j], 0);
  const angle = Math.acos(Math.min(1, Math.max(-1, (m(0, 0) + m(1, 1) + m(2, 2) - 1) / 2)));
  const axis: Vec3 = [m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1)];
  if (length(axis) < 1e-9) return { backward: [...a.backward], up: [...a.up] };
  normalize(axis, axis);
  const around = (v: Vec3): Vec3 => {
    const [c, s] = [Math.cos(angle * share), Math.sin(angle * share)];
    const out = scale([0, 0, 0], v, c);
    addScaled(out, out, cross([0, 0, 0], axis, v), s);
    return addScaled(out, out, axis, dot(axis, v) * (1 - c));
  };
  const backward = around(a.backward);
  return { backward, up: across(around(a.up), backward) };
}

/** Where the Earth is on the screen, from the Sun, km. */
export function earthPlace({ views }: Simulation): Vec3 {
  const [earth, sun] = [views.get('earth')!, views.get('sun')!];
  return sub([0, 0, 0], earth.position, sun.position);
}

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
  return {
    ...{ anchor: a.anchor, center, distance: step.width },
    ...{ craft: same && early ? left : craft, left: same ? null : left },
    ...turned(a, b, share),
  };
}

const towards = (
  [ahead, left, up]: readonly [Vec3, Vec3, Vec3],
  yaw: number,
  pitch: number,
): Vec3 => {
  const out = scale([0, 0, 0], ahead, Math.cos(pitch) * Math.cos(yaw));
  addScaled(out, out, left, Math.cos(pitch) * Math.sin(yaw));
  addScaled(out, out, up, Math.sin(pitch));
  return normalize(out, out);
};

/** A place on a machine from its middle, km. */
function aimAt(
  aim: Readonly<Vec3> = [0, 0, 0],
  [ahead, left, up]: readonly [Vec3, Vec3, Vec3],
  share: number,
): Vec3 {
  const out = scale([0, 0, 0], ahead, aim[0] * share * METRE);
  addScaled(out, out, left, aim[1] * share * METRE);
  return addScaled(out, out, up, aim[2] * share * METRE);
}

/** From which side the camera looks at each machine, degrees: around it from the side of the Sun, and from above. */
const SIDES: Record<MachineId, { from: number; to: number; high: number; low: number }> = {
  // Around the shield, into its shadow, until the Sun is behind.
  parker: { from: 96, to: 176, high: 16, low: 8 },
  voyager: { from: -42, to: 52, high: 22, low: 12 },
  'new-horizons': { from: 40, to: -28, high: 24, low: 14 },
  apollo: { from: 62, to: -20, high: 26, low: 20 },
  station: { from: -55, to: 40, high: 38, low: 24 },
  x43: { from: -50, to: 45, high: 34, low: 22 },
  x15: { from: 55, to: -40, high: 34, low: 24 },
  blackbird: { from: -60, to: 35, high: 42, low: 28 },
  concorde: { from: 55, to: -45, high: 38, low: 26 },
  thrust: { from: -50, to: 45, high: 30, low: 20 },
  maglev: { from: 40, to: -35, high: 24, low: 26 },
  car: { from: -55, to: 40, high: 26, low: 18 },
};

/** Around the machine on the day of its record. */
function recordShot(simulation: Simulation, seconds: number, earth: Vec3): TripShot | null {
  const { trip, system } = simulation;
  const { machine } = trip;
  const craft = craftAt(system, machine, trip.dateAt(seconds));
  if (!craft) return null;
  const { anchor, place } = craft;
  const { leave, arrive } = BEATS.reach;
  // Once the camera is on its way out, it no longer turns with the machine. It lets go of it softly.
  const letGo = Math.min(Math.max(0, seconds - leave + 2), 4);
  const held = Math.min(seconds, leave - 2) + letGo - letGo ** 2 / 8;
  const last = craftAt(system, machine, trip.dateAt(held));
  if (!last) return null;
  const { ahead, up } = last;
  const left = cross([0, 0, 0], up, ahead);
  const out = last.anchor === 'earth' ? add([0, 0, 0], last.place, earth) : last.place;
  const sun = scale([0, 0, 0], out, -1);
  const toSun = Math.atan2(dot(sun, left), dot(sun, ahead));
  const { near, far, aim } = CLOSE_UPS[machine.id];
  const { from, to, high, low } = SIDES[machine.id];
  const turn = smootherstep(ramp(seconds, -5, arrive + 3));
  const back = smootherstep(ramp(seconds, 1, leave + 1));
  const yaw = toSun + (from + (to - from) * turn) * DEG;
  const pitch = (high + (low - high) * turn) * DEG;
  const backward = towards([ahead, left, up], yaw, pitch);
  const offset = aimAt(aim, [ahead, left, up], 1 - 0.75 * back);
  return {
    ...{ anchor, backward, up: across(up, backward) },
    center: add([0, 0, 0], place, offset),
    craft: scale([0, 0, 0], offset, -1),
    left: null,
    distance: near * (far / near) ** back * METRE,
  };
}

/** How far the camera is from the Earth, or from the place on it, to show how far a machine went, km. */
const ROOM: Partial<Record<MachineId, { distance: number; middle: boolean }>> = {
  x43: { distance: 20_500, middle: true },
  x15: { distance: 20_500, middle: true },
  blackbird: { distance: 20_500, middle: true },
  concorde: { distance: 18_500, middle: true },
  thrust: { distance: 6200, middle: false },
  maglev: { distance: 3900, middle: false },
  car: { distance: 3600, middle: false },
};

/** The way that the machine really went. */
function wayShot(simulation: Simulation, seconds: number, earth: Vec3): TripShot | null {
  const { trip, system } = simulation;
  const { machine } = trip;
  const tdb = trip.dateAt(seconds);
  const craft = craftAt(system, machine, tdb);
  if (!craft) return null;
  const { arrive } = BEATS.reach;
  const drift = 8 * DEG * ramp(seconds, arrive - 6, BEATS.line.arrive);
  const shot = (
    anchor: TripShot['anchor'],
    center: Vec3,
    backward: Vec3,
    up: Readonly<Vec3>,
    room: number,
    own: Readonly<Vec3> = craft.place,
  ): TripShot => {
    const place = craft.anchor === anchor ? own : add([0, 0, 0], own, earth);
    return {
      ...{ anchor, center, backward, up: across(up, backward) },
      craft: sub([0, 0, 0], place, center),
      left: null,
      distance: simulation.fitDistance(room),
    };
  };
  /** From the side of a line that then runs from left to right. */
  const beside = (line: Readonly<Vec3>, pitch: number, turn = 0): Vec3 => {
    const flat = normalize([0, 0, 0], [line[0], line[1], 0]);
    const right = rightOf(flat);
    return towards([right, scale([0, 0, 0], flat, 1), [...NORTH]], turn + drift, pitch);
  };
  switch (machine.id) {
    case 'parker': {
      const first = craftAt(system, machine, trip.dateAt(0))!;
      const backward = beside(first.place, 48 * DEG, -0.5);
      return shot('sun', [0, 0, 0], backward, NORTH, 2.5 * AU_KM);
    }
    case 'voyager':
      return shot(
        ...(['sun', scale([0, 0, 0], craft.place, 0.47)] as const),
        ...([beside(craft.place, 14 * DEG, -0.12), NORTH] as const),
        1.3 * length(craft.place),
      );
    case 'new-horizons': {
      const place = craft.anchor === 'sun' ? craft.place : add([0, 0, 0], craft.place, earth);
      const far = length(place);
      const line = craftAt(system, machine, trip.today)!.place;
      const share = ramp(far, 2 * AU_KM, 12 * AU_KM);
      return shot(
        ...(['sun', scale([0, 0, 0], place, 0.5 * smootherstep(share))] as const),
        ...([beside(line, 34 * DEG, -0.1), NORTH] as const),
        Math.hypot(3.6 * AU_KM, 1.36 * far),
      );
    }
    case 'apollo': {
      const [moon, home] = ['moon', 'earth'].map((id) => fromSun(system, id, tdb));
      if (!moon || !home) return null;
      const way = sub([0, 0, 0], moon.position, home.position);
      const center = scale([0, 0, 0], way, 0.5);
      return shot('earth', center, beside(way, 32 * DEG), NORTH, 7.4e5);
    }
    case 'station': {
      const lit = scale([0, 0, 0], earth, -1 / length(earth));
      const left = cross([0, 0, 0], NORTH, lit);
      const backward = towards([lit, left, [...NORTH]], 0.75 - drift, 24 * DEG);
      return shot('earth', [0, 0, 0], backward, poleOf(tdb), 3.4 * EARTH_KM);
    }
    default: {
      const { route, site } = machine;
      const { distance: room, middle } = ROOM[machine.id]!;
      const ground = route
        ? add([0, 0, 0], groundOf(route.from, tdb), groundOf(route.to, tdb))
        : groundOf(site!, tdb);
      const out = normalize([0, 0, 0], ground);
      const pole = poleOf(tdb);
      const east = normalize([0, 0, 0], cross([0, 0, 0], pole, out));
      // A little from the south, for some depth.
      const backward = addScaled([0, 0, 0], out, pole, -0.42);
      addScaled(backward, backward, east, 0.12 - drift);
      normalize(backward, backward);
      const center = middle
        ? scale([0, 0, 0], out, 0.25 * EARTH_KM)
        : scale([0, 0, 0], out, EARTH_KM);
      if (route) {
        const [from, to] = [route.from, route.to].map((end) => groundOf(end, tdb));
        return shot('earth', center, backward, pole, room, overGround(from, to, flown(seconds)));
      }
      // Down from where it was shown to where it really was.
      const down = sub([0, 0, 0], above(craft.ground!), craft.place);
      const sunk = addScaled([0, 0, 0], craft.place, down, flown(seconds));
      return shot('earth', center, backward, pole, room, sunk);
    }
  }
}

/** All planets on their orbits, from the side of the road and from above. */
function lineShot(simulation: Simulation, seconds: number, road: Road, earth: Vec3): TripShot {
  const { trip, system } = simulation;
  const share = ramp(seconds, BEATS.line.leave, BEATS.pair.arrive);
  const backward = towards(
    [rightOf(LINE), [...LINE], [...NORTH]],
    -0.28 + 0.4 * share,
    (56 - 16 * smootherstep(share)) * DEG,
  );
  const center = scale([0, 0, 0], LINE, 11 * AU_KM * smootherstep(ramp(seconds, 26, 38)));
  // The machine stays where it was until the camera is on its way to the start line.
  const early =
    seconds < BEATS.line.to ? craftAt(system, trip.machine, trip.dateAt(BEATS.line.from)) : null;
  const place = early
    ? early.anchor === 'sun'
      ? early.place
      : add([0, 0, 0], early.place, earth)
    : road.at(0);
  return {
    ...{ anchor: 'sun', center, backward, up: across(NORTH, backward) },
    craft: sub([0, 0, 0], place, center),
    left: null,
    distance: simulation.fitDistance(79 * AU_KM),
  };
}

/** Next to the machine on the road, a little further away before it leaves. */
function rideShot({ trip }: Simulation, seconds: number, road: Road): TripShot {
  const km = kmAt(seconds);
  const ahead = road.ahead(km);
  const left = scale([0, 0, 0], rightOf(ahead), -1);
  const up = cross([0, 0, 0], ahead, left);
  const look = lookAngle(seconds) * DEG;
  const close = smootherstep(ramp(seconds, BEATS.start.arrive - 2, BEATS.go + 1.5));
  // Down to the Earth at first, and level once it is behind.
  const level = smootherstep(ramp(Math.log10(Math.max(km, 1)), 3, 4.7));
  const pitch = (36 - 25 * level) * DEG;
  // Behind it, and looking along the road and to the left.
  const backward = towards([ahead, left, up], look + Math.PI, pitch);
  const { ride, aim } = CLOSE_UPS[trip.machine.id];
  const room = ride * 1.6 ** (1 - close) * METRE;
  const offset = aimAt(aim, [ahead, left, up], 0.4);
  // The machine is above the Earth, and later below the middle, so that the planets have room above it.
  addScaled(offset, offset, across(up, backward), (0.29 * level - 0.12) * room);
  const near = km < 1e6;
  const place = road.at(km);
  if (near) sub(place, place, trip.homeInLine!);
  return {
    ...{ anchor: near ? 'earth' : 'sun', center: add(place, place, offset) },
    ...{ craft: scale([0, 0, 0], offset, -1), backward, up: across(up, backward) },
    left: null,
    distance: room,
  };
}

/** The camera looks at the road from its right side. */
const besideRoad = (turn: number, pitch: number): Vec3 =>
  towards([rightOf(LINE), [...LINE], [...NORTH]], turn, pitch);

/** All of the bubble that the solar wind blows, with the end of the road. */
function edgeShot(simulation: Simulation, seconds: number, road: Road): TripShot {
  const share = ramp(seconds, COAST.from, startOf('star') + 2);
  const backward = besideRoad(0.42 - 0.34 * share, (24 - 6 * share) * DEG);
  const center = scale([0, 0, 0], LINE, 52 * AU_KM);
  return {
    ...{ anchor: 'sun', center, backward, up: across(NORTH, backward) },
    craft: sub([0, 0, 0], road.at(kmAt(seconds)), center),
    left: null,
    distance: simulation.fitDistance((262 - 12 * share) * AU_KM),
  };
}

/** Ways that are much longer than the road: to the next star, to the middle of the Milky Way, and to the oldest light. */
export function farWay(simulation: Simulation, id: FarId): Vec3 | null {
  if (id === 'galaxy') return [...GALAXY_POSITION];
  if (id === 'all') {
    // Across the picture, away from the middle of the Milky Way.
    const away = cross([0, 0, 0], GALACTIC_NORTH, GALAXY_POSITION);
    return scale(away, normalize(away, away), OLDEST_LIGHT_MPC * MPC_KM);
  }
  const [star, sun]: [Vec3, Vec3] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  const known = simulation.locate(NEXT_STAR, star) && simulation.locate('sun', sun);
  return known ? sub(star, star, sun) : null;
}
/** Proxima Centauri. */
const NEXT_STAR = 'proxima-centauri';
const GALACTIC_NORTH: Readonly<Vec3> = [
  GALACTIC_TO_ECLIPTIC[2],
  GALACTIC_TO_ECLIPTIC[5],
  GALACTIC_TO_ECLIPTIC[8],
];

/** Room for each of the last pictures, km. */
const FAR_ROOM: Record<FarId, number> = {
  star: 6.6 * LIGHT_YEAR_KM,
  galaxy: 118_000 * LIGHT_YEAR_KM,
  all: 2.9 * OLDEST_LIGHT_MPC * MPC_KM,
};

/** The next star, the whole Milky Way, or all that can be seen. */
function farShot(simulation: Simulation, id: FarId, seconds: number, road: Road): TripShot | null {
  const way = farWay(simulation, id);
  if (!way) return null;
  const { leave } = farBeats(id);
  const drift = 0.02 * (seconds - leave);
  const flat = normalize([0, 0, 0], way);
  // Upright on the way, which runs across the picture then.
  const north = across(id === 'star' ? NORTH : GALACTIC_NORTH, flat);
  const right = cross([0, 0, 0], flat, north);
  const pitch = { star: 16, galaxy: 47, all: 38 }[id] * DEG;
  const backward = towards([right, flat, [...north]], 0.35 - drift, pitch);
  const center = scale([0, 0, 0], way, { star: 0.5, galaxy: 0.82, all: 0 }[id]);
  // From the end of the road, or from the Sun: at this scale that is one place.
  const share = farShare(id, seconds);
  const craft = scale([0, 0, 0], way, share);
  if (id === 'star') addScaled(craft, craft, road.at(ROAD_KM.edge), 1 - share);
  return {
    ...{ anchor: 'sun', center, backward, up: across(north, backward) },
    craft: sub(craft, craft, center),
    left: null,
    distance: simulation.fitDistance(FAR_ROOM[id]),
  };
}

/** The Earth and the Moon, and the way in between. */
function pairShot(simulation: Simulation, seconds: number): TripShot | null {
  const { snapshot } = simulation;
  const [moon, home] = ['moon', 'earth'].map((id) => fromSun(simulation.system, id, snapshot.tdb));
  const { road, homeInLine } = simulation.trip;
  if (!moon || !home || !road || !homeInLine) return null;
  const way = sub([0, 0, 0], moon.position, home.position);
  const flat = normalize([0, 0, 0], [way[0], way[1], 0]);
  const share = ramp(seconds, BEATS.pair.leave, BEATS.start.arrive);
  const backward = towards([rightOf(flat), flat, [...NORTH]], 0.16 - 0.4 * share, 24 * DEG);
  const center = scale([0, 0, 0], way, 0.5);
  const craft = sub([0, 0, 0], road.at(0), homeInLine);
  return {
    ...{ anchor: 'earth', center, backward, up: across(NORTH, backward) },
    craft: sub(craft, craft, center),
    left: null,
    distance: simulation.fitDistance(4.9e5),
  };
}

/** What the camera shows at a place in the film. Null while data is missing. */
function filmShot(simulation: Simulation, seconds: number, shown: Vec3): TripShot | null {
  const { trip, system } = simulation;
  const { road, homeInLine } = trip;
  if (!road || !homeInLine) return null;
  const { reach, line, pair, start } = BEATS;
  // On the way there the calendar still shows another date, and the picture must not turn with it.
  const real = seconds <= line.from && fromSun(system, 'earth', trip.dateAt(seconds));
  const earth = real ? real.position : shown;
  const flight = (
    a: TripShot | null,
    b: TripShot | null,
    from: number,
    to: number,
    same = true,
  ): TripShot | null => a && b && fly(a, b, cruise(ramp(seconds, from, to)), earth, same);
  if (seconds <= reach.leave) return recordShot(simulation, seconds, earth);
  if (seconds < reach.arrive) {
    return flight(
      recordShot(simulation, seconds, earth),
      wayShot(simulation, seconds, earth),
      reach.leave,
      reach.arrive,
      // Those with a way over the ground go along it from its beginning.
      !simulation.trip.machine.route,
    );
  }
  if (seconds <= line.leave) return wayShot(simulation, seconds, earth);
  const wide = () => lineShot(simulation, seconds, road, earth);
  if (seconds < line.arrive) {
    return flight(wayShot(simulation, seconds, earth), wide(), line.leave, line.arrive);
  }
  if (seconds <= pair.leave) return wide();
  const ride = () => rideShot(simulation, seconds, road);
  const two = () => pairShot(simulation, seconds);
  if (seconds < pair.arrive) return flight(wide(), two(), pair.leave, pair.arrive);
  if (seconds <= start.leave) return two();
  if (seconds < start.arrive) return flight(two(), ride(), start.leave, start.arrive);
  if (seconds <= COAST.from) return ride();
  const bubble = () => edgeShot(simulation, seconds, road);
  const out = COAST.from + BACK_OUT.edge;
  if (seconds < out) return flight(ride(), bubble(), COAST.from, out);
  if (seconds <= startOf('star')) return bubble();
  const i = FAR.findIndex((id) => seconds < farBeats(id).arrive);
  if (i < 0) return farShot(simulation, 'all', seconds, road);
  const { leave, arrive } = farBeats(FAR[i]);
  const last = i === 0 ? bubble : () => farShot(simulation, FAR[i - 1], seconds, road);
  if (seconds <= leave) return last();
  return flight(last(), farShot(simulation, FAR[i], seconds, road), leave, arrive);
}

/** Where the planets are at a place in the film. Null while data is missing. */
function filmLongitudes(simulation: Simulation, seconds: number): readonly number[] | null {
  const { trip, system } = simulation;
  if (seconds >= BEATS.line.to) return IN_LINE;
  const real = realLongitudes(system, trip.dateAt(Math.min(seconds, BEATS.line.from)));
  if (!real || seconds <= BEATS.line.from) return real;
  return between(real, IN_LINE, lineShare(seconds));
}

/** Which way the Earth is turned, radians. */
function turnOf(tdb: number): number {
  const [x, y] = [0, 3].map((i) => bodyAxes(bodyById('earth')!, tdb)[i]);
  return Math.atan2(y, x);
}
const DAY_TURN = 0.99726957;

/** A date on the way from one to another. The Earth turns smoothly, although years may lie between them. */
function dateBetween(from: number, to: number, share: number): number {
  if (Math.abs(to - from) < 1.5) return from + (to - from) * share;
  const turn = (((turnOf(to) - turnOf(from)) % TAU) + 1.5 * TAU) % TAU;
  const days = (turn / TAU - 0.5) * DAY_TURN;
  return share < 0.5 ? from + days * share : to - days * (1 - share);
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

/** Goes on from what is on the screen now to another place in the film, or to another machine. */
export function leadOver(simulation: Simulation, leaving = simulation.trip.machine): void {
  const { trip } = simulation;
  if (!trip.picture || prefersReducedMotion()) return;
  const before = { leaving, at: trip.filmed };
  trip.move = { from: trip.picture, ...before, share: 0, elapsed: 0, seconds: 0, window: [0, 1] };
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
function currentPicture(simulation: Simulation): TripPicture | null {
  const { rig, views, clock, system } = simulation;
  const longitudes = realLongitudes(system, clock.tdb);
  const sun = views.get('sun');
  if (!longitudes || !sun?.available) return null;
  const center = sub([0, 0, 0], rig.focusPosition, sun.position);
  const { backward } = rig;
  return {
    ...{ tdb: clock.tdb, longitudes },
    shot: {
      ...{ anchor: 'sun', center, craft: [0, 0, 0], left: null, backward },
      ...{ up: across(rig.up, backward), distance: rig.distance },
    },
  };
}

/** Gives the clock back and lets the planets go where they are, before another view looks for them. */
export function leaveTrip({ trip, clock, snapshot }: Simulation): void {
  snapshot.arrangement = null;
  trip.giveClockBack(clock);
}

/** Moves the film, the clock, the planets and the camera on by one frame. */
export function advanceTrip(simulation: Simulation, seconds: number): void {
  const { trip, rig, clock, snapshot, navigator } = simulation;
  if (!trip.active) return;
  const ready = trip.prepare();
  if (rig.focusId !== TRIP_PLACE) {
    // The camera leaves from where it is once everything is there.
    const now = ready && currentPicture(simulation);
    if (!now) return;
    trip.picture = now;
    trip.filmed = trip.seconds;
    leadOver(simulation);
    navigator.standAtTrip(matrixOf(now.shot), now.shot.distance);
  }
  if (!ready || !trip.picture) return;
  if (Math.abs(trip.seconds - trip.filmed) > JUMP_SECONDS) leadOver(simulation);
  if (!trip.move) {
    trip.sinceMove += seconds;
    trip.advance(seconds * Math.min(1, trip.sinceMove / PICK_UP));
  }
  trip.filmed = trip.seconds;

  const tdb = trip.dateAt(trip.seconds);
  const longitudes = filmLongitudes(simulation, trip.seconds);
  if (!longitudes) return;
  const { move } = trip;
  if (move) move.elapsed += seconds;
  const time = move && move.seconds > 0 ? Math.min(1, move.elapsed / move.seconds) : 0;
  const share = cruise(time, 0.45);
  // Everything else changes places while the camera is far from both ends.
  const turn = move ? smootherstep(ramp(share, ...move.window)) : 1;
  const now = {
    tdb: move ? dateBetween(move.from.tdb, tdb, turn) : tdb,
    longitudes: move ? between(move.from.longitudes, longitudes, turn) : longitudes,
  };
  trip.lineUp.place(now.longitudes);
  snapshot.arrangement = trip.lineUp;
  clock.set(now.tdb);
  simulation.refresh();
  const earth = earthPlace(simulation);
  const wanted = filmShot(simulation, trip.seconds, earth);
  if (!wanted) return;
  if (move && move.seconds === 0) {
    move.seconds = secondsOf(move.from.shot, wanted, earth);
    move.window = windowOf(move.from.shot, wanted, earth);
  }
  const shot = move ? fly(move.from.shot, wanted, share, earth, false) : wanted;
  const before = trip.picture.shot.distance;
  trip.picture = { ...now, shot };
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

/** The part of the way on which the camera is far enough for everything else to change places. */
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
