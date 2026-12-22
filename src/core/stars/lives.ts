import { heavyLife, heaviestLife, redDwarfLife } from '@/core/stars/otherLives.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { sunLife } from '@/core/stars/sunLife.ts';

/** From the lightest to the heaviest star. */
export const lives: readonly StarLife[] = [redDwarfLife, sunLife, heavyLife, heaviestLife];

export const lifeById = (id: string | null): StarLife =>
  lives.find((life) => life.id === id) ?? sunLife;
