import { TRIP_PLACE } from '@/app/trip.ts';
import { EXTENT, type MachineSight, machinesInView, mapShare, tripEyes } from '@/app/tripView.ts';
import type { TripEyes } from '@/app/tripView.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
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
import { capitalised, figures } from '@/core/reach/words.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { ramp } from '@/core/stories/stages.ts';
import { type FarId, isFar } from '@/core/trip/goals.ts';
import type { Machine } from '@/core/trip/machines.ts';
import { type Film, GO, secondsFor, secondsTo } from '@/core/trip/story.ts';
import {
  EARTH_WIDE,
  earthsBetween,
  kmOf,
  remarkAt,
  speedOf,
  tripText,
  toMoon,
} from '@/core/trip/telling.ts';
import { dayText, farText, timeText } from '@/core/trip/units.ts';
import { farPlace, type Way } from '@/core/trip/way.ts';
import { MACHINE_COLORS } from '@/scene/machines/colors.ts';

/** What a trip draws and writes next to the machines: the way there, times along it and names. */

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
const MACHINE = 'trip-machine';
const [START, END] = ['trip-start', 'trip-end'];
const tick = (i: number): string => `trip-tick-${i}`;
const earth = (i: number): string => `trip-earths-${i}`;
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
const MOST_TICKS = 9;

/** Names in the trip. What they say changes all the time. */
export const tripMarks: readonly { id: string; label: string }[] = [
  ...[COUNTER, CAPTION, REMARK, MACHINE, START, END],
  ...upTo(MOST_TICKS).map(tick),
  ...upTo(3).map(earth),
].map((id) => ({ id, label: '' }));

const METRE = 1e-3;
const ROAD: Readonly<Vec3> = [1, 0.72, 0.3];
const GUIDE: Readonly<Vec3> = [0.45, 0.62, 0.85];

interface Drawing {
  lines: TripLine[];
  marks: TripMark[];
}
/** What each part of the drawing is made from. */
interface Scene {
  simulation: Simulation;
  eyes: TripEyes;
  machine: Machine;
  film: Film;
  at: number;
  /** How much of the picture is the map of all of the way, 0 to 1. */
  map: number;
}

const HOUR = 3600;
const YEAR = 365.25 * SECONDS_PER_DAY;
const UNITS = [
  [1e-3, 'ms'],
  [1, 's'],
  [60, 'min'],
  [HOUR, 'h'],
  [SECONDS_PER_DAY, 'day'],
  [YEAR, 'year'],
] as const;
/** Round steps for each unit. After the last one it goes on with powers of ten. */
const ROUND = [1, 2, 5, 10, 20, 50, 100, 200, 500];

/** Round times along a trip, at most nine of them: "50 days", "100 days". */
export function roundTimes(total: number): { seconds: number; text: string }[] {
  const [unit, name] = UNITS.findLast(([size]) => total >= 2.5 * size) ?? UNITS[0];
  const most = total / unit;
  let size = 1;
  // The longest trips take trillions of years.
  while (most / size > 1000) size *= 1000;
  const step = size * (ROUND.find((round) => most / (round * size) <= 6.5) ?? 500);
  const plural = name === 'day' || name === 'year';
  return upTo(Math.min(MOST_TICKS, Math.ceil(most / step - 0.25) - 1)).map((i) => {
    const count = (i + 1) * step;
    const seconds = count * unit;
    const text =
      count >= 1e6
        ? timeText(seconds)
        : `${count.toLocaleString('en-US')} ${name}${plural && count > 1 ? 's' : ''}`;
    return { seconds, text };
  });
}

