import type { Simulation } from '@/app/Simulation.ts';
import { bodyById, type BodyDefinition } from '@/core/bodies/index.ts';
import { dailyDrift, geocentric } from '@/core/birthday/journeys.ts';
import { BEATS, type BirthdayStory } from '@/core/birthday/story.ts';
import { AU_KM } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import {
  add,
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
import { bodyAxes, groundPoint } from '@/core/orientation/index.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { ramp, smootherstep } from '@/core/stories/stages.ts';

/** The point between the planets that the camera circles while the journeys are told. */
export const BIRTHDAY_PATH = 'birthday-path';
export type BirthdayFocus = 'earth' | 'moon' | typeof BIRTHDAY_PATH;

/** How the camera looks at a part of the story, before the user moves it. */
export interface BirthdayShot {
  focus: BirthdayFocus;
  /** From the Sun, for the point between the planets, km on ecliptic axes. */
  center: Vec3;
  /** From the focus towards the camera. */
  backward: Vec3;
  up: Vec3;
  distance: number;
}

const NORTH: Readonly<Vec3> = [0, 0, 1];
const earth = bodyById('earth')!;
const EARTH_KM = earth.radius.mean;
const MOON_KM = bodyById('moon')!.radius.mean;
/** The axis of the Earth. */
const AXIS: Readonly<Vec3> = apply([0, 0, 0], ICRF_TO_ECLIPTIC, [0, 0, 1]);

/** How the ways are drawn at a place in the story. */
export interface WayLook {
  /** 0 to 1, for the way of the Earth and for those of the other planets. */
  strength: number;
  companions: number;
  /** How far the past is moved for every day it is ago, km on ecliptic axes. */
  way: Vec3;
  /** How long the way of the whole life is drawn, compared with the truth. Null for the stack of laps. */
  shortening: number | null;
  /** Days since birth on the clock, which is where the lines end. */
  now: number;
  /** Days since birth of the marker that runs along the way, or null. */
  runner: number | null;
  /** 0 to 1: how much of each straight line there is, from the farthest journey to the shortest. */
  bars: readonly number[];
  /** Marks for distances next to the straight lines, 0 to 1. */
  ruler: number;
}

/** All laps around the Sun together are stacked this high, and at most so far apart, km. */
const STACK = { all: 1.15 * AU_KM, lap: 0.05 * AU_KM };
/** Forward from one birthday to the next as drawn, km: enough to tell the loops apart. */
const FORWARD = { all: 60 * AU_KM, lap: 1.6 * AU_KM };

const YEAR = 365.25;
const GALAXY = dailyDrift('galaxy');
const BACKGROUND = dailyDrift('background');

/** How much shorter than in reality the way forward of a whole life is drawn. */
export function shorteningOf({ years }: BirthdayStory): number {
  const lap = Math.min(FORWARD.lap, FORWARD.all / years);
  return lap / (length(GALAXY) * YEAR);
}

const between = (from: number, to: number, share: number): number => from * (to / from) ** share;

/** Turns one way into another, and stretches it evenly. */
function turned(from: Readonly<Vec3>, to: Readonly<Vec3>, share: number): Vec3 {
  if (share <= 0) return [...from];
  if (share >= 1) return [...to];
  const [a, b] = [length(from), length(to)];
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(from, to) / a / b)));
  const size = between(a, b, share) / Math.sin(angle);
  const out = scale([0, 0, 0], from, (Math.sin((1 - share) * angle) / a) * size);
  return addScaled(out, out, to, (Math.sin(share * angle) / b) * size);
}

