import { GALACTIC_TO_ICRF, direction } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { length, scale, type Vec3 } from '@/core/math/vec3.ts';

export type MotionFrameId = 'lsr' | 'galaxy' | 'cmb';

export interface MotionFrame {
  id: MotionFrameId;
  name: string;
  /** What the velocity is measured against, for the interface. */
  relativeTo: string;
  /** Velocity of the solar system barycentre, km/s, ICRF axes. */
  velocity: Vec3;
  /** The same in galactic axes: towards the galactic centre, along the rotation, and north. */
  galacticVelocity: Vec3;
  speed: number;
  source: string;
}

function frame(
  id: MotionFrameId,
  name: string,
  relativeTo: string,
  galacticVelocity: Vec3,
  source: string,
): MotionFrame {
  const velocity = apply([0, 0, 0], GALACTIC_TO_ICRF, galacticVelocity);
  return { id, name, relativeTo, velocity, galacticVelocity, speed: length(velocity), source };
}

/**
 * "How fast is the Sun moving" has no single answer: it depends on what you measure against.
 * These are the three standard choices, with components in galactic axes (U, V, W).
 */
export const motionFrames: readonly MotionFrame[] = [
  frame(
    'lsr',
    'Nearby stars',
    'the average motion of nearby stars (local standard of rest)',
    [11.1, 12.24, 7.25],
    'Schoenrich, Binney & Dehnen 2010, MNRAS 403, 1829',
  ),
  frame(
    'galaxy',
    'Milky Way',
    'the centre of the Milky Way',
    [9.3, 251.5, 8.59],
    'GRAVITY Collaboration 2021; Reid & Brunthaler 2020, as listed in arXiv 2411.12800',
  ),
  frame(
    'cmb',
    'Cosmic background',
    'the cosmic microwave background',
    scale([0, 0, 0], direction(264.021, 48.253), 369.82),
    'Planck Collaboration 2020, A&A 641, A1',
  ),
];
