import type { PacedStage, StagedStory } from '@/core/stories/stages.ts';
import { moonStory } from '@/core/tides/tornMoon.ts';
import { starStory } from '@/core/tides/tornStar.ts';

export type TideId = 'star' | 'moon';

/** How something is torn apart because one side of it is pulled harder than the other. Time is in days. */
export interface TideStory extends StagedStory<PacedStage> {
  id: TideId;
  /** What the button for it says. */
  name: string;
  title: string;
}

export const tideStories: Readonly<Record<TideId, TideStory>> = {
  star: { id: 'star', name: 'A star', title: 'A black hole tears a star apart', ...starStory },
  moon: { id: 'moon', name: 'A moon', title: 'Phobos becomes a ring of Mars', ...moonStory },
};
