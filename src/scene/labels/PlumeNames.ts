import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { locatePlumeMarks, plumeMarks } from '@/scene/plumeMarks.ts';

/** Names of volcanoes and geysers. */
export class PlumeNames extends NameGroup {
  place({ atRest, settings }: View): void {
    const found = locatePlumeMarks(this.simulation, atRest && settings.toggles.skyLights);
    for (const { id } of plumeMarks) {
      const position = found.get(id);
      const at = position && this.board.project(...position);
      if (at) this.board.place(id, at.x + 12, at.y);
    }
  }
}
