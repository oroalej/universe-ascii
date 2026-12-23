import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { lifeMarks, locateLifeMarks } from '@/scene/lifeMarks.ts';

/** Names in the story of a star's life. */
export class LifeNames extends NameGroup {
  place({ settings }: View): void {
    const found = locateLifeMarks(this.simulation, settings.toggles.labels);
    for (const { id } of lifeMarks) {
      const mark = found.get(id);
      const screen = mark && this.board.project(...mark.at);
      if (!screen) continue;
      this.board.write(id, mark.text);
      this.board.place(id, screen.x + 8, screen.y);
    }
  }
}
