import type { CameraPose } from '@/app/CameraRig.ts';
import { facingGalaxy } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { TideTime } from '@/app/TideTime.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import {
  apply,
  applyTranspose,
  type Mat3,
  multiply,
  rotationY,
  rotationZ,
  transpose,
} from '@/core/math/mat3.ts';
import {
  add,
  cross,
  dot,
  length,
  normalize,
  scale,
  type Vec3,
  addScaled,
} from '@/core/math/vec3.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { ramp } from '@/core/stories/stages.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { type TideId, type TideStory, tideStories } from '@/core/tides/index.ts';
import { aheadAt, MARS, moonStory, phobosAt } from '@/core/tides/tornMoon.ts';
import { GRAVITATIONAL_KM, STAR_KM, starPlaceAt } from '@/core/tides/tornStar.ts';

/** The place that the camera circles there. It moves with the story. */
export const TIDE_PLACE = 'tide';

/**
 * Where the black hole, or Mars, stands: an empty spot 3 light-years below the planets, so that the sky is ours.
 * The real galaxy is far too distant for doubles in km.
 */
const MIDDLE: Readonly<Vec3> = [0, 0, -3 * LIGHT_YEAR_KM];

/** Where the camera is at a second of the story. */
export interface Shot {
  /** From what it circles, km. */
  distance: number;
  /**
   * How far it rises above the orbit and moves on around it on top of the usual pose, radians. The star is
   * followed around the hole; around Mars it counts from the way to the Sun.
   */
  lift: number;
  turn: number;
  /** 1 if it circles a spot at the edge of Mars instead of its middle, where the ring meets the air. */
  edge: number;
}
type ShotRow = readonly [at: number, distance: number, lift: number, turn: number, edge?: number];

/** From where the camera looks at each story, relative to the way from the middle outwards. */
export const TIDE_POSES: Readonly<Record<TideId, Pick<CameraPose, 'yaw' | 'pitch'>>> = {
  star: { yaw: 0.2, pitch: 0.1 },
  moon: { yaw: 0.42, pitch: 0.16 },
};
/** How far one can zoom out, km. */
const FARTHEST: Readonly<Record<TideId, number>> = { star: 2500 * AU_KM, moon: 5e5 };

const startIn = (id: TideId, stage: string): number => {
  const { stages, stageStarts } = tideStories[id];
  return stageStarts[stages.findIndex((one) => one.id === stage)];
};
const star = (stage: string): number => startIn('star', stage);
const moon = (stage: string): number => startIn('moon', stage);

/** The camera goes around with the star until this many days after its closest approach. */
const SWINGS_UNTIL = 0.3;

/**
 * Around Mars everything goes by a lap that is shown slower than it is, or it would be a blur: radians per
 * second of the story, by the second. It is slowest while Phobos fills the view.
 */
const LAP_PACES: readonly (readonly [at: number, pace: number])[] = [
  [0, 0.05],
  [5, 0.05],
  [9, 0.55],
  [moon('breaking') - 6, 0.55],
  [moon('breaking') - 2, 0.05],
  [moon('spreading') - 1, 0.05],
  [moon('spreading') + 3, 0.12],
];
/** Angle at the start of its break-up. 0 is towards the Sun, so that the light then comes from one side. */
const LAP_THEN = 0.35;

const lapSince = (seconds: number): number => {
  let sum = 0;
  LAP_PACES.forEach(([from, pace], i) => {
    const [to, next] = LAP_PACES[i + 1] ?? [Infinity, pace];
    if (seconds <= from) return;
    const past = Math.min(seconds, to) - from;
    sum += past * (pace + (to === Infinity ? 0 : ((next - pace) * past) / (to - from) / 2));
  });
  return sum;
};
const LAP_BEFORE = lapSince(moon('breaking'));

/** Angle of Phobos around Mars as it is shown, and of whatever goes around as fast. */
export const shownLap = (seconds: number): number => LAP_THEN + lapSince(seconds) - LAP_BEFORE;

