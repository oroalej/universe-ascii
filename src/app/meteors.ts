import type { Simulation } from '@/app/Simulation.ts';
import { innerView } from '@/app/winds.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  angleFrom,
  hourlyRateAt,
  type MeteorShower,
  nextTimeAt,
  showers,
  solarLongitude,
} from '@/core/physics/meteors.ts';
import { isUncluttered, useSettings } from '@/state/settings.ts';

/** Days before and after the peak in which a stream is drawn at full strength, and fades. */
const NEAR_DAYS = 8;
const FAR_DAYS = 20;

/** How strongly each stream of dust is drawn from where the camera is, in the order of `showers`. */
export function streamStrengths(simulation: Simulation, shown: boolean): number[] {
  const view = shown && !isUncluttered(useSettings.getState()) ? innerView(simulation) : 0;
  const longitude = solarLongitude(simulation.snapshot.tdb);
  return showers.map((shower) => {
    if (view === 0) return 0;
    const days = Math.abs(angleFrom(shower.peak, longitude));
    const near = Math.min(1, Math.max(0, (FAR_DAYS - days) / (FAR_DAYS - NEAR_DAYS)));
    // Some showers go on for weeks around a low peak.
    const share = hourlyRateAt(shower, longitude) / shower.hourlyRate;
    return view * Math.max(near, Math.min(1, share * 2));
  });
}

/** Velocity of the Earth around the Sun, km/s on ecliptic axes. */
export function earthVelocity({ snapshot }: Simulation): Vec3 | null {
  const earth = snapshot.get('earth');
  const sun = snapshot.get('sun');
  if (!earth || !sun) return null;
  return apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], earth.velocity, sun.velocity));
}

export interface UpcomingShower {
  shower: MeteorShower;
  tdb: number;
}

/** Every shower with its next peak, soonest first. A peak stays in the list for half a day. */
export const upcomingShowers = (tdb: number): UpcomingShower[] =>
  showers
    .map((shower) => ({ shower, tdb: nextTimeAt(shower.peak, tdb - 0.5) }))
    .sort((a, b) => a.tdb - b.tdb);

/** Showers that can be seen now, best first. */
export function activeShowers(tdb: number): { shower: MeteorShower; rate: number }[] {
  const longitude = solarLongitude(tdb);
  return showers
    .map((shower) => ({ shower, rate: hourlyRateAt(shower, longitude) }))
    .filter(({ rate }) => rate >= 0.5)
    .sort((a, b) => b.rate - a.rate);
}