export function wayAt(story: BirthdayStory, seconds: number): WayLook {
  const { stage, since } = story.at(seconds);
  const now = story.dateAt(seconds) - story.born;
  const { galaxy, background, straight } = BEATS;
  const stack: Vec3 = [0, 0, Math.min(STACK.lap, STACK.all / story.years) / YEAR];
  const factor = shorteningOf(story);
  const drift = scale([0, 0, 0], GALAXY, factor);
  const light = scale([0, 0, 0], BACKGROUND, factor);
  const look: WayLook = {
    ...{ strength: 0, companions: 0, way: stack, shortening: null, now, runner: null },
    ...{ bars: [0, 0, 0, 0], ruler: 0 },
  };
  switch (stage.id) {
    case 'orbit':
      return { ...look, strength: ramp(since, 0, 0.6) };
    case 'galaxy': {
      const share = smootherstep(ramp(since, 0, galaxy.stretch));
      return {
        ...look,
        strength: 1,
        companions: ramp(since, galaxy.stretch - 0.8, galaxy.stretch + 1),
        way: turned(stack, drift, share),
        shortening: factor,
      };
    }
    case 'background': {
      const share = smootherstep(ramp(since, 0, background.swing));
      const run = runOf(since);
      return {
        ...look,
        strength: 1,
        companions: 1,
        way: turned(drift, light, share),
        shortening: factor,
        runner: run > 0 && run < 1 ? now * run : null,
      };
    }
    case 'straight': {
      const share = smootherstep(ramp(since, 0, straight.stretch));
      const from = (i: number) => straight.stretch + (i - 1) * straight.bar;
      return {
        ...look,
        strength: 1,
        companions: 1 - ramp(share, 0.15, 0.6),
        way: scale([0, 0, 0], light, between(1, 1 / factor, share)),
        shortening: between(factor, 1, share),
        bars: [
          ramp(share, 0.75, 1),
          ...[1, 2, 3].map((i) => smootherstep(ramp(since, from(i), from(i) + straight.bar - 0.6))),
        ],
        ruler: ramp(share, 0.8, 1),
      };
    }
    default:
      return look;
  }
}

/** How far the marker has run along the way against the oldest light, from birth to today. */
function runOf(since: number): number {
  const from = BEATS.background.swing + BEATS.background.dive;
  return smootherstep(ramp(since, from, from + BEATS.background.run));
}

interface Angles {
  yaw: (seconds: number) => number;
  pitch: (seconds: number) => number;
  roll: (seconds: number) => number;
  /** Between the planets, before any journey starts. */
  distance: (seconds: number) => number;
}

const towards = (yaw: number, pitch: number): Vec3 => [
  Math.cos(pitch) * Math.cos(yaw),
  Math.cos(pitch) * Math.sin(yaw),
  Math.sin(pitch),
];

/** How the picture has to be rolled for a direction to point `angle` radians up from the right. */
function rollFor(direction: Readonly<Vec3>, yaw: number, pitch: number, angle: number): number {
  const backward = towards(yaw, pitch);
  const right = normalize([0, 0, 0], cross([0, 0, 0], NORTH, backward));
  const up = cross([0, 0, 0], backward, right);
  return Math.atan2(dot(direction, up), dot(direction, right)) - angle;
}

const VIEW = {
  planets: { yaw: -2.25, pitch: 0.62 },
  orbit: { yaw: -1.95, pitch: 0.5 },
  galaxy: { yaw: -2.05, pitch: 0.42 },
  // Right from the side of the way against the oldest light, so that straight lines keep their length.
  late: { yaw: -1.81, pitch: 0.42 },
} as const;
/** How steeply the way through the Milky Way rises on the screen, radians. */
const SLOPE = 0.5;

/** @param points seconds into the story, and a value there */
const course = (points: readonly (readonly [seconds: number, value: number])[]) =>
  smoothWay(
    points.map(([seconds]) => seconds),
    points.map(([, value]) => value),
  );

