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
import { indexAt, ramp } from '@/core/stories/stages.ts';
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
interface Shot {
  at: number;
  /** km */
  distance: number;
  /** What it circles: 0 for the star or the moon, 1 for the black hole or Mars. */
  middle: number;
  /** How far it rises above the orbit and moves on around it on top of the usual pose, radians. */
  lift: number;
  turn: number;
}

type ShotRow = readonly [at: number, distance: number, middle: number, lift: number, turn: number];
const shots = (unit: number, rows: readonly ShotRow[]): readonly Shot[] =>
  rows.map(([at, distance, middle, lift, turn]) => ({
    ...{ at, middle, lift, turn },
    distance: distance * unit,
  }));

const startIn = (id: TideId, stage: string): number => {
  const { stages, stageStarts } = tideStories[id];
  return stageStarts[stages.findIndex((one) => one.id === stage)];
};
const star = (stage: string): number => startIn('star', stage);
const moon = (stage: string): number => startIn('moon', stage);

const SHOTS: Readonly<Record<TideId, readonly Shot[]>> = {
  star: shots(STAR_KM, [
    [0, 10, 0, 0, 0],
    [star('torn-apart') + 1, 7.5, 0, 0.05, 0],
    [star('torn-apart') + 5, 8, 0, 0.12, 0],
    [star('torn-apart') + 10, 22, 0, 0.4, 0.2],
    [star('thread') - 0.5, 95, 0, 0.75, 0.7],
    [star('thread') + 5, 420, 0, 0.75, 1.1],
    [star('thread') + 9, 1900, 0.02, 0.7, 1.2],
    [star('thread') + 12, 9000, 0.5, 0.62, 1.3],
    [star('falling-back'), 20_000, 0.9, 0.55, 1.35],
    [star('falling-back') + 6, 23_000, 1, 0.45, 1.4],
    [star('falling-back') + 14, 27_000, 1, 0.35, 1.5],
    [star('fading') + 0.5, 25_000, 1, 0.3, 1.6],
    [star('fading') + 6, 230, 1, 0.1, 1.8],
    [star('fading') + 10, 190, 1, 0.08, 1.9],
    [star('bursts') + 4, 3200, 1, 0.3, 2],
    [tideStories.star.seconds, 3600, 1, 0.32, 2.4],
  ]),
  moon: shots(1, [
    [0, 27_000, 1, 0.3, 2.5],
    [moon('sinking') + 3, 24_000, 1, 0.24, 1.6],
    [moon('sinking') + 8, 21_000, 1, 0.2, 0.9],
    [moon('breaking') - 1.5, 62, 0, 0, 0],
    [moon('breaking') + 6, 58, 0, 0.04, 0],
    [moon('breaking') + 9, 85, 0, 0.08, 0],
    [moon('breaking') + 13, 130, 0, 0.14, 0],
    [moon('spreading') - 4, 420, 0, 0.3, 0],
    [moon('spreading') + 1, 3500, 0, 0.45, -0.5],
    [moon('spreading') + 6, 24_000, 1, 0.42, -1.2],
    [moon('ring'), 22_000, 1, 0.3, -1.3],
    [moon('ring') + 9, 17_000, 1, 0.12, -1.5],
    [moon('raining-down') + 4, 21_000, 1, 0.3, -1.6],
    [tideStories.moon.seconds, 23_000, 1, 0.34, -1.7],
  ]),
};

const smooth = (share: number): number => share * share * (3 - 2 * share);

/** The camera at a second of the story, before the user turns or zooms it. */
export function shotAt({ id }: TideStory, seconds: number): Shot {
  const rows = SHOTS[id];
  const index = indexAt(
    rows.map(({ at }) => at),
    seconds,
  );
  const from = rows[index];
  const to = rows[Math.min(rows.length - 1, index + 1)];
  const share = smooth(ramp(seconds, from.at, Math.max(to.at, from.at + 1e-6)));
  const mixed = (a: number, b: number) => a + (b - a) * share;
  return {
    at: seconds,
    distance: from.distance * (to.distance / from.distance) ** share,
    middle: mixed(from.middle, to.middle),
    lift: mixed(from.lift, to.lift),
    turn: mixed(from.turn, to.turn),
  };
}

