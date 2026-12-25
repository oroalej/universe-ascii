import type { Vec3 } from '@/core/math/vec3.ts';
import { LETTER_WIDTH } from '@/scene/labels/LabelBoard.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { VOYAGE_COUNTER } from '@/scene/voyageMarks.ts';

/** From the top of the picture to the two lines there, CSS pixels. */
const TOP = { counter: 74, scale: 98 };
/** How much larger the letters of the first one are. In step with `.label-counter` in styles.css. */
const LARGER = 1.5;

/** Height of a line, CSS pixels. */
const LINE = 18;

/** Names, speeds and dates in the story of how we move through space. */
export class VoyageNames extends NameGroup {
  place({ settings }: View): void {
    if (!settings.voyage || !settings.toggles.labels) return;
    const { board, simulation } = this;
    // Where the panel on the right begins, whether it is open or not.
    const edge = Math.min(board.width, (board.width + simulation.free * board.height) / 2) - 12;
    // Names snap to the grid of characters, so lines are a whole number of those apart.
    const row = Math.ceil(LINE / board.cell.height) * board.cell.height;
    for (const { id, text, at, by = [9, 0], line, tight, needed } of simulation.voyage.marks) {
      board.write(id, text);
      if (!at) {
        const [size, top] = id === VOYAGE_COUNTER ? [LARGER, TOP.counter] : [1, TOP.scale];
        board.place(id, (board.width - text.length * LETTER_WIDTH * size) / 2 - 4, top, true);
        continue;
      }
      const screen = board.project(...at);
      if (!screen || screen.x > board.width) continue;
      const x = screen.x + by[0];
      const wide = (tight?.letters ?? text.length) * LETTER_WIDTH;
      if (tight && x + wide > edge && screen.x < edge + 60) {
        const place = (tight.at && board.project(...(tight.at as Vec3))) || screen;
        board.place(
          id,
          Math.min(place.x + by[0], edge - wide),
          place.y + tight.down + (line === undefined ? 0 : (line + 1) * row),
          needed,
        );
        continue;
      }
      board.place(id, board.slideIn(id, x), screen.y + by[1] + (line ?? 0) * row, needed);
    }
  }
}