interface Tick {
  km: number;
  text: string;
}
const ticks = new WeakMap<Way, Map<Machine, readonly Tick[]>>();
/** Places along the way with the time that it takes to get there. */
function ticksAlong(machine: Machine, way: Way): readonly Tick[] {
  let ofWay = ticks.get(way);
  if (!ofWay) ticks.set(way, (ofWay = new Map()));
  let list = ofWay.get(machine);
  if (!list) ofWay.set(machine, (list = makeTicks(machine, way)));
  return list;
}
function makeTicks(machine: Machine, way: Way): Tick[] {
  return roundTimes(secondsTo(machine, way)).map(({ seconds, text }) => {
    let [low, high] = [0, way.km];
    for (let i = 0; i < 60; i++) {
      const middle = (low + high) / 2;
      if (secondsFor(machine, way, middle) < seconds) low = middle;
      else high = middle;
    }
    return { km: low, text };
  });
}

const curves = new WeakMap<Way, readonly Vec3[]>();
const PARTS = 160;
/** Places along the way, evenly spaced on the clock of a coasting flight. */
function curveOf(way: Way): readonly Vec3[] {
  let points = curves.get(way);
  if (!points) {
    const count = way.coast ? PARTS : 1;
    points = upTo(count + 1).map((i) => placeOn(way, (i / count) * way.km));
    curves.set(way, points);
  }
  return points;
}
/** From the Earth on the way to the Moon, and otherwise from the Sun. */
const placeOn = (way: Way, km: number): Vec3 =>
  way.goal.id === 'moon' ? way.fromEarth(km) : way.fromSun(km);

/** All of the way: bright as far as the machine has got, with times along it. */
function drawWay({ simulation, eyes, machine, film, at, map }: Scene, drawing: Drawing): void {
  if (map <= 0) return;
  const { lines, marks } = drawing;
  const { way } = film;
  const { goal, coast } = way;
  const { rig } = simulation;
  const see = goal.id === 'moon' ? eyes.fromEarth : eyes.fromSun;
  const curve = curveOf(way);
  const km = film.kmAt(at);
  const here = placeOn(way, km);
  const done = Math.min(curve.length - 1, Math.floor((km / way.km) * (curve.length - 1)) + 1);
  const size = 0.011 * rig.distance;
  // In front of the Milky Way it has to be wider.
  const wide = goal.id === 'galaxy' || goal.id === 'all' ? [-0.14, 0, 0.14] : [0];
  const line = (points: readonly Vec3[], color: Readonly<Vec3>, light: number): void => {
    const [first, last] = [points[0], points[points.length - 1]];
    const side = acrossTo(sub([0, 0, 0], last, first), rig.backward);
    for (const aside of wide) {
      const shifted = points.map((point) => see(addScaled([0, 0, 0], point, side, aside * size)));
      lines.push({ points: shifted, color, light: [light * map, light * map] });
    }
  };
  if (km < way.km) line([here, ...curve.slice(done)], GUIDE, LIGHT.ahead);
  if (km > 0) line([...curve.slice(0, done), here], ROAD, LIGHT.done);

  const settled = map > 0.6;
  for (const [i, { km: place, text }] of ticksAlong(machine, way).entries()) {
    const middle = placeOn(way, place);
    const ahead = sub([0, 0, 0], placeOn(way, Math.min(way.km, place * 1.001 + 1)), middle);
    const side = acrossTo(ahead, rig.backward);
    // The names stand below the line, or to its right where it runs up or down.
    const right = cross([0, 0, 0], rig.up, rig.backward);
    const [aside, down] = [dot(side, right), -dot(side, rig.up)];
    const turn = down + 0.35 * aside < 0 ? -1 : 1;
    const ends = [-size, size].map((by) => see(addScaled([0, 0, 0], middle, side, by * turn)));
    const passed = place <= km;
    const light = (passed ? LIGHT.done : LIGHT.tick) * map;
    lines.push({ points: ends, color: passed ? ROAD : GUIDE, light: [light, light] });
    const steep = Math.abs(aside) > 0.75;
    // Towards the middle of the picture, where no card is in front of it.
    const inside = dot(ends[1], right) < 0;
    const by = steep
      ? ([inside ? 8 : -16 - 7.3 * text.length, 0] as const)
      : ([-3.7 * text.length, 14] as const);
    if (settled) marks.push({ id: tick(i), text, at: ends[1], by });
  }
  if (!settled) return;
  const [start, end] = [see(curve[0]), see(curve[curve.length - 1])];
  if (coast) {
    const [first, last] = [
      `Start, ${dayText(coast.leaves)}`,
      `${goal.name}, ${dayText(coast.arrives)}`,
    ];
    // Not on the Sun, and not behind the cards at the sides.
    const [near, far] = [length(curve[0]), length(curve[curve.length - 1])];
    const inner = goal.id === 'moon' || far < near;
    const leftOf = (text: string): number => -14 - 7.3 * text.length;
    // The number of Earths stands right above the line.
    const above = [-3.7 * last.length, goal.id === 'moon' ? -42 : -24] as const;
    const below = far > 3 * near ? ([leftOf(first), 6] as const) : ([12, 18] as const);
    marks.push(
      { id: START, text: first, at: start, by: goal.id === 'moon' ? [-30, 28] : below },
      { id: END, text: last, at: end, by: inner ? above : [leftOf(last), -8], needed: true },
    );
  } else if (!isFar(goal.id)) {
    // Out to the large planets, the name of the Earth has no room next to that of the Sun.
    const wide = length(curve[curve.length - 1]) > 3 * length(curve[0]);
    if (wide && goal.id !== 'moon') {
      marks.push({ id: START, text: 'Start at the Earth', at: start, by: [-66, -30] });
    }
  } else {
    const [first, last] = FAR_ENDS[goal.id];
    if (first) {
      marks.push({ id: START, text: first, at: start, by: [-98, -44], needed: true });
    }
    // The edge and the oldest light: not behind the card, and above the name of the vehicle.
    const over = [-7.3 * last.length, -46] as const;
    // The star has its own name there.
    const by = { edge: over, all: over, star: [14, 28], galaxy: [14, 12] } as const;
    marks.push({ id: END, text: last, at: end, by: by[goal.id], needed: true });
  }
}
/** Against the glow of the Milky Way. */
const LIGHT = { ahead: 1, done: 2.2, tick: 1.6 };
const FAR_ENDS: Record<FarId, [start: string | null, end: string]> = {
  edge: [null, 'Edge of the solar wind'],
  // The map of the stars has its name.
  star: [
    'The Sun and all planets are in this dot',
    `${figures(length(farPlace('star')) / LIGHT_YEAR_KM, 3)} light-years`,
  ],
  galaxy: ['The Sun and all planets are in this dot', 'Middle of the Milky Way'],
  all: ['The Milky Way is in this dot', 'The oldest light'],
};

