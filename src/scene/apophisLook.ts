import { KNOWN } from '@/core/apophis/scare.ts';
import { apophisStory, type ApophisStageId } from '@/core/apophis/story.ts';
import { ramp } from '@/core/stories/stages.ts';

const start = (id: ApophisStageId): number => apophisStory.startOf(id);
const S = {
  ...{ chase: start('chase'), scare: start('scare'), escort: start('escort') },
  ...{ moon: start('moon'), night: start('night'), ring: start('ring') },
  ...{ closest: start('closest'), shaken: start('shaken'), bent: start('bent') },
  ...{ orbit: start('orbit'), after: start('after') },
} as const;

/** How strongly each part of the picture shows in some second of the story, 0 to 1. */
export function apophisLook(seconds: number) {
  const shown = (from: number, to: number, fade = 0.9): number =>
    ramp(seconds, from, from + fade) * (1 - ramp(seconds, to - fade, to));
  return {
    tower: shown(4.6, S.chase - 0.3),
    /** The axis that it swings around, and the way of its short axis. */
    spin: Math.max(shown(1, S.chase - 0.3), shown(S.shaken - 1, S.bent - 0.4)),
    changed: shown(S.shaken + 1.5, S.bent - 0.4, 1.4),
    orbit: shown(S.chase, S.scare - 0.4),
    /** Its way around the Sun, seen from close by. */
    way: Math.max(shown(S.chase - 0.6, S.chase + 5), shown(S.after - 1, S.after + 5)),
    possible:
      shown(S.scare - 2.2, S.escort + 0.4, 1.4) *
      (1 - ramp(seconds, S.scare + KNOWN + 1, S.scare + KNOWN + 2.6)),
    target: shown(S.scare - 1, S.escort + 0.4, 1.2),
    path: Math.max(
      shown(S.scare + KNOWN + 0.4, S.escort + 5),
      shown(S.moon - 0.5, S.orbit + 3, 1.2),
    ),
    escorted: shown(S.escort + 2.6, S.moon),
    rings: Math.max(shown(S.moon + 1.4, S.night + 1), shown(S.bent + 2.6, S.orbit + 1.6)),
    apex: Math.max(shown(S.moon + 3, S.night + 1), shown(S.bent + 3, S.orbit + 0.6)),
    seen: shown(S.night - 0.2, S.ring + 0.8, 1.6),
    satellites:
      shown(S.ring - 0.4, S.bent + 2.4, 1.6) * (1 - 0.55 * ramp(seconds, S.closest - 2, S.closest)),
    stems: shown(S.ring + 1.2, S.closest - 0.6, 1.2),
    straight: shown(S.bent + 2.4, S.orbit + 1.6, 1.4),
    orbits: shown(S.orbit + 2.4, S.after + 4, 1.2),
    visitor: ramp(seconds, S.after + 1.4, S.after + 2.3),
  };
}
export type ApophisLook = ReturnType<typeof apophisLook>;
