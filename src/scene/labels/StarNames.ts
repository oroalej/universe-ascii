import { starAxes, type StarSystemView } from '@/app/StarViews.ts';
import { AU_KM } from '@/core/constants.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { habitableZone } from '@/core/stars/light.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { byRank, isMinor, ringMarks, ZONE_LABEL } from '@/scene/starMarks.ts';

/** Most names on the map of nearby stars at once. */
const MOST_NAMES = 36;
/** How far away a star on the map may be to get a name, in distances of the camera from its focus. */
const NAMED_WITHIN = 2.2;
/** The map names dim stars once the view is this narrow, km. */
const CLOSE_MAP_KM = 14 * LIGHT_YEAR_KM;
/** Closer to the Sun than this, a dim star is named from further away. */
const PASSING_KM = 5 * LIGHT_YEAR_KM;

/** Names of the system that the camera is at, and of the stars on the map. */
export class StarNames extends NameGroup {
  private shown = false;
  private count = 0;

  place({ settings, galaxy }: View): void {
    const { starViews } = this.simulation;
    for (const mapped of starViews.map) mapped.screen = null;
    const { current } = starViews;
    for (const view of current?.bodies ?? []) view.screen = null;
    if (galaxy.home) return;
    const { toggles, galaxy: afar, merger, meeting, kilonova, fall, reach } = settings;
    this.shown = toggles.labels && !(afar || merger || meeting || kilonova || fall || reach);
    this.count = 0;
    if (current) {
      this.nameSystem(current, settings.star);
      if (settings.toggles.orbits) this.nameZone(current);
    }
    if (galaxy.neighbours < 0.4) return;
    this.nameMap(current);
    if (!settings.reach && !settings.trip && !settings.voyage) this.nameRings();
  }

  private name(id: string, x: number, y: number, required = false): void {
    if (this.shown && this.board.place(id, x, y, required)) this.count++;
  }

  private nameSystem({ star, bodies }: StarSystemView, focus: string | null): void {
    const { board, simulation } = this;
    const order = (id: string) => (id === focus ? 0 : id === star.id ? 1 : 2);
    for (const view of [...bodies].sort((a, b) => order(a.place.id) - order(b.place.id))) {
      const { id, planet } = view.place;
      const at = view.presence > 0.5 ? board.project(...view.local) : null;
      view.screen = at;
      // From next to a planet, the others are only specks.
      const speck = planet && view.cameraDistance > 400 * simulation.rig.distance;
      if (!at || speck) continue;
      this.name(id, at.x + Math.min(view.pixels * board.markPx, 260) + 8, at.y, id === focus);
    }
  }

  /** The distances from a star with planets at which water could be liquid. */
  private nameZone({ star, bodies }: StarSystemView): void {
    const { rig } = this.simulation;
    const zone = star.planets && habitableZone(star);
    if (!zone) return;
    const radius = ((zone.inner + zone.outer) / 2) * AU_KM;
    const width = radius / rig.distance;
    if (width <= 0.1 || width >= 1.2) return;
    // In front of the star and to the right, whichever way the camera has turned.
    const angle = rig.yaw + 0.35;
    const place: Vec3 = [radius * Math.cos(angle), radius * Math.sin(angle), 0];
    const at = add(place, apply(place, starAxes(star)!, place), bodies[0].local);
    const screen = this.board.project(...at);
    if (screen) this.name(ZONE_LABEL, screen.x, screen.y);
  }

  private nameMap(current: StarSystemView | null): void {
    const { starViews, rig } = this.simulation;
    // The star next to the Sun comes first, and whoever passes by gets a name.
    const next = starViews.closest;
    const ranked = [next, ...starViews.map.filter((mapped) => mapped !== next).sort(byRank)];
    for (const mapped of ranked) {
      const { star, position } = mapped;
      if (star === current?.star) continue;
      const local = sub([0, 0, 0], position, rig.position);
      mapped.screen = this.board.project(...local);
      if (!mapped.screen || this.count >= MOST_NAMES) continue;
      if (length(local) > NAMED_WITHIN * rig.distance) continue;
      const passing = length(position) < PASSING_KM;
      if (isMinor(star) && rig.distance > CLOSE_MAP_KM && !passing) continue;
      this.name(star.id, mapped.screen.x + 9, mapped.screen.y, mapped === next);
    }
  }

  private nameRings(): void {
    const { position } = this.simulation.rig;
    for (const { id, radius } of ringMarks) {
      const far = radius * LIGHT_YEAR_KM;
      const at = this.board.project(...sub([0, 0, 0], [0.62 * far, -0.785 * far, 0], position));
      if (at) this.name(id, at.x + 4, at.y);
    }
  }
}
