import { bodies, bodyById, gmOf, moonsOf, systemGm } from '@/core/bodies/index.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { satelliteSources } from '@/core/ephemeris/satellites/index.ts';
import { spacecraftSources } from '@/core/ephemeris/spacecraft/index.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { addScaled } from '@/core/math/vec3.ts';

/**
 * Systems whose DE440 track follows the common centre of mass of planet and moons.
 * DE440's own Mercury and Venus barycentres coincide with the planets.
 */
const BARYCENTER_TRACK: Readonly<Record<string, string>> = {
  earth: 'earth-moon-barycenter',
  mars: 'mars-barycenter',
  jupiter: 'jupiter-barycenter',
  saturn: 'saturn-barycenter',
  uranus: 'uranus-barycenter',
  neptune: 'neptune-barycenter',
  pluto: 'pluto-barycenter',
};

/**
 * Combines every trajectory source into one consistent set of states relative to
 * the solar system barycentre.
 */
export class SolarSystem {
  readonly store: EphemerisStore;
  private readonly scratch = createState();

  constructor(store: EphemerisStore) {
    this.store = store;
  }

  /** State of a moon or satellite relative to its planet's centre. */
  private satelliteState(id: string, tdb: number, out: StateVector): boolean {
    if (id === 'moon') return this.store.stateAt('moon', tdb, out);
    return (satelliteSources[id] ?? spacecraftSources[id])?.stateAt(tdb, out) ?? false;
  }

  /**
   * State of a planetary system's centre of mass, or of the body itself when it has no
   * barycentre track. Smooth on the scale of moon orbits, so it suits orbit lines and trails.
   */
  barycenterStateAt(id: string, tdb: number, out: StateVector): boolean {
    return this.store.stateAt(BARYCENTER_TRACK[id] ?? id, tdb, out);
  }

  /** State of the centre of a body, relative to the solar system barycentre. */
  stateAt(id: string, tdb: number, out: StateVector): boolean {
    const body = bodyById(id);
    if (!body) return false;
    if (body.parent && (body.kind === 'moon' || body.spacecraft?.realm === 'earth')) {
      if (!this.stateAt(body.parent, tdb, out)) return false;
      const relative = createState();
      if (!this.satelliteState(id, tdb, relative)) return false;
      addState(out, relative, 1);
      return true;
    }
    if (!this.barycenterStateAt(id, tdb, out)) return false;
    if (id in BARYCENTER_TRACK) this.removeMoonPull(id, tdb, out);
    return true;
  }

  /** Steps from the centre of mass to the planet: r_planet = r_bary - sum(GM_i r_i) / GM_system. */
  private removeMoonPull(id: string, tdb: number, out: StateVector): void {
    const total = systemGm(id);
    for (const moon of moonsOf(id)) {
      const gm = gmOf(moon.id);
      if (gm > 0 && this.satelliteState(moon.id, tdb, this.scratch)) {
        addState(out, this.scratch, -gm / total);
      }
    }
  }
}

function addState(out: StateVector, other: StateVector, factor: number): void {
  addScaled(out.position, out.position, other.position, factor);
  addScaled(out.velocity, out.velocity, other.velocity, factor);
}

/** States of every body at one instant, reused from frame to frame. */
export class SystemSnapshot {
  tdb = Number.NaN;
  private readonly states = new Map<string, StateVector>();
  private readonly available = new Set<string>();
  private revision = -1;
  private readonly system: SolarSystem;

  constructor(system: SolarSystem) {
    this.system = system;
    for (const body of bodies) this.states.set(body.id, createState());
  }

  update(tdb: number): void {
    const { revision } = this.system.store;
    if (tdb === this.tdb && revision === this.revision) return;
    this.tdb = tdb;
    this.revision = revision;
    this.available.clear();
    for (const [id, state] of this.states) {
      if (this.system.stateAt(id, tdb, state)) this.available.add(id);
    }
  }

  /** Undefined when there is no trustworthy position for this date. */
  get(id: string): StateVector | undefined {
    return this.available.has(id) ? this.states.get(id) : undefined;
  }
}