/** A shot of Phobos, by how far the camera stands to the side of the way from Mars to it. */
const beside = (at: number, distance: number, lift: number, angle: number): ShotRow => {
  // In whole laps, the start is one before the break-up.
  const lap = Math.atan2(Math.sin(shownLap(at)), Math.cos(shownLap(at)));
  return [at, distance, lift, lap + angle];
};

/** The seconds, distances in radii of the star or km, lifts and turns that the camera passes through. */
const SHOTS: Readonly<Record<TideId, readonly ShotRow[]>> = {
  star: [
    [0, 5, 0.04, -0.55],
    [5, 7.5, 0.05, -0.3],
    [star('torn-apart'), 9.5, 0.07, -0.05],
    [star('torn-apart') + 4.8, 8, 0.1, 0],
    [star('torn-apart') + 8, 11, 0.16, 0.12],
    [star('torn-apart') + 12, 28, 0.38, 0.4],
    [star('thread'), 76, 0.6, 0.75],
    [star('thread') + 3, 175, 0.68, 0.9],
    [star('thread') + 6.4, 490, 0.7, 1.05],
    [star('thread') + 9, 1250, 0.68, 1.18],
    [star('thread') + 11.2, 3300, 0.64, 1.28],
    [star('falling-back') - 1.2, 10_500, 0.58, 1.36],
    [star('falling-back') + 5, 25_000, 0.46, 1.5],
    [star('falling-back') + 11, 22_000, 0.36, 1.75],
    [star('fading'), 17_000, 0.26, 2],
    [star('fading') + 8, 260, 0.1, 2.35],
    [star('bursts') - 1, 170, 0.07, 2.6],
    [star('bursts') + 2.6, 1500, 0.16, 2.78],
    [star('bursts') + 7, 2400, 0.24, 2.98],
    [tideStories.star.seconds, 2700, 0.26, 3.6],
  ],
  moon: [
    beside(0, 58, 0.02, 0.4),
    beside(4, 72, 0.05, 0.3),
    [moon('sinking') + 2.5, 22_500, 0.34, 0.25],
    [moon('sinking') + 6, 20_500, 0.28, 0.35],
    beside(moon('breaking') - 0.5, 64, 0, 0.3),
    beside(moon('breaking') + 6, 52, 0.03, 0.15),
    beside(moon('breaking') + 11, 80, 0.08, 0),
    beside(moon('breaking') + 16, 140, 0.16, -0.15),
    beside(moon('spreading') - 5, 340, 0.24, -0.3),
    [moon('spreading') + 1.5, 12_500, 0.42, 0.75],
    [moon('spreading') + 9, 16_500, 0.42, 0.5],
    [moon('ring') + 3, 15_000, 0.32, 0.3],
    [moon('ring') + 9, 10_500, 0.08, 0.1],
    [moon('raining-down') - 1, 8500, 0.05, 0.05, 0.15],
    [moon('raining-down') + 5, 2300, 0.06, 0.1, 1],
    [moon('raining-down') + 12, 1700, 0.12, 0.25, 1],
    [moon('raining-down') + 17, 9000, 0.24, 0.25, 0.2],
    [tideStories.moon.seconds, 15_500, 0.32, 0.15],
  ],
};

/** One smooth move through all of them. */
const cameraWay = (id: TideId, unit: number): ((seconds: number) => Shot) => {
  const rows = SHOTS[id];
  const through = (value: (row: ShotRow) => number) =>
    smoothWay(
      rows.map(([at]) => at),
      rows.map(value),
    );
  // By its logarithm: a zoom at an even pace.
  const distance = through(([, value]) => Math.log(value * unit));
  const lift = through(([, , value]) => value);
  const turn = through(([, , , value]) => value);
  const edge = through(([, , , , value]) => value ?? 0);
  return (seconds) => ({
    distance: Math.exp(distance(seconds)),
    lift: lift(seconds),
    turn: turn(seconds),
    edge: edge(seconds),
  });
};
const WAYS = { star: cameraWay('star', STAR_KM), moon: cameraWay('moon', 1) };

