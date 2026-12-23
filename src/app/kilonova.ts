import type { CameraPose } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { DEG, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ARCSECOND_KM, EVENT, JET, KILONOVA_POSITION, SKY } from '@/core/kilonova/event.ts';
import { jetEnds } from '@/core/kilonova/light.ts';
import { DAY, jetHead, kilonovaStory, startOf } from '@/core/kilonova/story.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { ramp as share } from '@/core/stories/stages.ts';
import { apply, type Mat3, multiply, rotationY, rotationZ, transpose } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  copy,
  cross,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';

/** The places that the camera circles: the stars, or what became of them, and the middle of their galaxy. */
export const KILONOVA_PLACE = 'kilonova';
export const HOST_PLACE = 'ngc-4993';

/** From the middle of the galaxy to the stars, km. How much nearer or further away they are is not known. */
const FROM_HOST = addScaled(
  [0, 0, 0],
  scale([0, 0, 0], SKY.east, EVENT.offset.east * ARCSECOND_KM),
  SKY.north,
  EVENT.offset.north * ARCSECOND_KM,
);
const HOST_POSITION: Readonly<Vec3> = sub([0, 0, 0], KILONOVA_POSITION, FROM_HOST);

const columns = (x: Vec3, y: Vec3, z: Vec3): Mat3 =>
  [...[x[0], y[0], z[0]], ...[x[1], y[1], z[1]], ...[x[2], y[2], z[2]]] as Mat3;

/**
 * Axes of the orbit, on ecliptic axes: z along the jet that comes towards us, as measured, and the Earth above the
 * x axis. Its end moved to the east on the sky.
 */
export const KILONOVA_AXES: Mat3 = (() => {
  const earth = scale([0, 0, 0], SKY.away, -1);
  const tilt = JET.tilt * DEG;
  const z = addScaled([0, 0, 0], scale([0, 0, 0], earth, Math.cos(tilt)), SKY.east, Math.sin(tilt));
  const x = addScaled([0, 0, 0], earth, z, -Math.cos(tilt));
  normalize(x, x);
  return columns(x, cross([0, 0, 0], z, x), z);
})();
/** Towards the Earth, on those axes. */
export const EARTH_WAY: Readonly<Vec3> = [Math.sin(JET.tilt * DEG), 0, Math.cos(JET.tilt * DEG)];

/** Axes of the picture of the galaxy: x towards us, z to the north. */
export const HOST_AXES: Mat3 = columns(
  scale([0, 0, 0], SKY.away, -1),
  scale([0, 0, 0], SKY.east, -1),
  SKY.north,
);

/** From where the camera looks, on top of what the story does. */
export const KILONOVA_POSE = { yaw: 0.35, pitch: 0.12 } as const;
/** All of the galaxy, with room for its shells. */
export const HOST_POSE: Readonly<CameraPose> = {
  ...{ yaw: 0, pitch: 0 },
  distance: 88 * ARCSECOND_KM,
};
export const HOST_ZOOM = { min: 16 * ARCSECOND_KM, max: 420 * ARCSECOND_KM };

/** A smooth way through points: a second of the story, and a value there. */
const glide = (points: readonly (readonly [at: number, value: number])[]) =>
  smoothWay(
    points.map(([at]) => at),
    points.map(([, value]) => value),
  );

/** Where the camera is at a second of the story. */
interface Shot {
  /** From what it circles, km. */
  distance: number;
  /** How far it rises and moves around on top of the usual pose, radians. */
  lift: number;
  turn: number;
}

/** Light travels this far since the crash, km. */
const lightWay = (time: number): number => SPEED_OF_LIGHT_KMS * Math.max(1e-3, time);

const crash = startOf('crash');
const remnant = startOf('remnant');
const jet = startOf('jet');
const blue = startOf('blue');
const red = startOf('red');
const afterglow = startOf('afterglow');
const years = startOf('years');
const end = kilonovaStory.seconds;

