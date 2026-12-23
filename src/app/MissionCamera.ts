import { type CameraPose, farSeconds } from '@/app/CameraRig.ts';
import { type CraftView, craftPlace, relativeTo } from '@/app/MissionFlight.ts';
import { axesAlong } from '@/app/Turning.ts';
import { type Shot, shotAim, shotDistance, shotOf, shotTurn } from '@/app/missionShots.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { DEG } from '@/core/constants.ts';
import { apply, applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import { addScaled, distance, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';
import { useSettings } from '@/state/settings.ts';

/** How close the camera can get to a craft and to a body, km and radii. */
const CLOSEST = { craft: 0.005, asteroid: 1.3, body: 1.15 };
/** Longest flight to another view, seconds: from a craft out to its whole path around the Sun. */
const LONGEST = 5.5;

/** The craft stays this far above the middle of a small body, or below the horizon of a large one, degrees. */
const FACING = { below: 13, above: 13, soft: 8, odd: 46, near: 1.5, far: 3.2 };

/** While two craft are closer than this, the camera looks at the middle between them. */
const BESIDE_KM = [0.12, 0.4] as const;

/** Films a mission: every stage has a view of its own, and the camera moves on from one to the next. */
export class MissionCamera {
  /** The stage in view, as "mission stage". */
  private shown = '';
  /** Distance that the view had in the last frame, before anybody zoomed, km. */
  private distance = 1;
  /** Pitch that kept a body in view in the last frame, degrees. */
  private pitch = 0;
  /** Place in the stage in the last frame, 0 to 1. */
  private share = 0;
  /** From a link, until its view is shown. */
  private shared: Partial<CameraPose> | null = null;
  /** The story waits while the camera goes to something else. */
  private leaving = false;

  constructor(private readonly simulation: Simulation) {}

  /** 0 while the camera is next to a craft, and 1 far from it or without a mission. */
  get fromAfar(): number {
    return this.beyond(3, 100);
  }

  /** How much of the orbits to show: next to a craft or a comet they would only be lines across the view. */
  get orbits(): number {
    return this.beyond(2000, 10_000);
  }

  /** Goes from 0 to 1 while the camera backs off from one distance to another, km. */
  private beyond(from: number, to: number): number {
    const { mission, rig } = this.simulation;
    if (!mission.active) return 1;
    return Math.min(1, Math.max(0, Math.log(rig.distance / from) / Math.log(to / from)));
  }

  /** Moves the replay on by one frame, and the camera with it. */
  advance(seconds: number): void {
    const { mission, flight, clock, store, rig } = this.simulation;
    if (!mission.active) {
      this.forget();
      return;
    }
    const { story } = mission;
    store.prefetchMission(story.id);
    // The path around the Sun is drawn for all of the mission.
    store.prefetch(story.launch);
    store.prefetch(story.end);
    const waits = this.leaving && rig.flying;
    if (flight.ready && store.hasPlanets(mission.tdb) && !waits) mission.advance(seconds);
    mission.drive(clock);
    if (!flight.ready || flight.list.length === 0) return;
    if (this.shown !== this.key) this.cut();
    else this.follow();
  }

  private get key(): string {
    const { story, stage } = this.simulation.mission;
    return `${story.id} ${stage.id}`;
  }

  private get progress(): number {
    const { story, seconds, stage } = this.simulation.mission;
    return (seconds - story.stageStarts[story.stages.indexOf(stage)]) / stage.seconds;
  }

  /** An asteroid is a craft to the camera as well, but not one to fly into. */
  private get leastFromCraft(): number {
    const { craft } = this;
    return craft?.craft.passes ? CLOSEST.asteroid * craft.radius : CLOSEST.craft;
  }

  /** Flies to the view of a stage that has just begun, or that somebody picked. */
  private cut(): void {
    const { simulation } = this;
    const { mission, rig, navigator } = simulation;
    simulation.refresh();
    const { stage } = mission;
    const shot = shotOf(mission.story, stage);
    const place = this.place;
    const axes = this.axes();
    this.aim(axes);
    const at: Vec3 = [0, 0, 0];
    if (!axes || !simulation.locate(place, at)) return;
    this.shown = this.key;
    this.share = this.progress;
    this.distance = this.distanceAt(this.share);
    this.pitch = this.pitchOf(shot);
    const body = bodyById(place);
    const least = body ? longestRadius(body.radius) * CLOSEST.body : this.leastFromCraft;
    this.leaving = rig.focusId !== place;
    // Next to the same craft it only turns, and that has gone on since the last frame.
    const way = this.leaving ? distance(rig.focusPosition, at) : 1e-6;
    navigator.flyToMission({
      id: place,
      axes,
      least,
      pose: {
        yaw:
          (shot.yaw + this.share * (shot.turn ?? 0) + shotTurn(shot.swings, this.share)) * DEG +
          (shot.from ? this.yawOf(shot.from, axes, at) : 0),
        pitch: (this.pitch + this.share * (shot.lift ?? 0)) * DEG,
        distance: simulation.fitDistance(this.distance),
        ...this.shared,
      },
      seconds: Math.min(LONGEST, farSeconds(rig.distance, this.distance, way)),
      instant: this.shared ? true : undefined,
    });
    this.shared = null;
    // Names and orbits are those that belong to this body.
    useSettings.setState({ focusId: stage.center });
  }

  /** The next view is that of a stage, whatever was open before. */
  forget(): void {
    this.shown = '';
    this.shared = null;
  }

  /** Shows the next view at once, turned as a link says. */
  open(pose: Partial<CameraPose>): void {
    this.shown = '';
    this.shared = pose;
  }

  private follow(): void {
    const { rig, mission } = this.simulation;
    const axes = this.axes();
    if (axes) rig.followAxes(axes);
    this.aim(axes);
    const { progress } = this;
    const distance = this.distanceAt(progress);
    rig.carry(distance / this.distance, rig.minDistance);
    const shot = shotOf(mission.story, mission.stage);
    const { turn = 0, lift = 0, swings } = shot;
    const step = progress - this.share;
    const swing = shotTurn(swings, progress) - shotTurn(swings, this.share);
    const pitch = this.pitchOf(shot);
    rig.turn((step * turn + swing) * DEG, (step * lift + pitch - this.pitch) * DEG);
    this.pitch = pitch;
    this.distance = distance;
    this.share = progress;
  }

  /** What the camera looks at, as an id that `simulation.locate` knows. */
  private get place(): string {
    const { mission } = this.simulation;
    const { of } = shotOf(mission.story, mission.stage);
    return of ?? craftPlace(mission.stage.craft);
  }

  /** Points the camera at something next to the craft, on axes that point east, north and up. */
  private aim(axes: Mat3 | null): void {
    const { mission, flight } = this.simulation;
    const shot = shotOf(mission.story, mission.stage);
    const [up, north, west] = shotAim(shot, this.progress);
    if (!axes) return;
    const aim = apply([0, 0, 0], axes, [-west * 1e-3, north * 1e-3, up * 1e-3]);
    flight.aims.set(this.place, aim);
    const { craft } = this;
    const id = shot.awaits ?? shot.beside;
    const other = id && flight.get(id);
    if (!other || !other.available || !craft?.available) return;
    const way = sub([0, 0, 0], other.position, craft.position);
    const share = shot.awaits ? 1 : 0.5 * (1 - ramp(length(way), ...BESIDE_KM));
    addScaled(aim, aim, way, share);
  }

  private get craft(): CraftView | undefined {
    return this.simulation.flight.whole(this.simulation.mission.stage.craft);
  }

  private distanceAt(progress: number): number {
    const { mission } = this.simulation;
    return shotDistance(shotOf(mission.story, mission.stage), progress);
  }

  private pitchOf(shot: Shot): number {
    return (shot.facing ? this.facingPitch : shot.pitch) + shotTurn(shot.tilts, this.progress);
  }

  /** Looks so far down at the body that it is just below the craft, or that its horizon is just above, degrees. */
  private get facingPitch(): number {
    const { simulation, craft } = this;
    const { center } = simulation.mission.stage;
    const own = craft?.available ? relativeTo(simulation, craft, center) : null;
    const body = bodyById(center);
    if (!own || !body) return this.pitch;
    const share = Math.min(1, body.radius.mean / length(own.position));
    // A comet has no horizon that is round enough to look at.
    const most = body.appearance.shape ? FACING.odd : 90;
    const edge = Math.min(most, Math.asin(share) / DEG);
    const apart = edge - FACING.above - FACING.below;
    // The larger of the two, without a kink where they change over.
    const fromBelow = FACING.below + (apart + Math.hypot(apart, FACING.soft)) / 2;
    const { low } = shotOf(simulation.mission.story, simulation.mission.stage);
    if (low === undefined) return 90 - fromBelow;
    const near = 1 - ramp(length(own.position) / body.radius.mean, FACING.near, FACING.far);
    return low * near + (90 - fromBelow) * (1 - near);
  }

  /** What yaw and pitch refer to. */
  private axes(): Mat3 | null {
    const { simulation, craft } = this;
    const { story, stage } = simulation.mission;
    const { axes } = shotOf(story, stage);
    if (axes === 'ecliptic') return identity();
    if (!craft?.available) return null;
    const own = relativeTo(simulation, craft, stage.center);
    if (!own) return null;
    const { position: up, velocity } = own;
    if (axes === 'seen') {
      const { position } = simulation.flight.list[0];
      return axesAlong(sub([0, 0, 0], position, craft.position), [0, 0, 1]);
    }
    if (axes === 'flight') {
      // Along the ground below, with the body underneath.
      const flat = axesAlong(up, velocity);
      return [flat[2], -flat[1], flat[0], flat[5], -flat[4], flat[3], flat[8], -flat[7], flat[6]];
    }
    const body = bodyById(stage.center);
    if (!body) return null;
    const turned = bodyAxes(body, simulation.snapshot.tdb);
    const flat = axesAlong(up, [turned[2], turned[5], turned[8]]);
    // East, north and up.
    return [flat[1], flat[2], flat[0], flat[4], flat[5], flat[3], flat[7], flat[8], flat[6]];
  }

  /** The direction of a body, as a yaw. */
  private yawOf(id: string, axes: Mat3, place: Readonly<Vec3>): number {
    const body = this.simulation.views.get(id);
    if (!body?.available) return 0;
    const towards = sub([0, 0, 0], body.position, place);
    // Views of the whole path around the Sun have no lit side.
    if (Math.hypot(...towards) < 1) return 0;
    const [x, y] = applyTranspose([0, 0, 0], axes, scale(towards, towards, 1e-6));
    return Math.atan2(y, x);
  }
}
