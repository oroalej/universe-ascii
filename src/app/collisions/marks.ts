import { cometMarks, cometSpots } from '@/app/collisions/cometScales.ts';
import { dartMarks, dartSpots } from '@/app/collisions/dartScales.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** A name next to something. */
export interface MarkSpot {
  id: string;
  /** Km from the barycentre of the solar system. */
  at: Vec3;
  /** Of what it names, km: the name goes next to it. */
  radius: number;
  /** Whether the name stands above it, and not beside it. */
  above?: boolean;
}

/** A line of a known length, with names on it. */
export interface ScaleSpot {
  from: Vec3;
  to: Vec3;
  strength: number;
  ticks: readonly { id: string; at: Vec3 }[];
}

/** All names in the stories of collisions. */
export const collisionMarks: readonly { id: string; label: string }[] = [
  ...cometMarks,
  ...dartMarks,
];

/** Names and scales that make sense at the moment. */
export const collisionSpots = (view: CollisionView): { marks: MarkSpot[]; scales: ScaleSpot[] } =>
  view.story.id === 'comet' ? cometSpots(view) : dartSpots(view);
