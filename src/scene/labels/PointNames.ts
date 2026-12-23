import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { locatePointMarks } from '@/scene/pointMarks.ts';

/** Closer than this on the screen, L1 and L2 share a name. CSS pixels. */
const APART = 70;

/** Names of the Lagrange points. */
export class PointNames extends NameGroup {
  place({ atRest, settings }: View): void {
    if (!atRest) return;
    const { board } = this;
    const marks = locatePointMarks(this.simulation, settings);
    const [first, second] = marks.map(({ at }) => board.project(...at));
    const apart = !first || !second || Math.hypot(first.x - second.x, first.y - second.y) > APART;
    for (const { id, text, at, when } of marks) {
      if (when !== 'always' && (when === 'apart') !== apart) continue;
      const screen = board.project(...at);
      if (!screen) continue;
      board.write(id, text);
      const below = when === 'together' || id === 'point-width' ? 18 : 0;
      board.place(id, screen.x + (below ? -board.widthOf(id) / 2 : 14), screen.y + below);
    }
  }
}