/** Close up, by the second of the story, km. */
const CLOSE: readonly (readonly [at: number, distance: number])[] = [
  [0, 1250],
  [4, 640],
  [9, 290],
  [13.5, 160],
  [crash, 118],
  [crash + 8.5, 100],
  [crash + 10.5, 130],
  [crash + 13.5, 270],
  [crash + 17, 370],
  [remnant + 2, 390],
  [remnant + 7, 380],
  [jet - 0.5, 330],
  [jet + 1.3, 350],
];
/** Once the cloud is out, by how far light has come. */
const FAR = glide([
  [jet + 4, 0.62],
  [jet + 5.5, 0.86],
  [jet + 7, 1.25],
  [blue - 2, 1.5],
  [blue + 2, 1.3],
  [blue + 6.5, 1.14],
  [red, 1.12],
  [red + 9, 0.95],
  [afterglow, 1.6],
  [afterglow + 1.5, 8],
  [afterglow + 3.7, 29],
  [years - 1, 27],
  [years + 4, 17],
  [end, 8],
]);
const everySecond = (from: number, to: number): number[] =>
  Array.from({ length: Math.floor((to - from) * 2) + 1 }, (_, i) => from + i / 2);

/** By its logarithm: a zoom at an even pace. */
const distanceWay = glide(
  [
    ...CLOSE,
    ...everySecond(jet + 4, end).map(
      (at) => [at, FAR(at) * lightWay(kilonovaStory.momentAt(at))] as const,
    ),
  ].map(([at, distance]) => [at, Math.log(distance)] as const),
);
const liftWay = glide([
  [0, 0.22],
  [8, 0.34],
  [crash - 1, 0.3],
  [crash + 8, 0.44],
  [crash + 12.5, 1.12],
  [crash + 18, 1.15],
  [remnant + 2, 0.85],
  [remnant + 7, 0.5],
  [jet + 1, 0.36],
  [jet + 3.5, 0.16],
  [jet + 6, 0.02],
  [blue, 0.1],
  [blue + 5.5, 1.02],
  [blue + 8, 1.02],
  [red + 2.5, 0.12],
  [red + 9, 0.42],
  [afterglow, 0.3],
  [afterglow + 6, 0.02],
  [years, 0.05],
  [end, 0.2],
]);
const turnWay = glide([
  [0, -0.7],
  [crash, 0],
  [crash + 11, 0.35],
  [remnant, 0.7],
  [jet, 1.1],
  [blue, 1.45],
  [red, 1.95],
  [afterglow, 2.5],
  [afterglow + 6, 2.75],
  [end, 3.4],
]);

/** The camera at a second of the story, before the user turns or zooms it. */
export const kilonovaShot = (seconds: number): Shot => ({
  distance: Math.exp(distanceWay(seconds)),
  lift: liftWay(seconds),
  turn: turnWay(seconds),
});

/** What yaw and pitch of the camera refer to. */
export const kilonovaAxes = (seconds: number): Mat3 => {
  const { lift, turn } = kilonovaShot(seconds);
  return multiply(multiply(KILONOVA_AXES, rotationZ(turn)), rotationY(-lift));
};

/**
 * How far both jets reach, in light-seconds. At first as they are there; from the first hours on as their light
 * shows them on the Earth, which is what all dates in the story refer to.
 */
export function jetsAt(time: number): [near: number, far: number] {
  const there = jetHead(time);
  const [near, far] = jetEnds(time / DAY).map((days) => days * DAY);
  const share = Math.min(1, Math.max(0, Math.log(time / 60) / Math.log(600)));
  if (time < 60) return [there, there];
  return [there * (near / there) ** share, there * (far / there) ** share];
}

/** The middle of the view moves out along the jets, or half of the picture would stay empty. */
const ALONG = glide([
  [afterglow, 0],
  [afterglow + 3.7, 0.48],
  [years, 0.48],
  [end, 0.4],
]);
function focusAt(seconds: number): Vec3 {
  const share = ALONG(seconds);
  if (share === 0) return [0, 0, 0];
  const [near] = jetsAt(kilonovaStory.momentAt(seconds));
  return apply([0, 0, 0], KILONOVA_AXES, [0, 0, share * near * SPEED_OF_LIGHT_KMS]);
}

export function locateKilonova({ kilonova }: Simulation, id: string, out: Vec3): Vec3 {
  if (id === HOST_PLACE) return copy(out, HOST_POSITION);
  return add(out, KILONOVA_POSITION, focusAt(kilonova.seconds));
}

