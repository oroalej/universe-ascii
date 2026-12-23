import type { CameraPose } from '@/app/CameraRig.ts';
import { ClockStory } from '@/app/ClockStory.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import type { CollisionStory } from '@/core/collisions/story.ts';
import { identity, type Mat3 } from '@/core/math/mat3.ts';

/** The place in the story of a comet or a spacecraft that hits something. It sets the clock of the solar system. */
export class CollisionTime extends ClockStory {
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

  get pace(): number {
    return this.story.perSecond(this.seconds) * this.rate;
  }

  now(): void {
    this.seek(0);
  }
}
