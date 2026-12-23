import { LETTER_WIDTH } from '@/scene/labels/LabelBoard.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { CAPTION, COUNTER, drawTrip, REMARK } from '@/scene/tripMarks.ts';

/** From the top of the picture to the lines about the trip, CSS pixels. */
const TOP: Record<string, number> = { [COUNTER]: 74, [CAPTION]: 100, [REMARK]: 122 };
/** How much larger the letters of the counter are. In step with `.label-counter` in styles.css. */
const LARGER = 1.5;

/** Names, distances and times in the trip through space. */
export class TripNames extends NameGroup {
  place({ settings }: View): void {
    if (!settings.trip || !settings.toggles.labels) return;
    const { board, simulation } = this;
    for (const { id, text, at, by = [0, 0], needed, centred } of drawTrip(simulation).marks) {
      board.write(id, text);
      if (!at) {
        const size = id === COUNTER ? LARGER : 1;
        const x = (board.width - text.length * LETTER_WIDTH * size) / 2 - 4;
        board.place(id, x, TOP[id], true);
        continue;
      }
      const screen = board.project(...at);
      if (!screen) continue;
      const x = screen.x + by[0] - (centred ? board.widthOf(id) / 2 : 0);
      board.place(id, board.slideIn(id, x), screen.y + by[1], needed);
    }
  }
}
