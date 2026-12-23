import { locateFallMarks } from '@/scene/fallMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

const GAP = 12;

/** Names in the story of your fall into a black hole. */
export class FallNames extends NameGroup {
  place({ settings }: View): void {
    if (settings.fall === null || !settings.toggles.labels) return;
    const { board } = this;
    for (const { id, text, at, side, lower = 0, required } of locateFallMarks(this.simulation)) {
      const screen = board.project(...at);
      if (!screen) continue;
      board.write(id, text);
      const width = board.widthOf(id);
      const x = screen.x + (side === 'middle' ? -width / 2 : side === 'left' ? -width - GAP : GAP);
      board.place(id, board.slideIn(id, x), screen.y + lower, required);
    }
  }
}