const known = new WeakMap<BirthdayStory, Angles>();
/** The course of the camera from the planets on, through all journeys. */
function anglesOf(story: BirthdayStory): Angles {
  let angles = known.get(story);
  if (angles) return angles;
  const [planets, orbit, galaxy, background, straight] = (
    ['planets', 'orbit', 'galaxy', 'background', 'straight'] as const
  ).map(story.startOf);
  const steep = rollFor(GALAXY, VIEW.galaxy.yaw, VIEW.galaxy.pitch, SLOPE);
  const back = scale([0, 0, 0], BACKGROUND, -1);
  const level = rollFor(back, VIEW.late.yaw, VIEW.late.pitch, 0);
  angles = {
    yaw: course([
      [planets, VIEW.planets.yaw],
      [orbit, VIEW.orbit.yaw - 0.25],
      [galaxy, VIEW.orbit.yaw],
      [galaxy + BEATS.galaxy.stretch, VIEW.galaxy.yaw],
      [background, VIEW.late.yaw - 0.05],
      [background + BEATS.background.swing, VIEW.late.yaw],
      [story.seconds, VIEW.late.yaw],
    ]),
    pitch: course([
      [planets, VIEW.planets.pitch],
      [planets + 12, 0.8],
      [orbit, 0.62],
      [galaxy, VIEW.orbit.pitch],
      [galaxy + BEATS.galaxy.stretch, VIEW.galaxy.pitch],
      [story.seconds, VIEW.late.pitch],
    ]),
    roll: course([
      [planets, 0],
      [galaxy, 0],
      [galaxy + BEATS.galaxy.stretch, steep],
      [background, steep],
      [background + BEATS.background.swing, level],
      [straight, level],
    ]),
    distance: course([
      [planets, Math.log(4.4 * AU_KM)],
      [planets + 4, Math.log(4.7 * AU_KM)],
      [planets + 12, Math.log(76 * AU_KM)],
      [planets + 17, Math.log(80 * AU_KM)],
    ]),
  };
  known.set(story, angles);
  return angles;
}

/** The part of `up` that is across the line of sight. */
function across(up: Readonly<Vec3>, backward: Readonly<Vec3>): Vec3 {
  const out = addScaled([0, 0, 0], up, backward, -dot(up, backward));
  return normalize(out, out);
}

const state = createState();
function eclipticPlace({ system }: Simulation, id: string, tdb: number): Vec3 | null {
  if (!system.stateAt(id, tdb, state)) return null;
  return apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position);
}
function direction(simulation: Simulation, from: string, to: string, tdb: number): Vec3 | null {
  const [start, end] = [from, to].map((id) => eclipticPlace(simulation, id, tdb));
  if (!start || !end) return null;
  return normalize([0, 0, 0], sub([0, 0, 0], end, start));
}

/** Highest latitude from which the camera looks at the Earth, sine. */
const STEEPEST = 0.75;

/** Above the city, but so far to the side of the Sun that day and night both show. */
function aboveCity(simulation: Simulation, tdb: number, toSun: Readonly<Vec3>): Vec3 {
  const { city } = simulation.birthday.birth;
  if (!city) return addScaled([0, 0, 0], toSun, AXIS, 0.3);
  const ground = groundPoint(earth.radius, geocentric(city));
  const above = apply([0, 0, 0], bodyAxes(earth, tdb), ground);
  normalize(above, above);
  addScaled(above, above, toSun, 0.6);
  // Never from right above a pole.
  const high = dot(normalize(above, above), AXIS);
  return Math.abs(high) > STEEPEST
    ? addScaled(above, above, AXIS, STEEPEST * Math.sign(high) - high)
    : above;
}

