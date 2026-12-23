import { smootherstep } from '@/app/CameraRig.ts';
import { type Change, cameraWay, lookingFrom, type ShotRow } from '@/app/collisions/camera.ts';
import type { CollisionCamera, CollisionMoment } from '@/app/collisions/index.ts';
import { loadedOnce } from '@/app/collisions/tracks.ts';
import { type AsteroidShape, groundOf, parseAsteroids } from '@/core/collisions/asteroidShapes.ts';
import { CUBE_LEAVES, CUBE_PASSES, dartStory, DART_SPEED, HERA } from '@/core/collisions/dart.ts';
import { dimorphosAt, dimorphosAxes, directionTo, HIT_SITE } from '@/core/collisions/didymos.ts';
import { parseTracks, placeOn, startOf, type Track } from '@/core/collisions/tracks.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3, multiply } from '@/core/math/mat3.ts';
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
import { ramp } from '@/core/stories/stages.ts';

/** The ways of all craft and of the asteroids. */
interface DartTracks {
  /** Around the Sun. */
  didymos: Track;
  /** As seen from Didymos. */
  dart: Track;
  /** LICIACube around the time of the impact, as seen from Didymos. */
  cube: Track;
  /** Hera around the Sun, from the launch to its arrival. */
  hera: Track;
  /** Hera as seen from Didymos in December 2026. */
  heraNear: Track;
}
export const dartTracks = loadedOnce('dart.bin', (data): DartTracks => {
  const [didymos, dart, cube, hera, heraNear] = parseTracks(data);
  return { didymos, dart, cube, hera, heraNear };
});

/** Both asteroids, and the place that DART hits. */
interface Asteroids {
  didymos: AsteroidShape;
  dimorphos: AsteroidShape;
  site: DartSite;
}
export interface DartSite {
  /** From the middle of Dimorphos on its own axes, m. */
  at: Vec3;
  /** Which way the ground faces there, on the same axes. */
  up: Vec3;
}
export const asteroids = loadedOnce('asteroids.bin', (data): Asteroids => {
  const [didymos, dimorphos] = parseAsteroids(data);
  const way = directionTo(HIT_SITE.lat, HIT_SITE.lon);
  const { away } = groundOf(dimorphos, way);
  // The slope of the ground around the place, not that of a single triangle.
  const slopes = [-9, 0, 9].flatMap((lat) =>
    [-9, 0, 9].map(
      (lon) => groundOf(dimorphos, directionTo(HIT_SITE.lat + lat, HIT_SITE.lon + lon)).up,
    ),
  );
  const up = normalize(
    [0, 0, 0],
    slopes.reduce((sum, one) => add([0, 0, 0], sum, one)),
  );
  return { didymos, dimorphos, site: { at: scale([0, 0, 0], way, away), up } };
});

const ecliptic = (v: Readonly<Vec3>): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, v);

/** The way in which DART flies as seen from the asteroids, on ecliptic axes, and its length in km/s. */
const FLIGHT = ecliptic(DART_SPEED);
export const AHEAD = normalize([0, 0, 0], FLIGHT);
const NORTH: Readonly<Vec3> = [0, 0, 1];

/** The axes of Dimorphos on ecliptic axes. */
export const moonAxes = (moment: number): Mat3 => multiply(ICRF_TO_ECLIPTIC, dimorphosAxes(moment));

/** Where Didymos is, km from the barycentre of the solar system. */
export function didymosPlace({ didymos }: DartTracks, { moment, body }: CollisionMoment): Vec3 {
  const at = ecliptic(placeOn(didymos, moment, [0, 0, 0]));
  return add(at, at, body('sun'));
}
/** From Didymos to Dimorphos, km. */
export const toMoon = (moment: number, hit = true): Vec3 => ecliptic(dimorphosAt(moment, hit));

/** From Didymos to the place that DART hits, km. */
function toSite(moment: number): Vec3 {
  const { at } = asteroids()!.site;
  const place = apply([0, 0, 0], moonAxes(moment), at);
  return addScaled(place, toMoon(moment), place, 1e-3);
}

