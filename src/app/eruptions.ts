import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { sun } from '@/core/bodies/catalog/sun.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { cloudFront } from '@/core/physics/plasmaCloud.ts';
import {
  type Cloud,
  type Eruption,
  eruptionsBetween,
  type SunPlace,
  towards,
} from '@/core/physics/solarEruptions.ts';

/** How strongly each part is drawn from where the camera is and at the speed of the clock, 0 to 1. */
export interface EruptionView {
  /** Prominences on the Sun. */
  prominences: number;
  /** Flares and the loops over them. */
  flares: number;
  clouds: number;
}

const HIDDEN: EruptionView = { prominences: 0, flares: 0, clouds: 0 };
/** Distances of the camera, in radii of the Sun, over which the surface becomes too small. */
const SURFACE = [30, 90];
const CLOUDS = [10 * AU_KM, 20 * AU_KM];
/** Simulated seconds per second above which each part would only flicker. */
const TOO_FAST = {
  flares: [6 * 3600, 2 * 86_400],
  prominences: [2 * 86_400, 20 * 86_400],
  clouds: [2 * 86_400, 12 * 86_400],
};

export function eruptionView({ views, rig, clock }: Simulation, shown: boolean): EruptionView {
  const view = views.get('sun');
  if (!shown || !view?.available) return HIDDEN;
  const rate = clock.playing ? Math.abs(clock.rate) : 0;
  const surface = 1 - ramp(view.cameraDistance / view.body.radius.mean, SURFACE);
  // Next to a planet, a cloud would only be a veil over the whole picture.
  const around = ramp(rig.distance / view.cameraDistance, [0.15, 0.5]);
  return {
    prominences: surface * (1 - ramp(rate, TOO_FAST.prominences)),
    flares: surface * (1 - ramp(rate, TOO_FAST.flares)),
    clouds: around * (1 - ramp(view.cameraDistance, CLOUDS)) * (1 - ramp(rate, TOO_FAST.clouds)),
  };
}

/** Axes of the Sun on ecliptic axes. */
export const solarAxes = (tdb: number): Mat3 =>
  multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(sun.rotation!, tdb, identity()));

/**
 * Axes at a place on the Sun, on the Sun's own: along the ground at an angle to the equator, up, and
 * across.
 */
export function axesAt(place: SunPlace, tilt: number): Mat3 {
  const up = towards(place);
  const west = normalize([0, 0, 0], [-up[1], up[0], 0]);
  const north = cross([0, 0, 0], up, west);
  const along = [0, 1, 2].map((i) => west[i] * Math.cos(tilt) + north[i] * Math.sin(tilt)) as Vec3;
  const across = cross([0, 0, 0], along, up);
  return [
    ...([along[0], up[0], across[0]] as const),
    ...([along[1], up[1], across[1]] as const),
    ...([along[2], up[2], across[2]] as const),
  ];
}

/**
 * Axes of a cloud on ecliptic axes: along its long side, away from the Sun, and across. It keeps
 * flying the way that it left, while the Sun turns on below.
 */
export const cloudAxes = ({ start, toward, tilt }: Cloud): Mat3 =>
  multiply(solarAxes(start), axesAt(toward, tilt));

/** Clouds have thinned out so much by here that they are not drawn any more, km. */
export const CLOUDS_END = 1.6 * AU_KM;
/** Days that the slowest one needs to get there. */
const LONGEST_FLIGHT = 9;

export interface FlyingCloud {
  eruption: Eruption;
  cloud: Cloud;
  /** Km from the middle of the Sun. */
  distance: number;
  speed: number;
}

/** Every cloud between the Sun and `CLOUDS_END`, latest first. */
export function cloudsAt(tdb: number): FlyingCloud[] {
  return eruptionsBetween(tdb - LONGEST_FLIGHT, tdb)
    .reverse()
    .flatMap((eruption) => {
      const { cloud } = eruption;
      if (!cloud) return [];
      const front = cloudFront(cloud, tdb);
      return front.distance < CLOUDS_END ? [{ eruption, cloud, ...front }] : [];
    });
}

/** Km from the middle of the Sun at which a cloud can be seen to leave. */
const LEAVING = 1.08 * sun.radius.mean;

/** The next cloud after a date, and when it can be seen to leave. */
export function nextCloud(tdb: number): { cloud: Cloud; leaves: number } | null {
  for (const { cloud } of eruptionsBetween(tdb - 0.5, tdb + 2)) {
    if (!cloud) continue;
    let leaves = cloud.start;
    while (cloudFront(cloud, leaves).distance < LEAVING) leaves += 1 / 1440;
    if (leaves > tdb) return { cloud, leaves };
  }
  return null;
}

/** The direction in which a cloud flies, on ecliptic axes. */
export const headingOf = (cloud: Cloud): Vec3 => {
  const heading = towards(cloud.toward);
  return apply(heading, solarAxes(cloud.start), heading);
};
