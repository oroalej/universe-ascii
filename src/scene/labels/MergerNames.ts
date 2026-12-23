import { length } from '@/core/math/vec3.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { locateMergerMarks } from '@/scene/mergerMarks.ts';

/** Names of the black holes that collide. */
export class MergerNames extends NameGroup {
  place({ outside, settings }: View): void {
    if (!outside) return;
    const { board } = this;
    const holes = locateMergerMarks(this.simulation, settings.toggles.labels).map((mark) => ({
      ...mark,
      screen: board.project(...mark.at),
    }));
    for (const { id, at, radius, screen } of holes) {
      if (!screen) continue;
      const clear = (radius / length(at)) * board.focalLength + 10;
      // Of two, each has its name on its own side.
      const left = holes.some((other) => (other.screen?.x ?? 0) > screen.x);
      board.place(id, screen.x + (left ? -clear - board.widthOf(id) : clear), screen.y);
    }
  }
}
