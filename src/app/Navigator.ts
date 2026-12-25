import { type CameraPose, type CameraRig, farSeconds, MAX_DISTANCE_KM } from '@/app/CameraRig.ts';
import { APOPHIS_PATH } from '@/app/apophis.ts';
import { VOYAGE_PLACE } from '@/app/voyage.ts';
import { stepAround } from '@/app/clearance.ts';
import { COLLISION_PLACE, collisionZoom } from '@/app/collisions/index.ts';
import { EARTH_AXES, EARTH_PLACE, earthZoom } from '@/app/earthPast.ts';
import { axesFor, FALL_PLACE, FALL_POSES, FALL_ZOOM } from '@/app/fall.ts';
import type { FallViewId } from '@/app/FallTime.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_CENTER } from '@/app/galaxy.ts';
import {
  HOST_AXES,
  HOST_PLACE,
  HOST_ZOOM,
  KILONOVA_PLACE,
  kilonovaAxes,
  kilonovaZoom,
} from '@/app/kilonova.ts';
import { MEETING_PLACE, MEETING_ZOOM } from '@/app/meeting.ts';
import { MERGER_AXES, MERGER_PLACE, MERGER_ZOOM } from '@/app/merger.ts';
import { MOON_PLACE, moonAxes, moonZoom } from '@/app/moonStory.ts';
import { TIDE_PLACE, tideAxes, tideZoom } from '@/app/tides.ts';
import { orbitalAxes } from '@/app/orbits.ts';
import { bodyPose, cosmicPose, OVERVIEW, starPose } from '@/app/poses.ts';
import { TRIP_PLACE } from '@/app/trip.ts';
import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import { REACH_PLACE } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { closestTo, LINE_ZOOM_KM, locateSize, sizePose, stepSeconds } from '@/app/sizes.ts';
import { radiusOf, starAxes } from '@/app/StarViews.ts';
import { VISITOR_ZOOM } from '@/app/visitors.ts';
import { bodyById, isSatellite } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { DEG } from '@/core/constants.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { viewAxes } from '@/core/cosmos/sky.ts';
import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import type { LandingSite } from '@/core/landings/index.ts';
import { identity, type Mat3 } from '@/core/math/mat3.ts';
import { distance, length, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { sizeEntry, type SizeEntry } from '@/core/sizes/index.ts';
import type { StarPlace } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';

/** Far enough out to have all of the observable universe in view, km. */
export const EVERYTHING_KM = 75_000 * MPC_KM;
/** Closest distance to a spacecraft, km. The smallest is 60 cm wide. */
const SPACECRAFT_ZOOM_KM = 0.0025;
/** Just above the Earth, from its centre, km. */
const REACH_ZOOM_KM = 7400;
/** Just outside the black hole in the middle of the Milky Way, km. */
const GALAXY_ZOOM_KM = 9 * GRAVITATIONAL_RADIUS_KM;
/** Closest distance to a place, in its radii. */
const CLOSEST = { solid: 1.15, cosmic: 0.02 };
/** Distance above a landing site, in radii of the body from its centre. */
const SITE_DISTANCE = 2.3;
/** How far you can back out from another star: all of the map of nearby stars, km. */
const NEIGHBOURHOOD_KM = 120 * LIGHT_YEAR_KM;
/** Trips longer than this leave the solar system, km. */
const FAR_TRIP_KM = 1e12;

/** Seconds between two parts of the story of a birthday. */
const BIRTHDAY_FLIGHT = { seconds: 3.8, far: true, even: true };
/** Seconds to the story of Apophis. */
const APOPHIS_FLIGHT = { seconds: 4.4, far: true, even: true };

/** Seconds to the story of how we move through space. */
const VOYAGE_FLIGHT = { seconds: 4.4, far: true, even: true };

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

/** A function, when the pose depends on where bodies are at the moment of departure. */
type PoseRequest = Partial<CameraPose> | (() => Partial<CameraPose>);

/** A wish to go to a body, which may have to wait for its position. */
interface Trip {
  id: string;
  pose: PoseRequest;
  instant: boolean;
  /** Set when the camera then turns with a place on the body. */
  anchor: Anchor | null;
}

interface Pace {
  far?: boolean;
  seconds?: number;
  even?: boolean;
}

/** Everything that the camera needs to know to leave at once. */
interface Flight {
  id: string;
  /** What yaw and pitch refer to. */
  axes: Mat3;
  /** How far the camera can zoom, km. */
  zoom: { min: number; max: number };
  pose: Partial<CameraPose>;
  pace?: Pace;
  instant: boolean;
}

/** Takes the camera from place to place, and keeps it there while that place moves or turns. */
export class Navigator {
  /** A trip to a body whose position is not known yet, or not known for this date. */
  private waiting: Trip | null = null;
  /** The landing site or the storm that the camera stays above, or the flyby that it turns with. */
  private anchor: Anchor | null = null;
  /** What the clock changes to on arrival, unless somebody picks another speed on the way. */
  private arrival: { rate: number; until: number } | null = null;

  constructor(private readonly simulation: Simulation) {}

  private get rig(): CameraRig {
    return this.simulation.rig;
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

  /** Runs in every frame, once all bodies have moved. */
  update(seconds: number): void {
    if (this.waiting && this.knows(this.waiting.id)) this.startTrip(this.waiting);
    this.rideAlong();
    this.rig.update(seconds, this.simulation.locate);
    this.arrive();
    stepAround(this.simulation);
  }

  /**
   * Flies to a body. Anything not given in `pose` gets a sunlit, full-frame default. If the body
   * has no position yet, the trip starts when it does; a newer trip replaces it. Spacecraft are
   * awaited next to the Earth or the Sun.
   */
  flyTo(id: string, pose: PoseRequest = {}, instant = prefersReducedMotion()): void {
    this.travel({ id, pose, instant, anchor: null });
  }

  /** Flies to a place on a body or to a probe, and turns with it. */
  flyToAnchor(
    anchor: Anchor,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    this.travel({ id: anchor.body, pose, instant, anchor });
  }

  /** Flies to a place in empty space that `Simulation.locate` knows, and turns with it. */
  flyToPivot(
    pivot: string,
    axes: Anchor['axes'],
    pose: CameraPose,
    instant = prefersReducedMotion(),
  ): void {
    const { simulation } = this;
    simulation.refresh();
    const zoom = { min: pose.distance / 40, max: MAX_DISTANCE_KM };
    const anchor = { body: pivot, axes, pose, distance: 1 };
    this.leave({ id: pivot, axes: axes(simulation.snapshot.tdb), zoom, pose, instant }, anchor);
  }

  /** Flies to a place straight above a landing site. Yaw and pitch are its longitude and latitude. */
  flyToSite(
    { body, lon, lat }: LandingSite,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    const anchor = {
      body,
      axes: (tdb: number) => bodyAxes(bodyById(body)!, tdb),
      pose: { yaw: lon * DEG, pitch: lat * DEG },
      distance: SITE_DISTANCE,
    };
    this.flyToAnchor(anchor, pose, instant);
  }

  /** Flies to another star or one of its planets. Yaw and pitch are relative to its orbits. */
  flyToStar(
    place: StarPlace,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    const full = { ...starPose(this.simulation, place), ...pose };
    this.leave({
      id: place.id,
      axes: starAxes(place.star) ?? identity(),
      zoom: { min: radiusOf(place) * CLOSEST.solid, max: NEIGHBOURHOOD_KM },
      pose: full,
      pace: this.pace(place.id, full.distance),
      instant,
    });
  }

  /** Flies to something in the line-up of sizes, seen from the front. */
  flyToSize(
    entry: SizeEntry,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    const { focusId, focusPosition, distance: start } = this.rig;
    const full = { ...sizePose(this.simulation, entry), ...pose };
    const separation = distance(focusPosition, locateSize(entry));
    this.leave({
      id: entry.id,
      axes: identity(),
      zoom: { min: closestTo(entry), max: LINE_ZOOM_KM },
      pose: full,
      // Along the line, the camera backs out and moves over at one even pace.
      pace: sizeEntry(focusId)
        ? { far: true, seconds: stepSeconds(start, full.distance, separation || 1) }
        : this.pace(entry.id, full.distance),
      instant,
    });
  }

  /** Flies to a nebula, a galaxy or anything else far out. At yaw 0 it looks as it does from here. */
  flyToCosmos(
    place: CosmicPlace,
    pose: Partial<CameraPose> = {},
    instant = prefersReducedMotion(),
  ): void {
    const full = { ...cosmicPose(this.simulation, place), ...pose };
    this.leave({
      id: place.id,
      axes: viewAxes(place.position),
      zoom: { min: place.radius * CLOSEST.cosmic, max: EVERYTHING_KM },
      pose: full,
      pace: this.pace(place.id, full.distance),
      instant,
    });
  }

  /** Flies to a view of the Milky Way or of its centre. Yaw and pitch are on galactic axes. */
  flyToGalaxy(pose: CameraPose, instant = prefersReducedMotion()): void {
    // From another galaxy it is a far trip, and from here it is only one step further out.
    const far = this.simulation.cosmos.place(this.rig.focusId) !== undefined;
    this.leave({
      id: GALAXY_CENTER,
      axes: GALACTIC_TO_ECLIPTIC,
      zoom: { min: GALAXY_ZOOM_KM, max: EVERYTHING_KM },
      pose,
      pace: far || pose.distance > MPC_KM ? this.pace(GALAXY_CENTER, pose.distance) : {},
      instant,
    });
  }

  /**
   * Flies to the black holes of the first gravitational wave. Yaw and pitch refer to their orbit. With
   * `guided`, the camera then follows the story by itself.
   */
  flyToMerger(pose: CameraPose, guided: boolean, instant = prefersReducedMotion()): void {
    this.leave({
      id: MERGER_PLACE,
      axes: MERGER_AXES,
      zoom: MERGER_ZOOM,
      pose,
      pace: this.pace(MERGER_PLACE, pose.distance),
      instant,
    });
    this.rig.guided = guided && !prefersReducedMotion();
  }

  /** Flies to a craft of the mission that is replayed, or to a body that it visits. */
  flyToMission({
    id,
    axes,
    least,
    pose,
    seconds,
    instant = prefersReducedMotion(),
  }: {
    id: string;
    /** What yaw and pitch refer to. */
    axes: Mat3;
    /** Closest distance, km. */
    least: number;
    pose: CameraPose;
    seconds: number;
    instant?: boolean;
  }): void {
    const zoom = { min: least, max: MAX_DISTANCE_KM };
    // What it leaves stays in the middle until the view is wide enough to hold both.
    this.leave({ id, axes, zoom, pose, pace: { seconds, far: true }, instant });
  }

  /** Flies to the story of the Milky Way and Andromeda. The camera then follows it by itself. */
  flyToMeeting(pose: CameraPose, guided: boolean, instant = prefersReducedMotion()): void {
    this.leave({
      id: MEETING_PLACE,
      axes: GALACTIC_TO_ECLIPTIC,
      zoom: MEETING_ZOOM,
      pose,
      pace: this.pace(MEETING_PLACE, pose.distance),
      instant,
    });
    this.rig.guided = guided && !prefersReducedMotion();
  }

  /**
   * Flies to a part of the story of a birthday. `axes` point towards the camera, to the right and up, so
   * that yaw and pitch are only what the user adds.
   */
  flyToBirthday(
    id: string,
    axes: Mat3,
    distance: number,
    zoom: Flight['zoom'],
    instant = prefersReducedMotion(),
  ): void {
    const pose = { yaw: 0, pitch: 0, distance };
    this.leave({ id, axes, zoom, pose, pace: BIRTHDAY_FLIGHT, instant });
  }

  /**
   * Hands the camera to the trip where it is, without moving it: the trip then takes it along by itself. Yaw
   * and pitch are only what the user adds, as for a birthday.
   */
  standAtTrip(axes: Mat3, distance: number): void {
    const zoom = { min: 0, max: Infinity };
    this.leave({ id: TRIP_PLACE, axes, zoom, pose: { yaw: 0, pitch: 0, distance }, instant: true });
  }

  /** Flies to the story of Apophis, which then moves the camera by itself. The axes are as for a birthday. */
  flyToApophis(
    axes: Mat3,
    distance: number,
    zoom: Flight['zoom'],
    instant = prefersReducedMotion(),
  ): void {
    const pose = { yaw: 0, pitch: 0, distance };
    this.leave({ id: APOPHIS_PATH, axes, zoom, pose, pace: APOPHIS_FLIGHT, instant });
  }

  /** The same for the story of how we move through space. */
  flyToVoyage(axes: Mat3, distance: number, zoom: Flight['zoom'], instant: boolean): void {
    const pose = { yaw: 0, pitch: 0, distance };
    this.leave({ id: VOYAGE_PLACE, axes, zoom, pose, pace: VOYAGE_FLIGHT, instant });
  }

  /** Flies to the place that our light and our radio waves left from. Yaw and pitch are on ecliptic axes. */
  flyToReach(pose: CameraPose, instant = prefersReducedMotion()): void {
    this.leave({
      id: REACH_PLACE,
      axes: identity(),
      zoom: { min: REACH_ZOOM_KM, max: EVERYTHING_KM },
      pose,
      pace: this.pace(REACH_PLACE, pose.distance),
      instant,
    });
  }

  /** Flies to a visitor from another star, or to the place near it that the story shows. */
  flyToVisitors(id: string, pose: CameraPose, instant = prefersReducedMotion()): void {
    this.leave({
      ...{ id, axes: identity(), zoom: VISITOR_ZOOM, pose, instant },
      pace: { ...this.pace(id, pose.distance), even: true },
    });
  }

  /** Flies to the black hole in the middle of the Milky Way, to fall in. */
  flyToFall(pose: CameraPose, instant = prefersReducedMotion()): void {
    const { focusId } = this.rig;
    // From the view of that hole it is only a step.
    const near = focusId === GALAXY_CENTER || focusId === FALL_PLACE;
    this.leave({
      ...{ id: FALL_PLACE, axes: axesFor('eyes', 0), zoom: FALL_ZOOM, pose, instant },
      pace: near ? this.pace(GALAXY_CENTER, pose.distance) : this.pace(FALL_PLACE, pose.distance),
    });
  }

  /** Puts the camera where a view of the fall starts, at once. */
  standAtFall(view: FallViewId, pose: Partial<CameraPose> = {}): void {
    const axes = axesFor(view, this.simulation.fallTime.seconds);
    const full = { ...FALL_POSES[view], ...pose };
    this.leave({ id: FALL_PLACE, axes, zoom: FALL_ZOOM, pose: full, instant: true });
  }

  /** Flies to the two neutron stars, as far as their story has got, or to the galaxy around them. */
  flyToKilonova(
    look: 'crash' | 'telescopes',
    pose: CameraPose,
    instant = prefersReducedMotion(),
  ): void {
    const { seconds, shot } = this.simulation.kilonova;
    const id = look === 'crash' ? KILONOVA_PLACE : HOST_PLACE;
    this.leave({
      ...{ id, pose, pace: this.pace(id, pose.distance), instant },
      ...(look === 'crash'
        ? { axes: kilonovaAxes(seconds), zoom: kilonovaZoom(seconds, shot) }
        : { axes: HOST_AXES, zoom: HOST_ZOOM }),
    });
  }

  /** Flies to the star or the moon that is torn apart, as far as its story has got. */
  flyToTide(pose: CameraPose, instant = prefersReducedMotion()): void {
    const { tides } = this.simulation;
    this.leave({
      id: TIDE_PLACE,
      axes: tideAxes(tides),
      zoom: tideZoom(tides),
      pose,
      pace: this.pace(TIDE_PLACE, pose.distance),
      instant,
    });
  }

  /**
   * Flies to a collision, as far as its story has got. Its axes point towards the camera, to the right and up, so that
   * yaw and pitch are only what the user adds.
   */
  flyToCollision(pose: CameraPose, instant = prefersReducedMotion()): void {
    this.leave({
      id: COLLISION_PLACE,
      axes: this.simulation.collision.axes,
      zoom: collisionZoom(this.simulation),
      pose,
      pace: this.pace(COLLISION_PLACE, pose.distance),
      instant,
    });
  }

  /** Flies to the Earth of the past, as far as its story has got. */
  flyToEarthPast(pose: CameraPose, instant = prefersReducedMotion()): void {
    this.leave({
      id: EARTH_PLACE,
      axes: EARTH_AXES,
      zoom: earthZoom(this.simulation.earth),
      pose,
      pace: this.pace(EARTH_PLACE, pose.distance),
      instant,
    });
  }

  /** Flies to the story of the Moon, as far as it has got. */
  flyToMoonStory(pose: CameraPose, instant = prefersReducedMotion()): void {
    const { moonTime } = this.simulation;
    this.leave({
      id: MOON_PLACE,
      axes: moonAxes(moonTime),
      zoom: moonZoom(moonTime),
      pose,
      pace: this.pace(MOON_PLACE, pose.distance),
      instant,
    });
  }

  /** Every flight starts here, and ends whatever the camera was doing before. */
  private leave({ id, axes, zoom, pose, pace, instant }: Flight, anchor?: Anchor): void {
    const { rig } = this;
    this.waiting = null;
    this.anchor = anchor ?? null;
    this.arrival = null;
    rig.setAxes(axes);
    rig.maxDistance = zoom.max;
    rig.flyTo(id, zoom.min, pose, pace);
    if (instant) rig.settle();
  }

  private travel(trip: Trip): void {
    const { id, instant } = trip;
    const body = bodyById(id);
    if (!body) return;
    const { simulation, rig } = this;
    simulation.refresh();
    if (this.knows(id)) return this.startTrip(trip);
    const parent = body.spacecraft && !simulation.store.isWaitingFor(id) ? body.parent : null;
    if (parent && rig.focusId !== parent && this.knows(parent)) {
      const pose = parent === 'sun' ? OVERVIEW : {};
      this.startTrip({ id: parent, pose, instant, anchor: null });
    }
    this.waiting = trip;
  }

  private startTrip({ id, pose, instant, anchor }: Trip): void {
    const { simulation } = this;
    const body = bodyById(id);
    if (!body) return;
    const radius = longestRadius(body.radius);
    const zoom = {
      min: radius * CLOSEST.solid,
      max: id === 'sun' ? EVERYTHING_KM : MAX_DISTANCE_KM,
    };
    const asked = typeof pose === 'function' ? pose() : pose;
    if (anchor) {
      const axes = anchor.axes(simulation.snapshot.tdb);
      const above = simulation.fitDistance(radius * anchor.distance);
      const full = { ...anchor.pose, distance: above, ...asked };
      this.leave({ id, axes, zoom, pose: full, instant }, anchor);
      if (anchor.rate) this.arrival = { rate: anchor.rate, until: simulation.clock.rate };
      return;
    }
    const full = { ...bodyPose(simulation, body), ...asked };
    if (body.spacecraft) {
      const axes = (isSatellite(body) && orbitalAxes(simulation, body)) || identity();
      zoom.min = Math.max(zoom.min, SPACECRAFT_ZOOM_KM);
      this.leave({ id, axes, zoom, pose: full, instant });
      return;
    }
    const pace = this.pace(id, full.distance);
    this.leave({ id, axes: identity(), zoom, pose: full, pace, instant });
  }

  /** How to travel to a place: trips to and from other stars take longer than those between planets. */
  private pace(id: string, arrival: number): Pace {
    const { focusId, focusPosition, distance: start } = this.rig;
    const target: Vec3 = [0, 0, 0];
    if (!this.simulation.locate(id, target)) return {};
    const separation = distance(focusPosition, target);
    const near = length(focusPosition) < 2 * NEIGHBOURHOOD_KM;
    const farOut = [id, focusId].some(
      (place) => place === MERGER_PLACE || this.simulation.cosmos.place(place),
    );
    if (separation > FAR_TRIP_KM && (near || farOut)) {
      return { far: true, seconds: farSeconds(start, arrival, separation) };
    }
    const outside = Math.max(start, arrival) > FAR_TRIP_KM;
    return outside ? { seconds: Math.min(5, 2 + 0.2 * Math.abs(Math.log(arrival / start))) } : {};
  }

  /** True when the body has a position at the date on the clock. */
  private knows(id: string): boolean {
    const { snapshot, clock, views } = this.simulation;
    return snapshot.tdb === clock.tdb && views.get(id)?.available === true;
  }

  /**
   * Next to a satellite, the camera turns with the orbit, so that the ground stays below. Above a
   * landing site or a storm it turns with that.
   */
  private rideAlong(): void {
    const { rig, simulation } = this;
    const body = bodyById(rig.focusId);
    if (this.anchor) rig.followAxes(this.anchor.axes(simulation.snapshot.tdb));
    if (!body?.spacecraft) return;
    const axes = isSatellite(body) && orbitalAxes(simulation, body);
    if (axes) rig.followAxes(axes);
    // Before the launch, or too far ahead to predict.
    else if (!simulation.views.get(body.id)?.available) this.flyTo(body.id);
  }

  /** Speeds the clock up once the camera has reached the place it was sent to. */
  private arrive(): void {
    if (!this.arrival || this.rig.flying || this.waiting) return;
    const { rate, until } = this.arrival;
    const { clock } = this.simulation;
    this.arrival = null;
    if (clock.rate === until) clock.setRate(rate);
  }
}
