import type { Simulation } from '@/app/Simulation.ts';
import { civilAt, wholeYears } from '@/core/birthday/localTime.ts';
import { tdbToUtcMs } from '@/core/time/index.ts';

/** How old somebody is on a date, by the calendar of the city they were born in. */
export function ageAt({ birthday }: Simulation, tdb: number): number {
  const { birth, story } = birthday;
  const zone = birth.city?.zone ?? 'UTC';
  const born = civilAt(birth.utcMs, zone);
  return Math.max(0, wholeYears(born, civilAt(tdbToUtcMs(Math.max(tdb, story.born)), zone)));
}
