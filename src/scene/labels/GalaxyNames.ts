import { GALAXY_POSITION } from '@/app/galaxy.ts';
import { distance, sub } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { galaxyMarks, galaxyMoment, nearMarks } from '@/scene/galaxyMarks.ts';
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
    if (cosmos.nebulae > 0.5) {
      this.placeClouds();
      return;
    }
    // What is around the disc is named in views of its own, where names along the disc would hide it.
    const around = galaxy.bubbles > 0.5 || galaxy.streams > 0.5;
    if (cosmos.milkyWay < 0.5 && !around) return;
    const { simulation, board } = this;
    const { rig } = simulation;
    const moment = galaxyMoment(simulation);
    const away = distance(rig.position, GALAXY_POSITION) / KPC_KM;
    const seenFrom = Math.abs(rig.pitch) > SIDE_VIEW ? 'above' : 'side';
    for (const { id, part, only = seenFrom, within = Infinity, ...mark } of galaxyMarks) {
      if (galaxy[part] < 0.6 || only !== seenFrom || away > within) continue;
      // Close to the black hole, its surroundings take the place of what is further out.
      if (part === 'core' && galaxy.inner > 0.5) continue;
      if (part === 'disc' && (galaxy.streams > 0.5 || (around && id !== 'galaxy-center'))) continue;
      const place = mark.position(moment);
      const at = place && board.project(...sub([0, 0, 0], place, rig.position));
      if (!at) continue;
      const text = mark.labelAt?.(moment.myr);
      if (text) board.write(id, text);
      const offset = id.startsWith('galaxy-center') ? OFFSET.center : OFFSET.usual;
      board.place(id, at.x < board.width ? board.slideIn(id, at.x + offset) : at.x, at.y);
    }
  }

  /** The clouds around the Sun, next to the nebulae. */
  private placeClouds(): void {
    const { simulation, board } = this;
    const { rig, cosmos } = simulation;
    if (cosmos.place(rig.focusId)) return;
    for (const { id, label, place } of nearMarks) {
      const at = board.project(...sub([0, 0, 0], place, rig.position));
      if (!at) continue;
      board.write(id, label);
      board.place(id, at.x + OFFSET.usual, at.y);
    }
  }
}
