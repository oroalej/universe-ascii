import type { Simulation } from '@/app/Simulation.ts';
import {
  type ShieldedPlanet,
  shields,
  shieldStrength,
  solarWindAxes,
  type WindView,
} from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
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
  MAGNETOPAUSE_NOSE,
  magnetopauseAt,
} from '@/core/physics/magnetosphere.ts';

interface WindMark {
  id: string;
  label: string;
  /** What has to be shown for it: a part of the solar wind, or the shield of a planet. */
  part: 'inner' | 'outer' | 'heliosphere' | ShieldedPlanet;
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

/** The edge of a planet's magnetism and the shock in front of it, in radii of the planet. */
function shieldMarks(id: ShieldedPlanet): WindMark[] {
  const sizes = shields[id];
  const shock = sizes.shock / BOW_SHOCK_NOSE;
  const marks: WindMark[] = [
    {
      ...{ id: `bow-shock-${id}`, label: 'Bow shock', part: id },
      at: place(2 * shock, bowShockAt(2) * shock),
    },
  ];
  if ('nose' in sizes) {
    const edge = (sizes.nose / MAGNETOPAUSE_NOSE) * magnetopauseAt(105 * DEG);
    marks.push({
      ...{ id: `magnetopause-${id}`, label: `Edge of ${nameOf(id)}’s magnetism`, part: id },
      at: onEdge(() => edge, -105),
    });
  }
  return marks;
}

const nameOf = (id: string): string => bodyById(id)?.name ?? id;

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
  ...(Object.keys(shields) as ShieldedPlanet[]).flatMap(shieldMarks),
  {
    ...{ id: 'solar-wind', label: 'Solar wind', part: 'earth' },
    at: place(BOW_SHOCK_NOSE * 2.2, -6),
  },
];

/** Where each name goes, relative to the camera; null while its part is hidden. */
export function locateWindMarks(simulation: Simulation, view: WindView): (Vec3 | null)[] {
  const sun = simulation.views.get('sun');
  // Two planets are never close enough together to need the axes of both.
  const near = (Object.keys(shields) as ShieldedPlanet[]).find(
    (id) => view.shown && shieldStrength(simulation, id) > 0.5,
  );
  const planet = near && simulation.views.get(near);
  const axes = near ? solarWindAxes(simulation, near) : null;
  return windMarks.map(({ part, at }) => {
    if (part === 'inner' || part === 'outer' || part === 'heliosphere') {
      if (view[part] <= 0.5 || !sun) return null;
      return locate(simulation, HELIOSPHERE_AXES, at, AU_KM, sun.local);
    }
    if (part !== near || !axes || !planet) return null;
    return locate(simulation, axes, at, planet.body.radius.equatorial, planet.local);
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
