import type { PathView } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { addScaled, length, type Vec3 } from '@/core/math/vec3.ts';
import { NameGroup } from '@/scene/labels/NameGroup.ts';

export const APEX_LABEL = 'solar-apex';

/** Whose motion the trails follow: the Sun, or the planet in view. */
const leadOf = ({ subject }: PathView): string =>
  typeof subject === 'object' ? subject.system : 'sun';

/** A point ahead of the Sun, or of the planet in view, along its motion, relative to the camera. */
export function apexPoint(simulation: Simulation, paths: PathView): Vec3 {
  const { velocity } = paths;
  const reach = (simulation.rig.distance * 0.32) / length(velocity);
  const from = simulation.views.get(leadOf(paths))?.local ?? [0, 0, 0];
  return addScaled([0, 0, 0], from, velocity, reach);
}

/** What the Sun, or the planet in view, is heading for. */
export class ApexName extends NameGroup {
  place(): void {
    const { paths } = this.simulation;
    if (!paths || this.simulation.voyage.active) return;
    const lead = leadOf(paths);
    const who = lead === 'sun' ? 'The Sun' : bodyById(lead)?.name;
    this.board.write(APEX_LABEL, `${who} is heading here`);
    const at = this.board.project(...apexPoint(this.simulation, paths));
    if (at) this.board.place(APEX_LABEL, at.x + 8, at.y);
  }
}
