import { locateEarthMarks } from '@/scene/earthMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Continents, seas and events on the Earth of the past. */
export class EarthNames extends NameGroup {
  place({ settings }: View): void {
    const { board, simulation } = this;
    const { earth, earthView } = simulation;
    if (!settings.toggles.labels || !earth.active || !earthView) return;
    for (const { id, at, aside } of locateEarthMarks(earthView)) {
      const screen = board.project(...at);
      if (!screen) continue;
      if (aside === null) board.place(id, screen.x - board.widthOf(id) / 2, screen.y);
      else board.place(id, board.slideIn(id, screen.x + aside), screen.y);
    }
  }
}
