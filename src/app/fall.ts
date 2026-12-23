import type { CameraPose } from '@/app/CameraRig.ts';
import type { FallViewId } from '@/app/FallTime.ts';
import { GALAXY_POSITION } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { DEG } from '@/core/constants.ts';
import {
  GAS_AXIS,
  GAS_SIDE,
  GRAVITATIONAL_RADIUS_KM,
  GRAVITATIONAL_SECONDS,
} from '@/core/galaxy/sagittariusA.ts';
import {
  falling,
  hovering,
  type LightTable,
  lightTable,
  type Watcher,
} from '@/core/gravity/bentLight.ts';
import { type FallStory, START_RADIUS, theirs, yours } from '@/core/gravity/fallStory.ts';
import { glide } from '@/core/math/glide.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { addScaled, cross, distance, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { useSettings } from '@/state/settings.ts';

/** The place that the camera circles there: the middle of Sagittarius A*. */
export const FALL_PLACE = 'fall';

/** From where you come: this far above the gas, and this far around it. A free choice. */
const ABOVE_GAS = 21 * DEG;
const AROUND = 250 * DEG;

const mix = (a: Readonly<Vec3>, x: number, b: Readonly<Vec3>, y: number): Vec3 =>
  addScaled([0, 0, 0], scale([0, 0, 0], a, x), b, y);

/** Straight up for you, away from the hole, on ecliptic axes. */
export const UPWARDS: Readonly<Vec3> = (() => {
  const other = cross([0, 0, 0], GAS_AXIS, GAS_SIDE);
  const flat = mix(GAS_SIDE, Math.cos(AROUND), other, Math.sin(AROUND));
  return mix(flat, Math.cos(ABOVE_GAS), GAS_AXIS, Math.sin(ABOVE_GAS));
})();
/** Level for you: towards the axis of the gas, and to the right of that when you look down with that side up. */
const LEVEL = normalize([0, 0, 0], addScaled([0, 0, 0], GAS_AXIS, UPWARDS, -Math.sin(ABOVE_GAS)));
const ASIDE = cross([0, 0, 0], LEVEL, UPWARDS);

const axesOf = (x: Readonly<Vec3>, z: Readonly<Vec3>): Mat3 => {
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
};

const startOf = (story: FallStory, id: string): number =>
  story.stageStarts[story.stages.findIndex((stage) => stage.id === id)];
const mine = (id: string): number => startOf(yours, id);

/** What your own eyes do: how far they turn up from straight down, and around, and half the height of what they take in. Degrees. */
const GAZE = {
  up: glide([
    [mine('looking-back') + 0.5, 0],
    [mine('looking-back') + 8, 180],
    [mine('inside') - 1.5, 180],
    [mine('inside') + 5, 90],
    [mine('last-second') - 0.5, 90],
    [mine('last-second') + 7, 31],
    [yours.seconds, 27],
  ]),
  around: glide([
    [mine('inside') - 1, 0],
    [mine('last-second'), 25],
    [mine('end'), 60],
    [yours.seconds + 1, 80],
  ]),
  half: glide([
    [0, 22.5],
    [mine('bent-light'), 21],
    [mine('no-more-orbits'), 35],
    [mine('horizon'), 47],
    [mine('looking-back'), 50],
    [mine('looking-back') + 8, 46],
    [mine('inside') + 5, 50],
    [mine('last-second') + 7, 57],
    [yours.seconds, 65],
  ]),
};

/** Next to you, the camera backs off once the tide draws everything out. Metres, before the user zooms. */
const ASIDE_METRES = glide([
  [0, 2.7],
  [mine('bent-light'), 2.3],
  [mine('last-second') + 6, 2.5],
  [mine('end') + 1, 4.6],
  [yours.seconds, 9.5],
]);
const ASIDE_HALF = 45;
/** How the camera goes around you, degrees. */
const ASIDE_TURN = glide([
  [0, -28],
  [yours.seconds, 34],
]);
/** From far away, the camera comes closer while you fall. Distance from the middle in G M / c^2. */
const FAR_DISTANCE = glide([
  [0, Math.log(330)],
  [9, Math.log(48)],
  [startOf(theirs, 'frozen'), Math.log(33)],
  [startOf(theirs, 'gone-dark'), Math.log(21)],
  [theirs.seconds, Math.log(18)],
]);

