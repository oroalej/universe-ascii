import { farWay, TRIP_PLACE } from '@/app/trip.ts';
import {
  EXTENT,
  type MachineSight,
  machineInView,
  machinesInView,
  tripEyes,
  type TripEyes,
} from '@/app/tripView.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, TAU } from '@/core/constants.ts';
import {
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
import { above, craftAt, craftState, fromSun, groundOf, overGround } from '@/core/trip/craft.ts';
import { LINE } from '@/core/trip/lineUp.ts';
import type { MachineId } from '@/core/trip/machines.ts';
import { rightOf } from '@/core/trip/road.ts';
import {
  BEATS,
  COAST,
  dateAt,
  FAR,
  farBeats,
  farShare,
  type FarId,
  flown,
  kmAt,
  ROAD_KM,
  secondsFor,
} from '@/core/trip/story.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import {
  earthsBetween,
  FAR_KM,
  farText,
  kmDone,
  kmText,
  remarkAt,
  speedOf,
  timeText,
} from '@/core/trip/telling.ts';
import { ramp, smootherstep } from '@/core/stories/stages.ts';
import { calendarToTdb, formatUtc, MONTHS } from '@/core/time/index.ts';
import { MACHINE_COLORS } from '@/scene/machines/colors.ts';

/** What the trip draws and writes next to the machines: ways, rings, the road and names. */

export interface TripMark {
  id: string;
  text: string;
  /** Relative to the camera, km, or null for the lines at the top of the picture. */
  at: Vec3 | null;
  /** CSS pixels to the right and down from there. */
  by?: readonly [x: number, y: number];
  /** Written even where something else is. */
  needed?: boolean;
  /** Centred over its place. */
  centred?: boolean;
}

/** A line through places relative to the camera, km. */
export interface TripLine {
  points: readonly Vec3[];
  color: Readonly<Vec3>;
  /** 0 to 1 at the first point and at the last. */
  light: readonly [first: number, last: number];
}

/** From this far away on, places are beyond what the camera draws, km. */
const COARSE = 1e11;
/** Km that count as one in the picture. */
export const unitFor = ({ rig }: Simulation): number => Math.max(1, rig.distance / COARSE);

export const COUNTER = 'trip-counter';
export const CAPTION = 'trip-caption';
export const REMARK = 'trip-remark';
const spot = (i: number): string => `trip-spot-${i}`;
const MACHINE = 'trip-machine';
const SPOTS = 10;
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

/** Names in the trip. What they say changes all the time. */
export const tripMarks: readonly { id: string; label: string }[] = [
  ...[COUNTER, CAPTION, REMARK],
  ...upTo(SPOTS).map(spot),
  MACHINE,
].map((id) => ({ id, label: '' }));

