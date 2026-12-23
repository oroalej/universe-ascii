import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { AU_KM, DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { MPC_KM, OLDEST_LIGHT_MPC } from '@/core/cosmos/cosmology.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { GALACTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { across, type Stance, turnBetween } from '@/core/math/turn.ts';
import {
  add,
  addScaled,
  cross,
  distance,
  dot,
  length,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { edgeAt, HELIOSPHERE_AXES, HELIOSPHERE_NOSE } from '@/core/physics/heliosphere.ts';
import type { OsculatingOrbit } from '@/core/physics/orbit.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { starPosition } from '@/core/stars/position.ts';
import { indexAt, ramp, smootherstep } from '@/core/stories/stages.ts';
import {
  atOnce,
  type Coast,
  LOW_ORBIT,
  ORBIT_SPEED,
  placeAfter,
  pushFromOrbit,
  seekCoast,
} from '@/core/trip/coast.ts';
import {
  type FarId,
  type Goal,
  type GoalId,
  goalById,
  isFar,
  type NearId,
} from '@/core/trip/goals.ts';

/**
 * The way from the Earth to a goal: straight ahead while everything stands still, or as a spacecraft coasts there while
 * everything moves. All places are on ecliptic axes, km.
 */
export interface Way {
  goal: Goal;
  /** Null for a straight way. The push is by how much it has to speed up from a low orbit, km/s. */
  coast: (Pick<Coast, 'leaves' | 'arrives'> & { push: number }) | null;
  /** When it starts, TDB days since J2000. On a straight way it stays that moment. */
  leaves: number;
  /** How long it is, km. On a coasting flight: measured from the Earth while that is close. */
  km: number;
  /** For the pace of the film: how much of the way at its end is next to the goal, km. Null for far goals. */
  last: number | null;
  /** Days since the start on a coasting flight, and zero on a straight way. */
  daysAt: (km: number) => number;
  /** How far a coasting flight has led around the Sun, or around the Earth, km. */
  flownAt: (km: number) => number;
  fromEarth: (km: number) => Vec3;
  fromSun: (km: number) => Vec3;
  /** Where a vehicle points, and which way is up for it. */
  stance: (km: number) => Stance;
  /** The other end, from the Sun. */
  end: Vec3;
  /** And from the middle of the goal. Zero for far goals. */
  beside: Vec3;
}

/** The start is this far from the middle of the Earth, over the side where the way does not lead into it, km. */
export const ABOVE_EARTH = 8600;
const NORTH: Readonly<Vec3> = [0, 0, 1];
const GM_EARTH = gmOf('earth');

/** At the end a vehicle is this far from the middle of the body, in radii of it: enough to have all of it in view. */
const BESIDE: Partial<Record<NearId, number>> = { saturn: 5.4, sun: 3.4 };
const besideKm = (id: NearId): number => (BESIDE[id] ?? 3.3) * bodyById(id)!.radius.mean;

/** The middle of a body, from the Sun. Null without data. */
export function fromSun(system: SolarSystem, id: string, tdb: number): StateVector | null {
  const [sun, own] = [createState(), createState()];
  if (!system.stateAt('sun', tdb, sun) || !system.stateAt(id, tdb, own)) return null;
  const to = (a: Vec3, b: Vec3): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], a, b));
  return {
    position: to(own.position, sun.position),
    velocity: to(own.velocity, sun.velocity),
  };
}

/** To the right of something that goes along `ahead`, with north above. */
export const rightOf = (ahead: Readonly<Vec3>): Vec3 =>
  normalize([0, 0, 0], cross([0, 0, 0], ahead, NORTH));

/** Where a way starts that leads along `ahead`: beside the Earth, in the north. */
const overEarth = (ahead: Readonly<Vec3>): Vec3 =>
  scale([0, 0, 0], across(NORTH, ahead), ABOVE_EARTH);

/** Up, away from what is below. */
const upFrom = (below: Readonly<Vec3>, ahead: Readonly<Vec3>): Stance => ({
  ahead: [...ahead],
  up: across(below, ahead),
});

/** Where a value is at its lowest next, looked for in steps, from one before that on. Null without data. */
function nextLow(
  valueAt: (tdb: number) => number | null,
  from: number,
  step: number,
  steps: number,
): number | null {
  let [before, now] = [valueAt(from - step), valueAt(from)];
  for (let i = 0; i < steps; i++) {
    const after = valueAt(from + (i + 1) * step);
    if (before === null || now === null || after === null) return null;
    if (now <= before && now < after) {
      let [low, high] = [from + (i - 1) * step, from + (i + 1) * step];
      for (let k = 0; k < 60; k++) {
        const third = (high - low) / 3;
        if (valueAt(low + third)! < valueAt(high - third)!) high -= third;
        else low += third;
      }
      if (high >= from) return (low + high) / 2;
    }
    [before, now] = [now, after];
  }
  return null;
}

