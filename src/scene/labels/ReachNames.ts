import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { MOST_RINGS, reachMarks, reachRings, ringNameAt } from '@/scene/reachMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

const slots = (kind: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `reach-${kind}-${i}`);
/** Elements for names that change all the time: places that the light gets to, and rings. */
export const reachLabels = { places: slots('place', 32), rings: slots('ring', MOST_RINGS) };
/** Stands in for the Sun, which is in the same place as the Earth from far away. */
export const HOME_LABEL = 'reach-home';

/** Share of the distance of the camera below which the radio bubble is only a dot. */
const SPECK = 0.02;
/** The start of the story is close by, when there is no bubble yet. */
const AFAR = 1000 * LIGHT_YEAR_KM;

/** Names in the story of how far our light and our radio get. */
export class ReachNames extends NameGroup {
  /** Which element belongs to which place, so that names do not jump from one to another. */
  private readonly used = new Map<string, string>();

  place({ settings, outside }: View): void {
    const { simulation, board } = this;
    const view = simulation.reachView;
    if (!view || !settings.toggles.labels) return;
    if (outside) {
      const at = board.project(...view.center);
      // From outside the Milky Way, the whole bubble is smaller than a letter.
      const lost = view.id === 'radio' && view.unit > AFAR && view.km < SPECK * view.unit;
      board.write(HOME_LABEL, lost ? 'Earth and all our radio' : 'Earth');
      if (at) board.place(HOME_LABEL, at.x + 14, at.y, true);
    }
    const marks = reachMarks(simulation);
    const present = new Set(marks.map(({ id }) => id));
    for (const id of this.used.keys()) if (!present.has(id)) this.used.delete(id);
    for (const { id, text, at, link } of marks) {
      // The usual name of the same thing would stand in the way.
      board.claim(id);
      const screen = board.project(...at);
      const slot = this.slotOf(id);
      if (!screen || !slot) continue;
      board.write(slot, text);
      board.link(slot, link);
      board.place(slot, board.slideIn(slot, screen.x + 12), screen.y);
    }
    if (!settings.toggles.orbits) return;
    reachRings(simulation).forEach((ring, i) => {
      const screen = ring.strength > 0.45 && board.project(...ringNameAt(view, ring));
      const slot = reachLabels.rings[i];
      if (!screen || !slot) return;
      board.write(slot, ring.text);
      board.place(slot, ring.left ? screen.x - board.widthOf(slot) - 4 : screen.x + 4, screen.y);
    });
  }

  private slotOf(id: string): string | undefined {
    const own = this.used.get(id);
    if (own) return own;
    const taken = new Set(this.used.values());
    const free = reachLabels.places.find((slot) => !taken.has(slot));
    if (free) this.used.set(id, free);
    return free;
  }
}