/** How close the camera may come, km, and how far away it can go. */
export function kilonovaZoom(seconds: number, shot: number): { min: number; max: number } {
  const { distance } = kilonovaShot(seconds);
  const least = distance < 1500 ? 62 : 0.2 * distance;
  // Never further than where the story puts the camera, or it would not find back to its own distance.
  return { min: Math.min(least, 0.8 * distance, 0.8 * shot), max: 14 * distance };
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.4;

/** Moves the story and the camera on by one frame. */
export function advanceKilonova(simulation: Simulation, seconds: number): void {
  const { kilonova, rig } = simulation;
  if (!kilonova.active) return;
  // The story waits for the camera.
  if (!rig.flying) kilonova.advance(seconds);
  const wanted = kilonovaShot(kilonova.seconds).distance;
  const next = kilonova.shot * (wanted / kilonova.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  const factor = next / kilonova.shot;
  kilonova.shot = next;
  if (rig.focusId !== KILONOVA_PLACE) return;
  const { min, max } = kilonovaZoom(kilonova.seconds, next);
  rig.maxDistance = max;
  rig.carry(factor, min);
  rig.followAxes(kilonovaAxes(kilonova.seconds));
}

/** What the scene needs to know in one frame. */
export interface KilonovaView {
  /** Seconds into the story, and after the crash. */
  seconds: number;
  time: number;
  /** The camera relative to the stars, km on ecliptic axes and on the axes of the orbit. */
  offset: Vec3;
  eye: Vec3;
  /** How far light has come since the crash, km. */
  reach: number;
  /** How strongly each part is drawn, 0 to 1. */
  near: number;
  cloud: number;
  /** From the cut-open cloud, 0, to all of it, 1. */
  whole: number;
  /** All of it. It fades out on the way to somewhere else. */
  strength: number;
}

/** Between these distances the stars and the hole give way to the cloud, km. */
const NEAR_FADES = [800, 5000];
/** Between these shares of the way of light, the camera leaves the cloud. */
const CLOUD_FADES = [0.02, 0.4];
/** Between these distances the view of the stars gives way to that of their galaxy, km. */
const HOST_FADES = [2e16, 3e17];

export function kilonovaView({ rig, kilonova }: Simulation): KilonovaView | null {
  const offset = rig.offsetFrom(KILONOVA_PLACE);
  if (!offset) return null;
  const { seconds, moment: time } = kilonova;
  add(offset, offset, focusAt(seconds));
  const away = length(offset);
  const strength = 1 - ramp(away, HOST_FADES);
  if (strength <= 0) return null;
  const reach = lightWay(time);
  const whole = share(seconds, jet + 5.8, jet + 7.8);
  return {
    ...{ seconds, time, offset, reach, strength },
    eye: apply([0, 0, 0], transpose(KILONOVA_AXES), offset),
    near: 1 - ramp(away, NEAR_FADES),
    whole,
    // The camera only has to leave a cloud that is not cut open.
    cloud: whole < 0.05 ? 1 : ramp(away / reach, CLOUD_FADES),
  };
}

/** The camera relative to the middle of the galaxy, on the axes of its picture, and how strongly that is drawn. */
export interface HostView {
  eye: Vec3;
  offset: Vec3;
  strength: number;
}

const LOST = [900 * ARCSECOND_KM, 4000 * ARCSECOND_KM];

export function hostView({ rig, kilonova }: Simulation): HostView | null {
  let offset = rig.offsetFrom(HOST_PLACE);
  if (!offset) {
    const near = rig.offsetFrom(KILONOVA_PLACE);
    if (!near) return null;
    offset = add(near, add(near, near, focusAt(kilonova.seconds)), FROM_HOST);
  }
  const away = length(offset);
  const strength = ramp(away, HOST_FADES) * (1 - ramp(away, LOST));
  if (strength <= 0) return null;
  return { offset, strength, eye: apply([0, 0, 0], transpose(HOST_AXES), offset) };
}

/** A place on the axes of the orbit, relative to the camera on ecliptic axes, km. */
export const seenFrom = ({ offset }: KilonovaView, place: Readonly<Vec3>): Vec3 =>
  sub([0, 0, 0], apply([0, 0, 0], KILONOVA_AXES, place), offset);