/** From where the camera looks at each story, relative to the way from the middle outwards. */
export const TIDE_POSES: Readonly<Record<TideId, Pick<CameraPose, 'yaw' | 'pitch'>>> = {
  star: { yaw: 0.2, pitch: 0.1 },
  moon: { yaw: 0.42, pitch: 0.16 },
};
/** How far one can zoom out, km. */
const FARTHEST: Readonly<Record<TideId, number>> = { star: 2500 * AU_KM, moon: 5e5 };

/** Up to this many days after its closest approach the camera swings around with the star. */
const SWINGS_UNTIL = 0.3;
/**
 * Around Mars everything goes by a lap that is shown slower than it is, or it would be a blur: radians per
 * second of the story. The Sun stands behind the camera while Phobos breaks up.
 */
const LAP_PACE = 0.11;
const SUN_BEHIND = moon('breaking') + 12;
/** Seconds in which the camera stops going around with the moon, and when it has stopped. */
const LETS_GO = { until: moon('spreading') + 7, over: 9 };

/** Angle of Phobos around Mars as it is shown, and of whatever goes around as fast. 0 is towards the Sun. */
export const shownLap = (seconds: number): number => LAP_PACE * (seconds - SUN_BEHIND);

/** How far the camera has turned, with the star or the moon and by itself. */
function turnAt(id: TideId, seconds: number): number {
  const { turn } = shotAt(tideStories[id], seconds);
  if (id === 'star') {
    const [x, y] = starPlaceAt(Math.min(SWINGS_UNTIL, tideStories.star.momentAt(seconds)));
    return turn + Math.atan2(y, x);
  }
  const { until, over } = LETS_GO;
  const past = Math.min(over, Math.max(0, seconds - (until - over)));
  return turn + shownLap(Math.min(seconds, until - over) + past - past ** 2 / (2 * over));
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

/** Axes of each orbit as columns, on ecliptic axes: z out of its plane. */
const BASES: Readonly<Record<TideId, Mat3>> = {
  // How it lies is not known. In the end, the middle of the Milky Way stands behind the hole. Its band is close
  // to the orbit all around, so that there is light for the hole to bend.
  star: (() => {
    const { yaw, pitch } = TIDE_POSES.star;
    const end = tideStories.star.seconds;
    const { lift } = shotAt(tideStories.star, end);
    return multiply(facingGalaxy(pitch + lift, 0), rotationZ(-turnAt('star', end) - yaw));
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

/** What the camera circles, relative to the middle, km on ecliptic axes. */
function focusAt({ story, seconds, moment }: TideTime): Vec3 {
  const { middle } = shotAt(story, seconds);
  if (middle === 1) return [0, 0, 0];
  const place = story.id === 'star' ? starPlaceAt(moment) : moonPlace(seconds);
  scale(place, place, 1 - middle);
  return apply(place, BASES[story.id], place);
}

export const locateTide = (tides: TideTime, out: Vec3): Vec3 => add(out, MIDDLE, focusAt(tides));

/** How close the camera may come, km, and how far away it can go. */
export function tideZoom({ story, seconds }: TideTime): { min: number; max: number } {
  const { middle } = shotAt(story, seconds);
  const [torn, heavy] =
    story.id === 'star' ? [1.7 * STAR_KM, 12 * GRAVITATIONAL_KM] : [17, 1.15 * MARS.radius];
  return { min: middle < 0.5 ? torn : heavy, max: FARTHEST[story.id] };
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
  rig.carry(next / tides.shot, tideZoom(tides).min);
  tides.shot = next;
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
  const middle = add([0, 0, 0], offset, focusAt(tides));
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