/** Null without positions for the date. */
export function birthdayShot(simulation: Simulation, seconds: number): BirthdayShot | null {
  const { story, birth } = simulation.birthday;
  const { stage, since } = story.at(seconds);
  const { id } = stage;
  const tdb = story.dateAt(seconds);
  const center: Vec3 = [0, 0, 0];
  if (id === 'earth' || id === 'turning') {
    const start = story.dateAt(story.startOf(id));
    const toSun = direction(simulation, 'earth', 'sun', start);
    if (!toSun) return null;
    let backward: Vec3;
    if (id === 'earth') backward = aboveCity(simulation, start + 0.05, toSun);
    else {
      // From the side of the Sun, and from the half of the Earth where the city is.
      const side = cross([0, 0, 0], AXIS, toSun);
      backward = addScaled([0, 0, 0], across(toSun, AXIS), side, -0.75);
      normalize(backward, backward);
      const height = Math.min(0.55, 0.3 + Math.abs(birth.city?.lat ?? 0) / 150);
      addScaled(backward, backward, AXIS, (birth.city?.lat ?? 0) < 0 ? -height : height);
    }
    normalize(backward, backward);
    const near =
      id === 'earth'
        ? between(4.6, 3.3, smootherstep(ramp(since, 0, stage.seconds)))
        : between(4, 4.5, smootherstep(ramp(since, 0, stage.seconds)));
    return {
      ...{ focus: 'earth', center, backward, up: across(AXIS, backward) },
      distance: near * EARTH_KM,
    };
  }
  if (id === 'moon') {
    const backward = direction(simulation, 'moon', 'earth', tdb);
    if (!backward) return null;
    const distance = between(5.8, 5, smootherstep(ramp(since, 0, stage.seconds))) * MOON_KM;
    return { focus: 'moon', center, backward, up: across(NORTH, backward), distance };
  }
  const { yaw, pitch, roll, distance } = anglesOf(story);
  const backward = towards(yaw(seconds), pitch(seconds));
  const upright = across(NORTH, backward);
  const right = cross([0, 0, 0], upright, backward);
  const tilt = roll(seconds);
  const up = scale([0, 0, 0], upright, Math.cos(tilt));
  addScaled(up, up, right, -Math.sin(tilt));
  const shot = { focus: BIRTHDAY_PATH, backward, up } as const;
  if (id === 'planets') return { ...shot, center, distance: Math.exp(distance(seconds)) };
  const { way, now } = wayAt(story, seconds);
  if (id === 'background') return { ...shot, ...besideWay(way, now, since) };
  // The laps are half as wide as the view, whatever the length of the stack below them.
  const reach = length(way) * now;
  const share = id === 'orbit' ? 0 : id === 'galaxy' ? smootherstep(ramp(since, 0, 4)) : 1;
  // The marks of the ruler and the names below the lines need some room of their own.
  const room = id === 'straight' ? between(1, 1.12, smootherstep(ramp(since, 0, 3))) : 1;
  return {
    ...shot,
    center: scale(center, way, -now * (0.4 + 0.1 * share)),
    distance: between(3.6 * AU_KM + 0.45 * reach, whole(reach), share) * room,
  };
}

/** Shows all of a way that long from the side, between the panels. */
const whole = (reach: number): number => 5.5 * AU_KM + 1.42 * reach;
/** Close enough to see the loops of each year go by, km. */
const BESIDE = 17 * AU_KM;

/** All of the way first, then along it from birth to today, and all of it again. */
function besideWay(way: Readonly<Vec3>, now: number, since: number) {
  const { swing, dive, run, out } = BEATS.background;
  const full = whole(length(way) * now);
  const near =
    smootherstep(ramp(since, swing - 0.8, swing + dive)) -
    smootherstep(ramp(since, swing + dive + run, swing + dive + run + out));
  const place = runOf(since) * near + 0.5 * (1 - near);
  return {
    center: scale([0, 0, 0], way, -now * (1 - place)),
    distance: between(full, Math.min(BESIDE, full), near),
  };
}

/** How bright the orbits are drawn: on the way through space they mean less, and only those of planets do. */
export function orbitStrength(
  { birthday, visitors }: Simulation,
  kind: BodyDefinition['kind'],
): number {
  if (visitors.active) return kind === 'planet' ? 1 : 0;
  if (!birthday.active) return 1;
  const { stage, since } = birthday.story.at(birthday.seconds);
  if (['earth', 'moon', 'planets', 'turning'].includes(stage.id)) return 1;
  if (kind !== 'planet') return 0;
  if (stage.id === 'orbit') return 1;
  return stage.id === 'galaxy' ? 1 - 0.7 * ramp(since, 0, BEATS.galaxy.stretch) : 0.3;
}

