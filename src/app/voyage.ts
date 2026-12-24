import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION } from '@/app/galaxy.ts';
import type { PathView } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM, SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { facing, turnedBetween } from '@/core/math/turns.ts';
import {
  add,
  addScaled,
  cross,
  dot,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { KMS, KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { ramp, smootherstep } from '@/core/stories/stages.ts';
import {
  GALAXY_VELOCITY,
  movedBy,
  SUN_VELOCITY,
  sunMovedAround,
  sunMovedBy,
  type TravellerId,
} from '@/core/voyage/space.ts';
import { distanceAt, voyageStory } from '@/core/voyage/story.ts';

/**
 * The story of how we move through space, as the scene sees it: km around the solar system on ecliptic axes, as
 * everywhere. So the Sun stays in the middle, and what it moves past is drawn where it was seen from the Sun then.
 */

/** The point that the camera circles. */
export const VOYAGE_PLACE = 'voyage-place';

/** From galactic axes in kpc to ecliptic axes in km. */
export const inScene = (kpc: Readonly<Vec3>): Vec3 => {
  const out = apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, kpc);
  return scale(out, out, KPC_KM);
};

/** From where something stands still in space today to where the Sun saw it at that time. */
export const shiftOfSpace = (myr: number): Vec3 =>
  myr === 0 ? [0, 0, 0] : inScene(scale([0, 0, 0], sunMovedBy(myr), -1));

/** The same for a galaxy that moves along. */
export const shiftOf = (id: TravellerId, myr: number): Vec3 =>
  myr === 0
    ? [0, 0, 0]
    : inScene(
        id === 'milky-way'
          ? scale([0, 0, 0], sunMovedAround(myr), -1)
          : sub([0, 0, 0], movedBy(id, myr), sunMovedBy(myr)),
      );

/** The names of those galaxies in the list of all galaxies. */
const LISTED: Record<Exclude<TravellerId, 'milky-way'>, string> = {
  andromeda: 'ngc-224',
  triangulum: 'ngc-598',
  lmc: 'eso056-115',
};

/** Where the middle of one of the large galaxies is today, or null while the list is still loading. */
export function homeOf({ cosmos }: Simulation, id: TravellerId): Readonly<Vec3> | null {
  if (id === 'milky-way') return GALAXY_POSITION;
  return cosmos.place(LISTED[id])?.position ?? null;
}
/** The same at the time that is shown. */
export function travellerPlace(simulation: Simulation, id: TravellerId): Vec3 | null {
  const home = homeOf(simulation, id);
  return home && add([0, 0, 0], home, shiftOf(id, simulation.voyage.myr));
}

/** Axes with `up` as the third one, and the first one as close to `ahead` as that allows. */
function along(ahead: Readonly<Vec3>, up: Readonly<Vec3>): Mat3 {
  const x = addScaled([0, 0, 0], ahead, up, -dot(ahead, up));
  normalize(x, x);
  const y = cross([0, 0, 0], up, x);
  return [x[0], y[0], up[0], x[1], y[1], up[1], x[2], y[2], up[2]];
}
/** The way of the Sun in a million years, at its speed of today, km. */
export const SUN_DRIFT = inScene(scale([0, 0, 0], SUN_VELOCITY, KMS));

const directionOf = (galactic: Readonly<Vec3>): Vec3 => {
  const out = apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, galactic);
  return normalize(out, out);
};
/** Where the Milky Way flies, and the Sun today. */
export const GALAXY_AHEAD = directionOf(GALAXY_VELOCITY);
export const SUN_AHEAD = directionOf(SUN_VELOCITY);
/** The way of the Milky Way over its disc, and that of the Sun over the plane of the planets. */
export const DISC_AXES = along(GALAXY_AHEAD, directionOf([0, 0, 1]));
export const PLANET_AXES = along(SUN_AHEAD, [0, 0, 1]);

const { neighbours, sun, stars, planets, together } = Object.fromEntries(
  voyageStory.stages.map(({ id }) => [id, voyageStory.startOf(id)]),
) as Record<(typeof voyageStory.stages)[number]['id'], number>;
const END = voyageStory.seconds;

/** Degrees from the way ahead, and above the disc. The camera stands to the left of the way, looking across. */
const OVER_DISC = {
  yaw: wayThrough([
    [0, -98],
    [neighbours, -66],
    [neighbours + 7, -84],
    [sun - 2, -86],
    [sun + 5, -72],
    [stars, -52],
    [planets, -48],
  ]),
  pitch: wayThrough([
    [0, 34],
    [neighbours, 24],
    [neighbours + 7, 18],
    [sun - 2, 18],
    [sun + 5, 40],
    [stars, 46],
    [planets, 40],
  ]),
};
/** The same from the way of the Sun, and above the orbits of the planets. */
const OVER_PLANETS = {
  yaw: wayThrough([
    [stars, -60],
    [planets, -58],
    [planets + 8, -18],
    [together - 2, -12],
    [together + 8, -56],
    [END, -64],
  ]),
  pitch: wayThrough([
    [stars, 34],
    [planets, 34],
    [planets + 8, 22],
    [together - 2, 19],
    [together + 8, 36],
    [END, 40],
  ]),
};
/** How far behind the middle of the picture lies, in distances of the camera, so that the way there is in view. */
const BEHIND = wayThrough([
  [0, 0.02],
  [neighbours, 0.2],
  [neighbours + 6, 0.02],
  [sun - 2, 0.02],
  // Room for the arrows ahead of the Sun.
  [sun + 5, -0.03],
  [stars - 2, 0],
  [stars + 6, 0.08],
  [planets, 0.1],
  [planets + 8, 0.13],
  [together, 0.13],
  [together + 8, 0.16],
  [END, 0.16],
]);
/**
 * Share of the way from the Milky Way towards Andromeda, for the middle of the picture. It only goes there as fast as
 * the picture grows, so that the Milky Way stays in view.
 */
