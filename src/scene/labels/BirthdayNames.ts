import { COUNTER, locateBirthdayMarks } from '@/scene/birthdayMarks.ts';
import { LETTER_WIDTH } from '@/scene/labels/LabelBoard.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** From the top of the picture to the two lines about a journey, CSS pixels. */
const TOP = { counter: 74, caption: 98 };
/** How much larger the letters of the counter are. In step with `.label-counter` in styles.css. */
const LARGER = 1.5;

/** Names and distances in the story of a birthday. */
export class BirthdayNames extends NameGroup {
  place({ settings }: View): void {
    if (!settings.birthday || !settings.toggles.labels) return;
    const { board } = this;
    for (const { id, text, at, by = [0, 0], needed } of locateBirthdayMarks(this.simulation)) {
      board.write(id, text);
      if (!at) {
        const [size, top] = id === COUNTER ? [LARGER, TOP.counter] : [1, TOP.caption];
        board.place(id, (board.width - text.length * LETTER_WIDTH * size) / 2 - 4, top, true);
        continue;
      }
      const screen = board.project(...at);
      if (screen) board.place(id, board.slideIn(id, screen.x + by[0]), screen.y + by[1], needed);
    }
  }
}
