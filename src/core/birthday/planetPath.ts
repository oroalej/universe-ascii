import { type OtherPlanet, YEARS_IN_DAYS } from '@/core/birthday/ages.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';

/** Places per turn around the Sun, and the longest time between two, days. */
const PER_TURN = 56;
const LONGEST_STEP = 40;

/** Where another planet was during somebody's life, for drawing its way. */
export class PlanetPath {
  readonly step: number;
  readonly count: number;
  known = 0;
  /** From the centre of mass of the solar system, ecliptic axes, km. */
  readonly places: Float32Array;

  constructor(
    private readonly system: SolarSystem,
    readonly id: OtherPlanet,
    private readonly born: number,
    until: number,
  ) {
    this.step = Math.min(LONGEST_STEP, YEARS_IN_DAYS[id] / PER_TURN);
    this.count = Math.max(1, Math.ceil((until - born) / this.step)) + 1;
    this.places = new Float32Array(this.count * 3);
  }

  get complete(): boolean {
    return this.known === this.count;
  }

  /** Works out some more places. False when the positions for them are not there yet. */
  extend(places: number): boolean {
    const state = createState();
    const end = Math.min(this.count, this.known + places);
    for (; this.known < end; this.known++) {
      const tdb = this.born + this.known * this.step;
      if (!this.system.barycenterStateAt(this.id, tdb, state)) return false;
      this.places.set(apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position), this.known * 3);
    }
    return true;
  }
}