const WIDE = [170 * KPC_KM, 1180 * KPC_KM];
const towardsAndromeda = (distance: number): number =>
  0.5 * ramp(distance, WIDE[0], WIDE[1]) ** 1.2;
/** From the middle of the Milky Way to the Sun. */
const TO_SUN = wayThrough([
  [stars - 6, 0],
  [stars + 2.5, 1],
]);
const TURN = { from: stars + 1, to: planets - 1 } as const;

/** How the camera looks at any place in the story, before the user moves it. */
export interface VoyageShot {
  /** From the Sun, km. */
  center: Vec3;
  axes: Mat3;
  distance: number;
}

export function voyageShot(simulation: Simulation): VoyageShot {
  const { shown: seconds } = simulation.voyage;
  const distance = simulation.fitDistance(distanceAt(seconds));
  const share = smootherstep(ramp(seconds, TURN.from, TURN.to));
  const axes = turnedBetween(
    facing(DISC_AXES, OVER_DISC.yaw(seconds), OVER_DISC.pitch(seconds)),
    facing(PLANET_AXES, OVER_PLANETS.yaw(seconds), OVER_PLANETS.pitch(seconds)),
    share,
  );
  const center: Vec3 = [0, 0, 0];
  const toSun = TO_SUN(seconds);
  if (toSun < 1) {
    const galaxy = travellerPlace(simulation, 'milky-way')!;
    const andromeda = travellerPlace(simulation, 'andromeda');
    if (andromeda) lerp(galaxy, galaxy, andromeda, towardsAndromeda(distanceAt(seconds)));
    scale(center, galaxy, 1 - toSun);
  }
  const ahead = lerp([0, 0, 0], GALAXY_AHEAD, SUN_AHEAD, share);
  addScaled(center, center, normalize(ahead, ahead), -BEHIND(seconds) * distance);
  return { center, axes, distance };
}

/** Closest that somebody can zoom in, and furthest out, km. */
const closestFor = (distance: number): number => Math.max(3e6, 0.05 * distance);
const FARTHEST = 6000 * KPC_KM;

/** Moves the story, the clock and the camera on by one frame. */
export function advanceVoyage(simulation: Simulation, seconds: number): void {
  const { voyage, rig, clock, navigator, store } = simulation;
  if (!voyage.active) {
    if (voyage.years === 0) return;
    voyage.fade(seconds);
    // The stars around the Sun come along.
    simulation.drift.set(voyage.years);
    return;
  }
  const there = rig.focusId === VOYAGE_PLACE;
  if (there) {
    voyage.rewind(seconds);
    const waits = rig.flying || voyage.rewinding || voyage.leaping;
    // With the planets in view, it waits for their places.
    if (!waits && store.hasPlanets(voyage.tdb)) voyage.advance(seconds);
    voyage.follow(seconds);
  } else voyage.begin();
  clock.set(voyage.tdb);
  const { axes, distance } = voyageShot(simulation);
  if (!there) {
    voyage.shot = distance;
    const zoom = { min: closestFor(distance), max: FARTHEST };
    // Without a way back in time there is no flight either.
    navigator.flyToVoyage(axes, distance, zoom, !voyage.rewinding);
    return;
  }
  rig.followAxes(axes);
  rig.carry(distance / voyage.shot, closestFor(distance));
  voyage.shot = distance;
}

export function locateVoyage(simulation: Simulation, out: Vec3): boolean {
  const { center } = voyageShot(simulation);
  for (let i = 0; i < 3; i++) out[i] = center[i];
  return true;
}

/** From here the planets and their trails are large enough to see, km. */
const PLANETS_VIEW = 4000 * AU_KM;
const cmb = motionFrames.find(({ id }) => id === 'cmb')!;
const velocity = apply([0, 0, 0], ICRF_TO_ECLIPTIC, cmb.velocity);
/** The trails of the planets, at their true length. */
const TRAILS: PathView = {
  ...{ frame: cmb, subject: 'planets', velocity, shortening: 1, spanDays: 4096 },
  drift: scale([0, 0, 0], velocity, SECONDS_PER_DAY),
};
export const showsPlanets = ({ voyage, rig }: Simulation): boolean =>
  voyage.active && voyage.shown > stars && rig.distance < PLANETS_VIEW;
export const voyagePaths = (simulation: Simulation): PathView | null =>
  showsPlanets(simulation) ? TRAILS : null;