/** A unit vector on the screen, across something that runs along `ahead`. */
function acrossTo(ahead: Vec3, backward: Vec3): Vec3 {
  const out = cross([0, 0, 0], ahead, backward);
  return length(out) > 0 ? normalize(out, out) : out;
}

/** As many Earths in a row as fit between the Earth and the Moon, as circles. */
function drawEarths({ simulation, eyes, film, at, map }: Scene, { lines, marks }: Drawing): void {
  if (film.way.goal.id !== 'moon' || map <= 0) return;
  const { rig } = simulation;
  const way = toMoon(film.way);
  const far = length(way);
  const along = scale([0, 0, 0], way, 1 / far);
  const up = acrossTo(along, scale([0, 0, 0], rig.backward, -1));
  const radius = EARTH_WIDE / 2;
  const count = earthsBetween(far);
  const room = (far - radius - bodyById('moon')!.radius.mean) / count;
  for (let i = 0; i < count; i++) {
    const middle = scale([0, 0, 0], along, radius + room * (i + 0.5));
    // One after the other.
    const light =
      0.42 * map * ramp(at, film.out.arrive - 2 + i * 0.05, film.out.arrive - 1.5 + i * 0.05);
    const ring = upTo(21).map((k) => {
      const turn = (k / 20) * TAU;
      const out = addScaled([0, 0, 0], middle, along, radius * Math.cos(turn));
      return eyes.fromEarth(addScaled(out, out, up, radius * Math.sin(turn)));
    });
    lines.push({ points: ring, color: GUIDE, light: [light, light] });
    if ((i + 1) % 10 === 0 && map > 0.6) {
      const at = eyes.fromEarth(addScaled([0, 0, 0], middle, up, 1.7 * radius));
      marks.push({ id: earth((i + 1) / 10 - 1), text: `${i + 1} Earths`, at, by: [-28, -14] });
    }
  }
}