/** The front of DART is this far ahead of its middle, m. */
const NOSE = 1.3;
/** From Didymos to DART, km. It ends exactly where the ground is drawn. */
export function toDart({ dart }: DartTracks, moment: number): Vec3 {
  const seconds = moment * SECONDS_PER_DAY;
  const end = addScaled([0, 0, 0], toSite(0), AHEAD, -NOSE * 1e-3);
  const straight = addScaled([0, 0, 0], end, FLIGHT, seconds);
  if (moment > -0.0005) return straight;
  const known = ecliptic(placeOn(dart, moment, [0, 0, 0]));
  return lerp(
    known,
    known,
    straight,
    1 - ramp(Math.log(-moment), Math.log(0.0005), Math.log(0.05)),
  );
}

/** Speed at which LICIACube leaves DART, m/s, and where to, on the axes of DART. */
const CUBE_SPEED = 1.1;
/** From Didymos to LICIACube, km. */
export function toCube(tracks: DartTracks, moment: number): Vec3 {
  if (moment > -0.01) return ecliptic(placeOn(tracks.cube, moment, [0, 0, 0]));
  const out = Math.max(0, (moment - CUBE_LEAVES) * SECONDS_PER_DAY) * CUBE_SPEED;
  const at = apply([0, 0, 0], CRAFT_AXES, [-0.86 - out, 0, -0.05]);
  return addScaled(at, toDart(tracks, moment), at, 1e-3);
}
/** From Dimorphos to LICIACube, and upwards across its way: it turns around one axis as it flies past. */
export function cubeAxes(tracks: DartTracks, moment: number): Mat3 {
  const from = sub([0, 0, 0], toCube(tracks, moment), toMoon(moment));
  const past = sub([0, 0, 0], toCube(tracks, CUBE_PASSES), toMoon(CUBE_PASSES));
  return lookingFrom(from, cross([0, 0, 0], AHEAD, past));
}
/** From Didymos to Hera in December 2026, km. */
export const toHera = ({ heraNear }: DartTracks, moment: number): Vec3 =>
  ecliptic(placeOn(heraNear, moment, [0, 0, 0]));
/** Hera, first on its way around the Sun and then next to the asteroids. Null before its launch. */
export function heraPlace(tracks: DartTracks, now: CollisionMoment): Vec3 | null {
  const { moment, body } = now;
  if (moment < HERA.leaves) return null;
  if (moment > startOf(tracks.heraNear)) {
    return add([0, 0, 0], didymosPlace(tracks, now), toHera(tracks, moment));
  }
  return add([0, 0, 0], body('sun'), ecliptic(placeOn(tracks.hera, moment, [0, 0, 0])));
}

/**
 * The axes of DART: its telescope at -z looks ahead, and the solar arrays along y stand across the sunlight, with the
 * one at +y on the side of the boulder Atabaque.
 */
