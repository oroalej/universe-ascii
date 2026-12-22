import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Nominal radius of the Sun, km: IAU 2015 Resolution B3. */
export const SOLAR_RADIUS_KM = 695_700;

/**
 * A cloud of plasma shaped like a croissant, with both ends on the Sun: the "graduated cylindrical
 * shell" of Thernisien et al. 2009, Solar Physics 256, 111, and Thernisien 2011, ApJS 194, 33.
 */
export interface CloudShape {
  /** Between the middle and the axis of a leg, radians. */
  halfAngle: number;
  /** Radius of the tube compared with the distance from the Sun. */
  ratio: number;
}

/** Average of the 26 clouds that Thernisien et al. 2009 fitted. */
export const USUAL_RATIO = 0.28;

/** A ring around the tube: the middle of it, its radius, and the way outwards in the long plane. */
export interface CloudRing {
  /** Along the long side, and away from the Sun. The front of the cloud is at 1. */
  center: readonly [along: number, away: number];
  outwards: readonly [along: number, away: number];
  radius: number;
}

/** @param place from -1 at the foot of one leg over 0 at the front to 1 at the other foot */
export function cloudRing({ halfAngle, ratio }: CloudShape, place: number): CloudRing {
  const side = Math.sign(place) || 1;
  const from = Math.abs(place);
  // The legs are cones as long as `leg`; between them the axis is bent around the point (0, b).
  const b = 1 / Math.cos(halfAngle);
  const rho = Math.tan(halfAngle);
  const squeeze = 1 - ratio * ratio;
  const bend = (angle: number) => {
    const middle = (rho + b * ratio * ratio * Math.sin(angle)) / squeeze;
    return {
      middle,
      radius: Math.sqrt(middle * middle + (b * b * ratio * ratio - rho * rho) / squeeze),
    };
  };
  const front = bend(Math.PI / 2);
  const size = b + front.middle + front.radius;
  const leg = 0.45;
  if (from > 1 - leg) {
    const along = (1 - from) / leg;
    return {
      center: [(side * Math.sin(halfAngle) * along) / size, (Math.cos(halfAngle) * along) / size],
      outwards: [side * Math.cos(halfAngle), -Math.sin(halfAngle)],
      radius: (along * ratio) / Math.sqrt(squeeze) / size,
    };
  }
  const angle = Math.PI / 2 - (from / (1 - leg)) * (Math.PI / 2 + halfAngle);
  const { middle, radius } = bend(angle);
  const outwards = [side * Math.cos(angle), Math.sin(angle)] as const;
  return {
    center: [(middle * outwards[0]) / size, (b + middle * outwards[1]) / size],
    outwards,
    radius: radius / size,
  };
}

/** A point of the cloud: along its long side, away from the Sun, and across. Its front is at 1. */
export function cloudPoint(ring: CloudRing, turn: number, depth = 1): Vec3 {
  const out = ring.radius * depth * Math.cos(turn);
  return [
    ring.center[0] + ring.outwards[0] * out,
    ring.center[1] + ring.outwards[1] * out,
    ring.radius * depth * Math.sin(turn),
  ];
}

/** From edge to edge when the long side is in view, degrees: Thernisien 2011. */
export const cloudWidth = ({ halfAngle, ratio }: CloudShape): number =>
  (2 * (halfAngle + Math.asin(ratio))) / DEG;

/** The shape that is as wide as this. Narrow clouds are thinner tubes. */
export function shapeOfWidth(degrees: number): CloudShape {
  const half = (degrees * DEG) / 2;
  const ratio = Math.min(USUAL_RATIO, Math.sin(half * 0.6));
  return { ratio, halfAngle: half - Math.asin(ratio) };
}

export interface CloudFlight {
  /** When the eruption began, TDB. */
  start: number;
  /** When its front was `SEEN_AT` from the middle of the Sun, TDB. */
  seen: number;
  /** Close to the Sun, km/s. */
  speed: number;
  /** Strength of the drag, per km, where another one than usual fits. */
  drag?: number;
}

/**
 * How far out a cloud is when the LASCO C2 camera first sees it, solar radii. The camera's view
 * begins at 1.5 to 2 (Brueckner et al. 1995, Solar Physics 162, 357), and it takes a picture every
 * 12 minutes or so. The distance itself is an estimate.
 */
export const SEEN_AT = 3;

/**
 * The solar wind slows down fast clouds and drags slow ones along: the drag-based model of Vršnak et
 * al. 2013, Solar Physics 285, 295. Speed of the wind and strength of the drag that fit 146 clouds
 * best: arXiv 2107.06684. The arrival at the Earth is then 14.5 hours off on average.
 */
export const DRAG = { from: 20 * SOLAR_RADIUS_KM, wind: 425, perKm: 0.3e-7 };

/** Distance of the front of a cloud from the middle of the Sun, km, and its speed, km/s. */
export function cloudFront(
  { start, seen, speed, drag = DRAG.perKm }: CloudFlight,
  tdb: number,
): { distance: number; speed: number } {
  if (tdb <= start) return { distance: SOLAR_RADIUS_KM, speed: 0 };
  const rise = (SEEN_AT - 1) * SOLAR_RADIUS_KM;
  if (tdb < seen) {
    // It speeds up on the way, so that it has the measured speed when the camera sees it.
    const seconds = (seen - start) * SECONDS_PER_DAY;
    const power = Math.max(1, (speed * seconds) / rise);
    const part = (tdb - start) / (seen - start);
    return {
      distance: SOLAR_RADIUS_KM + rise * part ** power,
      speed: ((rise * power) / seconds) * part ** (power - 1),
    };
  }
  const seconds = (tdb - seen) * SECONDS_PER_DAY;
  const near = SEEN_AT * SOLAR_RADIUS_KM + speed * seconds;
  if (near <= DRAG.from) return { distance: near, speed };
  const later = (near - DRAG.from) / speed;
  if (drag === 0) return { distance: near, speed };
  const faster = speed - DRAG.wind;
  const braking = 1 + drag * Math.abs(faster) * later;
  return {
    distance: DRAG.from + DRAG.wind * later + (Math.sign(faster) * Math.log(braking)) / drag,
    speed: DRAG.wind + faster / braking,
  };
}
