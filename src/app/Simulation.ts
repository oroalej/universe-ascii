import { BodyViews } from '@/app/BodyViews.ts';
import { type CameraPose, CameraRig, sunlitYaw } from '@/app/CameraRig.ts';
import { SimulationClock } from '@/app/SimulationClock.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import type { EphemerisManifest } from '@/core/ephemeris/manifest.ts';
import { SolarSystem, SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import { identity } from '@/core/math/mat3.ts';
import { copy, dot, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';

export const FIELD_OF_VIEW = 45;
/** Radians above the ecliptic for close-ups. */
const DEFAULT_PITCH = 0.28;
const RINGED_PITCH = 0.48;
/** Text readouts refresh this often; the scene itself runs at full frame rate. */
const NOTIFY_SECONDS = 0.2;
export const OVERVIEW = { yaw: -1.9, pitch: 0.62, distance: 6.2 * AU_KM };

/** The mutable, per-frame half of the app. React state only holds settings and selections. */
export class Simulation {
  readonly store: EphemerisStore;
  readonly system: SolarSystem;
  readonly snapshot: SystemSnapshot;
  readonly clock: SimulationClock;
  readonly rig = new CameraRig('sun', OVERVIEW);
  readonly views = new BodyViews();
  /** Width over height of the canvas, kept current by the scene. */
  aspect = 1;
  /** DOM nodes of the on-screen names, positioned by the scene every frame. */
  readonly labels = new Map<string, HTMLElement>();
  /** Copies the current frame as text. Set by the renderer while it is mounted. */
  captureText: (() => string) | null = null;

  private readonly listeners = new Set<() => void>();
  private version = 0;
  private sinceNotify = 0;

  private constructor(store: EphemerisStore) {
    this.store = store;
    this.system = new SolarSystem(store);
    this.snapshot = new SystemSnapshot(this.system);
    this.clock = new SimulationClock(store.start, store.end);
  }

  /** Loads what the first frame needs. Asteroid and comet orbits follow in the background. */
  static async create(startTdb: number | null): Promise<Simulation> {
    const manifest = await fetchJson<EphemerisManifest>(dataUrl('ephemeris/manifest.json'));
    const store = new EphemerisStore(manifest, (file) => fetchBinary(dataUrl(`ephemeris/${file}`)));
    const simulation = new Simulation(store);
    if (startTdb !== null) simulation.clock.set(startTdb);
    await store.loadPlanets(simulation.clock.tdb);
    store.loadSmallBodies().catch((error: unknown) => {
      console.warn('Asteroid and comet orbits did not load', error);
    });
    simulation.refresh();
    return simulation;
  }

  readonly locate = (id: string, out: Vec3): boolean => {
    const view = this.views.get(id);
    if (!view?.available) return false;
    copy(out, view.position);
    return true;
  };

  /** One frame: time, then positions, then the camera. */
  tick(realSeconds: number): void {
    // A date whose data is still downloading holds the clock instead of losing every planet.
    if (this.store.hasPlanets(this.clock.tdb)) this.clock.advance(realSeconds);
    this.store.prefetch(this.clock.tdb);
    // Have the next chunk ready about 20 real seconds before the clock gets there.
    this.store.prefetch(this.clock.tdb + (this.clock.rate * 20) / 86_400);
    this.refresh();
    this.rig.update(realSeconds, this.locate);
    this.sinceNotify += realSeconds;
    if (this.sinceNotify >= NOTIFY_SECONDS) this.notify();
  }

  private refresh(): void {
    // While data is loading, keep showing the last complete instant.
    if (!this.store.hasPlanets(this.clock.tdb)) return;
    this.snapshot.update(this.clock.tdb);
    this.views.updatePositions(this.snapshot);
  }

  /** Flies to a body. Anything not given in `pose` gets a sunlit, full-frame default. */
  flyTo(id: string, pose: Partial<CameraPose> = {}): void {
    const body = bodyById(id);
    if (!body) return;
    const view = this.views.get(id);
    const sun = this.views.get('sun');
    const radius = body.radius.equatorial;
    const { rings } = body.appearance;
    const extent = Math.max(radius, rings?.texture ? rings.outerRadius * 0.75 : 0);
    const sunlit = view && sun && id !== 'sun' ? sunlitYaw(view.position, sun.position) : undefined;
    this.rig.flyTo(id, radius * 1.15, {
      distance: this.fitDistance(extent * (id === 'sun' ? 6 : 4.2)),
      yaw: sunlit,
      pitch: rings?.texture ? RINGED_PITCH * this.litRingSide(body) : DEFAULT_PITCH,
      ...pose,
    });
  }

  /** The field of view is vertical, so a tall, narrow screen has to step back to fit the same width. */
  fitDistance(distance: number): number {
    return distance * Math.max(1, 1.15 / this.aspect);
  }

  /** 1 when the Sun lights the ecliptic-north face of a body's rings, -1 for the south face. */
  private litRingSide(body: BodyDefinition): number {
    const own = this.snapshot.get(body.id);
    const sun = this.snapshot.get('sun');
    if (!own || !sun || !body.rotation) return 1;
    const m = bodyToIcrf(body.rotation, this.snapshot.tdb, identity());
    const toSun = sub([0, 0, 0], sun.position, own.position);
    return dot([m[2], m[5], m[8]], toSun) >= 0 ? 1 : -1;
  }

  /** For `useSyncExternalStore`: the interface re-reads live values when `version` changes. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly getVersion = (): number => this.version;

  /** Call after changing the clock from the interface, so the change shows at once. */
  notify(): void {
    this.version++;
    this.sinceNotify = 0;
    for (const listener of this.listeners) listener();
  }
}
