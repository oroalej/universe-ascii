import { type CraftView, relativeTo } from '@/app/MissionFlight.ts';
import { type Shot, shotOf } from '@/app/missionShots.ts';
import { PathPoints } from '@/app/ProbePath.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Leg } from '@/core/ephemeris/EphemerisStore.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { add, addScaled, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type Craft, type Mission, type MissionStage, standsAt } from '@/core/missions/index.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';

/** Points for each polynomial of a path, and for those of parts that are only seen from afar. */
const POINTS = { own: 16, other: 4 };
/** Days between points of loops around something else than what is in the middle of the view. */
const LEAST_DAYS = 3;
/** Points per second of the replay, for a camera next to the craft. */
const POINTS_PER_SECOND = 40;
/** More points around the craft itself, so that the line bends smoothly there: how many each way. */
const CLOSE_POINTS = 8;
/** Turns around a body that the eye still follows, radians per second. */
const FOLLOWED = { easily: 5, never: 11 };
/** The path is brightest where the craft was in the last seconds of the replay. */
const FRESH_SECONDS = 1.6;
/** Time of the mission in which the way down of a craft fades after its landing. */
const FADES_SECONDS = 500;

interface Sample {
  tdb: number;
  /** Relative to the body in the middle, on ecliptic axes, or on its own if it turns below. */
  position: Vec3;
}

/** The body around which a stage shows the path, and whether the path turns with its ground. */
function pathFrame(mission: Mission, stage: MissionStage): { center: string; fixed: boolean } {
  const { of, axes } = shotOf(mission, stage);
  return { center: of ?? stage.center, fixed: axes === 'ground' };
}

/** 1 while the eye can follow a craft, 0 while it races around so fast that it would only flicker. */
export function followed(simulation: Simulation, view: CraftView): number {
  const { mission } = simulation;
  const { of } = shotOf(mission.story, mission.stage);
  const own = of && relativeTo(simulation, view, of);
  if (!own || !mission.playing) return 1;
  const turns = (length(own.velocity) / length(own.position)) * Math.abs(mission.pace);
  const share = (FOLLOWED.never - turns) / (FOLLOWED.never - FOLLOWED.easily);
  return Math.min(1, Math.max(0, share));
}

/** The way of one craft in a stage, for the GPU. Rebuilt when the stage changes. */
export class MissionTrack {
  /** Places of the marks of the mission on this path, relative to the camera. */
  readonly marks = new Map<string, Vec3>();
  points = new PathPoints(0);
  /** Days over which the line fades behind the craft. */
  fresh = 1;
  /** What is left of its light: the way down fades once a craft stands on level ground. */
  left = 1;
  private samples: readonly Sample[] = [];
  private named: readonly (Sample & { label: string })[] = [];
  private key = '';

  constructor(
    private readonly simulation: Simulation,
    readonly craft: Craft,
  ) {}

  /** Brings the line to the moment shown. False when there is none. */
  update(): boolean {
    const { simulation, craft, marks } = this;
    const { mission, store, snapshot, rig } = simulation;
    const { story, stage } = mission;
    const key = `${story.id} ${stage.id} ${store.revision}`;
    if (this.key !== key) {
      this.key = key;
      this.build(story, stage);
    }
    marks.clear();
    const { points, samples } = this;
    points.count = 0;
    const view = simulation.flight.get(craft.id);
    if (samples.length < 2 || !view) return false;
    const { center, fixed } = pathFrame(story, stage);
    const middle = simulation.views.get(center);
    const body = bodyById(center);
    if (!middle?.available || !body) return false;
    const { tdb } = snapshot;
    const axes = fixed ? bodyAxes(body, tdb) : null;
    const place: Vec3 = [0, 0, 0];
    const placeOf = ({ position }: Sample): Vec3 => {
      if (axes) apply(place, axes, position);
      return add(place, axes ? place : position, middle.position);
    };

    const [behind, ahead] = shotOf(story, stage).path ?? [Infinity, Infinity];
    let passed = !view.available;
    for (const sample of samples) {
      if (sample.tdb < tdb - behind) continue;
      if (sample.tdb > tdb + ahead) break;
      if (!passed && sample.tdb > tdb) {
        this.addClose(view, center, middle.position, axes);
        passed = true;
      }
      points.add(placeOf(sample), rig.position, tdb - sample.tdb);
    }
    if (!passed) points.add(view.position, rig.position, 0);
    for (const mark of this.named) {
      marks.set(mark.label, sub([0, 0, 0], placeOf(mark), rig.position));
    }
    const rest = standsAt(craft, tdb);
    const stands = rest && !bodyById(rest.on)?.appearance.shape;
    this.left = stands ? 1 - ramp((tdb - rest.from) * SECONDS_PER_DAY, 0, FADES_SECONDS) : 1;
    this.fresh = (FRESH_SECONDS * Math.abs(mission.pace || 1)) / SECONDS_PER_DAY;
    return points.count > 1;
  }

