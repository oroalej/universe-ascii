import { craftNotes } from '@/core/bodies/stories/craft.ts';
import { dwarfPlanetNotes } from '@/core/bodies/stories/dwarfPlanets.ts';
import { moonNotes } from '@/core/bodies/stories/moons.ts';
import { planetNotes } from '@/core/bodies/stories/planets.ts';
import { satelliteNotes } from '@/core/bodies/stories/satellites.ts';
import { smallBodyNotes } from '@/core/bodies/stories/smallBodies.ts';
import type { BodyNotes } from '@/core/bodies/stories/types.ts';

export type { BodyNotes } from '@/core/bodies/stories/types.ts';

/** By the id of the body. */
export const bodyNotes: Readonly<Record<string, BodyNotes>> = {
  ...planetNotes,
  ...dwarfPlanetNotes,
  ...moonNotes,
  ...smallBodyNotes,
  ...craftNotes,
  ...satelliteNotes,
};