/** When a planet comes closest to the Earth next, and the Moon is full, TDB days since J2000. Null without data. */
export function nextMeeting(system: SolarSystem, id: NearId, today: number): number | null {
  if (id === 'moon') {
    const offLine = (tdb: number): number | null => {
      const [moon, earth] = ['moon', 'earth'].map((body) => fromSun(system, body, tdb));
      if (!moon || !earth) return null;
      const out = sub([0, 0, 0], moon.position, earth.position);
      return -dot(out, earth.position) / (length(out) * length(earth.position));
    };
    return nextLow(offLine, today, 0.5, 70);
  }
  const far = (tdb: number): number | null => {
    const [there, earth] = [id, 'earth'].map((body) => fromSun(system, body, tdb));
    return there && earth && distance(there.position, earth.position);
  };
  return nextLow(far, today, 4, 210);
}

/** Which way each far goal lies from the Sun, and how far. */
export const farPlace = (() => {
  const known = new Map<FarId, Vec3>();
  const find = (id: FarId): Vec3 => {
    const galactic = (place: Vec3): Vec3 =>
      apply([0, 0, 0], ICRF_TO_ECLIPTIC, apply([0, 0, 0], GALACTIC_TO_ICRF, place));
    switch (id) {
      case 'edge': {
        const toward = applyTranspose([0, 0, 0], HELIOSPHERE_AXES, HELIOSPHERE_NOSE);
        return scale([0, 0, 0], HELIOSPHERE_NOSE, edgeAt('heliopause', EDGE_DATE)(toward) * AU_KM);
      }
      case 'star':
        return starPosition(starPlace('proxima-centauri')!.star, EDGE_DATE);
      case 'galaxy':
        return galactic([SUN_GALACTIC_RADIUS_KPC * KPC_KM, 0, 0]);
      case 'all':
        // Across the picture, away from the middle of the Milky Way.
        return galactic([0, OLDEST_LIGHT_MPC * MPC_KM, 0]);
    }
  };
  return (id: FarId): Readonly<Vec3> => {
    let place = known.get(id);
    if (!place) known.set(id, (place = find(id)));
    return place;
  };
})();
/** The edge of the solar wind moves in and out by a few percent. This is where it is at the end of 2026. */
const EDGE_DATE = 9855;

/**
 * Where a vehicle that comes along `ahead` ends next to a body, from the middle of that: so that the side in the light of
 * the Sun is in view. With the Sun behind it stops before the body, and with the Sun in front beyond it.
 */
function besides(id: NearId, middle: Readonly<Vec3>, ahead: Readonly<Vec3>): Vec3 {
  const near = besideKm(id);
  const toSun = normalize([0, 0, 0], scale([0, 0, 0], middle, -1));
  const [facing, right] = [dot(toSun, ahead), rightOf(ahead)];
  const bearing = (id === 'sun' ? 58 : 90 + 34 * facing) * DEG;
  const aside = addScaled([0, 0, 0], toSun, ahead, -facing);
  addScaled(aside, aside, right, dot(aside, right) < 0 ? -0.3 : 0.3);
  addScaled(aside, aside, across(NORTH, ahead), id === 'saturn' ? 0.35 : 0.12);
  normalize(aside, aside);
  const out = scale([0, 0, 0], ahead, -near * Math.cos(bearing));
  return addScaled(out, out, aside, near * Math.sin(bearing));
}

const still = () => 0;

/** Straight ahead, on the day when that is shortest. Null without data. */
function straightWay(system: SolarSystem, id: GoalId, today: number): Way | null {
  const goal = goalById(id);
  const leaves = isFar(id) ? today : nextMeeting(system, id, today);
  const home = leaves === null ? null : fromSun(system, 'earth', leaves);
  if (leaves === null || !home) return null;
  const there = isFar(id) ? farPlace(id) : fromSun(system, id, leaves)?.position;
  if (!there) return null;
  const towards = normalize([0, 0, 0], sub([0, 0, 0], there, home.position));
  const above = overEarth(towards);
  const start = add([0, 0, 0], home.position, above);
  const beside: Vec3 = isFar(id) ? [0, 0, 0] : besides(id, there, towards);
  const end = add([0, 0, 0], there, beside);
  const km = distance(start, end);
  const ahead = scale([0, 0, 0], sub([0, 0, 0], end, start), 1 / km);
  const fromEarth = (at: number): Vec3 => addScaled([0, 0, 0], above, ahead, at);
  const stance = upFrom(above, ahead);
  return {
    ...{ goal, coast: null, leaves, km, end, beside, fromEarth },
    last: isFar(id) ? null : besideKm(id),
    daysAt: still,
    flownAt: (at) => at,
    // From the closer end, which keeps the metres next to a planet.
    fromSun: (at) =>
      at < km / 2
        ? addScaled([0, 0, 0], start, ahead, at)
        : addScaled([0, 0, 0], end, ahead, at - km),
    stance: () => stance,
  };
}

