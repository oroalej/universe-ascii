import { AU_KM, DEG, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Meteor showers. A comet leaves its dust along its orbit. When the Earth crosses that stream, the
 * grains all arrive from the same direction, on about the same days every year.
 *
 * Angles are in degrees on the ecliptic of J2000. "Solar longitude" is the direction of the Sun
 * seen from the Earth, which fixes the place of the Earth on its orbit better than a date does.
 */
export interface MeteorShower {
  readonly id: string;
  readonly name: string;
  /** What the dust comes from. */
  readonly parent: string;
  /** Solar longitude of the peak. */
  readonly peak: number;
  /** Meteors per hour for one observer under a perfect sky (ZHR), at the peak. */
  readonly hourlyRate: number;
  /** How many more meteors there are of each fainter magnitude. */
  readonly populationIndex: number;
  /** Solar longitudes between which the shower is seen at all. */
  readonly active: readonly [from: number, to: number];
  /** How steeply the rate rises and falls, in powers of ten per degree of solar longitude. */
  readonly slope: readonly [rise: number, fall: number];
  /** Mean orbit of the grains: perihelion distance in au, eccentricity and three angles. */
  readonly orbit: readonly [q: number, e: number, tilt: number, perihelion: number, node: number];
  /** Heights in km where the meteors light up and go out. */
  readonly heights: readonly [from: number, to: number];
}

/**
 * Parents: JPL, "Meteor Streams". Peaks, rates and population indices: International Meteor
 * Organization, 2027 Meteor Shower Calendar, table 5. Orbits and active longitudes: Jenniskens et
 * al. 2016, Icarus 266, 331. Slopes: Jenniskens 1994, A&A 287, 990. Heights: SonotaCo and Global
 * Meteor Network, compared in eMeteorNews, May 2025. Slope and heights of the Draconids were not
 * found: they follow from their dates and from other slow meteors.
 */
export const showers: readonly MeteorShower[] = [
  {
    ...{ id: 'quadrantids', name: 'Quadrantids', parent: 'asteroid 2003 EH1' },
    ...{ peak: 283.15, hourlyRate: 80, populationIndex: 2.1, active: [270, 297] },
    ...{ slope: [1.8, 1.8], orbit: [0.979, 0.657, 71.2, 171.4, 283.3], heights: [99, 89] },
  },
  {
    ...{ id: 'lyrids', name: 'Lyrids', parent: 'comet Thatcher' },
    ...{ peak: 32.32, hourlyRate: 18, populationIndex: 2.1, active: [21, 45] },
    ...{ slope: [0.22, 0.22], orbit: [0.921, 0.956, 79.4, 214, 32.3], heights: [105, 93] },
  },
  {
    ...{ id: 'eta-aquariids', name: 'Eta Aquariids', parent: 'Halley’s Comet' },
    ...{ peak: 45.5, hourlyRate: 50, populationIndex: 2.4, active: [27, 64] },
    ...{ slope: [0.08, 0.08], orbit: [0.587, 0.955, 163.6, 98.4, 46.2], heights: [112, 102] },
  },
  {
    ...{ id: 'alpha-capricornids', name: 'Alpha Capricornids', parent: 'comet 169P/NEAT' },
    ...{ peak: 128, hourlyRate: 5, populationIndex: 2.5, active: [101, 138] },
    ...{ slope: [0.041, 0.041], orbit: [0.578, 0.774, 7.5, 268.9, 125.4], heights: [95, 84] },
  },
  {
    ...{ id: 'delta-aquariids', name: 'Southern Delta Aquariids', parent: 'comet P/2008 Y12' },
    ...{ peak: 128, hourlyRate: 25, populationIndex: 2.5, active: [117, 146] },
    ...{ slope: [0.091, 0.091], orbit: [0.069, 0.975, 29, 152.9, 306.6], heights: [96, 88] },
  },
  {
    ...{ id: 'perseids', name: 'Perseids', parent: 'comet Swift-Tuttle' },
    ...{ peak: 140, hourlyRate: 110, populationIndex: 2.2, active: [115, 158] },
    ...{ slope: [0.2, 0.2], orbit: [0.949, 0.95, 113.1, 150.4, 139.3], heights: [109, 99] },
  },
  {
    ...{ id: 'draconids', name: 'Draconids', parent: 'comet Giacobini-Zinner' },
    ...{ peak: 195.4, hourlyRate: 5, populationIndex: 2.6, active: [192.5, 197] },
    ...{ slope: [0.4, 0.6], orbit: [0.996, 0.706, 31.4, 173.2, 195], heights: [95, 85] },
  },
  {
    ...{ id: 'orionids', name: 'Orionids', parent: 'Halley’s Comet' },
    ...{ peak: 208, hourlyRate: 20, populationIndex: 2.5, active: [180, 245] },
    ...{ slope: [0.12, 0.12], orbit: [0.578, 0.944, 163.9, 82.2, 28.3], heights: [112, 100] },
  },
  {
    ...{ id: 'southern-taurids', name: 'Southern Taurids', parent: 'comet Encke' },
    ...{ peak: 223, hourlyRate: 7, populationIndex: 2.3, active: [180, 272] },
    ...{ slope: [0.026, 0.026], orbit: [0.353, 0.798, 5.3, 116.6, 34.4], heights: [98, 80] },
  },
  {
    ...{ id: 'northern-taurids', name: 'Northern Taurids', parent: 'asteroid 2004 TG10' },
    ...{ peak: 230, hourlyRate: 5, populationIndex: 2.3, active: [181, 267] },
    ...{ slope: [0.026, 0.026], orbit: [0.355, 0.829, 3, 294.6, 220.6], heights: [97, 78] },
  },
  {
    ...{ id: 'leonids', name: 'Leonids', parent: 'comet Tempel-Tuttle' },
    ...{ peak: 235.27, hourlyRate: 15, populationIndex: 2.5, active: [220, 248] },
    ...{ slope: [0.55, 0.55], orbit: [0.983, 0.867, 162.2, 170.8, 234.5], heights: [114, 102] },
  },
  {
    ...{ id: 'geminids', name: 'Geminids', parent: 'asteroid Phaethon' },
    ...{ peak: 262.2, hourlyRate: 150, populationIndex: 2.6, active: [243, 270] },
    ...{ slope: [0.39, 0.72], orbit: [0.145, 0.889, 22.9, 324.3, 261.7], heights: [96, 84] },
  },
  {
    ...{ id: 'ursids', name: 'Ursids', parent: 'comet Tuttle' },
    ...{ peak: 270.7, hourlyRate: 10, populationIndex: 2.8, active: [267, 272] },
    ...{ slope: [0.61, 0.61], orbit: [0.94, 0.807, 52.6, 205.6, 270.1], heights: [102, 90] },
  },
];

const turn = (degrees: number): number => ((degrees % 360) + 360) % 360;
/** From one angle to another the short way, degrees between -180 and 180. */
export const angleFrom = (from: number, to: number): number => turn(to - from + 180) - 180;

/** Degrees that the Sun moves along the ecliptic in a day, on average. */
const SUN_DEGREES_PER_DAY = 0.9856474;
/** General precession, degrees per day (IAU 2006, 5028.8 arcseconds per century). */
const PRECESSION = 5028.8 / 3600 / 36_525;

/**
 * Solar longitude from the equinox of J2000: low-precision formula of the Astronomical Almanac,
 * good to 0.01 degrees or 15 minutes around the present.
 */
export function solarLongitude(tdb: number): number {
  const anomaly = (357.528 + 0.9856003 * tdb) * DEG;
  const mean = 280.46 + SUN_DEGREES_PER_DAY * tdb;
  const ofDate = mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly);
  return turn(ofDate - PRECESSION * tdb);
}