export function craftAxes(toSun: Readonly<Vec3>): Mat3 {
  const z = scale([0, 0, 0], AHEAD, -1);
  const y = normalize([0, 0, 0], cross([0, 0, 0], toSun, AHEAD));
  const x = cross([0, 0, 0], y, z);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
/** Towards the Sun from the asteroids at the impact: 26 September 2022, JPL Horizons. */
export const SUN_THEN = ecliptic(normalize([0, 0, 0], [-1.559e8, -1.368e7, 3.585e6]));
export const CRAFT_AXES = craftAxes(SUN_THEN);

type Place =
  | 'sun'
  | 'dart'
  | 'pair'
  | 'moon'
  | 'site'
  | 'cube'
  | 'hera'
  /** On the way from Didymos to DART, and from DART to Dimorphos. */
  | 'back'
  | 'ahead'
  /** On the way from Hera to Dimorphos. */
  | 'nearing';
type View = 'sky' | 'sunny' | 'leaving' | 'behind' | 'site' | 'cube' | 'earth' | 'hera' | 'crater';

const at = (stage: string, seconds: number): number => dartStory.startOf(stage) + seconds;
const row = (stage: string, seconds: number, km: number, yaw: number, pitch: number): ShotRow => [
  at(stage, seconds),
  ...([km, yaw, pitch] as const),
];

const SHOTS: readonly ShotRow[] = [
  row('launch', 0, 0.011, 62, 12),
  row('launch', 5, 0.018, 34, 8),
  row('launch', 11, 0.03, 15, 9),
  row('launch', 13.5, 0.05, 0, 16),
  row('way', 3.5, 3.6e8, 0, 58),
  row('way', 9, 4.4e8, -14, 62),
  row('pair', 0.5, 4.2, 0, 14),
  row('pair', 4, 2.9, 4, 16),
  row('pair', 14, 3.3, 22, 20),
  row('cube', 0.6, 3.6, 2, 5),
  row('cube', 1.8, 0.3, 3, 4),
  row('cube', 3.2, 0.021, 18, 11),
  row('cube', 6, 0.013, 16, 12),
  row('cube', 11.5, 0.018, -4, 9),
  row('alone', 4, 0.03, 30, 20),
  row('alone', 9, 0.022, 16, 12),
  row('alone', 14, 0.028, 5, 8),
  row('last-pictures', 2.7, 7, 0, 2),
  row('last-pictures', 9, 2.3, 0, 0),
  row('last-pictures', 13, 0.52, 0, 0),
  row('last-pictures', 16, 0.17, 0, 4),
  row('impact', 2.6, 0.034, -14, 18),
  row('impact', 7, 0.022, -28, 21),
  row('impact', 10.4, 0.0185, -36, 25),
  row('impact', 13, 0.023, -42, 29),
  row('impact', 15.4, 0.034, -48, 32),
  row('impact', 18, 0.054, -53, 34),
  row('impact', 21, 0.085, -57, 34),
  row('impact', 24.5, 0.15, -56, 30),
  row('impact', 27, 0.6, -48, 24),
  row('impact', 29.6, 3, -36, 18),
  row('cone', 1.4, 8, -34, 17),
  row('cone', 3.4, 16, -30, 16),
  row('cone', 5.4, 24, -14, 10),
  row('cone', 8.4, 0.0026, 11, 9),
  row('cone', 14, 0.0024, -11, 9),
  row('cone', 17.4, 62, 0, 0),
  row('tail', 0.5, 300, 0, 0),
  row('tail', 3, 900, 0, 0),
  row('tail', 7, 3e3, 0, 0),
  row('tail', 12, 1.6e4, 0, 0),
  row('tail', 17, 4e4, 0, 0),
  row('orbit', 3.5, 3.5, 18, 50),
  row('orbit', 15, 3.1, 34, 42),
  row('hera-way', 3, 5.4e8, 60, 60),
  row('hera-way', 7.2, 5.2e8, 74, 63),
  row('hera-way', 9, 2.6e8, 77, 64),
  row('hera', 2, 0.0105, 34, 16),
  row('hera', 4, 0.012, 10, 9),
  row('hera', 8.5, 0.42, 0, 0),
  row('hera', 13.2, 0.3, 14, 8),
  row('hera', 15.6, 1.5, 18, 12),
  row('hera', 20, 5, 24, 16),
];
const PLACES: readonly Change<Place>[] = [
  [0, 0, 'dart'],
  [at('way', 2.4), 3, 'sun'],
  [at('way', 8.2), 2.6, 'pair'],
  [at('pair', 15), 0, 'back'],
  [at('cube', 3), 0, 'dart'],
  [at('alone', 14), 0, 'ahead'],
  [at('last-pictures', 4), 0, 'moon'],
  [at('last-pictures', 14.5), 3, 'site'],
  [at('cone', 0), 4, 'pair'],
  [at('cone', 4.4), 3.2, 'cube'],
  [at('cone', 14.6), 4.2, 'pair'],
  [at('hera-way', 2.2), 3, 'sun'],
  [at('hera-way', 6.8), 2.6, 'hera'],
  [at('hera', 4.4), 0, 'nearing'],
  [at('hera', 9), 0, 'moon'],
  [at('hera', 14.4), 4.4, 'pair'],
];
const VIEWS: readonly Change<View>[] = [
  [0, 0, 'leaving'],
  [at('way', 0), 3, 'sky'],
  [at('way', 9), 3.5, 'behind'],
  [at('last-pictures', 14), 4, 'site'],
  [at('cone', 2), 2.8, 'cube'],
  [at('cone', 17.6), 4.6, 'earth'],
  [at('orbit', 0), 3.4, 'sunny'],
  [at('hera-way', 0.4), 2.8, 'sky'],
  [at('hera-way', 8.4), 5, 'hera'],
  [at('hera', 6.6), 3.4, 'crater'],
  [at('hera', 13.4), 5, 'sunny'],
];

/** A way between two places that are much farther apart than the camera is from either of them. */
interface Leap {
  from: number;
  to: number;
  /** How many powers of ten the way is longer than the view where it starts, and where it ends. */
  tens: readonly [start: number, end: number];
}
const BACK: Leap = { from: at('pair', 15), to: at('cube', 3), tens: [6.3, 8.6] };
const FORWARD: Leap = { from: at('alone', 14), to: at('last-pictures', 4), tens: [5.2, 2.5] };
const NEARING: Leap = { from: at('hera', 4.4), to: at('hera', 9), tens: [3.5, 1.9] };

/** How much of the way the camera has gone, 0 to 1. It leaves and arrives by powers of ten. */
function gone(seconds: number, { from, to, tens: [start, end] }: Leap): number {
  const t = ramp(seconds, from, to);
  const eased = smootherstep(t);
  const share = (power: number) => 1 / (1 + 10 ** -power);
  const [first, last] = [share(-start), share(end)];
  return (share(-start + (start + end) * eased) - first) / (last - first);
}

/** From Didymos, km on ecliptic axes. */
function placeOf(place: Exclude<Place, 'sun'>, tracks: DartTracks, now: CollisionMoment): Vec3 {
  const { moment, seconds } = now;
  switch (place) {
    case 'pair':
      return [0, 0, 0];
    case 'moon':
      return toMoon(moment);
    case 'site':
      return toSite(moment);
    case 'cube':
      return toCube(tracks, moment);
    case 'hera':
      return toHera(tracks, moment);
    case 'dart':
      return toDart(tracks, moment);
    case 'back':
      return scale([0, 0, 0], toDart(tracks, moment), gone(seconds, BACK));
    case 'ahead':
      return lerp([0, 0, 0], toDart(tracks, moment), toMoon(moment), gone(seconds, FORWARD));
    case 'nearing':
      return lerp([0, 0, 0], toHera(tracks, moment), toMoon(moment), gone(seconds, NEARING));
  }
}

function axesOf(view: View, tracks: DartTracks, now: CollisionMoment): Mat3 {
  const { moment, body } = now;
  const place = (id: Exclude<Place, 'sun'>) => placeOf(id, tracks, now);
  const pair = () => didymosPlace(tracks, now);
  switch (view) {
    case 'sky':
      return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    case 'sunny':
      return lookingFrom(sub([0, 0, 0], body('sun'), pair()), NORTH);
    case 'leaving': {
      // The Earth stays behind the craft.
      const dart = add([0, 0, 0], pair(), place('dart'));
      return lookingFrom(sub([0, 0, 0], dart, body('earth')), NORTH);
    }
    case 'behind':
      return lookingFrom(scale([0, 0, 0], AHEAD, -1), NORTH);
    case 'site': {
      // Across the solar arrays, from the side where the Sun is.
      const up = apply([0, 0, 0], moonAxes(moment), asteroids()!.site.up);
      const arrays: Vec3 = [CRAFT_AXES[1], CRAFT_AXES[4], CRAFT_AXES[7]];
      const across = cross([0, 0, 0], arrays, up);
      const sunny = dot(across, SUN_THEN) < 0 ? -1 : 1;
      const x = normalize([0, 0, 0], scale(across, across, sunny));
      return lookingFrom(x, up);
    }
    case 'cube':
      // Behind LICIACube, with the asteroids beyond it.
      return cubeAxes(tracks, moment);
    case 'earth':
      return lookingFrom(sub([0, 0, 0], body('earth'), pair()), ecliptic([0, 0, 1]));
    case 'hera':
      // As it stands there on the first day, not as it wandered in the weeks before.
      return lookingFrom(toHera(tracks, Math.max(moment, HERA.there)), NORTH);
    case 'crater': {
      const { up } = asteroids()!.site;
      return lookingFrom(apply([0, 0, 0], moonAxes(HERA.there + 0.12), up), NORTH);
    }
  }
}

export const dartCamera: CollisionCamera = {
  shotAt: cameraWay(SHOTS),
  direction: { places: PLACES, axes: VIEWS },
  locate: (place, now) => {
    if (place === 'sun') return now.body('sun');
    const tracks = dartTracks();
    if (!tracks || !asteroids()) return null;
    const from = placeOf(place as Exclude<Place, 'sun'>, tracks, now);
    return add(from, from, didymosPlace(tracks, now));
  },
  axes: (view, now) => {
    const tracks = dartTracks();
    return tracks && asteroids() ? axesOf(view as View, tracks, now) : null;
  },
  closest: (seconds) => {
    const { distance } = dartCamera.shotAt(seconds);
    return distance < 0.005 ? 6e-4 : distance < 0.06 ? 0.006 : 0.4 * distance;
  },
  farthest: 1.5e9,
  ready: () => [dartTracks(), asteroids()].every(Boolean),
};
