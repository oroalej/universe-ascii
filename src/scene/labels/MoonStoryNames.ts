import { length } from '@/core/math/vec3.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { locateMoonStoryMarks } from '@/scene/moonStoryMarks.ts';

/** Names in the story of the Moon. */
export class MoonStoryNames extends NameGroup {
  place({ settings }: View): void {
    const { board, simulation } = this;
    const { labels, orbits } = settings.toggles;
    if (!labels || !simulation.moonTime.active) return;
    for (const { id, at, radius } of locateMoonStoryMarks(simulation, orbits)) {
      const screen = board.project(...at);
      if (!screen) continue;
      const clear = Math.min(board.width / 3, (radius / length(at)) * board.focalLength) + 10;
      board.place(id, board.slideIn(id, screen.x + clear), screen.y);
    }
  }
}
