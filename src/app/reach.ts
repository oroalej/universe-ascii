import type { CameraPose } from '@/app/CameraRig.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_CENTER } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { copy, cross, distance, lerp, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { brightStar } from '@/core/reach/brightStars.ts';
import { flash, flashArrival, flashReach, type FlashStop, flashStops } from '@/core/reach/flash.ts';
import { distanceOfView, lookBack } from '@/core/reach/lookBack.ts';
import { FIRST_ESCAPE, FIRST_RADIO } from '@/core/reach/radio.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import type { ReachId } from '@/state/settings.ts';

/** The camera circles the place that the light left from. */
export const REACH_PLACE = 'reach-origin';

const { log10 } = Math;
type Points = readonly (readonly [seconds: number, value: number])[];

/** Distances of the camera over the start of the flash, km: the Earth, then room for the orbit of the Moon. */
const DEPARTURE = wayThrough([
  [0, log10(52_000)],
  [1.2, log10(130_000)],
  [3.2, log10(1.15e6)],
  [92, log10(1.2e6)],
]);
/** After that the camera stays so many times as far away as the flash has got. At the end all we can see fits. */
const FLASH_ROOM = wayThrough([
  [0, 3.5],
  [30, 3.4],
  [45, 3.4],
  [57, 3.9],
  [64, 3.5],
  [80, 3.4],
  [90, 6.9],
  [92, 7],
]);
/** How gently one of the two takes over from the other. */
const BLEND = 3;
const RADIO_SHOTS = wayThrough(
  (
    [
      [0, 26],
      [9, 80],
      [18, 150],
      [29, 242],
      [36, 320],
      [44, 405],
      [49, 415],
      [60, 540],
      [62, 600],
      [71, 118_000],
      [72, 118_000],
    ] satisfies Points
  ).map(([at, lightYears]) => [at, log10(lightYears * LIGHT_YEAR_KM)] as const),
);
const SEEN_ROOM = wayThrough([
  [0, 3.5],
  [21, 3.4],
  [30, 3.9],
  [38, 3.4],
  [59, 3.5],
]);

/** Distance of the camera for a place in the story, before the user zooms, km. */
export function reachShot(id: ReachId, seconds: number): number {
  if (id === 'radio') return 10 ** RADIO_SHOTS(seconds);
  if (id === 'seen') return SEEN_ROOM(seconds) * distanceOfView(lookBack.valueAt(seconds));
  const near = 10 ** DEPARTURE(seconds);
  const far = FLASH_ROOM(seconds) * flashReach(flash.valueAt(seconds));
  return near * (1 + (far / near) ** BLEND) ** (1 / BLEND);
}

type Turns = Record<'yaw' | 'pitch', (seconds: number) => number>;
/** Radians: from which side the camera looks. It turns slowly, which shows the depth. */
const TURNS: Readonly<Record<ReachId, Turns>> = {
  flash: {
    yaw: wayThrough([
      [0, -2.5],
      [22, -2.0],
      [49, -2.9],
      [64, -2.75],
      [92, -2.2],
    ]),
    pitch: wayThrough([
      [0, 0.42],
      [8, 0.72],
      [35, 0.5],
      [49, 0.42],
      [58, 0.72],
      [70, 0.45],
      [92, 0.4],
    ]),
  },
  radio: {
    yaw: wayThrough([
      [0, -1.9],
      [60, -2.75],
      [72, -2.85],
    ]),
    pitch: wayThrough([
      [0, 0.6],
      [44, 0.5],
      [62, 0.55],
      [72, 0.72],
    ]),
  },
  seen: {
    yaw: wayThrough([
      [0, -1.6],
      [33, -2.8],
      [59, -2.2],
    ]),
    pitch: wayThrough([
      [0, 0.45],
      [21, 0.5],
      [32, 0.72],
      [45, 0.45],
      [59, 0.4],
    ]),
  },
};
export const reachAngles = (id: ReachId, seconds: number): Pick<CameraPose, 'yaw' | 'pitch'> => ({
  yaw: TURNS[id].yaw(seconds),
  pitch: TURNS[id].pitch(seconds),
});

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.45;
/** Planets go on moving while the flash crosses the solar system. After this many days that ends. */
const LONGEST_DAYS = 2;
/** The camera stays this far from the middle of the Earth, km. */
const CLOSEST_KM = 7400;

/** Moves the story and the camera on by one frame. */
export function advanceReach(simulation: Simulation, seconds: number): void {
  const { reach, rig, clock } = simulation;
  if (!reach.active) return;
  // The story waits for the camera.
  if (!rig.flying) reach.advance(seconds);
  const wanted = reachShot(reach.id, reach.seconds);
  // After a jump it is behind, by less and less. Otherwise the camera follows the story exactly.
  const behind = (reach.shot / reachShot(reach.id, reach.filmed)) ** Math.exp(-seconds / CATCH_UP);
  rig.carry((wanted * behind) / reach.shot, CLOSEST_KM);
  reach.shot = wanted * behind;
  reach.filmed = reach.seconds;
  const { yaw, pitch } = reachAngles(reach.id, reach.seconds);
  if (yaw !== reach.turned.yaw || pitch !== reach.turned.pitch) {
    rig.rotate(yaw - reach.turned.yaw, pitch - reach.turned.pitch);
    reach.turned = { yaw, pitch };
  }
  if (reach.id === 'flash' && reach.held) {
    clock.set(reach.held.tdb + Math.min(LONGEST_DAYS, reach.value / SECONDS_PER_DAY));
  }
}