/** Places along a way that has been measured in steps: the smooth way back from the length to the step. */
function measured(lengths: readonly number[], slopes: readonly number[], step: number) {
  return (km: number): number => {
    const i = Math.min(lengths.length - 2, indexAt(lengths, km));
    const width = lengths[i + 1] - lengths[i];
    const t = (km - lengths[i]) / width;
    const [t2, t3] = [t * t, t * t * t];
    return (
      step * (i + 3 * t2 - 2 * t3) +
      (width * (t3 - 2 * t2 + t)) / slopes[i] +
      (width * (t3 - t2)) / slopes[i + 1]
    );
  };
}

/** Turns from how it leaves to how it arrives while the camera is far away. */
const turning = (share: number): number => smootherstep(ramp(share, 0.36, 0.64));

/** With one push out of a low orbit and up to the full Moon, along half an ellipse around the Earth. Null without data. */
function moonFlight(system: SolarSystem, today: number): Way | null {
  const full = nextMeeting(system, 'moon', today + LONGEST_TO_MOON);
  const [moon, home] = ['moon', 'earth'].map((id) => full && fromSun(system, id, full));
  if (full === null || !moon || !home) return null;
  const out = sub([0, 0, 0], moon.position, home.position);
  const motion = sub([0, 0, 0], moon.velocity, home.velocity);
  const normal = normalize([0, 0, 0], cross([0, 0, 0], out, motion));
  const near = besideKm('moon');
  const top = length(out) - near;
  const a = (ABOVE_EARTH + top) / 2;
  const e = 1 - ABOVE_EARTH / a;
  const b = a * Math.sqrt(1 - e * e);
  // Away from the Moon at first, where it is closest to the Earth.
  const first = scale([0, 0, 0], out, -1 / length(out));
  const second = cross([0, 0, 0], normal, first);
  const seconds = Math.PI * Math.sqrt(a ** 3 / GM_EARTH);
  const leaves = full - seconds / SECONDS_PER_DAY;
  const push = Math.sqrt(GM_EARTH * (2 / LOW_ORBIT - 2 / (LOW_ORBIT + top))) - ORBIT_SPEED;

  const step = Math.PI / 720;
  const slope = (anomaly: number): number => a * Math.sqrt(1 - (e * Math.cos(anomaly)) ** 2);
  const [lengths, slopes] = [[0], [slope(0)]];
  for (let i = 1; i <= 720; i++) {
    const [low, middle, high] = [i - 1, i - 0.5, i].map((k) => slope(k * step));
    lengths.push(lengths[i - 1] + (step / 6) * (low + 4 * middle + high));
    slopes.push(high);
  }
  const anomalyAt = measured(lengths, slopes, step);
  const km = lengths[720];
  const daysAt = (at: number): number => {
    const anomaly = anomalyAt(at);
    return ((anomaly - e * Math.sin(anomaly)) / Math.PI) * (seconds / SECONDS_PER_DAY);
  };
  const fromEarth = (at: number): Vec3 => {
    const anomaly = anomalyAt(at);
    const place = scale([0, 0, 0], first, a * (Math.cos(anomaly) - e));
    return addScaled(place, place, second, b * Math.sin(anomaly));
  };
  // The Moon overtakes it there.
  const slowest = Math.sqrt(GM_EARTH * (2 / top - 1 / a));
  const past = scale([0, 0, 0], motion, -1 / length(motion));
  const arriving = upFrom(NORTH, past);
  return {
    ...{ goal: goalById('moon'), coast: { leaves, arrives: full, push }, leaves, km },
    ...{ daysAt, fromEarth },
    last: (near * slowest) / (length(motion) - slowest),
    flownAt: (at) => at,
    fromSun(at) {
      const { position } = fromSun(system, 'earth', leaves + daysAt(at))!;
      return add(position, position, fromEarth(at));
    },
    stance(at) {
      const anomaly = anomalyAt(at);
      const ahead = scale([0, 0, 0], first, -a * Math.sin(anomaly));
      normalize(ahead, addScaled(ahead, ahead, second, b * Math.cos(anomaly)));
      return turnBetween(upFrom(fromEarth(at), ahead), arriving, turning(at / km));
    },
    end: addScaled([0, 0, 0], moon.position, first, near),
    beside: scale([0, 0, 0], first, near),
  };
}
/** From a start in a low orbit, days: up to where the Moon is farthest away. */
const LONGEST_TO_MOON = 5.4;

