import { collisionSpots } from '@/app/collisions/marks.ts';
import { length } from '@/core/math/vec3.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Names in the stories of the comet and the spacecraft that hit something. */
export class CollisionNames extends NameGroup {
  place({ settings }: View): void {
    const { board, simulation } = this;
    const { collisionView: view } = simulation;
    if (!settings.toggles.labels || !view) return;
    const { marks, scales } = collisionSpots(view);
    for (const { ticks, strength } of scales) {
      if (strength < 0.5) continue;
      for (const { id, at } of ticks) {
        const screen = board.project(...view.seen(at));
        if (screen) board.place(id, board.slideIn(id, screen.x + 10), screen.y);
      }
    }
    for (const { id, at, radius, above } of marks) {
      const seen = view.seen(at);
      const screen = board.project(...seen);
      if (!screen) continue;
      const clear = Math.min(board.width / 3, (radius / length(seen)) * board.focalLength) + 10;
      if (above) board.place(id, screen.x - 4, screen.y - clear);
      else board.place(id, board.slideIn(id, screen.x + clear), screen.y);
    }
  }
}
