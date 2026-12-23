import { AU_KM } from '@/core/constants.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import type { VisitorId } from '@/core/visitors/index.ts';
import {
  glareOf,
  locateVisitorDates,
  locateVisitorMarks,
  type VisitorMark,
  visitorsInView,
} from '@/scene/visitorMarks.ts';

/** From here on, km, all planets out to Jupiter are next to the Sun. */
const FAR_OUT = 30 * AU_KM;

abstract class VisitorGroup extends NameGroup {
  protected abstract marks(): readonly VisitorMark[];

  /** CSS pixels from the middle of a visitor to its edge, or to the edge of what shines around it. */
  protected clearOf(id: VisitorId): number {
    const { board, simulation } = this;
    const view = simulation.views.get(id);
    if (!view) return 0;
    const { radius } = view.body;
    const own = ((view.pixels * longestRadius(radius)) / radius.mean) * board.markPx;
    const glare = (glareOf(simulation, id) / view.cameraDistance) * board.focalLength;
    return Math.min(Math.max(own, glare), board.width / 3);
  }

  place({ settings }: View): void {
    if (!settings.visitor || !settings.toggles.labels) return;
    const { board } = this;
    for (const { id, text, at, by, beside, centered, needed } of this.marks()) {
      const screen = board.project(...at);
      if (!screen) continue;
      board.write(id, text);
      const clear = beside ? this.clearOf(beside) : 0;
      const x = screen.x + clear + by[0] - (centered ? board.widthOf(id) / 2 : 0);
      // Whole rows, so that it stays as far below the name.
      const down = beside ? Math.ceil(by[1] / board.cell.height) * board.cell.height : by[1];
      board.place(id, board.slideIn(id, x), screen.y + down, needed);
    }
  }
}

/** Speeds, distances and events in the story of the visitors from other stars. */
export class VisitorNames extends VisitorGroup {
  override place(view: View): void {
    if (view.settings.visitor && view.settings.toggles.labels) {
      // Their own names come first, so that nothing is written over them.
      for (const id of visitorsInView(this.simulation)) this.nameVisitor(id);
      this.nameSun();
    }
    super.place(view);
  }

  private nameVisitor(id: VisitorId): void {
    const { board, simulation } = this;
    const view = simulation.views.get(id);
    const screen = view?.available ? board.project(...view.local) : null;
    if (screen) board.place(id, screen.x + this.clearOf(id) + 8, screen.y, true);
  }

  /** From far out a planet in front of the Sun would take its name. */
  private nameSun(): void {
    const { board, simulation } = this;
    const sun = simulation.views.get('sun');
    if (sun?.screen && sun.cameraDistance > FAR_OUT)
      board.place('sun', sun.screen.x + 14, sun.screen.y, true);
  }

  protected marks() {
    return locateVisitorMarks(this.simulation);
  }
}

/** Dates on their paths, where there is still room. */
export class VisitorDates extends VisitorGroup {
  protected marks() {
    return locateVisitorDates(this.simulation, this.board.focalLength);
  }
}
