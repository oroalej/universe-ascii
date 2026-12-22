import { AU_KM, DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { fitOnSky, type SkyFunction, tabulate } from '@/core/math/sky.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';
import { yearlyPressure } from '@/core/physics/solarWind.ts';
import { meetingSurface, windAxes } from '@/core/physics/windFlow.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/** km/s to au per day. */
export const AU_PER_DAY = SECONDS_PER_DAY / AU_KM;

/**
 * The gas between the stars, which the Sun flies through. Bzowski et al. 2015, ApJS 220, 28
 * (IBEX): it comes from ecliptic longitude 255.8 and latitude 5.16 degrees.
 */
export const INTERSTELLAR_WIND = { speed: 25.8, temperatureK: 7440 };
/** Unit vector towards where that gas comes from, on ecliptic axes. */
export const HELIOSPHERE_NOSE: Readonly<Vec3> = direction(255.8, 5.16);
/**
 * Axes that every shape below refers to, as columns on ecliptic axes: x to the nose, y to the port
 * side (left when facing the nose) and z to the north.
 */
export const HELIOSPHERE_AXES: Readonly<Mat3> = windAxes(HELIOSPHERE_NOSE);

/** Typical speed of the solar wind near the ecliptic, and of the slowed wind outside the shock. */
export const SOLAR_WIND = { speed: 400, slowest: 300, fastest: 800, sheathSpeed: 80 };

export type HeliosphereEdge = 'termination-shock' | 'heliopause';

interface Crossing {
  readonly probe: 'voyager-1' | 'voyager-2';
  readonly edge: HeliosphereEdge;
  readonly tdb: number;
  /** Ecliptic direction from the Sun, degrees (JPL Horizons), and distance. */
  readonly toward: readonly [longitude: number, latitude: number];
  readonly au: number;
}

const crossing = (
  probe: Crossing['probe'],
  edge: HeliosphereEdge,
  tdb: number,
  toward: Crossing['toward'],
  au: number,
): Crossing => ({ probe, edge, tdb, toward, au });

/** Where the two Voyagers crossed the edges. The only direct measurements. */
export const crossings: readonly Crossing[] = [
  crossing('voyager-1', 'termination-shock', calendarToTdb(2004, 12, 16), [253, 34.7], 94),
  crossing('voyager-2', 'termination-shock', calendarToTdb(2007, 8, 30), [288.7, -31.6], 83.7),
  crossing('voyager-1', 'heliopause', calendarToTdb(2012, 8, 25), [254.9, 35], 121.6),
  crossing('voyager-2', 'heliopause', calendarToTdb(2018, 11, 5), [290.1, -36.5], 119),
];

/** Distance to an edge in one direction, au, with one standard deviation. */
interface EdgeSample {
  readonly toward: Readonly<Vec3>;
  readonly au: number;
  readonly error: number;
}

const ecliptic = (longitude: number, latitude: number): Vec3 =>
  applyTranspose([0, 0, 0], HELIOSPHERE_AXES, direction(longitude, latitude));

/**
 * How an edge answers to the pressure of the solar wind, which swells and shrinks with the Sun's 11
 * years. Onubogu et al. 2026 (arXiv 2603.14714) put the measured wind into a model: gusts reach the
 * shock after a year and the heliopause half a year later, and from 2011 to 2023 the shock moved by
 * 6 to 8 au and the heliopause by 6 to 9 au. These numbers give the same.
 */
const ANSWER: Record<HeliosphereEdge, { after: number; blur: number; share: number }> = {
  'termination-shock': { after: 0.5, blur: 0.5, share: 0.2 },
  heliopause: { after: 1, blur: 0.5, share: 0.145 },
};

/** Average pressure that an edge feels, nPa. `after` and `blur` are in years. */
function pressureFelt(tdb: number, { after, blur }: (typeof ANSWER)[HeliosphereEdge]): number {
  const steps = 12;
  let [sum, weights] = [0, 0];
  for (let i = 0; i < steps; i++) {
    const age = ((i + 0.5) * 5) / steps;
    const weight = Math.exp(-age);
    sum += weight * yearlyPressure(tdb - (after + age * blur) * DAYS_PER_JULIAN_YEAR);
    weights += weight;
  }
  return sum / weights;
}

/** IBEX watched the edges from 2009 to 2019, so sizes are compared with the middle of those years. */
const usualPressure = (edge: HeliosphereEdge): number => {
  const months = Array.from({ length: 132 }, (_, i) =>
    pressureFelt(calendarToTdb(2009 + Math.floor(i / 12), 1 + (i % 12), 15), ANSWER[edge]),
  );
  return months.reduce((sum, value) => sum + value, 0) / months.length;
};
const USUAL = {
  'termination-shock': usualPressure('termination-shock'),
  heliopause: usualPressure('heliopause'),
};

/** Size of an edge at a time, compared with its average from 2009 to 2019. */
export const sizeOf = (edge: HeliosphereEdge, tdb: number): number =>
  1 + ANSWER[edge].share * (pressureFelt(tdb, ANSWER[edge]) / USUAL[edge] - 1);

/**
 * Distances that the IBEX satellite sounded from the Earth, by how long the edge takes to answer a
 * change of the solar wind. Zirnstein et al. 2022, Nature Astronomy 6, 1398, table 1, and
 * Reisenfeld et al. 2021, ApJS 254, 40, sections 3 and 5.
 */
const sounded: Record<HeliosphereEdge, readonly EdgeSample[]> = {
  'termination-shock': [
    { toward: ecliptic(255.7, 5.1), au: 91, error: 9 },
    { toward: ecliptic(0, -87), au: 110, error: 9 },
  ],
  heliopause: [
    { toward: ecliptic(255.7, 5.1), au: 105, error: 15 },
    { toward: ecliptic(0, -87), au: 135, error: 6 },
    // The closest part: 110 to 120 au, 20 degrees from the nose, to the south and starboard.
    { toward: ecliptic(242, -10), au: 115, error: 5 },
    { toward: ecliptic(285, 30), au: 135, error: 10 },
    { toward: [0, 0, 1], au: 175, error: 15 },
    { toward: [0, 0, -1], au: 150, error: 15 },
    // Both flanks: 160 to 180 au.
    { toward: [0, 1, 0], au: 170, error: 15 },
    { toward: [0, -1, 0], au: 170, error: 15 },
  ],
};

/**
 * The two winds meet on this simple surface if nothing disturbs them (Parker 1961). The size is
 * the mean of what the two crossings give.
 */
const PLAIN_NOSE_AU = 112.1;
const plainHeliopause: SkyFunction = ([x]) =>
  meetingSurface(PLAIN_NOSE_AU, Math.acos(Math.min(1, Math.max(-1, x))));

/**
 * The termination shock as a ball around a point beside the Sun, from the Voyagers and IBEX:
 * McComas et al. 2019, ApJ 884, 145. The Sun sits towards its front, south and starboard side.
 */
const SHOCK_BALL = { radius: 117, center: [-32, 12, 27] as Vec3 };
const plainShock: SkyFunction = (toward) => {
  const { radius, center } = SHOCK_BALL;
  const along = dot(toward, center);
  return along + Math.sqrt(radius * radius - dot(center, center) + along * along);
};

/**
 * Both edges are rippled by about 3 to 16 au on scales from 10 degrees up (Zirnstein et al. 2022,
 * for the half of the sky around the nose). The size here follows that, and the pace follows the
 * average speeds in and out that Onubogu et al. 2026 found: 3.9 au per year for the shock, and 2 for
 * the heliopause, which answers to the same gusts half a year later. Where each ripple sits is not
 * published as numbers, and they come and go, so the pattern is an example, and it is carried on
 * over the other half.
 */
export const RIPPLE_AU: Record<HeliosphereEdge, number> = {
  'termination-shock': 6,
  heliopause: 3.1,
};
/** Radians per year. The average speed of a swing is 0.8 times its height times its pace. */
const RIPPLE_PACE = 3.9 / (0.8 * RIPPLE_AU['termination-shock']);
const RIPPLE_START = 1.7;
/** Directions of the waves that make up the ripples, as long as the turns per radian of sky. */
export const RIPPLE_WAVES: readonly Readonly<Vec3>[] = Array.from({ length: 14 }, (_, i) => {
  // Evenly spread directions, with wavelengths between 23 and 60 degrees.
  const z = 1 - (2 * i + 1) / 14;
  const around = i * 2.399963;
  const flat = Math.sqrt(1 - z * z);
  const crowding = 6 + ((i * 5) % 14) * 0.75;
  return [flat * Math.cos(around), flat * Math.sin(around), z].map((v) => v * crowding) as Vec3;
});

export interface Ripples {
  /** Height of each of the waves, au. */
  height: number;
  /** Where each of them is, radians. */
  phases: readonly number[];
}

export function ripplesAt(edge: HeliosphereEdge, tdb: number): Ripples {
  const years = tdb / DAYS_PER_JULIAN_YEAR - ANSWER[edge].after;
  return {
    height: RIPPLE_AU[edge] * Math.sqrt(2 / RIPPLE_WAVES.length),
    phases: RIPPLE_WAVES.map(
      // Neighbours run opposite ways and at different paces, so that no pattern ever returns.
      (_, i) =>
        (RIPPLE_START * i + (i % 2 ? -1 : 1) * RIPPLE_PACE * (0.7 + 0.045 * i) * years) % TAU,
    ),
  };
}

/** Height of the ripples in one direction, au. */
function rippled(toward: Readonly<Vec3>, { height, phases }: Ripples): number {
  let sum = 0;
  for (let i = 0; i < phases.length; i++) sum += Math.cos(dot(RIPPLE_WAVES[i], toward) + phases[i]);
  return height * sum;
}

/**
 * Bends a plain surface until it passes through what was measured, once the size and the ripples of
 * that day are taken off. IBEX needed years for its map, so its distances are averages already.
 */
function measuredEdge(edge: HeliosphereEdge, plain: SkyFunction): SkyFunction {
  const crossed = crossings
    .filter((crossing) => crossing.edge === edge)
    .map(({ toward: [longitude, latitude], au, tdb }): EdgeSample => {
      const toward = ecliptic(longitude, latitude);
      const calm = (au - rippled(toward, ripplesAt(edge, tdb))) / sizeOf(edge, tdb);
      return { toward, au: calm, error: 0.5 };
    });
  const samples = [...crossed, ...sounded[edge]].map(({ toward, au, error }) => ({
    ...{ toward, value: Math.log(au / plain(toward)), error: error / au },
  }));
  const bend = fitOnSky(samples, { spread: 0.2, reach: 0.8 });
  // As a factor, because the plain heliopause has no end on the far side.
  return tabulate((toward) => Math.exp(bend(toward)));
}

const shockBend = measuredEdge('termination-shock', plainShock);
const heliopauseBend = measuredEdge('heliopause', plainHeliopause);

/** Usual distances of the edges from the Sun, au, for a unit vector on `HELIOSPHERE_AXES`. */
export const usualEdges: Record<HeliosphereEdge, SkyFunction> = {
  'termination-shock': (toward) => plainShock(toward) * shockBend(toward),
  heliopause: (toward) => plainHeliopause(toward) * heliopauseBend(toward),
};

/** Distances of an edge at one moment. */
export function edgeAt(edge: HeliosphereEdge, tdb: number): SkyFunction {
  const size = sizeOf(edge, tdb);
  const ripples = ripplesAt(edge, tdb);
  return (toward) => usualEdges[edge](toward) * size + rippled(toward, ripples);
}

/** The plain flow of both winds goes around a surface with this distance to its front, au. */
export const FLOW_NOSE_AU = PLAIN_NOSE_AU;

/** Distance to the heliopause at one moment, compared with the surface that the plain flow meets. */
export function heliopauseBendAt(tdb: number): SkyFunction {
  const size = sizeOf('heliopause', tdb);
  const ripples = ripplesAt('heliopause', tdb);
  return (toward) =>
    heliopauseBend(toward) * size + rippled(toward, ripples) / plainHeliopause(toward);
}

/**
 * Moves a point of that plain flow so that it goes around the measured heliopause instead. The
 * change fades with the distance outside.
 * @param bend the one of the moment
 */
export function bendFlow(
  toward: Readonly<Vec3>,
  au: number,
  bend: SkyFunction = heliopauseBend,
): number {
  const outside = Math.max(1, au / plainHeliopause(toward));
  return au * (1 + (bend(toward) - 1) / (outside * outside));
}

/**
 * An estimate from before IBEX found that the Sun is too slow for a true shock, au. It stays where it
 * is: the Sun's cycle moves it by less than 0.1 au (Izmodenov et al. 2008, Adv. Space Res. 41, 318).
 */
export const BOW_WAVE_NOSE_AU = 230;
export const bowWaveAt: SkyFunction = (toward) =>
  bendFlow(toward, plainHeliopause(toward) * (BOW_WAVE_NOSE_AU / PLAIN_NOSE_AU));

/**
 * How far down the tail IBEX could follow the heliopause, 350 au give or take 50 (Reisenfeld et
 * al. 2021). What it looks like further out is not known.
 */
export const TAIL_SEEN_AU = 350;

export type HeliosphereRegion = 'solar-wind' | 'heliosheath' | 'interstellar';

/**
 * Which side of the edges a probe is on. The Voyagers go by the day they crossed. For others the
 * closest crossing seen so far is taken as the edge, so the answer is safe only well inside it.
 */
export function regionOf(probe: string, tdb: number, distanceAu: number): HeliosphereRegion {
  const own = crossings.filter((crossing) => crossing.probe === probe);
  if (own.length > 0) {
    const passed = own.filter((crossing) => tdb >= crossing.tdb).length;
    return (['solar-wind', 'heliosheath', 'interstellar'] as const)[passed];
  }
  return distanceAu < 83.7 ? 'solar-wind' : distanceAu < 119 ? 'heliosheath' : 'interstellar';
}
