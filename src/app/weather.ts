import type { CameraPose } from '@/app/CameraRig.ts';
import { bodyAxes, groundNormal, groundPoint, subsolarPoint } from '@/core/orientation/index.ts';
import { riddenOn } from '@/app/collisions/index.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { apply, type Mat3, multiply, rotationZ } from '@/core/math/mat3.ts';
import { add, dot, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { rotationPeriodDays } from '@/core/physics/spin.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { redSpotPlace, redSpotSize } from '@/core/weather/greatRedSpot.ts';
import { ramp } from '@/core/weather/interpolate.ts';
import { type GlobalStorm, globalStorms } from '@/core/weather/marsStorms.ts';
import { HEXAGON_FOUND } from '@/core/weather/saturnHexagon.ts';

const HOUR = 3600;

/** A storm to look at, from a camera that turns with the planet or with the storm. */
export interface WeatherView {
  id: string;
  body: string;
  /** For the menus. */
  name: string;
  /** Camera distance from the centre of the planet, in its radii. */
  distance: number;
  pose: Pick<CameraPose, 'yaw' | 'pitch'>;
  /** What yaw and pitch refer to, on ecliptic axes. */
  axes: (tdb: number) => Mat3;
  /** Simulated seconds per second. */
  rate: number;
  /** The date to go to, for something that is over or that cannot be seen on the date shown. */
  date?: (simulation: Simulation) => number | null;
}

/** Days on the clock before a dust storm begins. */
const STORM_LEAD_DAYS = 1;
/** Cassini filmed the hexagon in sunlight on this day (NASA PIA17652). */
const HEXAGON_FILMED = calendarToTdb(2012, 12, 10);
/** Height of the Sun over Saturn's north pole below which the hexagon is too dark to see, degrees. */
const LOWEST_SUN = 4;

const stormView = ({ id, title, view, start }: GlobalStorm): WeatherView => ({
  id,
  body: 'mars',
  name: `Dust storm of ${title}`,
  distance: 3.3,
  pose: { yaw: (view.lon + 8) * DEG, pitch: view.lat * DEG },
  axes: (tdb) => bodyAxes(bodyById('mars')!, tdb),
  rate: SECONDS_PER_DAY,
  date: () => start - STORM_LEAD_DAYS,
});

export const weatherViews: readonly WeatherView[] = [
  {
    id: 'great-red-spot',
    body: 'jupiter',
    name: 'Great Red Spot',
    distance: 2.35,
    pose: { yaw: 0, pitch: -0.24 },
    axes: (tdb) =>
      multiply(bodyAxes(bodyById('jupiter')!, tdb), rotationZ(redSpotPlace(tdb).lon * DEG)),
    rate: 6 * HOUR,
  },
  {
    id: 'hexagon',
    body: 'saturn',
    name: 'Hexagon storm',
    distance: 1.85,
    pose: { yaw: -0.9, pitch: 1.44 },
    axes: (tdb) => bodyAxes(bodyById('saturn')!, tdb),
    rate: 6 * HOUR,
    date: (simulation) => {
      const height = sunOverNorthPole(simulation);
      const { tdb } = simulation.clock;
      const lit = height !== null && height > LOWEST_SUN && tdb > HEXAGON_FOUND;
      return lit ? null : HEXAGON_FILMED;
    },
  },
  ...globalStorms.map(stormView),
];

export const weatherById = (id: string): WeatherView | undefined =>
  weatherViews.find((view) => view.id === id);

/** Dust storms are in a list of their own. */
export const weatherOf = (body: string): WeatherView[] =>
  weatherViews.filter((view) => view.body === body);

/** Height of the Sun over Saturn's north pole, degrees; below 0 in the winter night. */
export function sunOverNorthPole({ snapshot }: Simulation): number | null {
  const saturn = snapshot.get('saturn');
  const sun = snapshot.get('sun');
  if (!saturn || !sun) return null;
  const toSun = sub([0, 0, 0], sun.position, saturn.position);
  return subsolarPoint(bodyById('saturn')!.rotation!, snapshot.tdb, toSun).lat;
}

/** Real seconds in which a planet turns, between which its daylight blurs into an average. */
const BLUR = { all: 5, none: 8 };

/**
 * How far day and night of a body run into each other, 0 to 1. A camera that turns with the ground
 * would see the Sun rise several times a second when the clock is fast.
 */
export function dayBlur(simulation: Simulation, id: string): number {
  const { clock, navigator, collision } = simulation;
  const ridden = collision.active ? riddenOn(simulation) : navigator.anchoredTo;
  const rotation = ridden === id ? bodyById(id)?.rotation : null;
  if (!rotation) return 0;
  const { story, seconds: told } = collision;
  const rate = collision.active ? story.perSecond(told) * SECONDS_PER_DAY : clock.rate;
  const seconds = Math.abs((rotationPeriodDays(rotation) * SECONDS_PER_DAY) / rate);
  return 1 - ramp(BLUR.all, BLUR.none, seconds);
}

/**
 * How much of the sky a story of a collision shows, 0 to 1. Around a camera that turns with the ground, stars and moons
 * would whirl while days fly by.
 */
export function skyLeft(simulation: Simulation): number {
  const ridden = riddenOn(simulation);
  return ridden ? 1 - dayBlur(simulation, ridden) : 1;
}

/** Camera distance in radii within which the spot has its name next to it. */
const NAMED_WITHIN = 4.5;

/** The Great Red Spot while it faces the camera: its place, relative to that, and half its length, km. */
export function locateWeather(simulation: Simulation): { at: Vec3; radius: number } | null {
  const { rig, views, snapshot } = simulation;
  if (rig.focusId !== 'jupiter' || Number.isNaN(snapshot.tdb)) return null;
  const view = views.get('jupiter');
  if (!view?.available) return null;
  const { radius } = view.body;
  if (view.cameraDistance > simulation.fitDistance(NAMED_WITHIN * radius.equatorial)) return null;
  const axes = bodyAxes(view.body, snapshot.tdb);
  const ground = groundPoint(radius, redSpotPlace(snapshot.tdb));
  const at = apply([0, 0, 0], axes, ground);
  add(at, scale(at, at, view.enlargement), view.local);
  // Over the edge of the planet.
  if (dot(apply([0, 0, 0], axes, groundNormal(radius, ground)), at) >= 0) return null;
  const { length } = redSpotSize(snapshot.tdb);
  return { at, radius: (length / 2) * DEG * radius.equatorial };
}
