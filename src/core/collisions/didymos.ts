import { HOUR, SECOND } from '@/core/collisions/story.ts';
import { DEG } from '@/core/constants.ts';
import {
  apply,
  type Mat3,
  multiply,
  rotationAbout,
  rotationX,
  rotationZ,
} from '@/core/math/mat3.ts';
import { addScaled, cross, dot, length, normalize, type Vec3 } from '@/core/math/vec3.ts';

/**
 * The asteroid Didymos and its moon Dimorphos. Moments count in days from the impact of DART on 26 September 2022, places
 * in km from the middle of Didymos on ICRF axes.
 *
 * Orbit before the impact: a circle that repeats JPL Horizons (Hera_latest, s547) to the metre. After it: the values of
 * Naidu et al. 2024, PSJ 5, 74. They come within 25 m of Horizons two weeks later.
 */

/** Pole of the orbit and of the rotation: the pair turns the other way round than the planets. */
const [POLE_RA, POLE_DEC] = [69.70029 * DEG, -72.69527 * DEG];
const NODE: Readonly<Vec3> = [-Math.sin(POLE_RA), Math.cos(POLE_RA), 0];
const POLE: Readonly<Vec3> = [
  Math.cos(POLE_DEC) * Math.cos(POLE_RA),
  Math.cos(POLE_DEC) * Math.sin(POLE_RA),
  Math.sin(POLE_DEC),
];
const ACROSS = cross([0, 0, 0], POLE, NODE);
/** Axes of the orbit as columns: towards its node, a quarter turn on, and its pole. */
export const ORBIT_AXES: Readonly<Mat3> = [
  ...([NODE[0], ACROSS[0], POLE[0]] as const),
  ...([NODE[1], ACROSS[1], POLE[1]] as const),
  ...([NODE[2], ACROSS[2], POLE[2]] as const),
];

/** Time for one orbit in days, and the distance of the centres in km. */
export const BEFORE = { period: 11.921493 * HOUR, away: 1.1892115 } as const;
export const AFTER = {
  period: 11.367624 * HOUR,
  away: 1.152,
  eccentricity: 0.027,
  /** The long axis of the ellipse turns by this angle a day. */
  turns: 6.7 * DEG,
  /** At first an orbit took this much longer. Debris that left the pair took the rest away within weeks. */
  late: 34 * SECOND,
  settles: 15.5,
  /** The model of the Hera mission has Dimorphos on a circle again in December 2026, this far away: JPL Horizons. */
  later: 1.1615,
} as const;
/** Where Dimorphos was in its orbit when DART came, from the node. */
const HIT_AT = 295.5712 * DEG;

const TURN = 2 * Math.PI;

/** Angle from the node and distance from Didymos, without the impact. */
const orbitBefore = (moment: number) => ({
  angle: HIT_AT + (TURN * moment) / BEFORE.period,
  away: BEFORE.away,
});

function orbitAfter(moment: number): { angle: number; away: number } {
  const { period, turns, late, settles } = AFTER;
  const rounded = Math.min(1, Math.max(0, (moment - 100) / 1300));
  const e = AFTER.eccentricity * (1 - rounded);
  const away = AFTER.away + (AFTER.later - AFTER.away) * rounded;
  const lag = (late / period) * settles * (1 - Math.exp(-moment / settles));
  const onwards = HIT_AT + (TURN * (moment - lag)) / period;
  // It was hit where the new orbit is widest.
  const nearest = HIT_AT - Math.PI + turns * moment;
  const mean = onwards - nearest;
  let anomaly = mean;
  for (let i = 0; i < 5; i++) anomaly = mean + e * Math.sin(anomaly);
  const angle =
    2 *
    Math.atan2(Math.sqrt(1 + e) * Math.sin(anomaly / 2), Math.sqrt(1 - e) * Math.cos(anomaly / 2));
  // The published distances before and after leave a gap of six metres, which closes within hours.
  const gap = (BEFORE.away - away * (1 + e)) * Math.exp(-moment / (6 * HOUR));
  return { angle: angle + nearest, away: away * (1 - e * Math.cos(anomaly)) + gap };
}

const orbitAt = (moment: number, hit: boolean) =>
  hit && moment > 0 ? orbitAfter(moment) : orbitBefore(moment);

