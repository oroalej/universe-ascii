import type { BodyView } from '@/app/BodyViews.ts';
import { locateInGalaxy } from '@/app/galaxy.ts';
import { isAside } from '@/app/lagrange.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { namedBodies } from '@/app/subjects.ts';
import { isSatellite } from '@/core/bodies/index.ts';
import { distance, dot, length, scale, sub } from '@/core/math/vec3.ts';
import { sunPlaceAt } from '@/core/galaxy/sunPath.ts';
import { galaxyMoment } from '@/scene/galaxyMarks.ts';
import type { LabelBoard } from '@/scene/labels/LabelBoard.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Bodies smaller than this, in marks, are dots that hide nothing. */
const COVERING_PIXELS = 2;

/** Notes where every body is on the screen, for the names and for whoever clicks on one. */
export function locateOnScreen(simulation: Simulation, board: LabelBoard, { outside }: View): void {
  for (const view of simulation.views.list) {
    const shown = view.available && (!outside || view.body.id === 'sun');
    view.screen = shown ? board.project(...view.local) : null;
  }
  // Millions of years from today, the Sun is elsewhere in the Galaxy.
  const sun = simulation.views.get('sun');
  const { myr, height } = galaxyMoment(simulation);
  if (sun && myr !== 0 && !simulation.voyage.active) {
    const [x, y, z] = sunPlaceAt(myr);
    const place = locateInGalaxy([x, y, z * height]);
    sun.screen = board.project(...sub(place, place, simulation.rig.position));
  }
}

/** The Sun as a point among the stars, or in the Milky Way. */
export class SunFromOutside extends NameGroup {
  place({ outside, settings, galaxy, cosmos }: View): void {
    const { views, sizeViews, life, reach, moonTime, tides, earth, rig } = this.simulation;
    const telling = life.active || reach.active || moonTime.active || tides.active || earth.active;
    if (!outside || sizeViews.active || telling) return;
    const inGalaxy =
      galaxy.disc > 0.5 && cosmos.milkyWay > 0.5 && !this.simulation.cosmos.place(rig.focusId);
    const amongStars = settings.toggles.labels && galaxy.sky > 0;
    const screen = views.get('sun')?.screen;
    if (screen && (inGalaxy || amongStars)) this.board.place('sun', screen.x + 16, screen.y, true);
  }
}

/** Names of everything in the solar system, next to each body. */
export class BodyNames extends NameGroup {
  place({ outside, settings }: View): void {
    if (outside || !settings.toggles.labels) return;
    const { focusId } = settings;
    const named = namedBodies(this.simulation);
    const { views, rig } = this.simulation;
    const { board } = this;
    // In a mission, its craft comes first.
    const required = !this.simulation.mission.active;
    for (const view of this.choose(views.list, focusId)) {
      const { screen, body } = view;
      if (!named(body) || !screen || view.presence * view.steady <= 0.5) continue;
      if (!isRelevant(view, focusId, rig.distance) || isAside(settings, body)) continue;
      if (this.isCovered(view)) continue;
      const offset = Math.min(view.pixels * board.markPx, board.width / 3) + 8;
      board.place(body.id, screen.x + offset, screen.y, required && body.id === focusId);
    }
  }

  /** Those that may get a name, the most important ones first. */
  protected choose(all: readonly BodyView[], focusId: string): readonly BodyView[] {
    return [...all].sort((a, b) => priority(a, focusId) - priority(b, focusId));
  }

  /** True when another body or the craft of a mission lies across the line of sight. */
  private isCovered(view: BodyView): boolean {
    const { local, cameraDistance } = view;
    const inFront = this.simulation.flight.list.some((craft) => {
      if (!craft.available || craft.pixels < COVERING_PIXELS) return false;
      const away = length(craft.local);
      const along = dot(craft.local, local) / (cameraDistance * away);
      // Its hull is slimmer than its wings, and an asteroid is nearly round.
      const wide = (craft.craft.passes ? 0.85 : 0.4) * craft.drawRadius;
      return along > 0 && Math.sqrt(1 - Math.min(1, along) ** 2) < wide / away;
    });
    if (inFront) return true;
    return this.simulation.views.list.some((other) => {
      if (other === view || other.presence === 0 || other.pixels < COVERING_PIXELS) return false;
      const along = dot(other.local, local) / cameraDistance ** 2;
      if (along <= 0 || along >= 1) return false;
      return distance(other.local, scale([0, 0, 0], local, along)) < other.drawRadius;
    });
  }
}

/** In a mission, the name of the body in the middle goes before those of the places on the way. */
export class MiddleName extends BodyNames {
  protected override choose(all: readonly BodyView[], focusId: string): readonly BodyView[] {
    return this.simulation.mission.active ? all.filter(({ body }) => body.id === focusId) : [];
  }
}

/** Lower comes first when there is no room for every name. */
function priority(view: BodyView, focusId: string): number {
  const { id, kind, parent, spacecraft } = view.body;
  if (id === focusId) return 0;
  if (kind === 'star') return 1;
  if (kind === 'planet') return 2;
  if (spacecraft)
    return { station: 2.5, probe: 2.6, telescope: 3.5 }[spacecraft.role as string] ?? 7;
  if (kind === 'moon') return parent === focusId ? 3 : 4;
  return kind === 'dwarf-planet' ? 5 : 6;
}

/** Close to a planet, names of far-off asteroids and other planets' moons would only be clutter. */
function isRelevant(view: BodyView, focusId: string, zoom: number): boolean {
  const { id, kind, parent } = view.body;
  if (id === focusId || kind === 'star' || kind === 'planet') return true;
  if (kind === 'moon' && parent === focusId) return true;
  // Telescopes and probes are far apart, and matter only where one of them is close.
  const farOut = kind === 'spacecraft' && !isSatellite(view.body);
  return view.cameraDistance < zoom * (farOut ? 6 : 40);
}
