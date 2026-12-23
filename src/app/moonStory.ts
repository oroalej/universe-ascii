import type { CameraPose } from '@/app/CameraRig.ts';
import type { MoonTime } from '@/app/MoonTime.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { type Mat3, multiply, rotationY, rotationZ } from '@/core/math/mat3.ts';
import { add, addScaled, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  CLOSEST,
  EARTH_RADIUS,
  FARTHEST_SUN,
  MOON_RADIUS,
  moonAt,
  type MoonState,
  shadowLength,
} from '@/core/moon/drift.ts';
import { agoAt, birth, moonStory, startOf } from '@/core/moon/story.ts';
import { LIGHT_YEAR_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { sunLife, TODAY as SUN_TODAY } from '@/core/stars/sunLife.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { ramp } from '@/core/stories/stages.ts';

/** The place that the camera circles there. It moves with the story. */
export const MOON_PLACE = 'moon-story';

/** Where the Earth of the story stands: an empty spot 3 light-years beside the planets, so that the sky is ours. */
const MIDDLE: Readonly<Vec3> = [0, 3 * LIGHT_YEAR_KM, 0];

const COLLISION = startOf('collision');
const SECOND = startOf('second-blow');
const DISC = startOf('disc');
export const GATHERING = startOf('gathering');
export const MOLTEN = startOf('molten');
const CRUST = startOf('crust');
const BASINS = startOf('basins');
const LAVA = startOf('lava');
export const DRIFTING = startOf('drifting');
export const NOW = startOf('today');
export const ECLIPSES = startOf('last-eclipses');

/*
 * Laps and turns take hours, while the story runs through billions of years. From the time on when single laps would
 * be a blur, both are shown slower than they are. The Earth is slowed by the same factor all the way, so that one can
 * see its days getting longer.
 */

/** Radians per second of the story in which the Moon is shown to go around. */
const LAP_PACES: readonly (readonly [at: number, pace: number])[] = [
  [MOLTEN - 5, 0.55],
  [MOLTEN + 2, 0.16],
  [LAVA + 8, 0.12],
  [DRIFTING + 4, 0.34],
  [NOW - 2, 0.3],
  [NOW + 3, 0.1],
  [ECLIPSES, 0.05],
  [ECLIPSES + 3, 0],
];
const lapPace = (seconds: number): number => {
  const next = LAP_PACES.findIndex(([at]) => at > seconds);
  if (next === 0) return LAP_PACES[0][1];
  if (next < 0) return LAP_PACES[LAP_PACES.length - 1][1];
  const [[from, one], [to, two]] = [LAP_PACES[next - 1], LAP_PACES[next]];
  return one + (two - one) * ramp(seconds, from, to);
};
/** Radians per second at which the Earth is shown to turn when its days are as short as after the collision. */
const SPIN_PACE = 1.15;

/** The smaller of two paces, without a corner. */
const gently = (pace: number, most: number): number => pace / (1 + (pace / most) ** 4) ** 0.25;

const STEP = 0.05;
const STEPS = Math.ceil(moonStory.seconds / STEP) + 1;

/** Angles as they are shown, added up from the start of the story. */
const shown = (() => {
  /** How much the whole cloud of debris is turned back. */
  const back = new Float64Array(STEPS);
  const lap = new Float64Array(STEPS);
  const spin = new Float64Array(STEPS);
  spin[0] = 0;
  for (let i = 1; i < STEPS; i++) {
    const seconds = (i - 0.5) * STEP;
    const gathering = seconds > GATHERING && seconds < MOLTEN;
    const hours = moonStory.perSecond(seconds) * 24;
    let pace = lapPace(seconds);
    let turn = (SPIN_PACE * birth.earthDay) / moonAt(agoAt(moonStory.momentAt(seconds))).day;
    if (gathering) {
      const real = (TAU * hours) / birth.moon.lap;
      pace = gently(real, pace);
      back[i] = back[i - 1] + (pace - real) * STEP;
      turn = gently((TAU * hours) / birth.earthDay, SPIN_PACE);
    } else {
      back[i] = back[i - 1];
      if (seconds < GATHERING) turn = 0;
    }
    lap[i] = lap[i - 1] + pace * STEP;
    spin[i] = spin[i - 1] + turn * STEP;
  }
  const at = (values: Float64Array, seconds: number): number => {
    const place = Math.min(STEPS - 1.001, Math.max(0, seconds / STEP));
    const i = Math.floor(place);
    return values[i] + (values[i + 1] - values[i]) * (place - i);
  };
  const [ended, turned] = [at(lap, MOLTEN), at(back, MOLTEN)];
  return {
    back: (seconds: number) => at(back, seconds),
    // The Moon is where the computed one ends up.
    lap: (seconds: number) => at(lap, seconds) - ended + birth.moon.angle + turned,
    spin: (seconds: number) => birth.earthTurned + at(spin, seconds),
  };
})();

/** How far the debris is shown to have gone around, compared with its real angle, radians. */
export const turnedBack = shown.back;
/** How far the Earth is shown to have turned since the collision was computed to its end, radians. */
export const shownSpin = shown.spin;
/** Angle of the Moon around the Earth as it is shown, radians. */
export const lapAt = shown.lap;

/** Where the camera is at a second of the story. */
interface Shot {
  /** From what it circles, km. */
  distance: number;
  /** How far it rises above the orbit, and where around it stands, radians. */
  lift: number;
  around: number;
  /** 0 to circle the Earth, 1 for the Moon. From far away it is the Earth in any case. */
  moon: number;
  /** A spot next to the Earth, km. */
  aside: readonly [x: number, y: number];
  /** How far the Sun is from the camera, around the Earth, radians. */
  sun: number;
}
interface Row extends Partial<Shot> {
  at: number;
  distance: number;
  lift: number;
  around: number;
}

/** Around as far as it takes to get evenly from the shot before to the next one that says where it stands. */
const ON_THE_WAY = NaN;
const BESIDE = -0.95;
/** Looks at the side of the Moon with this longitude, degrees east. Its near side faces the Earth. */
const facing = (at: number, distance: number, latitude: number, east: number): Row => ({
  ...{ at, distance, moon: 1 },
  lift: latitude * DEG,
  around: shown.lap(at) + Math.PI + east * DEG,
});
/** Looks from this far around, counted from the Moon. */
const fromMoon = (at: number, distance: number, lift: number, ahead: number): Row => ({
  ...{ at, distance, lift },
  around: shown.lap(at) + ahead,
});

const SHOTS: readonly Row[] = [
  // Theia comes from the left, and we see the two touch from the side. Then the camera follows its arm around the Earth, to
  // where that falls back.
  { at: 0, distance: 70_000, lift: 0.2, around: 1.5, aside: [14_000, 1000] },
  { at: 5.5, distance: 52_000, lift: 0.26, around: 1.62, aside: [10_000, 2500] },
  { at: COLLISION, distance: 31_000, lift: 0.34, around: 1.8, aside: [3500, 2500] },
  { at: COLLISION + 4, distance: 35_000, lift: 0.45, around: 1.95, aside: [0, 2000] },
  { at: COLLISION + 9, distance: 54_000, lift: 0.72, around: 2.35, aside: [-8000, -4000] },
  { at: SECOND, distance: 80_000, lift: 0.9, around: 3.2, aside: [-12_000, -14_000] },
  { at: SECOND + 5, distance: 76_000, lift: 0.8, around: 4.1, aside: [-7000, -13_000] },
  { at: SECOND + 9, distance: 50_000, lift: 0.55, around: 4.9, aside: [0, -6000] },
  { at: SECOND + 13, distance: 52_000, lift: 0.55, around: 5.2, aside: [1000, 0] },
  { at: DISC, distance: 86_000, lift: 0.62, around: 5.45 },
  { at: DISC + 5, distance: 96_000, lift: 0.45, around: 5.6 },
  { at: GATHERING + 2, distance: 92_000, lift: 0.4, around: ON_THE_WAY },
  { at: GATHERING + 8, distance: 108_000, lift: 0.55, around: ON_THE_WAY },
  { ...fromMoon(MOLTEN - 4, 80_000, 0.42, 0.3), moon: 0 },
  { ...fromMoon(MOLTEN + 0.5, 13_000, 0.16, 0.34), moon: 1 },
  { ...fromMoon(MOLTEN + 5, 9500, 0.1, 0.3), moon: 1 },
  { ...fromMoon(MOLTEN + 10, 8200, 0.12, 0.42), moon: 1 },
  facing(CRUST, 7600, 6, 212),
  facing(CRUST + 5, 6200, 4, 222),
  facing(CRUST + 10, 6000, -12, 215),
  facing(BASINS + 1.5, 7000, -34, 200),
  facing(BASINS + 5, 7200, -14, 140),
  facing(BASINS + 9, 7000, 6, 70),
  facing(BASINS + 14, 6600, 0, 35),
  facing(BASINS + 19, 6300, 14, 5),
  facing(BASINS + 23, 6300, 8, -40),
  facing(BASINS + 25.5, 6400, 2, -70),
  facing(LAVA + 2, 6300, 8, -52),
  facing(LAVA + 6, 5700, 14, -14),
  facing(LAVA + 11, 5700, 10, 14),
  facing(DRIFTING, 7000, 9, 22),
  { ...fromMoon(DRIFTING + 5.5, 830_000, 0.6, -2.6), moon: 1 },
  { at: DRIFTING + 13, distance: 880_000, lift: 0.52, around: ON_THE_WAY, moon: 1 },
  { at: DRIFTING + 19, distance: 860_000, lift: 0.42, around: ON_THE_WAY, moon: 1 },
  { ...facing(NOW + 2.8, 6600, 3, 2), sun: -0.5 },
  { ...facing(NOW + 5.2, 5000, -22, -12), sun: -0.4 },
  { ...fromMoon(NOW + 11.5, 9000, 0.12, 0.16), moon: 1 },
  { ...fromMoon(NOW + 12.9, 26_000, 0.13, 0.17), moon: 0.88 },
  { ...fromMoon(NOW + 14.3, 46_000, 0.17, 0.22), moon: 0.35 },
  { ...fromMoon(NOW + 15.9, 40_000, 0.3, 0.45), moon: 0 },
  { ...fromMoon(NOW + 20.5, 42_000, 0.55, 0.8), moon: 0 },
  fromMoon(ECLIPSES + 3, 27_000, 0.3, 0.72),
  fromMoon(ECLIPSES + 7, 27_000, 0.26, 0.8),
  { ...fromMoon(ECLIPSES + 13, 62_000, 0.3, 1.05), aside: [14_000, 0] },
  { ...fromMoon(moonStory.seconds, 78_000, 0.3, 1.1), aside: [18_000, 0] },
];

/** One smooth move through all of them. */
const camera = (() => {
  // Always the short way around from one shot to the next.
  const rows: Required<Row>[] = [];
  for (const [i, row] of SHOTS.entries()) {
    const { at: since, around: before } = rows[rows.length - 1] ?? row;
    const next = SHOTS.slice(i).find((one) => !Number.isNaN(one.around))!;
    const turn = Math.atan2(Math.sin(next.around - before), Math.cos(next.around - before));
    const around = before + turn * (next === row ? 1 : (row.at - since) / (next.at - since));
    const eclipse = row.at > ECLIPSES;
    rows.push({
      ...{ moon: 0, aside: [0, 0], sun: BESIDE },
      ...row,
      around,
      // The Moon stands right in front of the Sun then.
      ...(eclipse && { sun: shown.lap(row.at) - around }),
    });
  }
  const last = rows[rows.length - 1];
  const turns = Math.round((last.sun - BESIDE) / TAU) * TAU;
  for (const row of rows) if (row.at > ECLIPSES) row.sun -= turns;
  const way = (value: (row: Required<Row>) => number) =>
    smoothWay(
      rows.map(({ at }) => at),
      rows.map(value),
    );
  // By its logarithm: a zoom at an even pace.
  const distance = way((row) => Math.log(row.distance));
  const [lift, around] = [way((row) => row.lift), way((row) => row.around)];
  const [moon, sun] = [way((row) => row.moon), way((row) => row.sun)];
  const [x, y] = [way((row) => row.aside[0]), way((row) => row.aside[1])];
  return (seconds: number): Shot => ({
    distance: Math.exp(distance(seconds)),
    lift: lift(seconds),
    around: around(seconds),
    moon: moon(seconds),
    sun: sun(seconds),
    aside: [x(seconds), y(seconds)],
  });
})();

/** The camera at a second of the story, before the user turns or zooms it. */
export const moonShot = camera;
export const MOON_POSE: Pick<CameraPose, 'yaw' | 'pitch'> = { yaw: 0, pitch: 0 };

/** What yaw and pitch of the camera refer to. */
export function moonAxes({ seconds }: MoonTime): Mat3 {
  const { around, lift } = moonShot(seconds);
  return multiply(rotationZ(around), rotationY(-lift));
}

/** Where the Moon is shown, km from the Earth on ecliptic axes. Before it is one, where its pieces will end up. */
export function moonSpot(seconds: number, state: MoonState): Vec3 {
  const angle = shown.lap(seconds);
  // The last total eclipses happen while it is closest.
  const closer = 1 - (1 - CLOSEST) * ramp(seconds, ECLIPSES, ECLIPSES + 3);
  const distance = state.distance * closer;
  return [distance * Math.cos(angle), distance * Math.sin(angle), 0];
}

/** The state of things at a second of the story. */
const stateAt = (seconds: number): MoonState => moonAt(agoAt(moonStory.momentAt(seconds)));

/** The camera leaves the Moon for the Earth while its distance grows from this to that, in distances of the Moon. */
const LETS_GO = [0.25, 1.6] as const;

/** What the camera circles, km from the Earth on ecliptic axes. */
function focusAt({ seconds }: MoonTime): Vec3 {
  const { distance, moon, aside, around } = moonShot(seconds);
  const place = moonSpot(seconds, stateAt(seconds));
  const gone = ramp(distance / length(place), ...LETS_GO);
  const share = moon * (1 - gone * gone * (3 - 2 * gone));
  scale(place, place, share);
  if (seconds > ECLIPSES) {
    // Next to the Earth, on the side of the shadow.
    const lap = shown.lap(seconds) - around;
    return addScaled(place, place, rotated(lap + around), aside[0]);
  }
  return add(place, place, [aside[0], aside[1], 0]);
}
const rotated = (angle: number): Vec3 => [Math.cos(angle), Math.sin(angle), 0];

export const locateMoonStory = (time: MoonTime, out: Vec3): Vec3 => add(out, MIDDLE, focusAt(time));

/** How close the camera may come, km, and how far away it can go. */
export function moonZoom({ seconds, shot }: MoonTime): { min: number; max: number } {
  const { distance, moon } = moonShot(seconds);
  const near = moon > 0.5 ? 1.25 * MOON_RADIUS : 1.3 * EARTH_RADIUS;
  return { min: Math.min(near, 0.8 * distance, 0.8 * shot), max: 4e6 };
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.4;

/** Moves the story and the camera on by one frame. */
export function advanceMoonStory(simulation: Simulation, seconds: number): void {
  const { moonTime, rig } = simulation;
  if (!moonTime.active) return;
  // The story waits for the camera.
  if (!rig.flying) moonTime.advance(seconds);
  const wanted = moonShot(moonTime.seconds).distance;
  const next = moonTime.shot * (wanted / moonTime.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  const factor = next / moonTime.shot;
  moonTime.shot = next;
  rig.carry(factor, moonZoom(moonTime).min);
  if (rig.focusId === MOON_PLACE) rig.followAxes(moonAxes(moonTime));
}

/** What the scene needs to know in one frame. Null from elsewhere. */
export interface MoonView {
  /** Seconds into the story, days in it, hours since contact, and years before today. */
  seconds: number;
  moment: number;
  hours: number;
  ago: number;
  state: MoonState;
  /** The Earth and the Moon relative to the camera, km on ecliptic axes. */
  earth: Vec3;
  moon: Vec3;
  /** From the Earth to the Moon. */
  spot: Vec3;
  /** Angle of the Moon around the Earth as it is shown. */
  lap: number;
  /** Towards the Sun. */
  sun: Vec3;
  /** How many times too large the Earth and the Moon are drawn. */
  swell: number;
  /** Angle covered by one mark in the middle of the view, radians. */
  markAngle: number;
}

/** From where one sees the whole orbit, both would be mere dots: there they are drawn this many times too large. */
export const SWELL = 8;
const SWELLS_FROM = [80_000, 500_000] as const;
function swellAt(seconds: number, distance: number): number {
  const far = ramp(distance, ...SWELLS_FROM);
  const share = ramp(seconds, DRIFTING, DRIFTING + 3) * (1 - ramp(seconds, NOW, NOW + 1.5));
  return 1 + (SWELL - 1) * share * far * far * (3 - 2 * far);
}

/** From here on it is only a dot, km. */
const LOST_KM = 0.6 * LIGHT_YEAR_KM;

export function moonStoryView({ moonTime, rig }: Simulation, markAngle: number): MoonView | null {
  const offset = rig.offsetFrom(MOON_PLACE);
  if (!offset || length(offset) > LOST_KM) return null;
  const { seconds, moment } = moonTime;
  const ago = agoAt(moment);
  const state = moonAt(ago);
  const earth = add([0, 0, 0], offset, focusAt(moonTime));
  scale(earth, earth, -1);
  const spot = moonSpot(seconds, state);
  const { around, sun } = moonShot(seconds);
  return {
    ...{ seconds, moment, hours: moment * 24, ago, state, earth, spot, markAngle },
    swell: swellAt(seconds, rig.distance),
    moon: add([0, 0, 0], earth, spot),
    lap: shown.lap(seconds),
    sun: rotated(around + sun),
  };
}

/** Axes of the Moon as columns: its near side looks at the Earth. */
export const moonBodyAxes = ({ lap }: MoonView): Mat3 => rotationZ(lap + Math.PI);

/** Axes of the Earth: tilted as far as it is thought to have been, always towards the same side. */
export function earthBodyAxes({ seconds, state }: MoonView): Mat3 {
  const tilt = state.tilt * DEG * ramp(seconds, MOLTEN, MOLTEN + 6);
  return multiply(rotationY(-tilt), rotationZ(shown.spin(seconds)));
}

/** Where the Moon's full shadow ends when all of it is as good as it gets, seen from the Earth. */
export function shadowTip({ ago, state, sun }: Pick<MoonView, 'ago' | 'state' | 'sun'>) {
  const sunRadius = sunLife.stateAt(SUN_TODAY - ago).radius * SUN_RADIUS_KM;
  const closest = CLOSEST * state.distance;
  return {
    /** The Moon at its closest, km from the Earth. */
    moon: scale([0, 0, 0], sun, closest),
    /** Distance to the tip, km; negative behind the middle of the Earth. */
    tip: closest - shadowLength(sunRadius),
    /** From the Moon back to the point where the edges of its half shadow meet, km. */
    apex: (FARTHEST_SUN * MOON_RADIUS) / (sunRadius + MOON_RADIUS),
    ...{ sunRadius, sunAway: FARTHEST_SUN },
  };
}
