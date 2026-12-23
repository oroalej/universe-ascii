import { locateBeltMarks } from '@/scene/beltMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Names of what there is in the radiation belts. */
export class BeltNames extends NameGroup {
  place({ atRest, settings }: View): void {
    if (!atRest) return;
    const { board } = this;
    for (const { id, text, at } of locateBeltMarks(this.simulation, settings)) {
      const screen = board.project(...at);
      if (!screen) continue;
      board.write(id, text);
      // Away from the planet in the middle, whose own name comes later.
      const left = screen.x < board.width / 2 ? board.widthOf(id) + 16 : 0;
      board.place(id, screen.x + 8 - left, screen.y);
    }
  }
}
