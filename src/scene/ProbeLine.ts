import { Group } from 'three';
import { orbitStrength } from '@/app/birthday.ts';
import { guestOf, isAside } from '@/app/lagrange.ts';
import { journeyOf, loopOf, type ProbePath } from '@/app/ProbePath.ts';
import { orbitInTrip, trackInTrip } from '@/app/tripView.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { pathFragment } from '@/render/shaders/lines.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { TrailLine } from '@/scene/TrailLine.ts';

/** The journeys of the Voyagers only make sense with the outer planets in view. */
const JOURNEY_VIEW = { from: 9 * AU_KM, to: 25 * AU_KM };

/** The way of a spacecraft that does not go around in an ellipse. */
export class ProbeLine extends SceneLayer {
  readonly object = new Group();
  private readonly id: string;
  /** There once the way has been worked out. */
  private drawn: { path: ProbePath; line: TrailLine } | null = null;

  constructor(simulation: Simulation, id: string) {
    super(simulation);
    this.id = id;
  }

  update(): void {
    const { simulation, id, object } = this;
    const view = simulation.views.get(id);
    const { toggles, motion, focusId } = this.settings;
    object.visible = false;
    if (!view || isAside(this.settings, view.body)) return;
    if (!view.available || !toggles.orbits || motion !== null || view.presence === 0) return;
    const told = orbitStrength(simulation, view.body.kind) * orbitInTrip(simulation, view.body);
    if (told === 0) return;
    const looping = view.body.spacecraft?.lagrangePoint !== undefined;
    const focused =
      id === focusId || id === guestOf(this.settings) || id === trackInTrip(simulation);
    const zoom = simulation.rig.distance;
    const { from, to } = JOURNEY_VIEW;
    const room =
      looping || focused
        ? 1
        : Math.min(1, Math.max(0, Math.log(zoom / from) / Math.log(to / from)));
    if (room === 0) return;

    if (!this.drawn) {
      const path = looping ? loopOf(simulation, id) : journeyOf(simulation, id);
      if (!path) return;
      const line = new TrailLine(path, view.body.appearance.color, pathFragment);
      line.material.set({ uSpan: path.spanDays });
      object.add(line);
      this.drawn = { path, line };
    }
    const { path, line } = this.drawn;
    path.update();
    line.geometry.send(path.count);
    line.material.set({ uStrength: (focused ? 0.9 : 0.5) * room * view.presence * told });
    object.visible = true;
  }
}
