import type { EarthTime } from '@/app/EarthTime.ts';
import { facingGalaxy } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { DEG } from '@/core/constants.ts';
import { APPROACH, earthStory, startOf } from '@/core/earth/story.ts';
import { FIRST_DAYS, HOUR, IMPACTOR } from '@/core/earth/impact.ts';
import { type EarthLook, lookAt, STRIKE_SECONDS, strikes } from '@/core/earth/look.ts';
import { directionTo, spotAt } from '@/core/earth/places.ts';
import {
  apply,
  applyTranspose,
  type Mat3,
  multiply,
  rotationY,
  rotationZ,
} from '@/core/math/mat3.ts';
import { add, addScaled, cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';

/** The place that the camera circles there. */
export const EARTH_PLACE = 'early-earth';

/** Radius of the Earth of today, km. */
export const EARTH_KM = longestRadius(bodyById('earth')!.radius);

/**
 * Where the ancient Earth stands: an empty spot 3 light-years above the planets, so that the sky is ours. Where the
 * stars stood so long ago is not known.
 */
const MIDDLE: Readonly<Vec3> = [0, 0, 3 * LIGHT_YEAR_KM];

/** x to where the camera starts, z to the north pole. */
export const EARTH_AXES: Mat3 = facingGalaxy(0, 0.9);

/** From where the camera looks: straight from the front, for the Earth turns the wanted side towards it. */
export const EARTH_POSE = { yaw: 0, pitch: 0 } as const;

interface Shot {
  /** From what the camera circles, in radii of the Earth of today. */
  distance: number;
  /** The place on the Earth that faces the camera, degrees. */
  longitude: number;
  latitude: number;
  /** 1 if it circles the asteroid, or the place where that hits, instead of the middle of the Earth. */
  near: number;
}
type ShotRow = readonly [
  at: number,
  distance: number,
  longitude: number,
  latitude: number,
  near?: number,
];

const at = startOf;
const when = (millionsAgo: number): number => earthStory.secondsAt(-millionsAgo * 1e6);
const thousands = (ago: number): number => earthStory.secondsAt(-ago * 1e3);
const after = (seconds: number): number => earthStory.secondsAfterImpact(seconds);
const HIT = APPROACH + FIRST_DAYS.approachTakes;

/** The places that are in view while something happens there. Longitudes run on, so that it never turns back. */
const SHOTS: readonly ShotRow[] = [
  [0, 15, 262, 8],
  [5, 10, 250, 8],
  [at('magma') - 2, 3.9, 225, 6],
  [at('magma') + 8, 3.3, 205, 4],
  [at('oceans'), 3.8, 178, 8],
  [at('oceans') + 8, 3.4, 155, 10],
  [at('first-life') + 2, 3.8, 125, 8],
  [when(3260) + 1, 3.3, 100, 8],
  [when(2690), 3.9, 72, 8],
  [at('oxygen') + 4, 3.6, 42, 12],
  [when(2020), 3.1, 12, 10],
  [when(1800), 3.4, -14, 14],
  [when(1530), 3.3, -20, 12],
  [when(1250), 3.7, -60, 5],
  [when(900), 3.3, -122, -14],
  [at('snowball') - 1, 3.6, -148, -5],
  [at('snowball') + 5, 3.3, -152, 0],
  [when(660), 3.1, -158, -8],
  [when(645), 3.7, -150, -16],
  [when(634), 3.4, -130, -22],
  [when(580), 3.6, -85, -38],
  [when(556), 3.1, -28, -46],
  [when(530), 3.6, -34, -30],
  [when(490), 3.4, -40, -20],
  [when(455), 3.5, -18, -36],
  [when(444.5), 3.2, 6, -50],
  [when(425), 3.5, -12, -26],
  [when(389), 2.7, -14, -22],
  [when(374), 2.9, -14, -8],
  [when(340), 3.6, 0, -12],
  [when(300), 3.3, 8, -28],
  [when(270), 3.6, 14, -2],
  [at('great-dying') + 0.6, 2.8, 34, 34],
  [at('great-dying') + 9, 2.8, 36, 36],
  [when(232), 3.1, -2, -14],
  [when(202), 2.9, 0, 6],
  [when(200.4), 2.9, 0, 8],
  [when(160), 3.5, -4, 18],
  [when(100), 3.4, -18, 24],
  [when(82), 3.5, -4, 14],
  [when(66.5), 3.1, 24, -4],
  [when(66.38), 3, 18, -2],
  [APPROACH - 2.4, 1.9, -40, 14, 1],
  // Beside the asteroid, and then above the place where it falls.
  [APPROACH + 0.6, 0.012, -58, 20, 1],
  [APPROACH + 3, 0.02, -62, 21, 1],
  [HIT - 0.2, 0.36, -64, 22, 1],
  [HIT + 3, 0.5, -64, 23, 1],
  [after(300), 0.95, -62, 22, 1],
  [after(1500), 1.9, -62, 16, 1],
  [after(1.6 * HOUR), 3.5, -66, 8],
  [after(5 * HOUR), 3.6, -100, 0],
  [after(16 * HOUR), 3.7, -172, -6],
  [APPROACH + FIRST_DAYS.takes, 3.6, -232, -4],
  [at('dark-years') + 7, 3.2, -284, 26],
  [at('new-world') + 1, 3.5, -296, 10],
  [when(56), 3.5, -298, 8],
  [when(47), 2.9, -290, 14],
  [when(36), 3.1, -290, -22],
  [when(33.2), 3, -292, -44],
  [when(20), 3.4, -312, -8],
  [when(6), 2.5, -340, 28],
  [when(5.25), 2.5, -346, 27],
  [when(2.7), 2.9, -430, 14],
  [at('ice-ages') + 3, 3.4, -422, 40],
  [thousands(300), 3.2, -390, 38],
  [thousands(130), 3.2, -410, 48],
  [thousands(60), 3.1, -424, 54],
  [thousands(33), 3.1, -484, 60],
  [thousands(24), 3, -462, 58],
  [thousands(15), 2.9, -385, 56],
  [thousands(11.5), 2.9, -352, 44],
  [thousands(8.5), 2.6, -343, 24],
  [thousands(5), 2.7, -338, 24],
  [at('humans') + 11, 3.2, -326, 28],
  [earthStory.seconds, 3.3, -300, 26],
];

const times = SHOTS.map(([time]) => time);
const through = (value: (row: ShotRow) => number) => smoothWay(times, SHOTS.map(value));
// By its logarithm: a zoom at an even pace.
const distanceWay = through(([, distance]) => Math.log(distance));
const longitudeWay = through(([, , longitude]) => longitude);
const latitudeWay = through(([, , , latitude]) => latitude);
const nearWay = through(([, , , , near]) => near ?? 0);

/** The camera at a second of the story, before the user turns or zooms it. */
export const earthShot = (seconds: number): Shot => ({
  distance: Math.exp(distanceWay(seconds)),
  longitude: longitudeWay(seconds),
  latitude: latitudeWay(seconds),
  near: nearWay(seconds),
});

/** The axes of the Earth as columns, on those of the story. */
export function facing(longitude: number, latitude: number): Mat3 {
  return multiply(rotationY(latitude * DEG), rotationZ(-longitude * DEG));
}

/** The way to the Sun by the second: how far to the left of the camera, radians. At the end it sets. */
const sunAside = smoothWay(
  [0, at('dark-years'), at('new-world'), at('humans') + 9, at('humans') + 14.5, earthStory.seconds],
  [0.8, 0.8, 0.7, 0.75, 1.75, 1.8],
);
const SUN_HEIGHT = 0.36;
function sunWay(seconds: number): Vec3 {
  const aside = sunAside(seconds);
  const across = Math.cos(SUN_HEIGHT);
  return [across * Math.cos(aside), -across * Math.sin(aside), Math.sin(SUN_HEIGHT)];
}

/** Where the asteroid falls, and the way that it comes from, on the axes of the Earth. */
export const CRATER: Readonly<Vec3> = spotAt('chicxulub', earthStory.momentAt(HIT));
const COMES_FROM: Readonly<Vec3> = (() => {
  const east = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], CRATER));
  const north = cross([0, 0, 0], CRATER, east);
  const { steepness, from } = IMPACTOR;
  const way = scale([0, 0, 0], CRATER, Math.sin(steepness));
  addScaled(way, way, east, Math.cos(steepness) * Math.sin(from));
  return addScaled(way, way, north, Math.cos(steepness) * Math.cos(from));
})();

