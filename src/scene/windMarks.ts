import type { Simulation } from '@/app/Simulation.ts';
import { solarWindAxes, type WindView } from '@/app/winds.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import type { SkyFunction } from '@/core/math/sky.ts';
import { add, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  BOW_WAVE_NOSE_AU,
  bowWaveAt,
  heliopauseAt,
  HELIOSPHERE_AXES,
  terminationShockAt,
} from '@/core/physics/heliosphere.ts';
import {
  BOW_SHOCK_NOSE,
  bowShockAt,
  EARTH_RADIUS_KM,
  magnetopauseAt,
} from '@/core/physics/magnetosphere.ts';

interface WindMark {
  id: string;
  label: string;
  part: keyof WindView;
  /** Position on the axes of the wind, given the way off its axis that is up on the screen. */
  at: (up: readonly [y: number, z: number]) => Vec3;
}

/** A place by its distance along the axis of the wind and off it. */
const place =
  (along: number, off: number): WindMark['at'] =>
  ([y, z]) => [along, off * y, off * z];

/** A place on an edge, by its angle from the front in degrees; positive is up on the screen. */
const onEdge =
  (edge: SkyFunction, angle: number): WindMark['at'] =>
  ([y, z]) => {
    const off = Math.sin(angle * DEG);
    const toward: Vec3 = [Math.cos(angle * DEG), off * y, off * z];
    return scale(toward, toward, edge(toward));
  };

/** Names of the edges and winds, most important first. */
export const windMarks: readonly WindMark[] = [
  {
    ...{ id: 'heliopause', label: 'Heliopause', part: 'heliosphere' },
    at: onEdge(heliopauseAt, -80),
  },
  {
    ...{ id: 'termination-shock', label: 'Termination shock', part: 'heliosphere' },
    at: onEdge(terminationShockAt, 100),
  },
  {
    ...{ id: 'bow-wave', label: 'Bow wave (debated)', part: 'heliosphere' },
    at: onEdge(bowWaveAt, 38),
  },
  {
    ...{ id: 'interstellar-wind', label: 'Wind between the stars', part: 'heliosphere' },
    at: place(BOW_WAVE_NOSE_AU * 1.12, -30),
  },
  {
    ...{ id: 'bow-shock', label: 'Bow shock', part: 'shield' },
    at: place(2, bowShockAt(2)),
  },
  {
    ...{ id: 'magnetopause', label: 'Edge of Earth’s magnetism', part: 'shield' },
    at: onEdge(() => magnetopauseAt(105 * DEG), -105),
  },
  {
    ...{ id: 'solar-wind', label: 'Solar wind', part: 'shield' },
    at: place(BOW_SHOCK_NOSE * 2.2, -6),
  },
];

/** Where each name goes, relative to the camera; null while its part is hidden. */
export function locateWindMarks(simulation: Simulation, view: WindView): (Vec3 | null)[] {
  const sun = simulation.views.get('sun');
  const earth = simulation.views.get('earth');
  const shieldAxes = view.shield > 0.5 ? solarWindAxes(simulation) : null;
  return windMarks.map(({ part, at }) => {
    if (view[part] <= 0.5 || !sun || !earth) return null;
    if (part === 'shield') {
      return shieldAxes && locate(simulation, shieldAxes, at, EARTH_RADIUS_KM, earth.local);
    }
    return locate(simulation, HELIOSPHERE_AXES, at, AU_KM, sun.local);
  });
}

function locate(
  { rig }: Simulation,
  axes: Readonly<Mat3>,
  at: WindMark['at'],
  unit: number,
  center: Readonly<Vec3>,
): Vec3 {
  // Off the axis, go the way that is up on the screen.
  const [, y, z] = applyTranspose([0, 0, 0], axes, rig.up);
  const size = Math.hypot(y, z) || 1;
  const position = apply([0, 0, 0], axes, at([y / size, z / size]));
  return add(position, scale(position, position, unit), center);
}
