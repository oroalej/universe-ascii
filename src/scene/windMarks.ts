import type { Simulation } from '@/app/Simulation.ts';
import { shieldedPlanets, shieldNow, solarWindAxes, type WindView } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import type { SkyFunction } from '@/core/math/sky.ts';
import { add, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  BOW_WAVE_NOSE_AU,
  bowWaveAt,
  edgeAt,
  HELIOSPHERE_AXES,
} from '@/core/physics/heliosphere.ts';
import { magnetopauseAt } from '@/core/physics/magnetosphere.ts';
import {
  type PlanetShield,
  shockAt,
  type ShieldedPlanet,
  usualShields,
} from '@/core/physics/planetShields.ts';

interface WindMark {
  id: string;
  label: string;
  /** What has to be shown for it: a part of the solar wind, or the shield of a planet. */
  part: 'inner' | 'outer' | 'heliosphere' | ShieldedPlanet | 'any-shield';
  /** Position on the axes of the wind, given the way off its axis that is up on the screen. */
  at: (up: readonly [y: number, z: number], tdb: number, shield: PlanetShield | null) => Vec3;
}

/** A place by its distance along the axis of the wind and off it. */
const place =
  (along: number, off: number): WindMark['at'] =>
  ([y, z]) => [along, off * y, off * z];

/** A place on an edge, by its angle from the front in degrees; positive is up on the screen. */
const onEdge =
  (edgeOf: (tdb: number) => SkyFunction, angle: number): WindMark['at'] =>
  ([y, z], tdb) => {
    const off = Math.sin(angle * DEG);
    const toward: Vec3 = [Math.cos(angle * DEG), off * y, off * z];
    return scale(toward, toward, edgeOf(tdb)(toward));
  };

/** The edge of a planet's magnetism and the shock in front of it, in radii of the planet. */
function shieldMarks(id: ShieldedPlanet): WindMark[] {
  const usual = usualShields[id];
  const marks: WindMark[] = [
    {
      ...{ id: `bow-shock-${id}`, label: 'Bow shock', part: id },
      at: (up, tdb, shield) => {
        const x = 0.15 * usual.shock;
        const size = (shield ?? usual).shock / usual.shock;
        return place(x * size, shockAt(id, x) * size)(up, tdb, shield);
      },
    },
  ];
  const { edge } = usual;
  if (edge) {
    marks.push({
      ...{ id: `magnetopause-${id}`, label: `Edge of ${nameOf(id)}’s magnetism`, part: id },
      at: (up, tdb, shield) =>
        onEdge(() => () => magnetopauseAt(105 * DEG, shield?.edge ?? edge), -105)(up, tdb, shield),
    });
  }
  return marks;
}

const nameOf = (id: string): string => bodyById(id)?.name ?? id;

/** Names of the edges and winds, most important first. */
export const windMarks: readonly WindMark[] = [
  {
    ...{ id: 'heliopause', label: 'Heliopause', part: 'heliosphere' },
    at: onEdge((tdb) => edgeAt('heliopause', tdb), -80),
  },
  {
    ...{ id: 'termination-shock', label: 'Termination shock', part: 'heliosphere' },
    at: onEdge((tdb) => edgeAt('termination-shock', tdb), 100),
  },
  {
    ...{ id: 'bow-wave', label: 'Bow wave (debated)', part: 'heliosphere' },
    at: onEdge(() => bowWaveAt, 38),
  },
  {
    ...{ id: 'interstellar-wind', label: 'Wind between the stars', part: 'heliosphere' },
    at: place(BOW_WAVE_NOSE_AU * 1.12, -30),
  },
  ...shieldedPlanets.flatMap(shieldMarks),
  {
    ...{ id: 'solar-wind', label: 'Solar wind', part: 'any-shield' },
    at: (up, tdb, shield) => {
      const size = shield?.shock ?? 0;
      return place(2.2 * size, -0.45 * size)(up, tdb, shield);
    },
  },
];

/** Where each name goes, relative to the camera; null while its part is hidden. */
export function locateWindMarks(simulation: Simulation, view: WindView): (Vec3 | null)[] {
  const sun = simulation.views.get('sun');
  const near = view.shield > 0.5 ? view.near : null;
  const planet = near && simulation.views.get(near);
  const axes = near && solarWindAxes(simulation, near);
  const shield = near && shieldNow(simulation, near);
  return windMarks.map(({ part, at }) => {
    if (part === 'inner' || part === 'outer' || part === 'heliosphere') {
      if (view[part] <= 0.5 || !sun) return null;
      return locate(simulation, HELIOSPHERE_AXES, at, null, AU_KM, sun.local);
    }
    if ((part !== near && part !== 'any-shield') || !axes || !planet) return null;
    return locate(simulation, axes, at, shield, planet.body.radius.equatorial, planet.local);
  });
}

function locate(
  { rig, snapshot }: Simulation,
  axes: Readonly<Mat3>,
  at: WindMark['at'],
  shield: PlanetShield | null,
  unit: number,
  center: Readonly<Vec3>,
): Vec3 {
  // Off the axis, go the way that is up on the screen.
  const [, y, z] = applyTranspose([0, 0, 0], axes, rig.up);
  const size = Math.hypot(y, z) || 1;
  const position = apply([0, 0, 0], axes, at([y / size, z / size], snapshot.tdb, shield));
  return add(position, scale(position, position, unit), center);
}