/** The asteroid, or the place where it hit, on the axes of the Earth, km. */
function asteroidAt(sinceImpact: number): Vec3 {
  const place = scale([0, 0, 0], CRATER, EARTH_KM);
  return addScaled(
    place,
    place,
    COMES_FROM,
    Math.min(FIRST_DAYS.approach, Math.max(0, -sinceImpact)) * IMPACTOR.speed,
  );
}

/** From afar the Earth stands a little above the middle of the picture, clear of the time bar. */
const LOWERED = 0.09;

/** What the camera circles, relative to the middle of the Earth, km on the axes of the story. */
function focusAt({ seconds, sinceImpact }: EarthTime): Vec3 {
  const { near, longitude, latitude, distance } = earthShot(seconds);
  const focus: Vec3 = [0, 0, -LOWERED * Math.min(4, distance) * EARTH_KM * 0.5 * (1 - near)];
  if (near <= 0) return focus;
  const place = apply([0, 0, 0], facing(longitude, latitude), asteroidAt(sinceImpact));
  return addScaled(focus, focus, place, near);
}

export const locateEarth = (time: EarthTime, out: Vec3): Vec3 =>
  add(out, MIDDLE, apply([0, 0, 0], EARTH_AXES, focusAt(time)));

/** Distance at which the story puts the camera, km. */
const shotKm = (seconds: number): number => earthShot(seconds).distance * EARTH_KM;