/** The first time after a date that the Sun reaches a longitude, TDB days. */
export function nextTimeAt(longitude: number, after: number): number {
  let tdb = after + turn(longitude - solarLongitude(after)) / SUN_DEGREES_PER_DAY;
  for (let i = 0; i < 5; i++) {
    tdb += angleFrom(solarLongitude(tdb), longitude) / SUN_DEGREES_PER_DAY;
  }
  return tdb;
}

/** Hourly rate for one observer under a perfect sky, at a solar longitude. */
export function hourlyRateAt(shower: MeteorShower, longitude: number): number {
  const from = angleFrom(shower.peak, longitude);
  const [start, end] = shower.active.map((edge) => angleFrom(shower.peak, edge));
  if (from < start || from > end) return 0;
  return shower.hourlyRate * 10 ** (-Math.abs(from) * shower.slope[from < 0 ? 0 : 1]);
}

/**
 * Meteors bright enough to see (magnitude 6.5) over a square kilometre facing the stream, per
 * hour. Koschack & Rendtel 1990, WGN 18.
 */
export const fluxFromRate = (hourlyRate: number, r: number): number =>
  (hourlyRate * (13.1 * r - 16.5) * (r - 1.3) ** 0.748) / 37_200;

const EARTH_RADIUS_KM = 6371;
/** The same for the whole Earth, per second. */
export const worldwideRate = (shower: MeteorShower, longitude: number): number =>
  (fluxFromRate(hourlyRateAt(shower, longitude), shower.populationIndex) *
    Math.PI *
    EARTH_RADIUS_KM ** 2) /
  3600;

