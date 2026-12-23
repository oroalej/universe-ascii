import { length } from '@/core/math/vec3.ts';
import { locateKilonovaMarks } from '@/scene/kilonovaMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Names in the story of the two neutron stars that collide. */
export class KilonovaNames extends NameGroup {
  place({ settings }: View): void {
    const { board, simulation } = this;
    if (!settings.toggles.labels) return;
    const marks = locateKilonovaMarks(simulation, settings.toggles.orbits).map((mark) => ({
      ...mark,
      screen: board.project(...mark.at),
    }));
    for (const { id, at, radius, text, screen } of marks) {
      if (!screen) continue;
      if (text) board.write(id, text);
      const clear = (radius / length(at)) * board.focalLength + 9;
      // Of the two stars, each has its name on its own side.
      const pair = id === 'kilonova-heavier' || id === 'kilonova-lighter';
      const left =
        pair && marks.some((one) => one.radius === radius && (one.screen?.x ?? 0) > screen.x);
      const x = screen.x + (left ? -clear - board.widthOf(id) : clear);
      board.place(id, board.slideIn(id, x), screen.y);
    }
  }
}
