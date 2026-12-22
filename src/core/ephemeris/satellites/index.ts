/** Planetocentric trajectories of the major moons, relative to the centre of the planet. */
import type { TrajectorySource } from '@/core/ephemeris/types.ts';
import { neptunePlutoSources } from './ellipses.ts';
import { gust86, l12, marsSat, tass17 } from './theories.ts';

export { satelliteModels, type SatelliteModel } from './models.ts';

/** Keyed by moon id, for example `io` or `titan`. */
export const satelliteSources: Readonly<Record<string, TrajectorySource>> = {
  ...marsSat.sources(),
  ...l12.sources(),
  ...tass17.sources(),
  ...gust86.sources(),
  ...neptunePlutoSources,
};
