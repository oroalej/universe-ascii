import { sub } from '@/core/math/vec3.ts';
import { galaxyMarks, galaxyMoment } from '@/scene/galaxyMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Camera heights over the plane of the Galaxy that still count as from the side, radians. */
const SIDE_VIEW = 0.3;
/** From a place to its name, CSS pixels. The black hole is the larger one. */
const OFFSET = { usual: 10, center: 26 };

/** Names of the parts of the Milky Way, and along the way of the Sun. */
export class GalaxyNames extends NameGroup {
  place({ settings, galaxy, cosmos }: View): void {
    if (!settings.galaxy || !settings.toggles.labels) return;
    if (this.simulation.voyage.years !== 0) return;
    if (cosmos.milkyWay < 0.5 || cosmos.nebulae > 0.5) return;
    const { simulation, board } = this;
    const { rig } = simulation;
    const moment = galaxyMoment(simulation);
    const seenFrom = Math.abs(rig.pitch) > SIDE_VIEW ? 'above' : 'side';
    for (const { id, part, only = seenFrom, labelAt, position } of galaxyMarks) {
      if (galaxy[part] < 0.6 || only !== seenFrom) continue;
      const place = position(moment);
      const at = place && board.project(...sub([0, 0, 0], place, rig.position));
      if (!at) continue;
      const text = labelAt?.(moment.myr);
      if (text) board.write(id, text);
      const offset = id.startsWith('galaxy-center') ? OFFSET.center : OFFSET.usual;
      board.place(id, at.x < board.width ? board.slideIn(id, at.x + offset) : at.x, at.y);
    }
  }
}