  /** The craft itself, and next to it more points than the samples have. */
  private addClose(
    view: CraftView,
    center: string,
    middle: Readonly<Vec3>,
    axes: Mat3 | null,
  ): void {
    const { points, simulation, craft } = this;
    const { mission, snapshot, rig } = simulation;
    const { story } = mission;
    const body = bodyById(center)!;
    // Next to a craft only. From afar the samples are close enough.
    const near = shotOf(story, mission.stage).of === undefined;
    const step = mission.pace / SECONDS_PER_DAY / POINTS_PER_SECOND;
    const { tdb } = snapshot;
    const leg = legAt(simulation, story, craft, tdb);
    const drift = near && leg && driftOf(simulation, center, leg.center);
    if (!drift || !leg.track.stateAt(tdb, state)) {
      points.add(view.position, rig.position, 0);
      return;
    }
    const here: Vec3 = [...state.position];
    for (let i = -CLOSE_POINTS; i <= CLOSE_POINTS; i++) {
      const offset = (i / CLOSE_POINTS) * step;
      if (i === 0) {
        points.add(view.position, rig.position, 0);
        continue;
      }
      if (!leg.track.stateAt(tdb + offset, state)) continue;
      const place = sub([0, 0, 0], state.position, here);
      // The body in the middle moves too, and for these few moments in a straight line.
      addScaled(place, place, drift, -offset * SECONDS_PER_DAY);
      apply(place, ICRF_TO_ECLIPTIC, place);
      add(place, place, view.position);
      if (axes) {
        sub(place, place, middle);
        applyTranspose(place, bodyAxes(body, tdb + offset), place);
        apply(place, axes, place);
        add(place, place, middle);
      }
      points.add(place, rig.position, -offset);
    }
  }

  private build(story: Mission, stage: MissionStage): void {
    const { simulation, craft } = this;
    const { center, fixed } = pathFrame(story, stage);
    const body = bodyById(center);
    const shot = shotOf(story, stage);
    const legs = simulation.store.flight(story.id, craft.id);
    const dates = datesOf(shot, story, stage, legs, center);
    const middleAt = middleAlong(simulation, center, dates);
    const sampleAt = (tdb: number): Sample[] => {
      const position = placeAt(simulation, story, craft, tdb, center, middleAt);
      if (!position || !body) return [];
      if (fixed) applyTranspose(position, bodyAxes(body, tdb), position);
      return [{ tdb, position }];
    };
    this.samples = dates.flatMap(sampleAt);
    const whole = shot.path === undefined && craft === story.craft[0];
    this.named = whole
      ? story.marks.flatMap(({ tdb, label }) => sampleAt(tdb).map((at) => ({ ...at, label })))
      : [];
    this.points = new PathPoints(this.samples.length + 2 * CLOSE_POINTS + 2);
  }
}

/** The dates at which the path of a stage is worked out. */
function datesOf(
  { of, path: [behind, ahead] = [Infinity, Infinity] }: Shot,
  story: Mission,
  stage: MissionStage,
  legs: readonly Leg[],
  center: string,
): number[] {
  const i = story.stages.indexOf(stage);
  const from = stage.start - behind;
  const to = story.dateAt(story.stageStarts[i + 1]) + ahead;
  const within = (tdb: number): boolean => tdb >= from && tdb <= to;
  if (of === undefined) {
    // The replay itself is slow where much happens.
    const start = story.secondsAt(Math.max(from, story.stages[0].start));
    const end = story.secondsAt(Math.min(to, story.end));
    const count = Math.ceil((end - start) * POINTS_PER_SECOND);
    return Array.from({ length: count + 1 }, (_, k) =>
      story.dateAt(start + ((end - start) * k) / count),
    );
  }
  return legs.flatMap(({ center: own, track }) => {
    if (own === center || own === 'ssb') return track.sampleTimes(POINTS.own).filter(within);
    // Loops around a planet are only a dot in a view of another body.
    let last = -Infinity;
    return track.sampleTimes(POINTS.other).filter((tdb) => {
      if (!within(tdb) || tdb - last < LEAST_DAYS) return false;
      last = tdb;
      return true;
    });
  });
}

