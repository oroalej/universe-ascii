import { useSettings } from '@/state/settings.ts';

/** How finely the scene is drawn. */
interface Detail {
  /** Share of the usual steps along each line of sight through gas, dust and bent space. */
  steps: number;
  /** Pixels rendered per sample of a character along each axis, at most. See `sceneScale`. */
  finest: number;
  /** Size of the characters, in units of the size that somebody chose. */
  larger: number;
}

/** From everything there is to what a slow computer can keep up with. */
export const DETAILS: readonly Detail[] = [
  { steps: 1, finest: 2, larger: 1 },
  { steps: 0.6, finest: 2, larger: 1 },
  { steps: 0.6, finest: 1, larger: 1 },
  { steps: 0.45, finest: 1, larger: 1.35 },
];

export const detailNow = (): Detail => DETAILS[useSettings.getState().level];

/** Size of the characters as they are drawn, in CSS pixels. */
export const characterPx = (): number => useSettings.getState().fontPx * detailNow().larger;