/** How close the camera may come, km, and how far away it can go. */
export function earthZoom({ seconds, shot }: EarthTime): { min: number; max: number } {
  const { near } = earthShot(seconds);
  const wanted = shotKm(seconds);
  const min = near > 0 ? 0.3 * wanted : 1.12 * EARTH_KM;
  // Never further than where the story puts the camera, or it would not find back to its own distance.
  return { min: Math.min(min, 0.8 * wanted, 0.8 * shot), max: 120 * EARTH_KM };
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.4;

/** Moves the story and the camera on by one frame. */
export function advanceEarth(simulation: Simulation, seconds: number): void {
  const { earth, rig } = simulation;
  if (!earth.active) return;
  // The story waits for the camera.
  if (!rig.flying) earth.advance(seconds);
  const wanted = shotKm(earth.seconds);
  const next = earth.shot * (wanted / earth.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  const factor = next / earth.shot;
  earth.shot = next;
  rig.carry(factor, earthZoom(earth).min);
}

/** Puts the camera to where the story has it, before a flight there. */
export function aimAtEarth({ earth }: Simulation): number {
  earth.shot = shotKm(earth.seconds);
  return earth.shot;
}

/** A body that hits, or the mark that it leaves. */
export interface StrikeView {
  /** On the axes of the Earth. */
  way: Vec3;
  reach: number;
  /** Radius of the body, km. */
  size: number;
  /** Seconds of the story since it hit, negative before. */
  since: number;
}

/** Strikes in ages without a map lie where they can be seen: relative to the middle of the view. */
const placed = strikes.map(({ moment, at: place, width, reach }) => {
  const seconds = earthStory.secondsAt(moment);
  const { longitude, latitude } = earthShot(seconds);
  const way =
    typeof place === 'string'
      ? spotAt(place, moment)
      : directionTo(longitude + place[0], latitude + place[1]);
  return { seconds, way, reach, size: width / 2 };
});

/** What the scene needs to know in one frame. Null from elsewhere. */
export interface EarthView {
  /** Seconds into the story, years from today, and seconds since the impact. */
  seconds: number;
  moment: number;
  sinceImpact: number;
  look: EarthLook;
  /** The axes of the Earth as columns, on ecliptic axes. */
  axes: Mat3;
  /** Its middle relative to the camera, km, and its radius. */
  middle: Vec3;
  radius: number;
  /** Towards the Sun, on ecliptic axes. */
  sunward: Vec3;
  strikes: StrikeView[];
  /** The asteroid relative to the camera, km. Null once it has hit, and long before. */
  asteroid: Vec3 | null;
  /** Angle covered by one mark in the middle of the view, radians. */
  markAngle: number;
}

/** The asteroid is there before the camera arrives, seconds of the story. */
const FOUND_BEFORE = 2.4;
/** From here on it is only a dot, km. */
const LOST_KM = 0.6 * LIGHT_YEAR_KM;

export function earthView({ earth, rig }: Simulation, markAngle: number): EarthView | null {
  const offset = rig.offsetFrom(EARTH_PLACE);
  if (!offset || length(offset) > LOST_KM) return null;
  const { seconds, moment, sinceImpact } = earth;
  const { longitude, latitude } = earthShot(seconds);
  const axes = multiply(EARTH_AXES, facing(longitude, latitude));
  const middle = add([0, 0, 0], offset, apply([0, 0, 0], EARTH_AXES, focusAt(earth)));
  scale(middle, middle, -1);
  const look = lookAt(moment, sinceImpact);
  const view: EarthView = {
    ...{ seconds, moment, sinceImpact, look, axes, middle, markAngle },
    radius: look.radius * EARTH_KM,
    sunward: apply([0, 0, 0], EARTH_AXES, sunWay(seconds)),
    strikes: placed
      .map(({ seconds: hit, ...strike }) => ({ ...strike, since: seconds - hit }))
      .filter(({ since }) => since > -STRIKE_SECONDS.before && since < STRIKE_SECONDS.glows),
    asteroid: null,
  };
  // It waits where the camera will find it, and so comes into view as a dot.
  if (sinceImpact < 0 && seconds > APPROACH - FOUND_BEFORE) {
    view.asteroid = seenOnEarth(view, asteroidAt(sinceImpact));
  }
  return view;
}

/** A place on the axes of the Earth, relative to the camera on ecliptic axes, km. */
export const seenOnEarth = ({ axes, middle }: EarthView, place: Readonly<Vec3>): Vec3 => {
  const out = apply([0, 0, 0], axes, place);
  return add(out, out, middle);
};

/** The way to the camera, on the axes of the Earth. */
export const eyeOver = ({ axes, middle }: EarthView): Vec3 =>
  applyTranspose([0, 0, 0], axes, scale([0, 0, 0], middle, -1));