/** How far away something is that got loose from the Earth, and when: straight up, slowed by its pull. */
function gettingLoose(speed: number) {
  const size = GM_EARTH / speed ** 2;
  const secondsTo = (km: number): number => {
    const f = Math.acosh(1 + km / size);
    return (size / speed) * (Math.sinh(f) - f);
  };
  const start = secondsTo(ABOVE_EARTH);
  return (km: number): number => secondsTo(ABOVE_EARTH + km) - start;
}

/** Null without data. */
function planetFlight(system: SolarSystem, id: NearId, coast: Coast): Way | null {
  const { leaves, arrives, orbit, departure, arrival } = coast;
  const there = fromSun(system, id, arrives);
  if (!there) return null;
  const speed = length(departure);
  const away = scale([0, 0, 0], departure, 1 / speed);
  const total = (arrives - leaves) * SECONDS_PER_DAY;
  const secondsAt = gettingLoose(speed);
  let [low, km] = [0, 2 * speed * total];
  for (let i = 0; i < 80; i++) {
    const middle = (low + km) / 2;
    if (secondsAt(middle) < total) low = middle;
    else km = middle;
  }
  const daysAt = (at: number): number => secondsAt(at) / SECONDS_PER_DAY;
  const above = overEarth(away);
  const fromEarth = (at: number): Vec3 => addScaled([0, 0, 0], above, away, at);
  const into = normalize([0, 0, 0], arrival);
  const beside = besides(id, there.position, into);
  const end = add([0, 0, 0], there.position, beside);
  const miss = sub([0, 0, 0], end, placeAfter(orbit, total));
  const [leaving, arriving] = [upFrom(above, away), upFrom(NORTH, into)];
  const flown = lengthAlong(orbit, total);
  return {
    ...{ goal: goalById(id), coast: { leaves, arrives, push: pushFromOrbit(coast) }, leaves, km },
    ...{ daysAt, fromEarth, end, beside },
    last: (besideKm(id) * speed) / length(arrival),
    flownAt: (at) => flown(secondsAt(at)),
    fromSun(at) {
      const seconds = secondsAt(at);
      const share = seconds / total;
      const place = placeAfter(orbit, seconds);
      // The pull of the Earth gave it a head start.
      const early = 1 - smootherstep(ramp(share, 0, 0.5));
      addScaled(place, place, above, early);
      addScaled(place, place, away, (at - speed * seconds) * early);
      addScaled(place, place, miss, smootherstep(ramp(share, 0.5, 1)));
      const near = 1 - smootherstep(ramp(Math.log10(at + 1), 5.3, 6.7));
      if (near === 0) return place;
      const home = fromSun(system, 'earth', leaves + seconds / SECONDS_PER_DAY)!.position;
      return lerp(place, place, add(home, home, fromEarth(at)), near);
    },
    stance: (at) => turnBetween(leaving, arriving, turning(at / km)),
  };
}

/** How long the way along an ellipse is after some time, km. In steps that are short at the start, where it is fastest. */
function lengthAlong(orbit: OsculatingOrbit, seconds: number): (seconds: number) => number {
  const steps = 300;
  const lengths = [0];
  let before = placeAfter(orbit, 0);
  for (let i = 1; i <= steps; i++) {
    const place = placeAfter(orbit, seconds * (i / steps) ** 2);
    lengths.push(lengths[i - 1] + distance(before, place));
    before = place;
  }
  return (at) => {
    const share = Math.min(1, Math.max(0, at / seconds));
    const i = Math.min(steps - 1, Math.floor(Math.sqrt(share) * steps));
    const part = (share * steps ** 2 - i ** 2) / (2 * i + 1);
    return lengths[i] + (lengths[i + 1] - lengths[i]) * part;
  };
}

/** Looks for a way in small steps, so that it can be spread over many frames. Null without data. */
export function* seekWay(
  system: SolarSystem,
  id: GoalId,
  coasts: boolean,
  today: number,
): Generator<undefined, Way | null> {
  if (!coasts || isFar(id) || !goalById(id).coasts) return straightWay(system, id, today);
  if (id === 'moon') return moonFlight(system, today);
  const coast = yield* seekCoast(system, id, today);
  return coast && planetFlight(system, id, coast);
}

/** The same at once. */
export const wayTo = (...asked: Parameters<typeof seekWay>): Way | null =>
  atOnce(seekWay(...asked));