/** Where the camera of each view starts, on the axes of `axesFor`. For your eyes, and next to you, the distance only sets the zoom. */
export const FALL_POSES: Readonly<Record<FallViewId, CameraPose>> = {
  eyes: { yaw: 0, pitch: 0, distance: START_RADIUS * GRAVITATIONAL_RADIUS_KM },
  tides: { yaw: 0, pitch: 0.17, distance: START_RADIUS * GRAVITATIONAL_RADIUS_KM },
  far: { yaw: -1.35, pitch: 0.16, distance: START_RADIUS * GRAVITATIONAL_RADIUS_KM },
};
/** How much closer or further the user can go. */
const ZOOMS = { min: 0.2, max: 5 };
export const FALL_ZOOM = {
  min: ZOOMS.min * FALL_POSES.eyes.distance,
  max: ZOOMS.max * FALL_POSES.eyes.distance,
};

/** From when on you see your own body, second of the story. Before, it would only be in the way of the view. */
const BODY_FROM = mine('inside') + 5;
/** The level direction that you face while you can see your own body. Null before. */
export const facing = (seconds: number): Vec3 | null =>
  seconds < BODY_FROM ? null : levelAt(GAZE.around(seconds));
const levelAt = (turn: number): Vec3 =>
  mix(LEVEL, Math.cos(turn * DEG), ASIDE, Math.sin(turn * DEG));

/** What yaw and pitch refer to. Your eyes, and the camera next to you, turn with the story. */
export function axesFor(view: FallViewId, seconds: number): Mat3 {
  if (view === 'far') {
    const flat = normalize(
      [0, 0, 0],
      addScaled([0, 0, 0], UPWARDS, GAS_AXIS, -Math.sin(ABOVE_GAS)),
    );
    return axesOf(flat, GAS_AXIS);
  }
  const level = levelAt((view === 'tides' ? ASIDE_TURN : GAZE.around)(seconds));
  if (view === 'tides') return axesOf(level, UPWARDS);
  const up = GAZE.up(seconds) * DEG;
  // The camera stands opposite to where it looks.
  const back = mix(UPWARDS, Math.cos(up), level, -Math.sin(up));
  return axesOf(back, mix(level, Math.cos(up), UPWARDS, Math.sin(up)));
}

/** All that decides what is drawn. Lengths are in G M / c^2 unless a name says metres. */
export interface FallPicture {
  view: FallViewId;
  /** How strongly it is drawn on the way there, and how far the curtain between two views is open. 0 to 1. */
  strength: number;
  curtain: number;
  /** Whose eyes these are, and the way up from the hole to them. */
  watcher: Watcher;
  /** Where the light of the whole sky ends up for them. */
  sky: LightTable;
  upwards: Readonly<Vec3>;
  /**
   * The picture is stereographic, so that the dark disc is round wherever it is: the tangent of half the angle from the
   * middle to the upper edge.
   */
  lens: number;
  /** Next to you: from you to the camera, m. */
  metres: number;
  /** How far the gas has gone around, in G M / c^3. It does not race while the story does. */
  gasTime: number;
}

const FADES = [900 * GRAVITATIONAL_RADIUS_KM, 1800 * GRAVITATIONAL_RADIUS_KM];
const CURTAIN_SECONDS = 0.35;
/** The widest that a picture can get, as the tangent of half the angle. */
const WIDEST = Math.tan(37 * DEG);
const lensOf = (half: number): number => Math.tan((half / 2) * DEG);
/** Seconds in which you get from rest to the speed of the fall. */
const LET_GO = 4;

const STEP = 0.05;
/** The gas goes on by at most this many G M / c^3 per second. A lap at the last stable orbit takes 92. */
const FASTEST_GAS = 7;
const gasTable = (story: FallStory): readonly number[] => {
  let sum = 0;
  return Array.from({ length: Math.ceil(story.seconds / STEP) + 2 }, (_, i) => {
    if (i > 0)
      sum += STEP * Math.min(FASTEST_GAS, story.perSecond(i * STEP) / GRAVITATIONAL_SECONDS);
    return sum;
  });
};
const GAS_TABLES = { yours: gasTable(yours), theirs: gasTable(theirs) };
function gasTimeAt({ id }: FallStory, seconds: number): number {
  const at = seconds / STEP;
  const i = Math.floor(at);
  const table = GAS_TABLES[id];
  return table[i] + (table[i + 1] - table[i]) * (at - i);
}