/** Takes over the clock, which stands still in this story except while the flash is among the planets. */
export function holdClock({ clock, reach }: Simulation): void {
  reach.held ??= { tdb: clock.tdb, rate: clock.rate, playing: clock.playing };
  clock.set(reach.held.tdb);
  clock.playing = false;
}

/** Gives the clock back as it was. */
export function releaseClock({ clock, reach }: Simulation): void {
  const { held } = reach;
  if (!held) return;
  reach.held = null;
  clock.set(held.tdb);
  clock.setRate(held.rate);
  clock.playing = held.playing;
}

/** How far the light has got, km: the flash, the first radio waves, or the light that others get now. */
export function reachedKm({ reach }: Simulation): number {
  const { id, value } = reach;
  if (id === 'flash') return flashReach(value);
  if (id === 'seen') return distanceOfView(value);
  return Math.max(0, value - FIRST_RADIO) * LIGHT_YEAR_KM;
}

/** Places that only this story knows. */
export function locateReach({ reach }: Simulation, id: string, out: Vec3): boolean {
  const place = id === REACH_PLACE ? reach.origin : brightStar(id)?.position;
  if (place) copy(out, place);
  return place !== undefined;
}

/** Steps after which the time of light to a moving planet is exact. */
const LIGHT_STEPS = 4;

/** Seconds that light needs from the Earth to a body, which moves on meanwhile. Null while its data loads. */
export function lightTimeTo({ system }: Simulation, id: string, sent: number): number | null {
  const [earth, body] = [createState(), createState()];
  if (!system.stateAt('earth', sent, earth)) return null;
  let seconds = 0;
  for (let i = 0; i < LIGHT_STEPS; i++) {
    if (!system.stateAt(id, sent + seconds / SECONDS_PER_DAY, body)) return null;
    seconds = distance(earth.position, body.position) / SPEED_OF_LIGHT_KMS;
  }
  return seconds;
}

/** A stop of the flash, with its place for the date on the clock. */
export interface Arrival {
  stop: FlashStop;
  /** Km from the middle of the solar system. Null for something that is all around. */
  place: Readonly<Vec3> | null;
  km: number;
  /** Since the flash left. */
  seconds: number;
}

/** When the flash gets where, the closest first. What has no place, or whose data still loads, is left out. */
export function arrivals(simulation: Simulation): Arrival[] {
  const { reach } = simulation;
  const list = flashStops.flatMap((stop): Arrival[] => {
    const { id, kind, km } = stop;
    if (km !== undefined) return [{ stop, place: null, km, seconds: flashArrival(km) }];
    const place: Vec3 = [0, 0, 0];
    if (!simulation.locate(id === 'galaxy-center' ? GALAXY_CENTER : id, place)) return [];
    if (kind !== 'body') {
      const far = distance(place, reach.origin);
      return [{ stop, place, km: far, seconds: flashArrival(far) }];
    }
    let seconds = reach.lightTimes.get(id);
    if (seconds === undefined) {
      const found = bodyById(id) && lightTimeTo(simulation, id, reach.held?.tdb ?? 0);
      if (!found) return [];
      reach.lightTimes.set(id, (seconds = found));
    }
    return [{ stop, place, km: seconds * SPEED_OF_LIGHT_KMS, seconds }];
  });
  return list.sort((a, b) => a.km - b.km);
}

/** What the story looks like from where the camera is. */
export interface ReachView {
  id: ReachId;
  /** How far the light has got, km. */
  km: number;
  /** For the radio waves: how far those have got that left the Earth for certain. */
  escaped: number;
  /** Where the light left, relative to the camera, km. */
  center: Vec3;
  /** Km that count as one in the picture. Larger numbers would be too coarse for the graphics card. */
  unit: number;
  /** Axes of the rings: the orbit of the Earth, and further out the disc of the Milky Way. */
  plane: Mat3;
  arrivals: readonly Arrival[];
}

const NORTH: Readonly<Vec3> = [0, 0, 1];
const GALACTIC_NORTH: Readonly<Vec3> = [
  GALACTIC_TO_ECLIPTIC[2],
  GALACTIC_TO_ECLIPTIC[5],
  GALACTIC_TO_ECLIPTIC[8],
];
const TILTS_KM = [500 * LIGHT_YEAR_KM, 9000 * LIGHT_YEAR_KM];

/** The rings lie flat among the planets and the nearest stars, and in the Milky Way seen from further out. */
function planeAt(zoom: number): Mat3 {
  const share = ramp(zoom, TILTS_KM);
  const up = lerp([0, 0, 0], NORTH, GALACTIC_NORTH, share * share * (3 - 2 * share));
  normalize(up, up);
  const side = normalize([0, 0, 0], cross([0, 0, 0], [0, 1, 0], up));
  const other = cross([0, 0, 0], up, side);
  return [side[0], other[0], up[0], side[1], other[1], up[1], side[2], other[2], up[2]];
}

export function reachView(simulation: Simulation): ReachView | null {
  const { reach, rig } = simulation;
  if (!reach.active) return null;
  return {
    id: reach.id,
    km: reachedKm(simulation),
    escaped: Math.max(0, reach.value - FIRST_ESCAPE) * LIGHT_YEAR_KM,
    center: sub([0, 0, 0], reach.origin, rig.position),
    unit: rig.distance,
    plane: planeAt(rig.distance),
    arrivals: reach.id === 'flash' ? arrivals(simulation) : [],
  };
}

/** From this far away on, km, galaxies are what light gets to. */
export const AMONG_GALAXIES = 0.5 * MPC_KM;
