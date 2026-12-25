import { APOPHIS_PATH, locateApophisPath } from '@/app/apophis.ts';
import { ApophisTime } from '@/app/ApophisTime.ts';
import { AuroraModel } from '@/app/AuroraModel.ts';
import { Cosmos } from '@/app/Cosmos.ts';
import { EclipseModel } from '@/app/EclipseModel.ts';
import { GALAXY_CENTER, galaxyPlace } from '@/app/galaxy.ts';
import { BIRTHDAY_PATH, locateBirthdayPath } from '@/app/birthday.ts';
import { BirthdayTime } from '@/app/BirthdayTime.ts';
import { BodyViews } from '@/app/BodyViews.ts';
import { COLLISION_PLACE, type CollisionView, locateCollision } from '@/app/collisions/index.ts';
import { CollisionTime } from '@/app/CollisionTime.ts';
import { CameraRig } from '@/app/CameraRig.ts';
import type { ClockStory } from '@/app/ClockStory.ts';
import { FALL_PLACE, FALL_POSITION, type FallPicture, FallStage } from '@/app/fall.ts';
import { FallTime } from '@/app/FallTime.ts';
import { FarTime } from '@/app/FarTime.ts';
import { HOST_PLACE, KILONOVA_PLACE, locateKilonova } from '@/app/kilonova.ts';
import { KilonovaTime } from '@/app/KilonovaTime.ts';
import { MEETING_PLACE, MEETING_POSITION } from '@/app/meeting.ts';
import { MeetingTime } from '@/app/MeetingTime.ts';
import { MERGER_PLACE } from '@/app/merger.ts';
import { locatePivot, TrojanModel } from '@/app/lagrange.ts';
import { RadiationModel } from '@/app/radiation.ts';
import { Navigator } from '@/app/Navigator.ts';
import { OVERVIEW } from '@/app/poses.ts';
import { locateVoyage, VOYAGE_PLACE } from '@/app/voyage.ts';
import { VoyageTime } from '@/app/VoyageTime.ts';
import { locateTrip, TRIP_PLACE } from '@/app/trip.ts';
import { TripTime } from '@/app/TripTime.ts';
import { locateReach } from '@/app/reach.ts';
import type { ReachView } from '@/app/reach.ts';
import { ReachTime } from '@/app/ReachTime.ts';
import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import { MergerTime } from '@/app/MergerTime.ts';
import { MissionCamera } from '@/app/MissionCamera.ts';
import { MissionFlight } from '@/app/MissionFlight.ts';
import { MissionTime } from '@/app/MissionTime.ts';
import type { LifeView } from '@/app/life.ts';
import { LifeTime } from '@/app/LifeTime.ts';
import { EARTH_PLACE, type EarthView, locateEarth } from '@/app/earthPast.ts';
import { EarthTime } from '@/app/EarthTime.ts';
import { locateMoonStory, MOON_PLACE, type MoonView } from '@/app/moonStory.ts';
import { MoonTime } from '@/app/MoonTime.ts';
import { locateTide, TIDE_PLACE, type TideView } from '@/app/tides.ts';
import { TideTime } from '@/app/TideTime.ts';
import { locateVisitorPlace, VISITOR_PLACE } from '@/app/visitors.ts';
import { VisitorTime } from '@/app/VisitorTime.ts';
import type { PathView } from '@/app/paths.ts';
import { SimulationClock } from '@/app/SimulationClock.ts';
import type { TimeControl } from '@/app/TimeControl.ts';
import { locateSize, SizeTour, SizeViews } from '@/app/sizes.ts';
import {
  DRIFT_SPEEDS,
  LIFE_SPEEDS,
  FLASH_SPEEDS,
  CORE_SPEEDS,
  SPIRAL_SPEEDS,
  GALAXY_SPEEDS,
  MERGER_SPEEDS,
  type Speed,
  SPEEDS,
} from '@/app/speeds.ts';
import { StarViews } from '@/app/StarViews.ts';
import { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { FIRST_WAVE_POSITION } from '@/core/gravity/firstWave.ts';
import type { EphemerisManifest } from '@/core/ephemeris/manifest.ts';
import { SolarSystem, SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import { copy, type Vec3 } from '@/core/math/vec3.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';

/** Text readouts refresh this often; the scene itself runs at full frame rate. */
const NOTIFY_SECONDS = 0.2;
const MINUTE = 1 / 1440;

/** The mutable, per-frame half of the app. React state only holds settings and selections. */
export class Simulation {
  readonly store: EphemerisStore;
  readonly system: SolarSystem;
  readonly snapshot: SystemSnapshot;
  readonly clock: SimulationClock;
  readonly rig = new CameraRig('sun', OVERVIEW);
  /** Sends the camera to other places. */
  readonly navigator = new Navigator(this);
  readonly views = new BodyViews();
  /** Everything around other stars. */
  readonly starViews = new StarViews();
  /** The line-up of sizes, and the tour along it. */
  readonly sizeViews = new SizeViews();
  readonly sizeTour = new SizeTour();
  /** Everything beyond those. */
  readonly cosmos = new Cosmos();
  /** Time on the map of nearby stars. */
  readonly drift = FarTime.nearbyStars(!prefersReducedMotion());
  /** Time in the view of the whole Milky Way. */
  readonly galaxyTime = FarTime.galaxy(!prefersReducedMotion());
  /** Time in the view of the gas around its centre. */
  readonly coreTime = FarTime.core(!prefersReducedMotion());
  /** The time of the gas that streams past the black hole. */
  readonly spiralTime = FarTime.spiral(!prefersReducedMotion());
  /** Time while the two black holes of the first gravitational wave collide. */
  readonly mergerTime = new MergerTime(!prefersReducedMotion());
  /** Where the story of the Milky Way and Andromeda has got to. */
  readonly meetingTime = new MeetingTime(!prefersReducedMotion());
  /** The story of two neutron stars that collide. */
  readonly kilonova = new KilonovaTime(!prefersReducedMotion());
  /** Where the story of the Sun's life has got to. */
  readonly life = new LifeTime(!prefersReducedMotion());
  /** What that looks like from the camera. Kept current by the scene, and null outside the story. */
  lifeView: LifeView | null = null;
  /** Places along the path of the mission that is replayed, relative to the camera, by their names. */
  missionMarks: ReadonlyMap<string, Readonly<Vec3>> | null = null;
  /** Where the replay of a space mission has got to, where its craft are, and who films them. */
  readonly mission = new MissionTime(!prefersReducedMotion());
  readonly flight = new MissionFlight(this);
  readonly missionCamera = new MissionCamera(this);
  /** The story of somebody's birthday, and of the way since then. */
  readonly birthday: BirthdayTime;
  /** The trip through space that shows how large it is. */
  readonly trip: TripTime;
  /** The story of what came by from other stars. */
  readonly visitors = new VisitorTime(!prefersReducedMotion());
  /** The story of the asteroid Apophis, which passes the Earth in 2029. */
  readonly apophis = new ApophisTime(!prefersReducedMotion());
  /** The story of how the Milky Way, the Sun and the planets move through space. */
  readonly voyage = new VoyageTime(!prefersReducedMotion());
  /** Where the story of how far our light and our radio get is, and what that looks like from the camera. */
  readonly reach = new ReachTime(!prefersReducedMotion());
  reachView: ReachView | null = null;
  /** The story of your fall into a black hole. */
  readonly fallTime = new FallTime(!prefersReducedMotion());
  readonly fallStage = new FallStage();
  /** What that looks like from the camera, kept current by the scene. Null from elsewhere. */
  fallPicture: FallPicture | null = null;
  /** The story of the Moon. */
  readonly moonTime = new MoonTime(!prefersReducedMotion());
  /** What that looks like from the camera, kept current by the scene. Null from elsewhere. */
  moonView: MoonView | null = null;
  /** The story of a star or a moon that is torn apart. */
  readonly tides = new TideTime(!prefersReducedMotion());
  /** What that looks like from the camera, kept current by the scene. Null from elsewhere. */
  tideView: TideView | null = null;
  /** The story of a comet or a spacecraft that hits something. */
  readonly collision = new CollisionTime(!prefersReducedMotion());
  /** What that looks like from the camera, kept current by the scene. Null from elsewhere. */
  collisionView: CollisionView | null = null;
  /** The story of the Earth. */
  readonly earth = new EarthTime(!prefersReducedMotion());
  /** What that looks like from the camera, kept current by the scene. Null from elsewhere. */
  earthView: EarthView | null = null;
  readonly aurora = new AuroraModel();
  readonly radiation = new RadiationModel(this.aurora);
  readonly trojans = new TrojanModel();
  readonly eclipses: EclipseModel;
  /** Width over height of the canvas, kept current by the scene. */
  aspect = 1;
  /** The same for what the panels at the sides leave free, whether they are open or not. */
  free = Infinity;
  /** Angle of the smallest mark on the screen, in the middle of the picture, radians. Kept current by the scene. */
  markAngle = 1e-3;
  /** DOM nodes of the on-screen names, positioned by the scene every frame. */
  readonly labels = new Map<string, HTMLElement>();
  /** What the motion trails show this frame; null while they are off. Kept current by the scene. */
  paths: PathView | null = null;
  /** Copies the current frame as text. Set by the renderer while it is mounted. */
  captureText: (() => string) | null = null;
  /** The nebula, galaxy or other distant place at a point on the screen. Set by the scene. */
  pickPlace: ((x: number, y: number) => string | null) | null = null;

  private readonly listeners = new Set<() => void>();
  private version = 0;
  private sinceNotify = 0;

  private constructor(store: EphemerisStore) {
    this.store = store;
    this.system = new SolarSystem(store);
    this.snapshot = new SystemSnapshot(this.system);
    this.birthday = new BirthdayTime(this.system, !prefersReducedMotion());
    this.trip = new TripTime(this.system, !prefersReducedMotion());
    this.eclipses = new EclipseModel(this.system);
    // The data starts at midnight TDB, which is still the last minute of 1799 in UTC.
    this.clock = new SimulationClock(store.start + 2 * MINUTE, store.end);
  }

  /** Loads what the first frame needs. `tick` fetches asteroid and comet orbits after that. */
  static async create(startTdb: number | null): Promise<Simulation> {
    const manifest = await fetchJson<EphemerisManifest>(dataUrl('ephemeris/manifest.json'));
    const store = new EphemerisStore(manifest, (file) => fetchBinary(dataUrl(`ephemeris/${file}`)));
    const simulation = new Simulation(store);
    if (startTdb !== null) simulation.clock.set(startTdb);
    await store.loadPlanets(simulation.clock.tdb);
    simulation.refresh();
    return simulation;
  }

  /**
   * What the time bar controls: the clock, the replay of a space mission, the thousands of years on the map of
   * stars, the millions of years in which the Galaxy turns, the billions that the Sun lives or that Andromeda takes
   * to get here, the last second before two black holes collide, the story of two neutron stars, your fall into a
   * black hole, the story of a birthday, of a trip, of Apophis, of our way through space, of visitors from other stars, of the Earth, of a
   * collision or of something that is torn apart, or that of our light and our radio.
   */
  get time(): { control: TimeControl; speeds: readonly Speed[] } {
    if (this.mission.active) return { control: this.mission, speeds: LIFE_SPEEDS };
    if (this.life.active) return { control: this.life, speeds: LIFE_SPEEDS };
    if (this.moonTime.active) return { control: this.moonTime, speeds: LIFE_SPEEDS };
    if (this.meetingTime.active) return { control: this.meetingTime, speeds: LIFE_SPEEDS };
    if (this.kilonova.active) return { control: this.kilonova, speeds: LIFE_SPEEDS };
    if (this.tides.active) return { control: this.tides, speeds: LIFE_SPEEDS };
    if (this.earth.active) return { control: this.earth, speeds: LIFE_SPEEDS };
    if (this.collision.active) return { control: this.collision, speeds: LIFE_SPEEDS };
    if (this.birthday.active) return { control: this.birthday, speeds: LIFE_SPEEDS };
    if (this.trip.active) return { control: this.trip, speeds: LIFE_SPEEDS };
    if (this.visitors.active) return { control: this.visitors, speeds: LIFE_SPEEDS };
    if (this.apophis.active) return { control: this.apophis, speeds: LIFE_SPEEDS };
    if (this.voyage.active) return { control: this.voyage, speeds: LIFE_SPEEDS };
    if (this.fallTime.active) return { control: this.fallTime, speeds: LIFE_SPEEDS };
    if (this.reach.active) {
      const speeds = this.reach.id === 'flash' ? FLASH_SPEEDS : LIFE_SPEEDS;
      return { control: this.reach, speeds };
    }
    if (this.drift.active) return { control: this.drift, speeds: DRIFT_SPEEDS };
    if (this.mergerTime.active) return { control: this.mergerTime, speeds: MERGER_SPEEDS };
    if (this.galaxyTime.active) return { control: this.galaxyTime, speeds: GALAXY_SPEEDS };
    if (this.coreTime.active) return { control: this.coreTime, speeds: CORE_SPEEDS };
    if (this.spiralTime.active) return { control: this.spiralTime, speeds: SPIRAL_SPEEDS };
    return { control: this.clock, speeds: SPEEDS };
  }

  /** The story that sets the clock of the solar system at the moment. */
  get clockStory(): ClockStory | null {
    const { birthday, trip, apophis, visitors, collision, voyage } = this;
    const stories = [birthday, trip, apophis, visitors, collision, voyage];
    return stories.find(({ active }) => active) ?? null;
  }

  readonly locate = (id: string, out: Vec3): boolean => {
    if (id === GALAXY_CENTER) {
      copy(out, galaxyPlace(this));
      return true;
    }
    if (id === MERGER_PLACE) {
      copy(out, FIRST_WAVE_POSITION);
      return true;
    }
    if (id === MEETING_PLACE) {
      copy(out, MEETING_POSITION);
      return true;
    }
    const pivot = locatePivot(this, id, out);
    if (pivot !== null) return pivot;
    if (id === BIRTHDAY_PATH) return locateBirthdayPath(this, out);
    if (id === TRIP_PLACE) return locateTrip(this, out);
    if (id === VISITOR_PLACE) return locateVisitorPlace(this, out);
    if (id === APOPHIS_PATH) return locateApophisPath(this, out);
    if (id === VOYAGE_PLACE) return locateVoyage(this, out);
    if (id === FALL_PLACE) {
      copy(out, FALL_POSITION);
      return true;
    }
    if (id === KILONOVA_PLACE || id === HOST_PLACE) {
      locateKilonova(this, id, out);
      return true;
    }
    if (locateReach(this, id, out)) return true;
    if (id === TIDE_PLACE) {
      locateTide(this.tides, this.rig.yaw, out);
      return true;
    }
    if (id === COLLISION_PLACE) return locateCollision(this, out);
    if (id === EARTH_PLACE) {
      locateEarth(this.earth, out);
      return true;
    }
    if (id === MOON_PLACE) {
      locateMoonStory(this.moonTime, out);
      return true;
    }
    const place = starPlace(id);
    if (place) {
      this.starViews.locate(place, this.clock.tdb, out);
      return true;
    }
    const size = sizeEntry(id);
    if (size) {
      locateSize(size, out);
      return true;
    }
    const cosmic = this.cosmos.place(id);
    if (cosmic) {
      copy(out, cosmic.position);
      return true;
    }
    if (this.flight.locate(id, out)) return true;
    const view = this.views.get(id);
    if (!view?.available) return false;
    copy(out, view.position);
    return true;
  };

  /** One frame: time, then positions, then the camera. */
  tick(realSeconds: number): void {
    // A date whose data is still downloading holds the clock instead of losing every planet.
    // Some stories and the replay of a mission set the clock by themselves.
    const told = this.clockStory !== null || this.mission.active;
    if (this.store.hasPlanets(this.clock.tdb) && !told) this.clock.advance(realSeconds);
    this.store.prefetch(this.clock.tdb);
    // Have the next chunk ready about 20 real seconds before the clock gets there.
    this.store.prefetch(this.clock.tdb + (this.clock.rate * 20) / 86_400);
    this.store.prefetchPaths();
    this.refresh();
    this.navigator.update(realSeconds);
    this.sinceNotify += realSeconds;
    if (this.sinceNotify >= NOTIFY_SECONDS) this.notify();
  }

  /** Brings all positions to the date on the clock. */
  refresh(): void {
    // While data is loading, keep showing the last complete instant.
    if (!this.store.hasPlanets(this.clock.tdb)) return;
    this.snapshot.update(this.clock.tdb);
    this.views.updatePositions(this.snapshot);
    this.flight.updatePositions();
  }

  /** The field of view is vertical, so a tall, narrow screen has to step back to fit the same width. */
  fitDistance(distance: number): number {
    return distance * this.narrowness;
  }

  /** Same for what must not end behind the panels at the sides. */
  fitBetween(distance: number): number {
    return distance * Math.max(this.narrowness, 1.06 / this.free);
  }

  /** Same for the overviews, where the orbits may run off the sides: half way keeps planets apart. */
  fitOverview(distance: number): number {
    return distance * Math.sqrt(this.narrowness);
  }

  private get narrowness(): number {
    return Math.max(1, 1.15 / this.aspect);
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