/** Where Dimorphos is. With `hit` false, where it would be if DART had missed. */
export function dimorphosAt(moment: number, hit = true): Vec3 {
  const { angle, away } = orbitAt(moment, hit);
  return apply([0, 0, 0], ORBIT_AXES, [away * Math.cos(angle), away * Math.sin(angle), 0]);
}

/** A whole orbit, for a line. The one after the impact starts at a moment, because its long axis turns. */
export function orbitLine(points: number, moment: number, hit: boolean): Vec3[] {
  const { period } = hit ? AFTER : BEFORE;
  return Array.from({ length: points }, (_, i) =>
    dimorphosAt((hit ? Math.max(moment, 1) : 0) + (period * i) / (points - 1), hit),
  );
}

/** Didymos turns once in 2.26 hours: 3823.0088 degrees a day (kernel didymos_system_15.tpc of the DART project). */
const DIDYMOS_TURNS = 3823.0088 * DEG;
export const DIDYMOS_DAY = TURN / DIDYMOS_TURNS;
/** @param tdb days since J2000 */
export const didymosAxes = (tdb: number): Mat3 =>
  multiply(ORBIT_AXES, rotationZ((DIDYMOS_TURNS * tdb) % TURN));

/** Towards the Sun from the pair in December 2026, ICRF: JPL Horizons. */
const SUN_LATER = normalize([0, 0, 0], [-1.6046e8, 1.5208e7, 1.6963e7]);
/** When Hera looks at the crater in the story, days. */
const LOOKED_AT = 1526.2;

/**
 * The axes of Dimorphos as columns: longitude 0, longitude 90 east and the pole. Before the impact, the same side always
 * faces Didymos. Hera has seen that it tumbles now, but neither how fast nor around which axis is published. So the
 * rotation after the impact is an example, in which the crater comes into the sunlight when Hera looks at it.
 */
export function dimorphosAxes(moment: number): Mat3 {
  const { angle } = orbitAt(moment, true);
  const locked = multiply(ORBIT_AXES, rotationZ(angle + Math.PI));
  if (moment <= 0) return locked;
  if (moment < 700) {
    const grown = Math.min(1, moment / 40);
    const turned = rotationZ(0.7 * grown * Math.sin(5.1 * moment));
    return multiply(multiply(locked, turned), rotationX(0.5 * grown * Math.sin(3.7 * moment)));
  }
  const hit = directionTo(HIT_SITE.lat, HIT_SITE.lon);
  const aside = normalize([0, 0, 0], cross([0, 0, 0], SUN_LATER, POLE));
  const lit = normalize([0, 0, 0], addScaled([0, 0, 0], SUN_LATER, aside, 1.1));
  const towards = turnTo(hit, lit);
  const since = moment - LOOKED_AT;
  return multiply(
    multiply(rotationAbout(aside, 1.3 * since), rotationAbout(lit, 0.9 * since)),
    towards,
  );
}

/** Turns one direction into another, the short way. */
function turnTo(from: Readonly<Vec3>, to: Readonly<Vec3>): Mat3 {
  const axis = cross([0, 0, 0], from, to);
  const angle = Math.atan2(length(axis), dot(from, to));
  return rotationAbout(normalize(axis, axis), angle);
}

/** Full lengths of the axes in metres. Richardson et al. 2024, PSJ 5, 182; Daly et al. 2024, PSJ 5, 24. */
export const DIDYMOS_AXES: Readonly<Vec3> = [819, 801, 607];
export const DIMORPHOS_AXES: Readonly<Vec3> = [179, 169, 115];

/** Direction on a body at a latitude and a longitude east, in degrees. */
export const directionTo = (lat: number, lon: number): Vec3 => [
  Math.cos(lat * DEG) * Math.cos(lon * DEG),
  Math.cos(lat * DEG) * Math.sin(lon * DEG),
  Math.sin(lat * DEG),
];

/** Where the middle of DART hit, and the two boulders on both sides that its solar panels hit: Daly et al. 2023. */
export const HIT_SITE = { lat: -8.84, lon: 264.3 } as const;
export const ATABAQUE = { lat: -10.6, lon: 263.2, wide: 6.5 } as const;
export const BODHRAN = { lat: -7.0, lon: 264.5, wide: 6.1 } as const;
