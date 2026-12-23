import { StagedTime } from '@/app/TimeControl.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { EVENT } from '@/core/kilonova/event.ts';
import { kilonovaStory } from '@/core/kilonova/story.ts';

/** The place in the story of the two neutron stars that collide. */
export class KilonovaTime extends StagedTime {
  protected get length(): number {
    return kilonovaStory.seconds;
  }

  /** Seconds after the crash. */
  get moment(): number {
    return kilonovaStory.momentAt(this.seconds);
  }

  setMoment(moment: number): void {
    if (Number.isFinite(moment)) this.seek(kilonovaStory.secondsAt(moment));
  }

  /** When this was seen on the Earth, TDB days since J2000. */
  get tdb(): number {
    return EVENT.arrival + this.moment / SECONDS_PER_DAY;
  }

  now(): void {
    this.seek(0);
  }
}
