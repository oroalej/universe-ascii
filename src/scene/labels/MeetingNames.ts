import { GALACTIC_TO_ECLIPTIC } from '@/app/galaxy.ts';
import { meetingView } from '@/app/meeting.ts';
import { apply } from '@/core/math/mat3.ts';
import { length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { locateMeetingMarks, meetingRings, onRing, ringStrength } from '@/scene/meetingMarks.ts';

/** From the middle of a galaxy to its name: half the width of its bright part, kpc. */
const CLEAR_KPC = 13;
/** From a place to a name below it, CSS pixels. */
const NAME_PX = 26;
/** Where the names on the circles stand, radians from the line between the galaxies. */
const RING_NAMED_AT = -1.15;

/** Names in the story of the Milky Way and Andromeda. */
export class MeetingNames extends NameGroup {
  place({ settings }: View): void {
    const view = settings.toggles.labels ? meetingView(this.simulation) : null;
    if (!view || view.strength < 0.6) return;
    const { board } = this;
    const local = (at: Readonly<Vec3>): Vec3 => {
      const place = apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, at);
      return sub(place, place, view.eye);
    };
    for (const { id, at, text, wide, side } of locateMeetingMarks(view)) {
      const place = local(at);
      const screen = board.project(...place);
      if (!screen) continue;
      if (text) board.write(id, text);
      const clear = wide ? board.pixelsOf(CLEAR_KPC / length(place)) : 0;
      if (side === 'below') board.place(id, screen.x - board.widthOf(id) / 2, screen.y + NAME_PX);
      else if (side === 'left')
        board.place(id, screen.x - clear - 10 - board.widthOf(id), screen.y);
      else board.place(id, screen.x + clear + 10, screen.y);
    }
    if (!settings.toggles.orbits) return;
    const away = length(view.eye);
    for (const { id, radius } of meetingRings) {
      if (ringStrength(radius, away) < 0.5) continue;
      const screen = board.project(...local(onRing(radius, RING_NAMED_AT)));
      if (screen) board.place(id, screen.x + 6, screen.y);
    }
  }
}
