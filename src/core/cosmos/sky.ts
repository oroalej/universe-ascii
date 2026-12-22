import { DEG } from '@/core/constants.ts';
import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { cross, dot, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** Where something is: right ascension and declination in degrees, and a distance in any unit. */
export const placeFrom = (ra: number, dec: number, distance: number): Vec3 =>
  scale([0, 0, 0], apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec)), distance);

/** The other way round: right ascension and declination in degrees, and the distance. */
export function placeOnSky(place: Readonly<Vec3>): { ra: number; dec: number; distance: number } {
  const [x, y, z] = applyTranspose([0, 0, 0], ICRF_TO_ECLIPTIC, place);
  const ra = (Math.atan2(y, x) / DEG + 360) % 360;
  return { ra, dec: Math.atan2(z, Math.hypot(x, y)) / DEG, distance: Math.hypot(x, y, z) };
}

const NORTH: Readonly<Vec3> = apply([0, 0, 0], ICRF_TO_ECLIPTIC, [0, 0, 1]);

/** East and north on our sky at a place, and the way from there to us; all on the axes of `place`. */
export function skyAt(place: Readonly<Vec3>): { east: Vec3; north: Vec3; toUs: Vec3 } {
  const toUs = scale([0, 0, 0], normalize([0, 0, 0], place), -1);
  const east = normalize([0, 0, 0], cross([0, 0, 0], toUs, NORTH));
  const north = cross([0, 0, 0], east, toUs);
  return { east, north, toUs };
}

/** The matrix whose columns are three axes. */
export const fromColumns = (x: Readonly<Vec3>, y: Readonly<Vec3>, z: Readonly<Vec3>): Mat3 => [
  ...([x[0], y[0], z[0]] as const),
  ...([x[1], y[1], z[1]] as const),
  ...([x[2], y[2], z[2]] as const),
];

/**
 * Axes for a camera at a place. At yaw 0 and pitch 0 it looks along our line of sight with north up, so
 * that things look as they do in our telescopes.
 */
export function viewAxes(place: Readonly<Vec3>): Mat3 {
  const { east, north, toUs } = skyAt(place);
  return fromColumns(toUs, scale([0, 0, 0], east, -1), north);
}

/** Axes of a volume with x to the east, y to the north and z towards us. They are left-handed. */
export function skyAxesOf(place: Readonly<Vec3>): Mat3 {
  const { east, north, toUs } = skyAt(place);
  return fromColumns(east, north, toUs);
}

export interface DiscPose {
  /** 0 when we see it from above, 90 from the side, degrees. */
  inclination: number;
  /** Of its long axis on the sky, from north to east, degrees. */
  positionAngle: number;
  /** Whether the side at 90 degrees less than that angle is the near one. */
  nearSide: boolean;
  /** Whether the arms look like an S on our sky, or like a Z. */
  winding: 'S' | 'Z';
}

/** Axes of a disc: its long axis on our sky, the axis across it, and its pole. */
export function discAxes(place: Readonly<Vec3>, pose: DiscPose): Mat3 {
  const { east, north, toUs } = skyAt(place);
  const [p, i] = [pose.positionAngle * DEG, pose.inclination * DEG];
  const along = normalize([0, 0, 0], mix([Math.sin(p), east], [Math.cos(p), north]));
  const side: Vec3 = mix([-Math.cos(p), east], [Math.sin(p), north]);
  const lean = pose.nearSide ? Math.sin(i) : -Math.sin(i);
  // The maps of galaxies are wound like a Z when their second axis is the one at 90 degrees less.
  const turned = pose.winding === 'S' ? -1 : 1;
  const across = mix([turned * Math.cos(i), side], [turned * lean, toUs]);
  return fromColumns(along, across, cross([0, 0, 0], along, across));
}

const mix = (...parts: readonly (readonly [number, Readonly<Vec3>])[]): Vec3 =>
  [0, 1, 2].map((i) => parts.reduce((sum, [share, axis]) => sum + share * axis[i], 0)) as Vec3;

/** Tilts, in degrees, between which a small turn shows the arms of a disc that we see almost from the side. */
const TURNED = { from: 62, to: 81 };

/**
 * Where to look at a disc from, for `viewAxes`: from our side, but a little further above it if that shows
 * more of its arms.
 */
export function bestView(place: Readonly<Vec3>, pose: DiscPose): { yaw: number; pitch: number } {
  const { east, north, toUs } = skyAt(place);
  if (pose.inclination < TURNED.from || pose.inclination > TURNED.to) return { yaw: 0, pitch: 0 };
  const axes = discAxes(place, pose);
  const pole: Vec3 = [axes[2], axes[5], axes[8]];
  const facing = dot(pole, toUs) < 0 ? -1 : 1;
  const turn = (pose.inclination - TURNED.from + 6) * DEG;
  const above = normalize([0, 0, 0], mix([facing, pole], [-Math.abs(dot(pole, toUs)), toUs]));
  const from = mix([Math.cos(turn), toUs], [Math.sin(turn), above]);
  return { yaw: Math.atan2(-dot(from, east), dot(from, toUs)), pitch: Math.asin(dot(from, north)) };
}