/** Always the same number from 0 to 1 for a whole number. */
const chance = (k: number): number => {
  const value = Math.sin(k * 12.9898 + 4.137) * 43758.5453;
  return value - Math.floor(value);
};
const STREAKS = 44;
/** Streaks of light around the machine that run by, or nobody would see that it moves. */
function drawStreaks(sights: readonly MachineSight[], { lines }: Drawing): void {
  // The last one, for the camera may just leave the same machine at another place.
  const own = sights[sights.length - 1];
  if (!own) return;
  const { machine, film, at, ahead, up, local } = own;
  const size = machine.size * METRE;
  // Until the camera is close, all of them would be a single spot.
  const shown = 1 - ramp(Math.log10(length(local) / size), 1.4, 2);
  const { speed, run } = lightsAt(film, at);
  const moving = shown * ramp(speed, 0, 3);
  if (moving <= 0.02) return;
  const right = cross([0, 0, 0], ahead, up);
  const { side, down } = EXTENT[machine.id];
  const free = 1.5 * Math.max(side, down) * METRE + 0.12 * size;
  const room = 9 * size;
  for (let i = 0; i < STREAKS; i++) {
    const [turn, out, start, long] = [0, 1, 2, 3].map((k) => chance(4 * i + k));
    const far = free + 1.7 * size * out ** 1.4;
    const along = ((((start - (run * size * 1.5) / room) % 1) + 1) % 1) * room - 0.45 * room;
    // Soft at both ends of the room that they run through.
    const light = 0.75 * moving * Math.sin((Math.PI * (along + 0.45 * room)) / room) ** 0.7;
    const from = addScaled([0, 0, 0], local, right, far * Math.cos(turn * TAU));
    addScaled(from, from, up, far * Math.sin(turn * TAU));
    addScaled(from, from, ahead, along);
    const to = addScaled([0, 0, 0], from, ahead, size * (0.12 + 0.3 * long) * ramp(speed, 0, 5));
    lines.push({ points: [from, to], color: STREAK, light: [light, light * 0.3] });
  }
}
const STREAK: Readonly<Vec3> = [0.75, 0.88, 1];

/** Lengths of a machine and a half that it seems to move in a second at most. */
const FASTEST = 6.4;
/** The area below `ramp` up to `value`. */
const rampSum = (value: number, from: number, to: number): number => {
  if (value <= from) return 0;
  return value < to ? (value - from) ** 2 / (2 * (to - from)) : value - (from + to) / 2;
};
/** How fast the streaks run, and how far they have run: they pick up speed, and stop at the goal. */
function lightsAt({ there }: Film, seconds: number): { speed: number; run: number } {
  const [begin, stop] = [[GO, GO + 3] as const, [there - 2, there] as const];
  return {
    speed: FASTEST * (ramp(seconds, ...begin) - ramp(seconds, ...stop)),
    run: FASTEST * (rampSum(seconds, ...begin) - rampSum(seconds, ...stop)),
  };
}

/** "26 min 39 s of 222 days", "Day 142 of 222", "3.21 years of 6.93 years" */
function soFar(now: number, total: number): string {
  const [day, last] = [now / SECONDS_PER_DAY, total / SECONDS_PER_DAY];
  if (day < 2 || last < 20 || last >= 3 * 365.25) return `${timeText(now)} of ${timeText(total)}`;
  return `Day ${Math.round(day)} of ${Math.round(last)}`;
}

