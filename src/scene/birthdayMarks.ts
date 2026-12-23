import { type BirthdayShot, wayAt, type WayLook } from '@/app/birthday.ts';
import { ageAt } from '@/app/birthdayAge.ts';
import { birthSky } from '@/app/birthdaySky.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { constellationAt } from '@/core/birthday/constellations.ts';
import {
  circleOf,
  dailyDrift,
  driftSpeed,
  geocentric,
  headingOf,
  type JourneyId,
  turnsIn,
} from '@/core/birthday/journeys.ts';
import { birthdayIn, civilAt, utcOf } from '@/core/birthday/localTime.ts';
import { WANDERERS } from '@/core/birthday/sky.ts';
import type { BirthdayStageId } from '@/core/birthday/story.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import {
  add,
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { apply } from '@/core/math/mat3.ts';
import { bodyAxes, groundPoint } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import { wayOf } from '@/scene/birthdayPlace.ts';

const CITY = 'birthday-city';
const EQUATOR = 'birthday-equator';
const YOU = 'birthday-you';
const START = 'birthday-start';
const MOON = 'birthday-moon';
const APEX = 'birthday-apex';
const CAPTION = 'birthday-caption';
/** How far it is so far, in larger letters. */
export const COUNTER = 'birthday-counter';
const skyMark = (id: string): string => `birthday-sky-${id}`;
const barMark = (i: number): string => `birthday-bar-${i}`;
const tickMark = (i: number): string => `birthday-tick-${i}`;
const ageMark = (i: number): string => `birthday-age-${i}`;
const MOST = { ticks: 7, ages: 14 };
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

/** Names in the story of a birthday. What most of them say changes all the time. */
export const birthdayMarks: readonly { id: string; label: string }[] = [
  ...[CITY, EQUATOR, YOU, START, MOON, APEX, CAPTION, COUNTER],
  ...WANDERERS.map(skyMark),
  ...upTo(4).map(barMark),
  ...upTo(MOST.ticks).map(tickMark),
  ...upTo(MOST.ages).map(ageMark),
].map((id) => ({ id, label: '' }));

export interface BirthdayMark {
  id: string;
  text: string;
  /** Relative to the camera, km, or null for the two lines at the top of the picture. */
  at: Vec3 | null;
  /** CSS pixels to the right and down from there. */
  by?: readonly [x: number, y: number];
  /** Written even where something else is. */
  needed?: boolean;
}

const km = (value: number): string => `${Math.floor(value).toLocaleString('en-US')} km`;
const earth = bodyById('earth')!;

/** Where the city is: from the centre of the Earth on ecliptic axes, km. */
export function cityPlace(simulation: Simulation, tdb = simulation.snapshot.tdb): Vec3 | null {
  const { city } = simulation.birthday.birth;
  if (!city) return null;
  return apply([0, 0, 0], bodyAxes(earth, tdb), groundPoint(earth.radius, geocentric(city)));
}

/** Its place relative to the camera while it is on the near side of the Earth, a little above the ground. */
export function cityInView(simulation: Simulation, lift = 1.005): Vec3 | null {
  const ground = cityPlace(simulation);
  const view = simulation.views.get('earth');
  if (!ground || !view?.available) return null;
  const at = addScaled([0, 0, 0], view.local, ground, view.enlargement * lift);
  return dot(ground, at) < 0 ? at : null;
}

/** Each journey with the colour of its line, the longest first. */
export const BARS: readonly { id: JourneyId; name: string; color: Readonly<Vec3> }[] = [
  { id: 'background', name: 'Against the oldest light', color: [0.95, 0.72, 0.25] },
  { id: 'galaxy', name: 'Around the Milky Way', color: [0.45, 0.62, 1] },
  { id: 'orbit', name: 'Around the Sun', color: [0.25, 0.95, 0.72] },
  { id: 'turning', name: 'Turning with the Earth', color: [1, 0.45, 0.5] },
];

/** Away from where the solar system is heading: from today towards the day of birth. */
const PAST = normalize([0, 0, 0], scale([0, 0, 0], dailyDrift('background'), -1));
/** From one straight line to the next, and half their width, in distances of the camera. */
const ROW = 0.09;
export const HALF_WIDTH = 0.0042;

const HOUR = 3600 * SPEED_OF_LIGHT_KMS;
/** Steps of the ruler, in the time that light needs. */
const STEPS: readonly (readonly [km: number, count: number, unit: string])[] = [
  ...[1, 5, 10, 30].map((n) => [(n / 60) * HOUR, n, 'light-minute'] as const),
  ...[1, 3, 6, 12].map((n) => [n * HOUR, n, 'light-hour'] as const),
  ...[1, 2, 5, 10, 20, 50].map((n) => [24 * n * HOUR, n, 'light-day'] as const),
];