const matrixOf = ({ backward: b, up: u }: { backward: Vec3; up: Vec3 }): Mat3 => {
  const r = cross([0, 0, 0], u, b);
  return [b[0], r[0], u[0], b[1], r[1], u[1], b[2], r[2], u[2]];
};

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.4;
/** Closest view, km. */
const CLOSEST: Readonly<Record<BirthdayFocus, number>> = {
  earth: 1.15 * EARTH_KM,
  moon: 1.15 * MOON_KM,
  [BIRTHDAY_PATH]: 0.05 * AU_KM,
};
/** The longest way of any life here has to fit, km. */
const FARTHEST = 5e12;

/** Moves the story, the clock and the camera on by one frame. */
export function advanceBirthday(simulation: Simulation, seconds: number): void {
  const { birthday, rig, clock, store, navigator } = simulation;
  if (!birthday.active) return;
  birthday.prepare();
  const before = birthday.story.at(birthday.seconds).stage.id;
  const journeys = !['earth', 'moon', 'planets'].includes(before);
  const waits = rig.flying || !birthday.birth.city || (journeys && !birthday.ready);
  if (!waits && store.hasPlanets(birthday.tdb)) birthday.advance(seconds);
  clock.set(birthday.tdb);
  const shot = birthdayShot(simulation, birthday.seconds);
  if (!shot) return;
  const wanted = simulation.fitDistance(shot.distance);
  if (rig.focusId !== shot.focus) {
    birthday.view = { backward: shot.backward, up: shot.up };
    add(birthday.center, shot.center, [0, 0, 0]);
    birthday.shot = wanted;
    navigator.flyToBirthday(shot.focus, matrixOf(shot), wanted, {
      min: CLOSEST[shot.focus],
      max: FARTHEST,
    });
    return;
  }
  const share = 1 - Math.exp(-seconds / CATCH_UP);
  const { view, center } = birthday;
  const backward = lerp([0, 0, 0], view.backward, shot.backward, share);
  normalize(backward, backward);
  birthday.view = { backward, up: across(lerp([0, 0, 0], view.up, shot.up, share), backward) };
  rig.followAxes(matrixOf(birthday.view));
  lerp(center, center, shot.center, share);
  const next = between(birthday.shot, wanted, share);
  rig.carry(next / birthday.shot, CLOSEST[shot.focus]);
  birthday.shot = next;
}

/** Where the point between the planets is. */
export function locateBirthdayPath({ views, birthday }: Simulation, out: Vec3): boolean {
  const sun = views.get('sun');
  if (!sun?.available) return false;
  add(out, sun.position, birthday.center);
  return true;
}

/** Whether craft are shown. Around a globe that turns once in a few seconds, they would only flicker. */
export function showsCraft({ birthday }: Simulation): boolean {
  const { id } = birthday.story.at(birthday.seconds).stage;
  return !birthday.active || id === 'earth' || id === 'moon' || id === 'planets';
}

/** Which bodies have a name. Along the journeys of a life, most would come and go too fast to read. */
export function namedBodies({ birthday, visitors }: Simulation): (body: BodyDefinition) => boolean {
  // The visitors have names of their own.
  if (visitors.active) return ({ kind }) => kind === 'planet' || kind === 'star';
  if (!birthday.active) return () => true;
  switch (birthday.story.at(birthday.seconds).stage.id) {
    case 'orbit':
    case 'galaxy':
    case 'background':
      return ({ kind }) => kind === 'planet' || kind === 'star';
    case 'straight':
      return ({ kind }) => kind === 'star';
    default:
      return () => true;
  }
}
