import { LETTER_WIDTH } from '@/scene/labels/LabelBoard.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Names in the story of Apophis. */
export class ApophisNames extends NameGroup {
  place({ settings }: View): void {
    const { board, simulation } = this;
    if (!settings.apophis || !settings.toggles.labels) return;
    for (const { id, at, text, center, by = [8, 0], needed } of simulation.apophis.marks) {
      const name = `apophis-${id}`;
      board.write(name, text);
      const screen = board.project(...at);
      if (!screen) continue;
      const left = center ? (text.length * LETTER_WIDTH) / 2 + 4 : 0;
      const [x, y] = center && by[0] === 8 ? [0, by[1]] : by;
      board.place(name, board.slideIn(name, screen.x + x - left), screen.y + y, needed);
    }
  }
}