/** Unit vectors to the perihelion and a quarter turn ahead of it. */
function orbitAxes([, , tilt, perihelion, node]: MeteorShower['orbit'], shift: number): Vec3[] {
  const [i, w, o] = [tilt * DEG, perihelion * DEG, (node + shift) * DEG];
  const [ci, si, cw, sw, co, so] = [i, w, o].flatMap((angle) => [Math.cos(angle), Math.sin(angle)]);
  return [
    [co * cw - so * sw * ci, so * cw + co * sw * ci, sw * si],
    [-co * sw - so * cw * ci, -so * sw + co * cw * ci, cw * si],
  ];
}

const combine = ([p, q]: Vec3[], a: number, b: number): Vec3 =>
  p.map((value, i) => a * value + b * q[i]) as Vec3;

export interface StreamPoint {
  /** From the Sun, au. */
  position: Vec3;
  /** Km/s. */
  velocity: Vec3;
}

/** @param shift degrees that the whole orbit is turned around the ecliptic pole */
export function streamPointAt(shower: MeteorShower, trueAnomaly: number, shift = 0): StreamPoint {
  const [q, e] = shower.orbit;
  const axes = orbitAxes(shower.orbit, shift);
  const parameter = q * (1 + e);
  const r = parameter / (1 + e * Math.cos(trueAnomaly));
  const speed = Math.sqrt(GM_SUN / (parameter * AU_KM));
  return {
    position: combine(axes, r * Math.cos(trueAnomaly), r * Math.sin(trueAnomaly)),
    velocity: combine(axes, -speed * Math.sin(trueAnomaly), speed * (e + Math.cos(trueAnomaly))),
  };
}

/**
 * Where on the orbit the Earth meets the stream, and the turn that brings that point to the Earth
 * at a solar longitude. Every grain that hits the Earth is on an orbit turned by just that much.
 */
export function meetingAt(
  { peak, orbit }: MeteorShower,
  longitude = peak,
): { anomaly: number; shift: number } {
  const [, , , perihelion, node] = orbit;
  const earth = longitude + 180;
  const shift = angleFrom(node, earth);
  // The orbit crosses the plane of the Earth's orbit going up at its node, and down opposite.
  return Math.abs(shift) < 90
    ? { anomaly: -perihelion * DEG, shift }
    : { anomaly: (180 - perihelion) * DEG, shift: angleFrom(node + 180, earth) };
}

/**
 * Velocity of the meteors past the Earth before its gravity pulls on them, km/s. The point
 * in the sky that they come from wanders from day to day.
 * @param earthVelocity around the Sun, km/s on ecliptic axes
 */
export function arrivalVelocity(
  shower: MeteorShower,
  longitude: number,
  earthVelocity: Readonly<Vec3>,
): Vec3 {
  const { anomaly, shift } = meetingAt(shower, longitude);
  const { velocity } = streamPointAt(shower, anomaly, shift);
  return velocity.map((value, i) => value - earthVelocity[i]) as Vec3;
}

/** Escape speed at a height of 100 km, which every meteor gains on its way in, km/s. */
const FALL_SPEED = 11.1;
export const entrySpeed = (arrivalSpeed: number): number => Math.hypot(arrivalSpeed, FALL_SPEED);

/** Places on the orbit at equal steps in time, so that grains can flow along it. */
export interface StreamTrack {
  /** Au from the Sun: x, y and z in turn. */
  readonly points: Float32Array;
  readonly length: number;
  readonly days: number;
  /** Time from the start of the track until the grains meet the Earth. */
  readonly meetingDays: number;
}

/** The part of the stream within `reach` au of the Sun, as the Earth meets it at the peak. */
export function streamTrack(shower: MeteorShower, reach: number, length = 512): StreamTrack {
  const [q, e] = shower.orbit;
  const axis = q / (1 - e);
  const daysPerRadian = Math.sqrt((axis * AU_KM) ** 3 / GM_SUN) / SECONDS_PER_DAY;
  const edge = Math.acos(Math.max(-1, Math.min(1, (1 - reach / axis) / e)));
  const daysAt = (anomaly: number) => daysPerRadian * (anomaly - e * Math.sin(anomaly));
  const days = 2 * daysAt(edge);
  const { anomaly, shift } = meetingAt(shower);
  const axes = orbitAxes(shower.orbit, shift);
  const points = new Float32Array(length * 3);
  for (let i = 0; i < length; i++) {
    const time = days * (i / (length - 1) - 0.5);
    // Bisection is slow but cannot fail on these long, thin orbits.
    let [low, high] = [-edge, edge];
    for (let step = 0; step < 40; step++) {
      const middle = (low + high) / 2;
      if (daysAt(middle) < time) low = middle;
      else high = middle;
    }
    points.set(
      combine(axes, axis * (Math.cos(low) - e), axis * Math.sqrt(1 - e * e) * Math.sin(low)),
      i * 3,
    );
  }
  const half = Math.tan(anomaly / 2) * Math.sqrt((1 - e) / (1 + e));
  return { points, length, days, meetingDays: days / 2 + daysAt(2 * Math.atan(half)) };
}
