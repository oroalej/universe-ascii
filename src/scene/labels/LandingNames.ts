import { landingMarks } from '@/app/landings.ts';
import type { LandingSite } from '@/core/landings/index.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** From the middle of a landing mark to its name, CSS pixels. */
const OFFSET = { usual: 9, chosen: 20 };

/** Names of landing sites. The chosen one comes first, and then those where people landed. */
export class LandingNames extends NameGroup {
  place({ settings }: View): void {
    if (!settings.toggles.labels) return;
    const { siteId } = settings;
    const rank = (site: LandingSite) => (site.id === siteId ? 0 : site.crewed ? 1 : 2);
    const marks = landingMarks(this.simulation).filter(({ strength }) => strength > 0.5);
    for (const { site, place } of marks.sort((a, b) => rank(a.site) - rank(b.site))) {
      const at = this.board.project(...place);
      const chosen = site.id === siteId;
      const offset = chosen ? OFFSET.chosen : OFFSET.usual;
      if (at) this.board.place(site.id, at.x + offset, at.y, chosen);
    }
  }
}
