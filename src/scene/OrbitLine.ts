import type { BodyView } from '@/app/BodyViews.ts';
import { orbitStrength } from '@/app/birthday.ts';
import { isAside } from '@/app/lagrange.ts';
import { currentOrbit } from '@/app/orbits.ts';
import { orbitInTrip, trackInTrip } from '@/app/tripView.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById, isSatellite } from '@/core/bodies/index.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { EllipseLine } from '@/scene/EllipseLine.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

const ecliptic = (icrf: Readonly<Vec3>): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);

/**
 * Next to a planet, the orbits of everything else are only distant lines across the view. They
 * fade as the camera gets close compared with the size of the orbit.
 */
function nearness(view: BodyView, focusId: string, semiMajorAxis: number, zoom: number): number {
  const { id, kind, parent } = view.body;
  const local = id === focusId || isSatellite(view.body) || (kind === 'moon' && parent === focusId);
  if (local) return 1;
  const floor = kind === 'planet' ? 0.12 : 0;
  return Math.min(1, Math.max(floor, (zoom * 6) / semiMajorAxis));
}

function strength(view: BodyView, focusId: string): number {
  const { kind, id, parent, spacecraft } = view.body;
  const focused = id === focusId ? 1.35 : 1;
  switch (kind) {
    case 'planet':
      return focused;
    case 'moon':
      return (parent === focusId || id === focusId ? 0.5 : 0.3) * focused * view.presence;
    case 'spacecraft':
      if (id === focusId) return 0.8;
      if (spacecraft?.role === 'station') return 0.42 * view.presence;
      return (isSatellite(view.body) ? 0.13 : 0.3) * view.presence;
    default:
      return (id === focusId ? 0.7 : 0.26) * focused;
  }
}

/** The orbit of a body around the Sun or its planet, as it is on the date. */
export class OrbitLine extends SceneLayer {
  readonly object: EllipseLine;
  private readonly id: string;

  constructor(simulation: Simulation, id: string) {
    super(simulation);
    this.id = id;
    this.object = new EllipseLine(bodyById(id)!.appearance.color);
  }

  update(): void {
    const { simulation, id, object: line } = this;
    const view = simulation.views.get(id);
    const { toggles, motion, focusId, belts } = this.settings;
    // Moving through space, a path is no longer a closed ellipse; trails replace it.
    const subject = simulation.paths?.subject;
    const system = typeof subject === 'object' ? subject.system : null;
    const trailed = view?.body.kind === 'moon' ? view.body.parent === system : motion !== null;
    // Seen along its own orbit, a planet would have a line across its belts.
    const hidden =
      !toggles.orbits ||
      trailed ||
      (view && isAside(this.settings, view.body)) ||
      (belts && id === focusId);
    line.visible = false;
    if (!view?.available || hidden || view.presence === 0) return;
    const told = orbitStrength(simulation, view.body.kind) * orbitInTrip(simulation, view.body);
    const orbit = told > 0 && currentOrbit(simulation, view.body);
    if (!orbit) return;
    line.visible = true;
    const about = trackInTrip(simulation) ?? focusId;
    line.material.set({
      uBody: view.local,
      uMajor: ecliptic(orbit.major),
      uMinor: ecliptic(orbit.minor),
      uAnomaly: orbit.eccentricAnomaly,
      uStrength:
        strength(view, about) *
        nearness(view, about, orbit.semiMajorAxis, simulation.rig.distance) *
        told,
    });
  }
}