/** The four journeys as straight lines next to each other, all from the Sun of today. */
export function barLayout(simulation: Simulation, look: WayLook) {
  const { birthday, rig, views } = simulation;
  const sun = views.get('sun')?.local ?? [0, 0, 0];
  const covered = birthday.life.coveredBy(birthday.today);
  // Straight down on the screen, and across the lines.
  const down = scale([0, 0, 0], rig.up, -1);
  addScaled(down, down, PAST, -dot(down, PAST));
  normalize(down, down);
  const row = (i: number): Vec3 => addScaled([0, 0, 0], sun, down, i * ROW * rig.distance);
  const bars = BARS.map(({ id, name, color }, i) => {
    const reach = covered[id] * (i === 0 ? 1 : look.bars[i]);
    const from = row(i);
    return {
      ...{ id, name, color, from, covered: covered[id], shown: look.bars[i] },
      to: addScaled([0, 0, 0], from, PAST, reach),
    };
  });
  const longest = covered.background;
  const [step, count, unit] =
    STEPS.find(([size]) => longest / size < MOST.ticks) ?? STEPS[STEPS.length - 1];
  const ticks = upTo(Math.min(MOST.ticks, Math.floor(longest / step))).map((i) => {
    const n = i + 1;
    const top = addScaled([0, 0, 0], row(-0.35), PAST, n * step);
    return {
      ...{ top, bottom: addScaled([0, 0, 0], row(3.5), PAST, n * step) },
      text: `${n * count} ${unit}${n * count === 1 ? '' : 's'}`,
    };
  });
  return { bars, ticks };
}

/** Days since birth of each birthday so far, the day of birth first. */
export function birthdaysOf({ birthday }: Simulation): number[] {
  const { birth, story } = birthday;
  const zone = birth.city?.zone ?? 'UTC';
  const born = civilAt(birth.utcMs, zone);
  const days = [0];
  for (let age = 1; ; age++) {
    const on = { ...birthdayIn(born, born.year + age), hour: born.hour, minute: born.minute };
    const since = utcMsToTdb(utcOf(on, zone)) - story.born;
    if (since > story.days) return days;
    days.push(since);
  }
}

/** Every how many birthdays there is one with a number. */
export const numbered = (years: number): number =>
  years < 13 ? 1 : years < 60 ? 5 : years < 130 ? 10 : 20;

let dated: { story: object; days: number[] } | null = null;
/** The same, remembered for the birthday in view. */
export function knownBirthdays(simulation: Simulation): number[] {
  const { story } = simulation.birthday;
  if (dated?.story !== story) dated = { story, days: birthdaysOf(simulation) };
  return dated.days;
}

const JOURNEY_OF: Partial<Record<BirthdayStageId, Exclude<JourneyId, 'turning'>>> = {
  orbit: 'orbit',
  galaxy: 'galaxy',
  background: 'background',
};

function captionOf(stage: BirthdayStageId, look: WayLook): string | null {
  const shorter =
    look.shortening !== null && look.shortening < 0.95
      ? `way forward drawn ${(1 / look.shortening).toFixed(1 / look.shortening < 10 ? 1 : 0)} times shorter`
      : 'at its true length';
  switch (stage) {
    case 'turning':
      return 'Measured against the axis of the Earth';
    case 'orbit':
      return 'Measured against the Sun, one lap a year, laps drawn below each other';
    case 'galaxy':
      return `Measured against the centre of the Milky Way, ${shorter}`;
    case 'background':
    case 'straight':
      return `Measured against the oldest light, ${shorter}`;
    default:
      return null;
  }
}

