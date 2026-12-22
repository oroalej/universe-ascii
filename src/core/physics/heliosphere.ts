import { AU_KM, SECONDS_PER_DAY } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { fitOnSky, type SkyFunction, tabulate } from '@/core/math/sky.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';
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
/** The edges move in and out by a few au in the course of the Sun's 11 years. */
const CROSSING_ERROR_AU = 1;
const crossed = (edge: HeliosphereEdge): EdgeSample[] =>
  crossings
    .filter((crossing) => crossing.edge === edge)
    .map(({ toward, au }) => ({ toward: ecliptic(...toward), au, error: CROSSING_ERROR_AU }));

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
 * for the half of the sky around the nose). The size here follows that. Where each ripple sits is
 * not published as numbers, and they come and go, so the pattern is an example, and it is carried
 * on over the other half.
 */
export const RIPPLE_AU = 6;
const WAVES = Array.from({ length: 14 }, (_, i) => {
  // Evenly spread directions, with wavelengths between 23 and 60 degrees.
  const z = 1 - (2 * i + 1) / 14;
  const around = i * 2.399963;
  const flat = Math.sqrt(1 - z * z);
  const crowding = 6 + ((i * 5) % 14) * 0.75;
  return [flat * Math.cos(around), flat * Math.sin(around), z].map((v) => v * crowding) as Vec3;
});

function ripple(toward: Readonly<Vec3>, start: number): number {
  const height = WAVES.reduce((sum, wave, i) => sum + Math.cos(dot(wave, toward) + start * i), 0);
  return RIPPLE_AU * height * Math.sqrt(2 / WAVES.length);
}

/** Bends a plain surface until it passes through what was measured, with ripples on it. */
function measuredEdge(edge: HeliosphereEdge, plain: SkyFunction, start: number): SkyFunction {
  const rippled: SkyFunction = (toward) => plain(toward) + ripple(toward, start);
  const samples = [...crossed(edge), ...sounded[edge]].map(({ toward, au, error }) => ({
    ...{ toward, value: Math.log(au / rippled(toward)), error: error / au },
  }));
  const bend = fitOnSky(samples, { spread: 0.2, reach: 0.8 });
  // As a factor, because the plain heliopause has no end on the far side.
  return tabulate((toward) => {
    const from = plain(toward);
    return Number.isFinite(from) ? (rippled(toward) / from) * Math.exp(bend(toward)) : 1;
  });
}

const shockBend = measuredEdge('termination-shock', plainShock, 1.7);
const heliopauseBend = measuredEdge('heliopause', plainHeliopause, 4.1);

/** Distances from the Sun, au, for a unit vector on `HELIOSPHERE_AXES`. */
export const terminationShockAt: SkyFunction = (toward) => plainShock(toward) * shockBend(toward);
export const heliopauseAt: SkyFunction = (toward) =>
  plainHeliopause(toward) * heliopauseBend(toward);

/** The plain flow of both winds goes around a surface with this distance to its front, au. */
export const FLOW_NOSE_AU = PLAIN_NOSE_AU;

/**
 * Moves a point of that plain flow so that it goes around the measured heliopause instead. The
 * change fades with the distance outside.
 */
export function bendFlow(toward: Readonly<Vec3>, au: number): number {
  const outside = Math.max(1, au / plainHeliopause(toward));
  return au * (1 + (heliopauseBend(toward) - 1) / (outside * outside));
}

/** An estimate from before IBEX found that the Sun is too slow for a true shock, au. */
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
