import type { CameraPose } from '@/app/CameraRig.ts';
import { DatedTime } from '@/app/DatedTime.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import type { CollisionStory } from '@/core/collisions/story.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { identity, type Mat3 } from '@/core/math/mat3.ts';

/** The place in the story of a comet or a spacecraft that hits something. It sets the clock of the solar system. */
export class CollisionTime extends DatedTime {
  story: CollisionStory = collisionStories.comet;
  /** Towards the camera, to the right and up, as columns: how the story looks at it at the moment. */
  axes: Mat3 = identity();
  /** How the camera is to get there, while it is still elsewhere because something is loading. */
  arrival: { pose: Partial<CameraPose>; instant?: boolean } | null = null;

  protected get length(): number {
    return this.story.seconds;
  }

  /** Days from the event that the story counts from. */
  get moment(): number {
    return this.story.valueAt(this.seconds);
  }

  get tdb(): number {
    return this.story.dateAt(this.seconds);
  }

  get clockRate(): number {
    return this.playing ? this.story.perSecond(this.seconds) * this.rate * SECONDS_PER_DAY : 0;
  }
}
