import { AuroraModel } from '@/app/AuroraModel.ts';
import { Cosmos } from '@/app/Cosmos.ts';
import { EclipseModel } from '@/app/EclipseModel.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION } from '@/app/galaxy.ts';
import { BodyViews } from '@/app/BodyViews.ts';
import {
  type CameraPose,
  CameraRig,
  farSeconds,
  MAX_DISTANCE_KM,
  sunlitYaw,
} from '@/app/CameraRig.ts';
import { FarTime } from '@/app/FarTime.ts';
import { MERGER_AXES, MERGER_PLACE, MERGER_ZOOM } from '@/app/merger.ts';
import { MergerTime } from '@/app/MergerTime.ts';
import type { LifeView } from '@/app/life.ts';
import { LifeTime } from '@/app/LifeTime.ts';
import { groundAxes } from '@/app/landings.ts';
import { attitudeOf } from '@/app/attitude.ts';
import { orbitalAxes } from '@/app/orbits.ts';
import type { PathView } from '@/app/paths.ts';
import { SimulationClock, type TimeControl } from '@/app/SimulationClock.ts';
import {
  closestTo,
  LINE_ZOOM_KM,
  locateSize,
  sizePose,
  SizeTour,
  SizeViews,
  stepSeconds,
} from '@/app/sizes.ts';
import {
  DRIFT_SPEEDS,
  GALAXY_SPEEDS,
  LIFE_SPEEDS,
  MERGER_SPEEDS,
  type Speed,
  SPEEDS,
} from '@/app/speeds.ts';
import { radiusOf, starAxes, StarViews, systemExtent } from '@/app/StarViews.ts';
import { bodies, bodyById, isSatellite } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { isDisc, poseOf } from '@/core/cosmos/galaxies.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { pictures, stopAt } from '@/core/cosmos/pictures.ts';
import { bestView, viewAxes } from '@/core/cosmos/sky.ts';
import { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import { FIRST_WAVE_POSITION } from '@/core/gravity/firstWave.ts';
import type { LandingSite } from '@/core/landings/index.ts';
import type { EphemerisManifest } from '@/core/ephemeris/manifest.ts';
import { SolarSystem, SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import { addScaled, copy, distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { apply, applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { sizeEntry, type SizeEntry } from '@/core/sizes/index.ts';
import { type StarPlace, starPlace } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starPosition } from '@/core/stars/position.ts';
import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';

/** Radians above the ecliptic for close-ups. */
const DEFAULT_PITCH = 0.28;
const RINGED_PITCH = 0.48;
/** Text readouts refresh this often; the scene itself runs at full frame rate. */
const NOTIFY_SECONDS = 0.2;
export const OVERVIEW = { yaw: -1.9, pitch: 0.62, distance: 6.2 * AU_KM };

/** The camera stays this many radii away from the centre of every body it passes. */
const CLEARANCE = 1.08;
/** Next to a satellite, which itself flies only a few percent above the ground. */
const LOW_CLEARANCE = 1.004;
/** Closest distance to a spacecraft, and extra room on arrival, km. The smallest is 60 cm wide. */
const SPACECRAFT_ZOOM_KM = { min: 0.0025, room: 0.004 };
/** Views of a satellite from behind and from ahead, on either side, off its line of flight. */
const SATELLITE_YAWS = [Math.PI - 0.7, 0.7 - Math.PI, 0.7, -0.7];
/** In front of the mirror, a little to the side and behind the sunshield. */
const WEBB_VIEW: Readonly<Vec3> = [0.72, 0.42, -0.5];
/** Distance above a landing site, in radii of the body from its centre. */
const SITE_DISTANCE = 2.3;
const MINUTE = 1 / 1440;

/** A place the camera can circle that is not a body. */
export const GALAXY_CENTER = 'galaxy-center';
/** Far enough out to have all of the observable universe in view, km. */
export const EVERYTHING_KM = 75_000 * MPC_KM;
/** From just outside the black hole to the edge of the universe, km. */
const GALAXY_ZOOM = { min: 9 * GRAVITATIONAL_RADIUS_KM, max: EVERYTHING_KM };
/** A little to the side of our own line of sight, for a sense of depth. */
const COSMIC_POSE = { yaw: 0.16, pitch: 0.1 };

/** How far you can back out from another star: all of the map of nearby stars, km. */
const NEIGHBOURHOOD_KM = 120 * LIGHT_YEAR_KM;
/** Trips longer than this leave the solar system, km. */
const FAR_TRIP_KM = 1e12;
/** From behind another star, so that our Sun shines in the sky above it. */
const STAR_POSE = { yaw: Math.PI + 0.22, pitch: 0.34 };

/** What a camera turns with: a place on a body that it stays above, or the way of a probe. */
export interface Anchor {
  body: string;
  /** What yaw and pitch refer to, on ecliptic axes. */
  axes: (tdb: number) => Mat3;
  pose: Pick<CameraPose, 'yaw' | 'pitch'>;
  /** From the centre of the body, in its radii. */
  distance: number;
  /** Speed of the clock once the camera is there. Until then it would swing around too fast. */
  rate?: number;
}

interface Trip {
  id: string;
  pose: PoseRequest;
  instant: boolean;
  /** Set when the camera then turns with a place on the body. */
  anchor: Anchor | null;
}

export type PoseRequest = Partial<CameraPose> | (() => Partial<CameraPose>);

export const prefersReducedMotion = (): boolean =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** The mutable, per-frame half of the app. React state only holds settings and selections. */
export class Simulation {
  readonly store: EphemerisStore;
  readonly system: SolarSystem;
  readonly snapshot: SystemSnapshot;
  readonly clock: SimulationClock;
  readonly rig = new CameraRig('sun', OVERVIEW);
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
  /** Time while the two black holes of the first gravitational wave collide. */
  readonly mergerTime = new MergerTime(!prefersReducedMotion());
  /** Where the story of the Sun's life has got to. */
  readonly life = new LifeTime(!prefersReducedMotion());
  /** What that looks like from the camera. Kept current by the scene, and null outside the story. */
  lifeView: LifeView | null = null;
  readonly aurora = new AuroraModel();
  readonly eclipses: EclipseModel;
  /** Width over height of the canvas, kept current by the scene. */
  aspect = 1;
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
  /** A trip to a body whose position is not known yet, or not known for this date. */
  private waiting: Trip | null = null;
  /** The landing site or the storm that the camera stays above, or the flyby that it turns with. */
  private anchor: Anchor | null = null;
  /** What the clock changes to on arrival, unless somebody picks another speed on the way. */
  private arrival: { rate: number; until: number } | null = null;

  private constructor(store: EphemerisStore) {
    this.store = store;
    this.system = new SolarSystem(store);
    this.snapshot = new SystemSnapshot(this.system);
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
   * What the time bar controls: the clock, the thousands of years on the map of stars, the millions of
   * years in which the Galaxy turns, the billions that the Sun lives, or the last second before two
   * black holes collide.
   */
  get time(): { control: TimeControl; speeds: readonly Speed[] } {
    if (this.life.active) return { control: this.life, speeds: LIFE_SPEEDS };
    if (this.drift.active) return { control: this.drift, speeds: DRIFT_SPEEDS };
    if (this.mergerTime.active) return { control: this.mergerTime, speeds: MERGER_SPEEDS };
    if (this.galaxyTime.active) return { control: this.galaxyTime, speeds: GALAXY_SPEEDS };
    return { control: this.clock, speeds: SPEEDS };
  }

  readonly locate = (id: string, out: Vec3): boolean => {
    if (id === GALAXY_CENTER) {
      copy(out, GALAXY_POSITION);
      return true;
    }
    if (id === MERGER_PLACE) {
      copy(out, FIRST_WAVE_POSITION);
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
    this.store.prefetchPaths();
    this.refresh();
    if (this.waiting && this.knows(this.waiting.id)) {
      this.startFlight(this.waiting);
    }
    this.rideAlong();
    this.rig.update(realSeconds, this.locate);
    this.arrive();
    this.avoidBodies();
    this.sinceNotify += realSeconds;
    if (this.sinceNotify >= NOTIFY_SECONDS) this.notify();
  }

  /** Speeds the clock up once the camera has reached the place it was sent to. */
  private arrive(): void {
    if (!this.arrival || this.rig.flying || this.waiting) return;
    const { rate, until } = this.arrival;
    this.arrival = null;
    if (this.clock.rate === until) this.clock.setRate(rate);
  }

  /** The body that the camera turns with, if any. */
  get anchoredTo(): string | null {
    return this.anchor && this.anchor.body === this.rig.focusId ? this.anchor.body : null;
  }

  /**
   * The angles of the camera for a link to this view. A link does not know what a camera next to a
   * probe turns with, so there they refer to the ecliptic.
   */
  get sharedAngles(): Pick<CameraPose, 'yaw' | 'pitch'> {
    const { yaw, pitch, backward } = this.rig;
    if (!this.anchoredTo || !bodyById(this.anchoredTo)?.spacecraft) return { yaw, pitch };
    return { yaw: Math.atan2(backward[1], backward[0]), pitch: Math.asin(backward[2]) };
  }

  private refresh(): void {
    // While data is loading, keep showing the last complete instant.
    if (!this.store.hasPlanets(this.clock.tdb)) return;
    this.snapshot.update(this.clock.tdb);
    this.views.updatePositions(this.snapshot);
  }

  /** True when the body has a position at the date on the clock. */
  private knows(id: string): boolean {
    return this.snapshot.tdb === this.clock.tdb && this.views.get(id)?.available === true;
  }

  /**
   * Next to a satellite, the camera turns with the orbit, so that the ground stays below. Above a
   * landing site or a storm it turns with that.
   */
  private rideAlong(): void {
    const body = bodyById(this.rig.focusId);
    if (this.anchor) this.rig.followAxes(this.anchor.axes(this.snapshot.tdb));
    if (!body?.spacecraft) return;
    const axes = isSatellite(body) && orbitalAxes(this, body);
    if (axes) this.rig.followAxes(axes);
    // Before the launch, or too far ahead to predict.
    else if (!this.views.get(body.id)?.available) this.flyTo(body.id);
  }

  /** Flights cut straight across, so step around any planet that is in the way. */
  private avoidBodies(): void {
    if (this.life.active) return;
    const { position } = this.rig;
    const keepAway = (center: Readonly<Vec3>, closest: number) => {
      const gap = distance(position, center);
      if (gap >= closest || gap === 0) return;
      addScaled(position, center, sub([0, 0, 0], position, center), closest / gap);
    };
    for (const { position: center, radius } of this.starViews.current?.bodies ?? []) {
      keepAway(center, radius * CLEARANCE);
    }
    if (this.sizeViews.active) {
      for (const { entry, position: center } of this.sizeViews.list) {
        if (entry.kind !== 'orbits') keepAway(center, entry.radius * CLEARANCE);
      }
    }
    const focus = bodyById(this.rig.focusId);
    const below = focus && isSatellite(focus) ? focus.parent : null;
    for (const { id, radius } of bodies) {
      const view = this.views.get(id);
      if (!view?.available) continue;
      keepAway(view.position, longestRadius(radius) * (id === below ? LOW_CLEARANCE : CLEARANCE));
    }
  }

  /**
   * Flies to a body. Anything not given in `pose` gets a sunlit, full-frame default. If the body
   * has no position yet, the trip starts when it does; a newer trip replaces it. Spacecraft are
   * awaited next to the Earth or the Sun. Pass a function when the pose depends on where bodies are at
   * that moment.
   */
  flyTo(id: string, pose: PoseRequest = {}, instant = prefersReducedMotion()): void {
    this.travel({ id, pose, instant, anchor: null });
  }

  /** Flies to a place straight above a landing site. Yaw and pitch are its longitude and latitude. */
  flyToSite(
    site: LandingSite,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    this.flyToAnchor(
      {
        body: site.body,
        axes: (tdb) => groundAxes(bodyById(site.body)!, tdb),
        pose: { yaw: site.lon * DEG, pitch: site.lat * DEG },
        distance: SITE_DISTANCE,
      },
      pose,
      instant,
    );
  }

  /** Flies to a place on a body or to a probe, and turns with it. */
  flyToAnchor(
    anchor: Anchor,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    this.travel({ id: anchor.body, pose, instant, anchor });
  }

  private travel(trip: Trip): void {
    const { id, instant } = trip;
    if (!bodyById(id)) return;
    this.refresh();
    if (this.knows(id)) return this.startFlight(trip);
    const body = bodyById(id);
    const parent = body?.spacecraft && !this.store.isWaitingFor(id) ? body.parent : null;
    if (parent && this.rig.focusId !== parent && this.knows(parent)) {
      this.startFlight({
        id: parent,
        pose: parent === 'sun' ? OVERVIEW : {},
        instant,
        anchor: null,
      });
    }
    this.waiting = trip;
  }

  private startFlight({ id, pose, instant, anchor }: Trip): void {
    this.waiting = null;
    this.anchor = anchor;
    this.arrival = null;
    const body = bodyById(id);
    if (!body) return;
    const view = this.views.get(id);
    const sun = this.views.get('sun');
    const radius = longestRadius(body.radius);
    const { rings } = body.appearance;
    const extent = Math.max(radius, rings?.texture ? rings.outerRadius * 0.75 : 0);
    const sunlit = view && sun && id !== 'sun' ? sunlitYaw(view.position, sun.position) : undefined;
    this.rig.maxDistance = id === 'sun' ? EVERYTHING_KM : MAX_DISTANCE_KM;
    const satellite = isSatellite(body);
    if (anchor) {
      if (anchor.rate) this.arrival = { rate: anchor.rate, until: this.clock.rate };
      this.rig.setAxes(anchor.axes(this.snapshot.tdb));
      this.rig.flyTo(id, radius * 1.15, {
        ...anchor.pose,
        distance: this.fitDistance(radius * anchor.distance),
        ...pose,
      });
      if (instant) this.rig.settle();
      return;
    }
    this.rig.setAxes((satellite && orbitalAxes(this, body)) || identity());
    if (body.spacecraft) {
      this.rig.flyTo(id, Math.max(radius * 1.15, SPACECRAFT_ZOOM_KM.min), {
        distance: this.fitDistance(radius * 3.4 + SPACECRAFT_ZOOM_KM.room),
        ...(satellite ? this.satellitePose(body) : this.probePose(body, sunlit)),
        ...(typeof pose === 'function' ? pose() : pose),
      });
      if (instant) this.rig.settle();
      return;
    }
    const full = {
      distance: this.fitDistance(extent * (id === 'sun' ? 5 : 3.5)),
      yaw: sunlit,
      pitch: rings?.texture ? RINGED_PITCH * this.litRingSide(body) : DEFAULT_PITCH,
      ...(typeof pose === 'function' ? pose() : pose),
    };
    this.rig.flyTo(id, radius * 1.15, full, this.pace(id, full.distance));
    if (instant) this.rig.settle();
  }

  /** How to travel to a place: trips to and from other stars take longer than those between planets. */
  private pace(id: string, arrival: number): { far?: boolean; seconds?: number } {
    const target: Vec3 = [0, 0, 0];
    const { focusPosition, distance: start } = this.rig;
    if (!this.locate(id, target)) return {};
    const separation = distance(focusPosition, target);
    const near = length(focusPosition) < 2 * NEIGHBOURHOOD_KM;
    const farOut = [id, this.rig.focusId].some(
      (place) => place === MERGER_PLACE || this.cosmos.place(place),
    );
    if (separation > FAR_TRIP_KM && (near || farOut)) {
      return { far: true, seconds: farSeconds(start, arrival, separation) };
    }
    const outside = Math.max(start, arrival) > FAR_TRIP_KM;
    return outside ? { seconds: Math.min(5, 2 + 0.2 * Math.abs(Math.log(arrival / start))) } : {};
  }

  /** Flies to another star or one of its planets. Yaw and pitch are relative to its orbits. */
  flyToStar(place: StarPlace, pose: Partial<CameraPose> = {}, instant = prefersReducedMotion()) {
    this.waiting = null;
    this.anchor = null;
    const { star, planet, partner } = place;
    const radius = radiusOf(place);
    const axes = starAxes(star) ?? identity();
    const full = { ...STAR_POSE, ...this.starPose(place, axes), ...pose };
    this.rig.setAxes(axes);
    this.rig.maxDistance = NEIGHBOURHOOD_KM;
    const extent = planet || partner ? radius : systemExtent(star);
    full.distance ??= this.fitDistance(extent * (planet ? 3.5 : partner ? 20 : 3));
    this.rig.flyTo(place.id, radius * 1.15, full, this.pace(place.id, full.distance));
    if (instant) this.rig.settle();
  }

  /** Flies to something in the line-up of sizes, seen from the front. */
  flyToSize(
    entry: SizeEntry,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    this.waiting = null;
    this.anchor = null;
    const { focusId, focusPosition, distance: start } = this.rig;
    const full = { ...sizePose(this, entry), ...pose };
    const separation = distance(focusPosition, locateSize(entry));
    // Along the line, the camera backs out and moves over at one even pace.
    const pace = sizeEntry(focusId)
      ? { far: true, seconds: stepSeconds(start, full.distance, separation || 1) }
      : this.pace(entry.id, full.distance);
    this.rig.setAxes(identity());
    this.rig.maxDistance = LINE_ZOOM_KM;
    this.rig.flyTo(entry.id, closestTo(entry), full, pace);
    if (instant) this.rig.settle();
  }

  /** Flies to a nebula, a galaxy or anything else far out. At yaw 0 it looks as it does from here. */
  flyToCosmos(
    place: CosmicPlace,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    this.waiting = null;
    this.anchor = null;
    const distance = this.fitDistance(place.radius * stopAt(place.id));
    const usual =
      // As in its picture, if there is one.
      pictures[place.id]
        ? { yaw: 0, pitch: 0 }
        : place.kind === 'galaxy' && isDisc(place.galaxy)
          ? bestView(place.position, poseOf(place.galaxy))
          : COSMIC_POSE;
    const full = { ...usual, distance, ...pose };
    const pace = this.pace(place.id, full.distance);
    this.rig.setAxes(viewAxes(place.position));
    this.rig.maxDistance = EVERYTHING_KM;
    this.rig.flyTo(place.id, place.radius * 0.02, full, pace);
    if (instant) this.rig.settle();
  }

  /** From the lit side of a planet. */
  private starPose(place: StarPlace, axes: Mat3): Partial<CameraPose> {
    if (!place.planet) return {};
    const own = this.starViews.locate(place, this.clock.tdb, [0, 0, 0]);
    const center = starPosition(place.star, this.clock.tdb);
    const [x, y] = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], center, own));
    return { yaw: Math.atan2(y, x) - 0.75, pitch: DEFAULT_PITCH };
  }

  /** From the sunlit side of a satellite, tilted down far enough to have the Earth in view too. */
  private satellitePose(body: BodyDefinition): Pick<CameraPose, 'yaw' | 'pitch'> | undefined {
    const axes = orbitalAxes(this, body);
    const own = this.views.get(body.id);
    const sun = this.views.get('sun');
    const planet = body.parent && this.views.get(body.parent);
    if (!axes || !own || !sun || !planet) return undefined;
    const [x, y] = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], sun.position, own.position));
    const sunYaw = Math.atan2(y, x);
    const [yaw] = [...SATELLITE_YAWS].sort((a, b) => Math.cos(b - sunYaw) - Math.cos(a - sunYaw));
    // Low orbits get the horizon in the middle. From high ones the whole disc fits next to it.
    const distanceToCenter = distance(own.position, planet.position);
    const reach = Math.asin(Math.min(1, planet.body.radius.mean / distanceToCenter));
    return { yaw, pitch: Math.PI / 2 - reach - 0.14 * Math.cos(reach) };
  }

  /** From the sunlit side, except for Webb: its mirror is on the other side of the sunshield. */
  private probePose(
    body: BodyDefinition,
    sunlit: number | undefined,
  ): Partial<Pick<CameraPose, 'yaw' | 'pitch'>> {
    const axes = body.spacecraft?.model === 'webb' && attitudeOf(this, body);
    if (!axes) return { yaw: sunlit, pitch: DEFAULT_PITCH };
    const [x, y, z] = apply([0, 0, 0], axes, WEBB_VIEW);
    return { yaw: Math.atan2(y, x), pitch: Math.asin(z / length(WEBB_VIEW)) };
  }

  /** Flies to a view of the Milky Way or of its centre. Yaw and pitch are on galactic axes. */
  flyToGalaxy(pose: CameraPose, instant = prefersReducedMotion()): void {
    this.waiting = null;
    this.anchor = null;
    // From another galaxy it is a far trip, and from here it is only one step further out.
    const far = this.cosmos.place(this.rig.focusId) !== undefined;
    const pace = far || pose.distance > MPC_KM ? this.pace(GALAXY_CENTER, pose.distance) : {};
    this.rig.setAxes(GALACTIC_TO_ECLIPTIC);
    this.rig.maxDistance = GALAXY_ZOOM.max;
    this.rig.flyTo(GALAXY_CENTER, GALAXY_ZOOM.min, pose, pace);
    if (instant) this.rig.settle();
  }

  /**
   * Flies to the black holes of the first gravitational wave. Yaw and pitch refer to their orbit. With
   * `guided`, the camera then follows the story by itself.
   */
  flyToMerger(pose: CameraPose, guided: boolean, instant = prefersReducedMotion()): void {
    this.waiting = null;
    this.anchor = null;
    this.rig.setAxes(MERGER_AXES);
    this.rig.maxDistance = MERGER_ZOOM.max;
    this.rig.flyTo(MERGER_PLACE, MERGER_ZOOM.min, pose, this.pace(MERGER_PLACE, pose.distance));
    this.rig.guided = guided && !prefersReducedMotion();
    if (instant) this.rig.settle();
  }

  /** The field of view is vertical, so a tall, narrow screen has to step back to fit the same width. */
  fitDistance(distance: number): number {
    return distance * this.narrowness;
  }

  /** Same for the overviews, where the orbits may run off the sides: half way keeps planets apart. */
  fitOverview(distance: number): number {
    return distance * Math.sqrt(this.narrowness);
  }

  private get narrowness(): number {
    return Math.max(1, 1.15 / this.aspect);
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