/** The camera at a second of the story, before the user turns or zooms it. */
export const shotAt = ({ id }: TideStory, seconds: number): Shot => WAYS[id](seconds);

/** How far the camera has turned, with the star and by itself. */
function turnAt(id: TideId, seconds: number): number {
  const { turn } = shotAt(tideStories[id], seconds);
  if (id === 'moon') return turn;
  const [x, y] = starPlaceAt(Math.min(SWINGS_UNTIL, tideStories.star.momentAt(seconds)));
  return turn + Math.atan2(y, x);
}

/** Where on its orbit Phobos is shown, km from Mars. */
export function moonPlace(seconds: number): Vec3 {
  const days = moonStory.momentAt(seconds);
  const angle = shownLap(seconds) + aheadAt(days);
  const away = phobosAt(days);
  return [away * Math.cos(angle), away * Math.sin(angle), 0];
}

/** From Mars towards the Sun, on ecliptic axes. Any such direction comes up once in a Martian year. */
const SUNWARD: Readonly<Vec3> = [Math.cos(310 * DEG), Math.sin(310 * DEG), 0];

/** When the middle of the Milky Way is this far to the side of the black hole. */
const GALAXY_BEHIND = { at: star('torn-apart') + 3, turn: 0.5 } as const;

/** Axes of each orbit as columns, on ecliptic axes: z out of its plane. */
const BASES: Readonly<Record<TideId, Mat3>> = {
  // How it lies is not known. The bright part of the Milky Way stands behind the hole while the star is torn
  // apart, and its band is close to the orbit all around, so that there is light for the hole to bend.
  star: (() => {
    const { yaw, pitch } = TIDE_POSES.star;
    const { at, turn } = GALAXY_BEHIND;
    return multiply(facingGalaxy(pitch, 0.35), rotationZ(-turnAt('star', at) - turn - yaw));
  })(),
  // The equator of Mars, with the Sun above the x axis.
  moon: (() => {
    const axes = bodyAxes(bodyById('mars')!, 0);
    const z: Vec3 = [axes[2], axes[5], axes[8]];
    const x = addScaled([0, 0, 0], SUNWARD, z, -dot(SUNWARD, z));
    normalize(x, x);
    const y = cross([0, 0, 0], z, x);
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  })(),
};
/** Towards the Sun, on the axes of the orbit around Mars. */
export const SUN_WAY: Readonly<Vec3> = applyTranspose([0, 0, 0], BASES.moon, SUNWARD);

/** What yaw and pitch of the camera refer to. */
export const tideAxes = ({ story, seconds }: TideTime): Mat3 =>
  multiply(
    multiply(BASES[story.id], rotationZ(turnAt(story.id, seconds))),
    rotationY(-shotAt(story, seconds).lift),
  );

/** Close up it circles the star or the moon, from afar the middle: how far that is, in distances to the middle. */
const LETS_GO = 1.2;
/** Seconds of the story over which there is no longer a star or a moon to look at. */
const SCATTERED = {
  star: [star('falling-back') - 2, star('falling-back') + 6],
  moon: [moon('spreading') + 2, moon('spreading') + 8],
} as const;
/** The spot at the edge of Mars: how far it is around from the camera, radians, and from the middle, radii. */
const EDGE = { around: 1.12, away: 1.03 } as const;
/** Its place, km from the middle of Mars, a little nearer to the camera or further around. */
export function edgeSpot(seconds: number, yaw: number, further = 0): Vec3 {
  const angle = turnAt('moon', seconds) + yaw + EDGE.around + further;
  const away = EDGE.away * MARS.radius;
  return [away * Math.cos(angle), away * Math.sin(angle), 0];
}

