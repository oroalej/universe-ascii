import { cosmicMarks } from '@/scene/cosmicMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Anything with a smaller radius on the screen counts as a dot, CSS pixels. */
const DOT = 14;

/** Names of nebulae, galaxies and everything further out. */
export class CosmosNames extends NameGroup {
  place({ settings }: View): void {
    // The story about our light has names of its own for them, with times.
    if (!settings.toggles.labels || settings.reach) return;
    const { board } = this;
    for (const { id, name, offset, size, focus } of cosmicMarks(this.simulation)) {
      const at = board.project(...offset);
      if (!at) continue;
      board.write(id, name);
      // Below something large, and next to a dot.
      const radius = board.pixelsOf(size);
      const small = radius < DOT;
      const x = small ? at.x + 9 + radius : at.x - board.widthOf(id) / 2;
      const y = small ? at.y : at.y + Math.min(radius + 10, board.height * 0.36);
      board.place(id, at.x < board.width ? board.slideIn(id, x) : x, y, focus);
    }
  }
}
