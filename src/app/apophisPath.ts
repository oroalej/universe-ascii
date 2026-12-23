import type { Simulation } from '@/app/Simulation.ts';
import { FLYBY } from '@/core/apophis/flyby.ts';
import { GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { addScaled, type Vec3, sub } from '@/core/math/vec3.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';

/** The path of Apophis past the Earth, from the positions of JPL. On ecliptic axes, km. */
export interface ApophisPath {
  /** Days from the closest approach, and where it is then from the middle of the Earth. */
  days: readonly number[];
  places: readonly Vec3[];
  /** Where it would be if the Earth had not pulled at it from three days before on. */
  straight: (days: number) => Vec3;
  /** Its orbit around the Sun, 100 days before and after. */
  before: OsculatingOrbit;
  after: OsculatingOrbit;
}

/** Days before and after, and how close together the steps are in the middle. */
const SPAN = { days: 12, middle: 0.02, steps: 560 };
const FREE = -3;
const SETTLED = 100;

let known: ApophisPath | null = null;

/** Null while the positions are loading. */
export function apophisPath({ system }: Simulation): ApophisPath | null {
  if (known) return known;
  const relative = (days: number, to: string) => {
    const [own, other] = [createState(), createState()];
    const tdb = FLYBY.closest + days;
    if (!system.stateAt('apophis', tdb, own) || !system.stateAt(to, tdb, other)) return null;
    const way = (a: Vec3, b: Vec3): Vec3 =>
      apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], a, b));
    return {
      position: way(own.position, other.position),
      velocity: way(own.velocity, other.velocity),
    };
  };
  const orbit = (days: number) => {
    const state = relative(days, 'sun');
    return state && osculatingOrbit(state, GM_SUN);
  };
  const { days: most, middle, steps } = SPAN;
  const reach = Math.asinh(most / middle);
  const days = Array.from(
    { length: steps + 1 },
    (_, i) => middle * Math.sinh(reach * ((2 * i) / steps - 1)),
  );
  const states = days.map((day) => relative(day, 'earth'));
  const [free, before, after] = [relative(FREE, 'earth'), orbit(-SETTLED), orbit(SETTLED)];
  if (!free || !before || !after || states.includes(null)) return null;
  known = {
    ...{ days, places: states.map((state) => state!.position), before, after },
    straight: (day) =>
      addScaled([0, 0, 0], free.position, free.velocity, (day - FREE) * SECONDS_PER_DAY),
  };
  return known;
}
