import { bodies, bodyById, gmOf, moonsOf, systemGm } from '@/core/bodies/index.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { satelliteSources } from '@/core/ephemeris/satellites/index.ts';
import { spacecraftSources } from '@/core/ephemeris/spacecraft/index.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { add, addScaled, copy, type Vec3 } from '@/core/math/vec3.ts';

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
  /** Of the moons and satellites around their planets, for `statesAt`. */
  private readonly around = new Map<string, StateVector>();
  private readonly found = new Set<string>();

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
    if (body.parent && circlesPlanet(id)) {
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

  /**
   * The same as `stateAt` for many bodies at one instant. The theories of the moons take most of the
   * work, and a planet needs those of all its moons, so each one is only worked out once.
   * @param states written for every body in it; planets come before their moons
   * @param available the bodies with a position at that date
   */
  statesAt(tdb: number, states: ReadonlyMap<string, StateVector>, available: Set<string>): void {
    available.clear();
    this.found.clear();
    for (const id of states.keys()) {
      if (!circlesPlanet(id)) continue;
      let state = this.around.get(id);
      if (!state) this.around.set(id, (state = createState()));
      if (this.satelliteState(id, tdb, state)) this.found.add(id);
    }
    for (const [id, state] of states) {
      if (circlesPlanet(id)) {
        const { parent } = bodyById(id)!;
        if (!available.has(parent!) || !this.found.has(id)) continue;
        const from = states.get(parent!)!;
        copy(state.position, from.position);
        copy(state.velocity, from.velocity);
        addState(state, this.around.get(id)!, 1);
      } else {
        if (!this.barycenterStateAt(id, tdb, state)) continue;
        if (id in BARYCENTER_TRACK) {
          const total = systemGm(id);
          for (const moon of moonsOf(id)) {
            const gm = gmOf(moon.id);
            if (gm > 0 && this.found.has(moon.id)) {
              addState(state, this.around.get(moon.id)!, -gm / total);
            }
          }
        }
      }
      available.add(id);
    }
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

/** Whether its position is known relative to its planet. */
function circlesPlanet(id: string): boolean {
  const body = bodyById(id);
  return !!body?.parent && (body.kind === 'moon' || body.spacecraft?.realm === 'earth');
}

function addState(out: StateVector, other: StateVector, factor: number): void {
  addScaled(out.position, out.position, other.position, factor);
  addScaled(out.velocity, out.velocity, other.velocity, factor);
}

/** Puts planets elsewhere on their orbits, for a story that says so. */
export interface Arrangement {
  /** Changes whenever a planet has a new place. */
  readonly version: number;
  /** How far a planet is from where it really is, with its moons. Undefined for one that stays. */
  shiftOf: (id: string, tdb: number, sun: Readonly<StateVector>) => Readonly<Vec3> | undefined;
  /** Eccentric anomaly of its place, radians. */
  anomalyOf: (id: string) => number | undefined;
}

/** States of every body at one instant, reused from frame to frame. */
export class SystemSnapshot {
  tdb = Number.NaN;
  /** Null shows all planets where they are. */
  arrangement: Arrangement | null = null;
  private arranged: number | null = null;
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
    const arranged = this.arrangement?.version ?? null;
    if (tdb === this.tdb && revision === this.revision && arranged === this.arranged) return;
    this.tdb = tdb;
    this.revision = revision;
    this.arranged = arranged;
    this.system.statesAt(tdb, this.states, this.available);
    this.arrange();
  }

  /** Moves planets, together with everything that circles them. */
  private arrange(): void {
    const { arrangement, tdb } = this;
    const sun = this.get('sun');
    if (!arrangement || !sun) return;
    for (const [id, { position }] of this.states) {
      const shift = arrangement.shiftOf(circlesPlanet(id) ? bodyById(id)!.parent! : id, tdb, sun);
      if (shift) add(position, position, shift);
    }
  }

  /** Undefined when there is no trustworthy position for this date. */
  get(id: string): StateVector | undefined {
    return this.available.has(id) ? this.states.get(id) : undefined;
  }
}