const [EARTH_KM, MOON_KM] = ['earth', 'moon'].map((id) => bodyById(id)!.radius.mean);
const METRE = 1e-3;
const ROAD: Readonly<Vec3> = [1, 0.72, 0.3];
const GUIDE: Readonly<Vec3> = [0.45, 0.62, 0.85];
const HOUR = 3600;
/** Along the ground, as an angle at the middle of the Earth. */
const RING_POINTS = 120;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
/** All places that are as far from one place, along the ground, km. */
function ringAround(middle: Vec3, km: number): Vec3[] {
  const up = normalize([0, 0, 0], middle);
  const side = normalize(
    [0, 0, 0],
    cross([0, 0, 0], Math.abs(up[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], up),
  );
  const other = cross([0, 0, 0], up, side);
  const angle = km / EARTH_KM;
  return upTo(RING_POINTS + 1).map((i) => {
    const turn = (i / RING_POINTS) * TAU;
    const out = scale([0, 0, 0], up, Math.cos(angle));
    addScaled(out, out, side, Math.sin(angle) * Math.cos(turn));
    addScaled(out, out, other, Math.sin(angle) * Math.sin(turn));
    return scale(out, out, EARTH_KM + 30);
  });
}

/** A place on the ground that the Earth does not hide, relative to the camera. */
function inView(eyes: TripEyes, place: Readonly<Vec3>): Vec3 | null {
  const at = eyes.fromEarth(place);
  return dot(place, at) < 0 ? at : null;
}

interface Drawing {
  lines: TripLine[];
  marks: TripMark[];
}

/** Dates on which something happened on the way of a spacecraft. */
const MOMENTS: Partial<Record<MachineId, readonly (readonly [tdb: number, text: string])[]>> = {
  voyager: [[calendarToTdb(2012, 8, 25, 0), 'Out of the solar wind, August 2012']],
  'new-horizons': [
    [calendarToTdb(2007, 2, 28, 5), 'Past Jupiter, February 2007'],
    [calendarToTdb(2015, 7, 14, 12), 'Past Pluto, July 2015'],
  ],
};
const day = (tdb: number): string => {
  const [date] = formatUtc(tdb).split(' ');
  const [year, month, of] = date.split('-').map(Number);
  return `${of} ${MONTHS[month - 1]} ${year}`;
};

/** The way that a machine really went, once the camera is there. */
function drawWay(simulation: Simulation, eyes: TripEyes, { lines, marks }: Drawing): void {
  const { trip, system } = simulation;
  const { machine, seconds } = trip;
  const { arrive } = BEATS.reach;
  const { leave } = BEATS.line;
  const shown = ramp(seconds, arrive - 2, arrive) * (1 - ramp(seconds, leave, leave + 1.5));
  if (shown <= 0) return;
  const color = MACHINE_COLORS[machine.id];
  const { tdb } = simulation.snapshot;
  const note = (
    i: number,
    text: string,
    at: Vec3 | null,
    by: readonly [number, number] = [12, 0],
  ) => {
    if (at && shown > 0.6) marks.push({ id: spot(i), text, at, by });
  };
  const { route, site } = machine;
  if (site && machine.id !== 'apollo') {
    const start = groundOf(route?.from ?? site, tdb);
    if (route) {
      const end = groundOf(route.to, tdb);
      const share = flown(seconds);
      const way = upTo(41).map((i) => overGround(start, end, (i / 40) * share));
      lines.push({ points: way.map(eyes.fromEarth), color, light: [shown, shown] });
      const [first, second] = [route.from.name, route.to.name];
      const beside = (text: string): number => -8 - text.length * 7.3;
      // To the west its beginning is on the right, and a short way to the south needs its names above and below.
      const [turn, short] = [route.to.lon < route.from.lon - 5, distance(start, end) < 1000];
      note(0, first, inView(eyes, above(start)), [turn ? 10 : beside(first), short ? -10 : 6]);
      if (share > 0.97) {
        // Below the name of the machine, which stands to the right of it.
        const low = short ? 6 : 11;
        note(1, second, inView(eyes, above(end)), turn ? [beside(second), 0] : [12, low]);
        const below: [number, number] = short
          ? [beside(route.text), 10]
          : [-route.text.length * 3.6, 22];
        note(2, route.text, inView(eyes, short ? above(end) : way[20]), below);
      }
    } else note(0, site.name, inView(eyes, above(start)), [10, 12]);
    // How far it would get in an hour, if it could go on like that.
    const hours = smootherstep(ramp(seconds, arrive + 2.5, arrive + 8.5));
    if (hours > 0) {
      const km = machine.speed * HOUR * hours;
      const ring = ringAround(start, km);
      for (const at of [0, 1]) {
        const half = ring.slice(at * (RING_POINTS / 2), (at + 1) * (RING_POINTS / 2) + 1);
        lines.push({ points: half.map(eyes.fromEarth), color: GUIDE, light: [shown, shown] });
      }
      const minutes = Math.round(hours * 60);
      const text = `${minutes === 60 ? '1 hour' : `${minutes} min`} at this speed: ${kmText(km)}`;
      // On the lowest part of the ring that is in view.
      const { up } = simulation.rig;
      const lowest = ring
        .map((place) => ({ at: inView(eyes, place), height: dot(place, up) }))
        .filter(({ at }) => at !== null)
        .sort((a, b) => a.height - b.height)[0];
      if (lowest) note(3, text, lowest.at, [-text.length * 3.65, 16]);
    }
    return;
  }
  if (machine.id === 'apollo') {
    const [moon, home] = ['moon', 'earth'].map((id) => fromSun(system, id, tdb));
    if (!moon || !home) return;
    const way = sub([0, 0, 0], moon.position, home.position);
    const far = length(way);
    const share = smootherstep(ramp(seconds, arrive - 0.5, arrive + 4.5));
    const at = (km: number): Vec3 => scale([0, 0, 0], way, km / far);
    const reach = EARTH_KM + (far - EARTH_KM) * share;
    lines.push({
      points: upTo(33).map((i) => eyes.fromEarth(at(EARTH_KM + ((reach - EARTH_KM) * i) / 32))),
      ...{ color, light: [shown, shown] },
    });
    const side = normalize([0, 0, 0], cross([0, 0, 0], way, simulation.rig.backward));
    for (let km = 1e5; km < reach; km += 1e5) {
      const ends = [-9000, 9000].map((aside) => addScaled([0, 0, 0], at(km), side, aside));
      lines.push({ points: ends.map(eyes.fromEarth), color, light: [shown, shown] });
      note(km / 1e5, `${whole(km)} km`, eyes.fromEarth(ends[1]), [-30, 16]);
    }
    if (share > 0.97) note(0, `${whole(far)} km on that day`, eyes.fromEarth(way), [-90, 34]);
    // How far out the crew of Artemis II was, on the same scale.
    const record = ramp(seconds, arrive + 5.5, arrive + 7) * shown;
    if (record > 0) {
      const ring = upTo(25).map((i) => {
        const turn = ((i - 12) / 12) * 0.16;
        const out = scale([0, 0, 0], way, (ARTEMIS_KM / far) * Math.cos(turn));
        return addScaled(out, out, side, ARTEMIS_KM * Math.sin(turn));
      });
      lines.push({ points: ring.map(eyes.fromEarth), color: GUIDE, light: [record, record] });
      note(5, `Artemis II: ${whole(ARTEMIS_KM)} km`, eyes.fromEarth(ring[4]), [10, 0]);
    }
    return;
  }
  if (machine.id === 'station') return;
  for (const [i, [date, text]] of (MOMENTS[machine.id] ?? []).entries()) {
    if (date > tdb) continue;
    const place = craftState(system, machine.id, date);
    if (place) note(i, text, eyes.fromSun(place.position), [12, 14]);
  }
  if (machine.id === 'parker') {
    const [close, far] = [machine.tdb! + 0.04, machine.tdb! + 44.2].map((date) =>
      craftState(system, machine.id, date),
    );
    if (close) note(0, `Closest: ${machine.official}`, eyes.fromSun(close.position), [16, 22]);
    if (far && tdb > machine.tdb! + 40) {
      const speed = whole(length(far.velocity) * 3600);
      note(1, `Farthest out: ${speed} km/h`, eyes.fromSun(far.position), [12, 14]);
    }
  }
}
const ARTEMIS_KM = 406_771;

/** The road under the machine: its edges, and light that runs along them. */
function drawFloor(
  simulation: Simulation,
  sights: readonly MachineSight[],
  { lines }: Drawing,
): void {
  const { trip } = simulation;
  const { seconds } = trip;
  const seen = machineInView(trip);
  // The last one, for the camera may just leave the same machine at another place.
  const own = sights.findLast(({ machine }) => machine === seen);
  if (!own || !trip.road || seconds < BEATS.start.leave || seconds > COAST.from + 2) return;
  const km = kmAt(seconds);
  const ahead = trip.road.ahead(km);
  const right = rightOf(ahead);
  const up = cross([0, 0, 0], right, ahead);
  const { side, down } = EXTENT[own.machine.id];
  const size = own.machine.size * METRE;
  // Until the camera is close, the floor would be a single spot.
  const shown = 1 - ramp(Math.log10(length(own.local) / size), 1.6, 2.3);
  if (shown <= 0) return;
  const floor = (along: number, aside: number): Vec3 => {
    const deep = (down + 0.12 * Math.max(1, side * 0.3)) * METRE;
    const out = addScaled([0, 0, 0], own.local, up, -deep);
    addScaled(out, out, ahead, along);
    return addScaled(out, out, right, aside);
  };
  const half = (side + 0.7) * METRE;
  const gone = ramp(seconds, BEATS.go - 1, BEATS.go + 1.2);
  // Bright next to the machine and fading ahead and behind.
  const reach = size * 26;
  for (const edge of [-half, half]) {
    lines.push(
      { points: [floor(0, edge), floor(reach, edge)], color: ROAD, light: [0.62 * shown, 0] },
      {
        points: [floor(0, edge), floor(-reach * 0.5, edge)],
        color: ROAD,
        light: [0.62 * shown, 0],
      },
    );
  }
  if (gone <= 0) return;
  // Marks on the edges that run by. They only show motion: at the real speed nobody could see them.
  const spacing = size * 1.5;
  const run = (dashRun(seconds) * spacing) % spacing;
  const long = spacing * (0.16 + 0.5 * gone * ramp(dashSpeed(seconds), 0, 5));
  for (const edge of [-half, half]) {
    for (let i = -5; i < 14; i++) {
      const at = i * spacing - run;
      const fade = shown * gone * (1 - Math.abs(at) / (15 * spacing)) ** 2;
      if (fade <= 0.02) continue;
      lines.push({
        points: [floor(at, edge), floor(at + long, edge)],
        ...{ color: [1, 0.95, 0.8], light: [fade, fade * 0.35] },
      });
    }
  }
}

/** Marks that pass by in a second: slowly between the planets and quickly on the way to the next. */
const dashSpeed = (seconds: number): number => 6.4 * ramp(seconds, BEATS.go, BEATS.go + 3);
/** How many have passed. */
const dashRun = (seconds: number): number => {
  const since = Math.max(0, seconds - BEATS.go);
  return since < 3 ? (6.4 * since * since) / 6 : 6.4 * (since - 1.5);
};

/** From this far away the whole road is a dot, km. */
const LAST_OF_ROAD = 2e13;

/** The road past all planets, from where it is next to the camera to where it is far away. */
function drawRoad(simulation: Simulation, eyes: TripEyes, { lines }: Drawing): void {
  const { trip } = simulation;
  const { road, seconds } = trip;
  if (!road) return;
  const { line, pair, start } = BEATS;
  const grown = smootherstep(ramp(seconds, line.to - 3, line.to + 0.6));
  const lift = trip.picture!.shot.distance;
  // Next to the machine its lane is the road. All of it would only be a line across the dark there.
  let seen = ramp(Math.log10(lift), 2, 4.5);
  // The row of Earths takes its place.
  if (seconds < COAST.from) seen *= 1 - ramp(seconds, pair.leave + 2, pair.arrive);
  if (grown <= 0 || seen <= 0 || lift > LAST_OF_ROAD) return;
  const end = ROAD_KM.edge * grown;
  const here = seconds < start.leave ? 0 : kmAt(seconds);
  // Finer next to the machine, so that the line does not bend away from it.
  const steps = upTo(61).map((i) => 10 ** (-1.2 + (i / 60) * 11.6));
  const kms = [
    ...steps.map((step) => here - step).reverse(),
    here,
    ...steps.map((step) => here + step),
  ];
  for (const { km } of road.stops) kms.push(km);
  const places = [...new Set(kms.filter((km) => km >= 0 && km < end)), end].sort((a, b) => a - b);
  lines.push({
    points: places.map((km) => eyes.fromSun(road.at(km))),
    ...{ color: ROAD, light: [0.8 * seen, 0.8 * seen] },
  });
  // A tick across it at every ten distances from the Earth to the Sun.
  const wide = ramp(Math.log10(lift / AU_KM), 0.6, 1.2);
  if (wide <= 0) return;
  const right = rightOf(LINE);
  for (let au = 10; au * AU_KM < end; au += 10) {
    const place = road.at(au * AU_KM);
    const size = lift * (au % 50 === 0 ? 0.02 : 0.01);
    const ends = [-size, size].map((aside) => addScaled([0, 0, 0], place, right, aside));
    lines.push({ points: ends.map(eyes.fromSun), color: ROAD, light: [wide, wide] });
  }
}

/** What the lines at the top of the picture say. */
function headline(simulation: Simulation): [counter: string, caption: string] | null {
  const { trip, system, snapshot } = simulation;
  const { machine, seconds, stage, km } = trip;
  const { name, official, measured, when } = machine;
  const { tdb } = snapshot;
  const counted = (far: number): [string, string] => [
    `${farText(far)} in ${timeText(secondsFor(machine, far))}`,
    `${name} at ${official}`,
  ];
  switch (stage.id) {
    case 'record':
      if (seconds > BEATS.reach.leave + 1.5) return null;
      return [official, `${name}, ${when}, measured against ${measured}`];
    case 'reach': {
      if (seconds < BEATS.reach.arrive - 0.6 || seconds > BEATS.line.leave + 0.6) return null;
      const state = craftState(system, machine.id, tdb);
      const home = fromSun(system, 'earth', tdb);
      if (machine.id === 'station') return ['Once around the Earth in 93 minutes', name];
      if (!state || !home) return REACHED[machine.id] ?? [official, name];
      if (machine.id === 'parker') {
        const speed = whole(length(state.velocity) * 3600);
        return [
          `${speed} km/h`,
          `${name}, ${day(tdb)}, ${kmText(length(state.position))} from the Sun`,
        ];
      }
      const far = distance(state.position, home.position);
      return [
        `${kmText(far)} from the Earth`,
        `${name}, ${day(tdb)}, ${(far / AU_KM).toFixed(1)} times as far as the Sun is`,
      ];
    }
    case 'line':
      if (seconds < BEATS.line.arrive - 1) return null;
      return [
        'All planets in one line',
        'Only for this trip: each stays on its real orbit, but they never stand like this',
      ];
    case 'pair': {
      const gap = betweenPair(simulation);
      if (!gap || seconds < BEATS.pair.from - 0.6) return null;
      const { far } = gap;
      const count = Math.max(1, gap.count);
      return [
        `${count} ${count === 1 ? 'Earth fits' : 'Earths fit'} between the Earth and the Moon`,
        `All true to scale. The Moon is ${whole(far)} km away on ${day(tdb)}`,
      ];
    }
    case 'start':
      if (seconds < BEATS.start.arrive - 1) return null;
      if (seconds > BEATS.go) return counted(km);
      return [official, `${name}, from here on always at ${speedOf(machine)}`];
    case 'star':
    case 'galaxy':
    case 'all':
      return counted(kmDone(seconds));
    default:
      return counted(km);
  }
}

/** The Moon from the Earth, km, and how many Earths have been put in between so far. */
function betweenPair({ system, snapshot, trip }: Simulation) {
  const [moon, home] = ['moon', 'earth'].map((id) => fromSun(system, id, snapshot.tdb));
  if (!moon || !home) return null;
  const way = sub([0, 0, 0], moon.position, home.position);
  const far = length(way);
  const { from, to } = BEATS.pair;
  const most = earthsBetween(far);
  return { way, far, most, count: Math.ceil(most * smootherstep(ramp(trip.seconds, from, to))) };
}

/** Earths in a row between the Earth and the Moon, as circles. */
function drawPair(simulation: Simulation, eyes: TripEyes, { lines, marks }: Drawing): void {
  const { seconds } = simulation.trip;
  const { pair, start } = BEATS;
  const shown =
    ramp(seconds, pair.from - 0.5, pair.from) * (1 - ramp(seconds, start.leave, start.leave + 1.6));
  const gap = shown > 0 && betweenPair(simulation);
  if (!gap) return;
  const { way, far, most, count } = gap;
  const along = scale([0, 0, 0], way, 1 / far);
  const { backward } = simulation.rig;
  const up = normalize([0, 0, 0], cross([0, 0, 0], backward, along));
  for (const [i, km, text] of [
    [4, 0, 'Earth'],
    [5, far, 'Moon'],
  ] as const) {
    const at = addScaled([0, 0, 0], scale([0, 0, 0], along, km), up, 1.8 * EARTH_KM);
    marks.push({ id: spot(i), text, at: eyes.fromEarth(at), by: [-3.6 * text.length, -16] });
  }
  // Between the two surfaces, so that what is left over is at both ends.
  const first = EARTH_KM;
  const room = (far - EARTH_KM - MOON_KM) / most;
  const around = (middle: number, radius: number): Vec3[] =>
    upTo(21).map((k) => {
      const turn = (k / 20) * TAU;
      const out = scale([0, 0, 0], along, middle + radius * Math.cos(turn));
      return eyes.fromEarth(addScaled(out, out, up, radius * Math.sin(turn)));
    });
  // The two themselves, which are half in the dark.
  lines.push(
    { points: around(0, EARTH_KM), color: [0.8, 0.95, 1], light: [shown, shown] },
    { points: around(far, MOON_KM), color: [1, 0.95, 0.85], light: [shown, shown] },
  );
  for (let i = 0; i < count; i++) {
    const middle = first + room * (i + 0.5);
    const ring = around(middle, EARTH_KM);
    // The newest one is the brightest.
    const light =
      shown * (0.5 + 0.5 * Math.max(0, 1 - (count - 1 - i) / 3) * (count < most ? 1 : 0));
    lines.push({ points: ring, color: GUIDE, light: [light, light] });
    if ((i + 1) % 10 === 0) {
      const at = addScaled([0, 0, 0], scale([0, 0, 0], along, middle), up, -1.6 * EARTH_KM);
      marks.push({
        id: spot((i + 1) / 10 - 1),
        text: `${i + 1}`,
        at: eyes.fromEarth(at),
        by: [-7, 2],
      });
    }
  }
}

/** The ways out of the solar system, with a tick at even steps. */
function drawFar(simulation: Simulation, eyes: TripEyes, { lines, marks }: Drawing): void {
  const { trip } = simulation;
  for (const id of FAR) {
    const next = FAR[FAR.indexOf(id) + 1];
    const { arrive } = farBeats(id);
    const end = next ? farBeats(next).leave : Infinity;
    const shown =
      ramp(trip.seconds, arrive - 2.5, arrive - 1) * (1 - ramp(trip.seconds, end, end + 1.5));
    const way = shown > 0 && farWay(simulation, id);
    if (!way) continue;
    const share = farShare(id, trip.seconds);
    const { step, text } = TICKS[id];
    const along = normalize([0, 0, 0], way);
    const side = normalize([0, 0, 0], cross([0, 0, 0], along, simulation.rig.backward));
    const size = 0.012 * trip.picture!.shot.distance;
    // Dim over all of it, and bright as far as the machine has got. In front of a galaxy it has to be wider.
    const light = (strength: number) => [strength * shown, strength * shown] as const;
    for (const aside of id === 'star' ? [0] : [-0.14, 0, 0.14]) {
      const [from, here, to] = [0, share, 1].map((at) =>
        eyes.fromSun(addScaled([0, 0, 0], scale([0, 0, 0], way, at), side, aside * size)),
      );
      lines.push({ points: [here, to], color: GUIDE, light: light(FAR_LIGHT.way) });
      if (share > 0)
        lines.push({ points: [from, here], color: ROAD, light: light(FAR_LIGHT.done) });
    }
    const points = [0, 1].map((at) => eyes.fromSun(scale([0, 0, 0], way, at)));
    for (let km = step, i = 0; km < length(way) - 0.6 * step; km += step, i++) {
      const place = scale([0, 0, 0], along, km);
      const ends = [-size, size].map((aside) =>
        eyes.fromSun(addScaled([0, 0, 0], place, side, aside)),
      );
      lines.push({ points: ends, color: GUIDE, light: light(FAR_LIGHT.tick) });
      const words = text(i + 1);
      const by = [-3.6 * words.length, 14] as const;
      if (shown > 0.6) marks.push({ id: spot(i), text: words, at: ends[1], by });
    }
    if (shown > 0.6) {
      marks.push(
        {
          id: spot(8),
          text: 'All planets are in this dot',
          at: points[0],
          by: [-98, -26],
          needed: id === 'star',
        },
        {
          id: spot(9),
          text: ENDS[id],
          at: points[1],
          by: id === 'star' ? [9, 18] : [16, 10],
          needed: true,
        },
      );
    }
  }
}
/** Against the glow of the Milky Way. */
const FAR_LIGHT = { way: 1.1, done: 2.4, tick: 1.8 };
const TICKS: Record<FarId, { step: number; text: (i: number) => string }> = {
  star: { step: LIGHT_YEAR_KM, text: (i) => `${i} light-year${i > 1 ? 's' : ''}` },
  galaxy: { step: 1e4 * LIGHT_YEAR_KM, text: (i) => `${i}0,000 light-years` },
  all: { step: 1e10 * LIGHT_YEAR_KM, text: (i) => `${i}0 billion light-years` },
};
const ENDS: Record<FarId, string> = {
  // The map of the stars has its name.
  star: `${(FAR_KM.star / LIGHT_YEAR_KM).toFixed(2)} light-years`,
  galaxy: 'Middle of the Milky Way',
  all: 'The oldest light',
};
/** How far each of the others got, and what the picture shows of it. */
const REACHED: Partial<Record<MachineId, [text: string, shows: string]>> = {
  apollo: ['To the Moon and back in 8 days', 'Apollo 10, with the Moon where it was on that day'],
  x43: ['1,574 km over the Pacific', 'X-43A, drawn as the shortest way'],
  x15: ['From Nevada to California in 8 minutes', 'X-15, drawn as the shortest way'],
  blackbird: ['New York to London in 1 h 55 min', 'SR-71 Blackbird, drawn as the shortest way'],
  concorde: ['New York to London in 2 h 53 min', 'Concorde, drawn as the shortest way'],
  thrust: ['A course of 21 km', 'ThrustSSC. From here it is too short to be seen'],
  maglev: ['A test line of 42.8 km', 'L0 maglev train. From here it is too short to be seen'],
  car: ['10 km of closed motorway', 'Yangwang U9 Xtreme. From here it is too short to be seen'],
};

const HERE_LIGHT = 2;
/** The name of the machine and a ring around it, where it is too small to be seen for what it is. */
function nameMachine(
  { trip, markAngle, rig }: Simulation,
  sights: readonly MachineSight[],
  { lines, marks }: Drawing,
): void {
  const own = sights.find(({ chosen }) => chosen);
  if (!own) return;
  const { machine, local } = own;
  const radius = (machine.size / 2) * METRE;
  if (radius / (length(local) * markAngle) > 30) return;
  // Among the planets in line it still has to get to the start.
  if (trip.seconds > BEATS.line.leave && trip.seconds < BEATS.start.leave + 2) return;
  const round = 0.009 * rig.distance;
  const right = cross([0, 0, 0], rig.up, rig.backward);
  const ring = upTo(25).map((i) => {
    const out = addScaled([0, 0, 0], local, right, round * Math.cos((i / 24) * TAU));
    return addScaled(out, out, rig.up, round * Math.sin((i / 24) * TAU));
  });
  lines.push({ points: ring, color: MACHINE_COLORS[machine.id], light: [HERE_LIGHT, HERE_LIGHT] });
  marks.push({ id: MACHINE, text: machine.short, at: local, by: [12, -14], needed: true });
}

type Whole = Drawing & { sights: MachineSight[] };
let last: { key: readonly unknown[]; drawing: Whole } | null = null;

/** Everything that the trip draws in this frame. Worked out once for the machines, the lines and the names. */
export function drawTrip(simulation: Simulation): Whole {
  const { trip, rig } = simulation;
  const key = [trip.picture, trip.active, ...rig.position];
  if (!last || last.key.some((value, i) => value !== key[i])) {
    last = { key, drawing: draw(simulation) };
  }
  return last.drawing;
}

function draw(simulation: Simulation): Whole {
  const drawing: Drawing = { lines: [], marks: [] };
  const eyes = tripEyes(simulation);
  if (!eyes || simulation.rig.focusId !== TRIP_PLACE) return { ...drawing, sights: [] };
  const sights = machinesInView(simulation, eyes);
  const { trip } = simulation;
  // On the way to another part of the film, its names and lines would only be in a heap.
  const settled = !trip.move || trip.move.share > 0.93;
  drawRoad(simulation, eyes, drawing);
  drawFloor(simulation, sights, drawing);
  if (settled) {
    drawWay(simulation, eyes, drawing);
    drawPlumb(simulation, eyes, drawing);
    drawPair(simulation, eyes, drawing);
    drawFar(simulation, eyes, drawing);
    nameMachine(simulation, sights, drawing);
    const words = headline(simulation);
    if (words) {
      drawing.marks.push(
        { id: COUNTER, text: words[0], at: null, needed: true },
        { id: CAPTION, text: words[1], at: null, needed: true },
      );
    }
    const remark = remarkAt(trip.machine, trip.seconds);
    if (remark) drawing.marks.push({ id: REMARK, text: remark, at: null, needed: true });
  }
  return { ...drawing, sights };
}

/** From a machine that is lifted up to the place on the ground below it. */
function drawPlumb({ trip, system }: Simulation, eyes: TripEyes, { lines, marks }: Drawing): void {
  const { machine, seconds } = trip;
  const { leave } = BEATS.reach;
  if (!machine.site || seconds > leave + 3) return;
  const craft = craftAt(system, machine, dateAt(machine, seconds, trip.today));
  if (!craft?.ground) return;
  const light = 0.7 * (1 - ramp(seconds, leave + 1, leave + 3));
  const down = sub([0, 0, 0], craft.ground, craft.place);
  // It starts below the machine, so that it does not run through it.
  const from = addScaled([0, 0, 0], craft.place, craft.up, -1.5 * machine.size * METRE);
  lines.push({
    points: upTo(13).map((i) =>
      eyes.fromEarth(addScaled([0, 0, 0], from, down, (i / 12) ** 4 * 0.9999)),
    ),
    ...{ color: GUIDE, light: [light * 0.3, light] },
  });
  const at = inView(eyes, above(craft.ground));
  if (at) marks.push({ id: spot(SPOTS - 1), text: machine.site.name, at, by: [10, 0] });
}