let latest: { watcher: Watcher; sky: LightTable } | null = null;
/** The table takes about a millisecond, so it is kept while nothing moves. */
function skyOf(watcher: Watcher): { watcher: Watcher; sky: LightTable } {
  const { r, speed, scale: gain } = watcher;
  const same = latest?.watcher;
  if (!latest || same?.r !== r || same.speed !== speed || same.scale !== gain) {
    latest = { watcher, sky: lightTable(watcher) };
  }
  return latest;
}

/** The fall as it is on the screen, which follows the menus a moment later: a curtain falls between two views. */
export class FallStage {
  private shown: FallViewId | null = null;
  private curtain = 1;

  /** Shows a view at once, for a link. */
  open(view: FallViewId): void {
    this.shown = view;
    this.curtain = 1;
  }

  /** Runs in every frame, before anything is drawn. */
  update(simulation: Simulation, realSeconds: number): FallPicture | null {
    const { rig, fallTime } = simulation;
    const { fall: wanted } = useSettings.getState();
    if (!wanted) {
      this.shown = null;
      return null;
    }
    if (this.shown === null) {
      // On the way there. The story starts where the camera arrives.
      if (rig.flying) return onTheWay(simulation, 1);
      if (fallTime.seconds < 0.5 && wanted === 'eyes') this.open('eyes');
    }
    if (this.shown !== wanted) {
      this.curtain -= realSeconds / CURTAIN_SECONDS;
      if (this.curtain <= 0) {
        this.shown = wanted;
        this.curtain = 0;
        simulation.navigator.standAtFall(wanted);
      } else if (this.shown === null) return onTheWay(simulation, this.curtain);
    } else if (this.curtain < 1) {
      this.curtain = Math.min(1, this.curtain + realSeconds / CURTAIN_SECONDS);
    }
    const view = this.shown!;
    fallTime.tellFor(view);
    if (!rig.flying) fallTime.advance(realSeconds);
    if (view !== 'far') rig.followAxes(axesFor(view, fallTime.seconds));
    return pictureOf(simulation, view, this.curtain * endCurtain(simulation));
  }
}

/** The picture goes dark where the story ends. */
function endCurtain({ fallTime }: Simulation): number {
  const { story, seconds } = fallTime;
  return story.id === 'yours' ? Math.min(1, (story.seconds - seconds) / 1.1) : 1;
}

function onTheWay({ rig }: Simulation, curtain: number): FallPicture {
  const offset = rig.offsetFrom(FALL_PLACE) ?? scale([0, 0, 0], UPWARDS, FADES[1]);
  const away = distance(offset, [0, 0, 0]);
  return {
    view: 'eyes',
    strength: 1 - ramp(away, FADES),
    curtain,
    ...skyOf(hovering(Math.max(9, away / GRAVITATIONAL_RADIUS_KM))),
    upwards: normalize([0, 0, 0], offset),
    lens: lensOf(GAZE.half(0)),
    metres: 0,
    gasTime: 0,
  };
}

function pictureOf({ rig, fallTime }: Simulation, view: FallViewId, curtain: number): FallPicture {
  const { seconds, story, radius } = fallTime;
  const zoom = rig.distance / FALL_POSES[view].distance;
  const shared = { view, curtain, strength: 1, gasTime: gasTimeAt(story, seconds) };
  if (view === 'far') {
    return {
      ...shared,
      ...skyOf(hovering(Math.max(9, Math.exp(FAR_DISTANCE(seconds)) * zoom))),
      upwards: rig.backward,
      lens: lensOf(22.5),
      metres: 0,
    };
  }
  const share = Math.min(1, seconds / LET_GO);
  const watcher = falling(radius, share * share * (3 - 2 * share));
  const tides = view === 'tides';
  return {
    ...shared,
    ...skyOf(watcher),
    upwards: UPWARDS,
    lens: tides ? lensOf(ASIDE_HALF) : Math.min(WIDEST, lensOf(GAZE.half(seconds)) * zoom),
    metres: tides ? ASIDE_METRES(seconds) * zoom : 0,
  };
}

/** Where the hole is, km from the Sun. */
export const FALL_POSITION = GALAXY_POSITION;
