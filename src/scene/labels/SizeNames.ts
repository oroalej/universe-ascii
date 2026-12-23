import { LINE_SUN } from '@/app/sizes.ts';
import { SHADOW_TO_HORIZON } from '@/core/sizes/index.ts';
import { LETTER_WIDTH } from '@/scene/labels/LabelBoard.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Gap between something in the line-up of sizes and the name below it, CSS pixels. */
const BELOW = 14;

/** Names in the line-up of sizes, below each one. What the camera looks at and the Sun come first. */
export class SizeNames extends NameGroup {
  place({ settings }: View): void {
    const { simulation, board } = this;
    const { sizeViews, rig } = simulation;
    for (const view of sizeViews.list) view.screen = null;
    if (!sizeViews.active) return;
    const rank = (id: string) => (id === rig.focusId ? 0 : id === LINE_SUN ? 1 : 2);
    const ordered = [...sizeViews.list].sort(
      (a, b) => rank(a.entry.id) - rank(b.entry.id) || b.pixels - a.pixels,
    );
    for (const view of ordered) {
      const { id, kind } = view.entry;
      const isSun = id === LINE_SUN;
      if (view.pixels < 1 && !isSun) continue;
      view.screen = board.project(...view.local);
      if (!view.screen || !settings.toggles.labels) continue;
      const tiny = isSun && view.drawRadius > view.entry.radius;
      if (isSun) board.write(id, tiny ? 'Sun, enlarged' : 'Sun');
      const dark = kind === 'black-hole' ? SHADOW_TO_HORIZON : kind === 'orbits' ? 0.62 : 1;
      const down = Math.max(view.pixels * dark, 1) * board.markPx + BELOW;
      const aside = tiny ? LETTER_WIDTH : (board.widthOf(id) + 8) / 2;
      board.place(id, view.screen.x - aside, view.screen.y + down, rank(id) < 2);
    }
  }
}
