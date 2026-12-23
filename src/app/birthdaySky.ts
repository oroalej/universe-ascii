import type { Simulation } from '@/app/Simulation.ts';
import { type EclipsesAround, eclipsesAround } from '@/core/birthday/eclipses.ts';
import { type Horizon, horizonAt } from '@/core/birthday/horizon.ts';
import {
  type DatedPhase,
  type MoonPhase,
  moonPhaseAt,
  phasesAround,
} from '@/core/birthday/moonPhase.ts';
import { type InSky, skyAt } from '@/core/birthday/sky.ts';

/** Everything about the sky at the moment somebody was born. */
export interface BirthSky {
  wanderers: InSky[];
  moon: MoonPhase;
  phases: DatedPhase[];
  eclipses: EclipsesAround | null;
  /** Null until the city is known. */
  horizon: Horizon | null;
}

let known: { key: string; sky: BirthSky } | null = null;

/** Worked out once for each birthday. Null while the positions for the date are loading. */
export function birthSky({ birthday, system, eclipses }: Simulation): BirthSky | null {
  const { birth, story } = birthday;
  const { born } = story;
  const key = `${born} ${birth.city?.id}`;
  if (known?.key === key) return known.sky;
  const wanderers = skyAt(system, born);
  const moon = moonPhaseAt(system, born);
  if (!wanderers || !moon) return null;
  const sky: BirthSky = {
    ...{ wanderers, moon, phases: phasesAround(system, born) },
    eclipses: eclipsesAround(eclipses.shadow, born),
    horizon: birth.city && horizonAt(birth.city, born, wanderers),
  };
  // Half a year around the date may reach into positions that are still on their way.
  if (sky.eclipses) known = { key, sky };
  return sky;
}
