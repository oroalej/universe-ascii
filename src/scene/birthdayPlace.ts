import type { WayLook } from '@/app/birthday.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { addScaled, sub, type Vec3 } from '@/core/math/vec3.ts';

/** Where somebody was on some day of their life as the way is drawn now, relative to the camera, km. */
export function wayOf({ birthday, rig }: Simulation, look: WayLook): (day: number) => Vec3 {
  const { life, story } = birthday;
  return (day) => {
    const at = life.placeAt(story.born + day);
    sub(at, at, rig.position);
    return addScaled(at, at, look.way, day - look.now);
  };
}
