import { cometStory } from '@/core/collisions/comet.ts';
import { dartStory } from '@/core/collisions/dart.ts';
import type { CollisionId, CollisionStory } from '@/core/collisions/story.ts';

export const collisionStories: Readonly<Record<CollisionId, CollisionStory>> = {
  comet: cometStory,
  dart: dartStory,
};