/** What the camera circles, relative to the middle, km on ecliptic axes. */
function focusAt({ story, seconds, moment }: TideTime, yaw: number): Vec3 {
  const { distance, edge } = shotAt(story, seconds);
  const place = story.id === 'star' ? starPlaceAt(moment) : moonPlace(seconds);
  const gone = ramp(seconds, ...SCATTERED[story.id]);
  const share = (1 - gone) * Math.exp(-((distance / (LETS_GO * length(place))) ** 2));
  scale(place, place, share);
  if (edge > 0) {
    addScaled(place, place, edgeSpot(seconds, yaw), edge);
  }
  return apply(place, BASES[story.id], place);
}

/** @param yaw of the camera: the edge of Mars is on the same side of the view from everywhere */
export const locateTide = (tides: TideTime, yaw: number, out: Vec3): Vec3 =>
  add(out, MIDDLE, focusAt(tides, yaw));

/** How close the camera may come, km, and how far away it can go. */
export function tideZoom({ story, seconds, shot }: TideTime): { min: number; max: number } {
  const { distance, edge } = shotAt(story, seconds);
  const [torn, heavy] =
    story.id === 'star' ? [1.7 * STAR_KM, 12 * GRAVITATIONAL_KM] : [17, 1.15 * MARS.radius];
  // Close up, the hole or Mars is not in the way.
  const close =
    story.id === 'star'
      ? seconds < SCATTERED.star[0] && distance < 0.5 * length(starPlaceAt(story.momentAt(seconds)))
      : seconds < SCATTERED.moon[0] && distance < 3000;
  const near = close ? torn : heavy + (500 - heavy) * edge;
  // Never further than where the story puts the camera, or it would not find back to its own distance.
  return { min: Math.min(near, 0.8 * distance, 0.8 * shot), max: FARTHEST[story.id] };
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.4;

/** Moves the story and the camera on by one frame. */
export function advanceTides(simulation: Simulation, seconds: number): void {
  const { tides, rig } = simulation;
  if (!tides.active) return;
  // The story waits for the camera.
  if (!rig.flying) tides.advance(seconds);
  const wanted = shotAt(tides.story, tides.seconds).distance;
  const next = tides.shot * (wanted / tides.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  const factor = next / tides.shot;
  tides.shot = next;
  rig.carry(factor, tideZoom(tides).min);
  if (rig.focusId === TIDE_PLACE) rig.followAxes(tideAxes(tides));
}

/** What the scene needs to know in one frame. Null from elsewhere. */
export interface TideView {
  story: TideStory;
  /** Seconds into the story, and days in it. */
  seconds: number;
  moment: number;
  /** The axes of the orbit as columns, and the black hole or Mars relative to the camera, km. Ecliptic axes. */
  axes: Mat3;
  middle: Vec3;
  /** The camera relative to that, on the axes of the orbit, km. */
  eye: Vec3;
  /** Angle covered by one mark in the middle of the view, radians. */
  markAngle: number;
  /** How the hole bends the light of the sky, as in app/life.ts. */
  lens: { towards: Vec3; strength: number } | null;
}

/** From here on it is only a dot, km. */
const LOST_KM = 0.6 * LIGHT_YEAR_KM;

export function tideView({ tides, rig }: Simulation, markAngle: number): TideView | null {
  const offset = rig.offsetFrom(TIDE_PLACE);
  if (!offset || length(offset) > LOST_KM) return null;
  const { story, seconds, moment } = tides;
  const axes = BASES[story.id];
  const middle = add([0, 0, 0], offset, focusAt(tides, rig.yaw));
  scale(middle, middle, -1);
  const away = length(middle);
  return {
    ...{ story, seconds, moment, axes, middle, markAngle },
    eye: apply([0, 0, 0], transpose(axes), scale([0, 0, 0], middle, -1)),
    lens:
      story.id === 'star'
        ? { towards: normalize([0, 0, 0], middle), strength: (4 * GRAVITATIONAL_KM) / away }
        : null,
  };
}

/** A place on the axes of the orbit, relative to the camera on ecliptic axes, km. */
export const seenFrom = ({ axes, middle }: TideView, place: Readonly<Vec3>): Vec3 => {
  const out = apply([0, 0, 0], axes, place);
  return add(out, out, middle);
};
