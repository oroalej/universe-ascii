/** Orbits of man-made satellites, relative to the centre of the Earth. */
import { satellites } from '@/core/bodies/catalog/satellites.ts';
import type { StateVector, TrajectorySource } from '@/core/ephemeris/types.ts';
import { calendarToTdb, utcMsToTdb } from '@/core/time/index.ts';
import elements from './elements.json' with { type: 'json' };
import { type MeanElements, Sgp4Orbit } from './Sgp4Orbit.ts';

const ELEMENTS: Readonly<Record<string, MeanElements>> = elements;

/**
 * NASA plans to bring the space station down early in 2031. By then every other orbit here is a
 * guess as well.
 */
const LAST_SHOWN = calendarToTdb(2031, 1, 1);

/** An orbit that starts with the launch. */
class Mission implements TrajectorySource {
  private readonly orbit: Sgp4Orbit;
  private readonly launched: number;

  constructor(orbit: Sgp4Orbit, launched: number) {
    this.orbit = orbit;
    this.launched = launched;
  }

  stateAt(tdb: number, out: StateVector): boolean {
    return tdb >= this.launched && tdb < LAST_SHOWN && this.orbit.stateAt(tdb, out);
  }
}

/** Keyed by body id, for example `iss`. */
export const spacecraftSources: Readonly<Record<string, TrajectorySource>> = Object.fromEntries(
  satellites.map(({ id, spacecraft: details }) => [
    id,
    new Mission(
      new Sgp4Orbit(ELEMENTS[id]),
      utcMsToTdb(Date.parse(details?.launched ?? ELEMENTS[id].epoch)),
    ),
  ]),
);

/** Zero for spacecraft that do not circle the Earth. */
export const revolutionsPerDay = (id: string): number => ELEMENTS[id]?.meanMotion ?? 0;

/** When the orbit of a satellite was measured, TDB days since J2000. */
export const measuredAt = (id: string): number => utcMsToTdb(Date.parse(ELEMENTS[id].epoch));