/** What the lines at the top of the picture say: first the answer, then how far it is, and the answer again. */
function headline({ machine, film, at }: Scene): [counter: string, caption: string] {
  const { way, there, dateAt } = film;
  const { goal, coast, km: all } = way;
  const { short, official } = machine;
  const total = tripText(machine, way);
  if (at < GO) {
    const caption = coast
      ? `Leaves on ${dayText(coast.leaves)}, arrives on ${dayText(coast.arrives)}`
      : `Straight ahead at ${official}, ${speedOf(machine)}`;
    return [`${short} to ${goal.inText}: ${total}`, caption];
  }
  const km = film.kmAt(at);
  const far = farText(kmOf(way));
  if (at >= there - 0.3) {
    const caption = coast
      ? `${short}, ${dayText(coast.arrives)}, after ${far}`
      : `${short} at ${official}, after ${far}`;
    return [`${capitalised(goal.inText)} after ${total}`, caption];
  }
  const now = secondsFor(machine, way, km);
  const done = `${farText(way.flownAt(km))} of ${far}`;
  const counter = soFar(now, secondsTo(machine, way));
  if (coast) {
    // Around the Sun it has gone along with the Earth before it gets away from that.
    const near = goal.id !== 'moon' && at < film.out.leave + 1;
    const far = near ? `${farText(length(way.fromEarth(km)))} from the middle of the Earth` : done;
    return [counter, `${short}, ${dayText(dateAt(at))}, ${far}`];
  }
  // The first metres of a trip of trillions of km.
  return [counter, `${short} at ${official}, ${km < all * 1e-6 ? farText(km) : done}`];
}

const HERE_LIGHT = 2;
/** The name of the machine and a ring around it, where it is too small to be seen for what it is. */
function nameMachine(
  { markAngle, rig, trip }: Simulation,
  sights: readonly MachineSight[],
  { lines, marks }: Drawing,
): void {
  const own = sights.find(({ chosen }) => chosen);
  if (!own) return;
  const { machine, local } = own;
  const radius = (machine.size / 2) * METRE;
  if (radius / (length(local) * markAngle) > 30) return;
  const round = 0.009 * rig.distance;
  const right = cross([0, 0, 0], rig.up, rig.backward);
  const ring = upTo(25).map((i) => {
    const out = addScaled([0, 0, 0], local, right, round * Math.cos((i / 24) * TAU));
    return addScaled(out, out, rig.up, round * Math.sin((i / 24) * TAU));
  });
  lines.push({ points: ring, color: MACHINE_COLORS[machine.id], light: [HERE_LIGHT, HERE_LIGHT] });
  // To the right of the next star stand its own name and that of its neighbours.
  const { length: letters } = machine.short;
  const by = trip.goal.id === 'star' ? ([-14 - 7.3 * letters, -14] as const) : ([12, -14] as const);
  marks.push({ id: MACHINE, text: machine.short, at: local, by, needed: true });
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
  const { trip, rig } = simulation;
  const { filmed, move } = trip;
  if (!eyes || !filmed || rig.focusId !== TRIP_PLACE) return { ...drawing, sights: [] };
  const sights = machinesInView(simulation, eyes);
  drawStreaks(sights, drawing);
  // On the way to another trip, its names and lines would only be in a heap.
  if (move && move.share <= 0.93) return { ...drawing, sights };
  const { machine, film, at } = filmed;
  const scene: Scene = { simulation, eyes, machine, film, at, map: mapShare(film, at) };
  drawEarths(scene, drawing);
  drawWay(scene, drawing);
  nameMachine(simulation, sights, drawing);
  const [counter, caption] = headline(scene);
  const remark = remarkAt(machine, film, at);
  const top = [
    [COUNTER, counter],
    [CAPTION, caption],
    [REMARK, remark],
  ] as const;
  for (const [id, text] of top) {
    if (text) drawing.marks.push({ id, text, at: null, needed: true });
  }
  return { ...drawing, sights };
}
