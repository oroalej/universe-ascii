import past from '@/core/galaxy/past.json';
import { sunPlaceAt } from '@/core/galaxy/sunPath.ts';
import { direction } from '@/core/math/frames.ts';
import { add, addScaled, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KMS } from '@/core/physics/galacticOrbit.ts';
import { type MotionFrameId, motionFrames } from '@/core/physics/solarMotion.ts';
import { cubicThrough } from '@/core/stories/smoothWay.ts';

/**
 * How the Milky Way, its large neighbours and the Sun have moved through space, all measured against the oldest
 * light. Places are in kpc on galactic axes, speeds in km/s, and times in millions of years from today.
 *
 * The oldest light gives the speed of the Sun: it is a little warmer ahead of us. That of the Milky Way is what
 * is left without the Sun's way around it. Planck Collaboration 2020 (A&A 641, A1, table 3) finds the same: 565 km/s
 * towards longitude 265.8 and latitude 28.4 degrees.
 */

const velocityOf = (id: MotionFrameId): Vec3 =>
  motionFrames.find((frame) => frame.id === id)!.galacticVelocity;

/** The Sun today, against the oldest light and around the Milky Way. */
export const SUN_VELOCITY = velocityOf('cmb');
export const SUN_AROUND = velocityOf('galaxy');
export const GALAXY_VELOCITY = sub([0, 0, 0], SUN_VELOCITY, SUN_AROUND);
/** Our group of galaxies as a whole: 620 ± 15 km/s, from the same table of the Planck Collaboration. */
export const GROUP_VELOCITY = scale([0, 0, 0], direction(271.9, 29.6), 620);

/**
 * The large galaxies around here, in the order of the table. `tools/meeting` works out their ways from how they pull
 * on each other, and from their measured places and speeds.
 */
export const TRAVELLERS = ['milky-way', 'andromeda', 'triangulum', 'lmc'] as const;
export type TravellerId = (typeof TRAVELLERS)[number];

const rows = past.moved;

/** From where a galaxy is today to where it was. */
export function movedBy(id: TravellerId, myr: number): Vec3 {
  const first = TRAVELLERS.indexOf(id) * 3;
  const own = cubicThrough(
    (i) => rows[i].slice(first, first + 3) as Vec3,
    rows.length,
    -myr / past.step,
    past.first / past.step,
  );
  return addScaled(own, own, GALAXY_VELOCITY, myr * KMS);
}

/** The same for the group of galaxies as a whole, which has no path of its own in the table. */
export const groupMovedBy = (myr: number): Vec3 => scale([0, 0, 0], GROUP_VELOCITY, myr * KMS);

const SUN_TODAY = sunPlaceAt(0);

/** From where the Sun is today to where it was in the Milky Way, as if that had stood still. */
export const sunMovedAround = (myr: number): Vec3 => sub([0, 0, 0], sunPlaceAt(myr), SUN_TODAY);

/** From where the Sun is today to where it was in space. */
export const sunMovedBy = (myr: number): Vec3 =>
  add([0, 0, 0], movedBy('milky-way', myr), sunMovedAround(myr));

/** Speed and direction of something, km/s, from where it was a little before and after. */
export function velocityAt(movedAt: (myr: number) => Vec3, myr: number): Vec3 {
  const step = 0.02;
  const way = sub([0, 0, 0], movedAt(myr + step), movedAt(myr - step));
  return scale(way, way, 1 / (2 * step * KMS));
}
