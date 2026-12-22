import { AU_KM, SECONDS_PER_DAY } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { meetingSurface } from '@/core/physics/windFlow.ts';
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

/** Typical speed of the solar wind near the ecliptic, and of the slowed wind outside the shock. */
export const SOLAR_WIND = { speed: 400, slowest: 300, fastest: 800, sheathSpeed: 80 };

/** Where the two Voyagers crossed the edges, au from the Sun. The only direct measurements. */
export const crossings = [
  { probe: 'voyager-1', edge: 'termination-shock', tdb: calendarToTdb(2004, 12, 16), au: 94.0 },
  { probe: 'voyager-2', edge: 'termination-shock', tdb: calendarToTdb(2007, 8, 30), au: 83.7 },
  { probe: 'voyager-1', edge: 'heliopause', tdb: calendarToTdb(2012, 8, 25), au: 121.6 },
  { probe: 'voyager-2', edge: 'heliopause', tdb: calendarToTdb(2018, 11, 5), au: 119.0 },
] as const;

/** Drawn as a sphere half way between the two crossings, au. The real one is a little blunt. */
export const TERMINATION_SHOCK_AU = 88.8;
/**
 * Distance to the front of the heliopause, au: the mean of what the two crossings give for the
 * shape in `heliopauseAt`.
 */
export const HELIOPAUSE_NOSE_AU = 112.1;
/** An estimate from before IBEX found that the Sun is too slow for a true shock, au. */
export const BOW_WAVE_NOSE_AU = 230;

/** Distance from the Sun to the heliopause, au, at an angle from the nose in radians. */
export const heliopauseAt = (angle: number): number => meetingSurface(HELIOPAUSE_NOSE_AU, angle);
export const bowWaveAt = (angle: number): number => meetingSurface(BOW_WAVE_NOSE_AU, angle);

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
