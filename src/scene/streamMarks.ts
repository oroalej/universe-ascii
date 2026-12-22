import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { add, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { showers, streamTrack } from '@/core/physics/meteors.ts';

/** Days before (or after) passing the Earth where the name may go, best first. */
const PLACES = [35, -35, 60, -60, 90, -90];
/** Not next to the Sun, where all streams meet. */
const CLOSEST_AU = 0.8;

/** Names of the streams of dust, in the order of `showers`. */
export const streamMarks = showers.map((shower) => {
  const { points, length: count, days, meetingDays } = streamTrack(shower, 5, 256);
  const positions = PLACES.flatMap((before) => {
    const at = Math.round(((meetingDays - before) / days) * (count - 1));
    if (at < 0 || at >= count) return [];
    const point: Vec3 = [points[at * 3], points[at * 3 + 1], points[at * 3 + 2]];
    return length(point) > CLOSEST_AU ? [scale([0, 0, 0], point, AU_KM) as Vec3] : [];
  });
  return {
    id: `stream-${shower.id}`,
    label: `Dust of the ${shower.name}`,
    /** From the Sun, km. */
    positions,
  };
});

/** Where each name may go, relative to the camera; nowhere while its stream is hidden. */
export function locateStreamMarks({ views }: Simulation, strengths: readonly number[]): Vec3[][] {
  const sun = views.get('sun');
  return streamMarks.map(({ positions }, index) =>
    sun && strengths[index] > 0.5
      ? positions.map((position) => add([0, 0, 0], position, sun.local))
      : [],
  );
}
