import type { CameraPose } from '@/app/CameraRig.ts';
import { ClockStory } from '@/app/ClockStory.ts';
import { type Visit, visits } from '@/core/visitors/index.ts';

/** The place in the story of the visitors from other stars. It sets the clock of the solar system. */
export class VisitorTime extends ClockStory {
  story: Visit = visits[0];
  /** The second of the story, and the angles, for which the camera was last moved. */
  filmed = 0;
  turned: Pick<CameraPose, 'yaw' | 'pitch'> = { yaw: 0, pitch: 0 };
  /** 1 just after a jump to another part of the story, and 0 once the camera has caught up. */
  behind = 0;

  protected get length(): number {
    return this.story.seconds;
  }

  get tdb(): number {
    return this.story.valueAt(this.seconds);
  }

  get pace(): number {
    return this.story.perSecond(this.seconds) * this.rate;
  }

  now(): void {
    this.seconds = 0;
  }
}