/** Every name that the story shows in this frame. */
export function locateBirthdayMarks(simulation: Simulation): BirthdayMark[] {
  const { birthday, views, rig, snapshot } = simulation;
  if (!birthday.active) return [];
  const { story, seconds, birth, life } = birthday;
  const { stage, since } = story.at(seconds);
  const { id } = stage;
  const look = wayAt(story, seconds);
  const marks: BirthdayMark[] = [];
  const focus: BirthdayShot['focus'] =
    id === 'earth' || id === 'turning' ? 'earth' : id === 'moon' ? 'moon' : 'birthday-path';
  // On the way to the next part, its names would only be in a heap.
  if (rig.focusId !== focus || (rig.flying && rig.distance > 4 * rig.aim)) return [];

  const caption = captionOf(id, look);
  if (caption) marks.push({ id: CAPTION, text: caption, at: null, needed: true });

  const city = focus === 'earth' ? cityInView(simulation) : null;
  if (id === 'earth' && city && birth.city) {
    marks.push({ id: CITY, text: `${birth.city.name}, you are born`, at: city, by: [12, 0] });
  }
  if (id === 'moon') {
    const moon = views.get('moon');
    const phase = birthSky(simulation)?.moon;
    if (moon?.available && phase) {
      const at = addScaled([0, 0, 0], moon.local, rig.up, -1.12 * moon.drawRadius);
      const text = `${phase.name}, ${Math.round(phase.lit * 100)}% lit`;
      marks.push({ id: MOON, text, at, by: [-text.length * 3.65, 10], needed: true });
    }
  }
  if (id === 'planets') {
    for (const { id: body, constellation } of birthSky(simulation)?.wanderers ?? []) {
      const view = views.get(body);
      if (!view?.available || body === 'moon' || body === 'sun') continue;
      // Close to the Sun, the inner planets would be in a heap.
      const sun = views.get('sun')!;
      if (Math.hypot(...sub([0, 0, 0], view.local, sun.local)) < rig.distance * 0.035) continue;
      const text = `${bodyById(body)!.name}, in ${constellation}`;
      marks.push({ id: skyMark(body), text, at: [...view.local], by: [14, 0] });
    }
  }
  if (id === 'turning' && birth.city) {
    const turns = turnsIn(snapshot.tdb - story.born);
    const at = cityInView(simulation, 1.06);
    const covered = km(turns * circleOf(birth.city.lat));
    marks.push({ id: COUNTER, text: `Turn ${Math.floor(turns) + 1} · ${covered}`, at: null });
    if (at) marks.push({ id: YOU, text: birth.city.name, at, by: [14, 0], needed: true });
    const view = views.get('earth');
    if (view && Math.abs(birth.city.lat) > 20) {
      // On the limb to the right, where the ring goes behind the Earth.
      const right = cross([0, 0, 0], rig.up, rig.backward);
      const edge = addScaled([0, 0, 0], view.local, right, earth.radius.equatorial * 1.04);
      const equator = `Equator: ${km(turns * circleOf(0))}`;
      marks.push({ id: EQUATOR, text: equator, at: edge, by: [10, 0] });
    }
  }

  const journey = JOURNEY_OF[id];
  if (journey && birthday.ready) {
    const place = wayOf(simulation, look);
    const day = look.runner ?? look.now;
    const covered = life.coveredBy(story.born + day)[journey];
    const age = ageAt(simulation, story.born + day);
    const where = id === 'orbit' ? `Lap ${Math.floor(day / 365.256) + 1}` : `Age ${age}`;
    marks.push({ id: COUNTER, text: `${where} · ${km(covered)}`, at: null });
    // Next to the Earth, the way is too coarse to point at it.
    if (rig.distance > 3e7) {
      marks.push({ id: YOU, text: `You, ${age}`, at: place(day), by: [16, 0], needed: true });
    }
    const reach = length(look.way) * look.now;
    if (reach > rig.distance * 0.12) {
      marks.push({
        id: START,
        text: 'Your birth',
        at: place(0),
        by: id === 'background' ? [-72, 18] : [12, 0],
      });
    }
    const every = numbered(story.years);
    const days = knownBirthdays(simulation);
    upTo(MOST.ages).forEach((i) => {
      const age = (i + 1) * every;
      const at = days[age];
      if (at === undefined || at > look.now) return;
      // The number next to the moving label would only get in its way.
      marks.push({
        id: ageMark(i),
        text: String(age),
        at: place(at),
        by: id === 'orbit' ? [8, 0] : [-6, -14],
      });
    });
    if (journey !== 'orbit') {
      const sun = views.get('sun')!;
      const ahead = normalize([0, 0, 0], dailyDrift(journey));
      // Ahead of the Sun, but below it where the menus are in the way.
      const at = addScaled([0, 0, 0], sun.local, ahead, id === 'galaxy' ? rig.distance * 0.17 : 0);
      const strength =
        id === 'galaxy' ? ramp(since, 2.5, 3.5) : id === 'background' ? ramp(since, 2.5, 3.5) : 1;
      if (strength > 0.5) {
        const speed = driftSpeed(journey).toFixed(0);
        const text = `Towards ${constellationAt(headingOf(journey))}, ${speed} km/s`;
        marks.push({ id: APEX, text, at, by: id === 'galaxy' ? [8, -4] : [-30, 76] });
      }
    }
  }

  if (id === 'straight' && birthday.ready && look.ruler > 0.5) {
    const { bars, ticks } = barLayout(simulation, look);
    marks.push({
      id: COUNTER,
      text: `Age ${ageAt(simulation, story.today)} · all four next to each other`,
      at: null,
    });
    bars.forEach(({ name, covered, shown, from, to }, i) => {
      if (shown < 0.35) return;
      const text = `${name}: ${km(covered)}`;
      const long = Math.hypot(...sub([0, 0, 0], to, from)) > rig.distance * 0.3;
      marks.push({
        ...{ id: barMark(i), text, needed: true },
        ...(long ? { at: from, by: [10, 15] } : { at: to, by: [10, 0] }),
      });
    });
    ticks.forEach(({ top, text }, i) =>
      marks.push({ id: tickMark(i), text, at: top, by: [0, -8] }),
    );
  }
  return marks;
}

/** From the Earth to each planet, for the lines of sight, relative to the camera. */
export function sightLines({ views }: Simulation): [Vec3, Vec3][] {
  const from = views.get('earth');
  if (!from?.available) return [];
  return WANDERERS.flatMap((id): [Vec3, Vec3][] => {
    const view = views.get(id);
    if (!view?.available || id === 'sun' || id === 'moon') return [];
    return [[add([0, 0, 0], from.local, [0, 0, 0]), [...view.local]]];
  });
}
