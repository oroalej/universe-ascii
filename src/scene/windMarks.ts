import type { Simulation } from '@/app/Simulation.ts';
import { HELIOSPHERE_AXES, solarWindAxes, type WindView } from '@/app/winds.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { add, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  BOW_WAVE_NOSE_AU,
  bowWaveAt,
  heliopauseAt,
  TERMINATION_SHOCK_AU,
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
  /** Distance along the axis of the wind, and off it: positive is up on the screen. */
  at: readonly [along: number, up: number];
}

const polar = (angle: number, distance: number, side: 1 | -1): [number, number] => [
  distance * Math.cos(angle * DEG),
  side * distance * Math.sin(angle * DEG),
];

/** Names of the edges and winds, most important first. */
export const windMarks: readonly WindMark[] = [
  {
    ...{ id: 'heliopause', label: 'Heliopause', part: 'heliosphere' },
    at: polar(80, heliopauseAt(80 * DEG), -1),
  },
  {
    ...{ id: 'termination-shock', label: 'Termination shock', part: 'heliosphere' },
    at: polar(100, TERMINATION_SHOCK_AU, 1),
  },
  {
    ...{ id: 'bow-wave', label: 'Bow wave (debated)', part: 'heliosphere' },
    at: polar(38, bowWaveAt(38 * DEG), 1),
  },
  {
    ...{ id: 'interstellar-wind', label: 'Wind between the stars', part: 'heliosphere' },
    at: [BOW_WAVE_NOSE_AU * 1.12, -30],
  },
  {
    ...{ id: 'bow-shock', label: 'Bow shock', part: 'shield' },
    at: [2, bowShockAt(2)],
  },
  {
    ...{ id: 'magnetopause', label: 'Edge of Earth’s magnetism', part: 'shield' },
    at: polar(105, magnetopauseAt(105 * DEG), -1),
  },
  {
    ...{ id: 'solar-wind', label: 'Solar wind', part: 'shield' },
    at: [BOW_SHOCK_NOSE * 2.2, -6],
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
  [along, up]: WindMark['at'],
  unit: number,
  center: Readonly<Vec3>,
): Vec3 {
  // Off the axis, go the way that is up on the screen.
  const [, y, z] = applyTranspose([0, 0, 0], axes, rig.up);
  const size = Math.hypot(y, z) || 1;
  const position = apply([0, 0, 0], axes, [along, (up * y) / size, (up * z) / size]);
  return add(position, scale(position, position, unit), center);
}