const state = createState();

const legAt = ({ store }: Simulation, { id }: Mission, craft: Craft, tdb: number) =>
  store.flight(id, craft.id).find(({ track }) => tdb >= track.start && tdb <= track.end);

/** Speed of one body as seen from another, now, km/s on ICRF axes. */
function driftOf({ snapshot }: Simulation, id: string, from: string): Vec3 | null {
  const own = snapshot.get(id);
  if (!own) return null;
  if (from === 'ssb') return own.velocity;
  const other = snapshot.get(from);
  return other ? sub([0, 0, 0], own.velocity, other.velocity) : null;
}

/** Position of the body in the middle from a body or from the solar system barycentre, km on ICRF axes. */
type MiddleAt = (tdb: number, from: string) => Vec3 | null;

/** Dates between two that are worked out in full. The path of a planet or a moon between them is a cubic curve. */
const KNOTS_APART = 10;

/** Where the middle is on sorted dates. Moons take long to work out, and there may be a thousand dates. */
function middleAlong({ system }: Simulation, center: string, dates: readonly number[]): MiddleAt {
  const known = new Map<string, StateVector | null>();
  const stateOf = (i: number, from: string): StateVector | null => {
    const key = `${from} ${i}`;
    let found = known.get(key);
    if (found === undefined) {
      const [own, other] = [createState(), createState()];
      const there = system.stateAt(center, dates[i], own);
      if (!there || (from !== 'ssb' && !system.stateAt(from, dates[i], other))) found = null;
      else {
        sub(own.position, own.position, other.position);
        sub(own.velocity, own.velocity, other.velocity);
        found = own;
      }
      known.set(key, found);
    }
    return found;
  };
  let last = 0;
  return (tdb, from) => {
    if (dates.length < 2 || tdb < dates[0] || tdb > dates[dates.length - 1]) return null;
    if (dates[last] > tdb) last = 0;
    while (last < dates.length - 2 && dates[last + 1] <= tdb) last++;
    const first = last - (last % KNOTS_APART);
    const next = Math.min(first + KNOTS_APART, dates.length - 1);
    const [a, b] = [stateOf(first, from), stateOf(next, from)];
    if (!a || !b) return null;
    return between(a, b, dates[first], dates[next], tdb);
  };
}

/** A cubic curve from one state to another. */
function between(a: StateVector, b: StateVector, start: number, end: number, tdb: number): Vec3 {
  const s = (tdb - start) / (end - start);
  const h = (end - start) * SECONDS_PER_DAY;
  const [p0, v0] = [(1 + 2 * s) * (1 - s) ** 2, s * (1 - s) ** 2 * h];
  const [p1, v1] = [s * s * (3 - 2 * s), s * s * (s - 1) * h];
  return [0, 1, 2].map(
    (k) => p0 * a.position[k] + v0 * a.velocity[k] + p1 * b.position[k] + v1 * b.velocity[k],
  ) as Vec3;
}

/** Where a craft is, seen from the centre of a body, km on ecliptic axes. Null without data. */
function placeAt(
  simulation: Simulation,
  story: Mission,
  craft: Craft,
  tdb: number,
  center: string,
  middleAt: MiddleAt,
): Vec3 | null {
  const leg = legAt(simulation, story, craft, tdb);
  if (!leg?.track.stateAt(tdb, state)) return null;
  const place: Vec3 = [...state.position];
  if (leg.center !== center) {
    const middle = middleAt(tdb, leg.center);
    if (!middle) return null;
    sub(place, place, middle);
  }
  return apply(place, ICRF_TO_ECLIPTIC, place);
}
