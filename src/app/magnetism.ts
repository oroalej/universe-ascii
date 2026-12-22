import type { Simulation } from '@/app/Simulation.ts';
import { innerView, ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import type { FieldLine } from '@/core/physics/magneticField.ts';
import { crustLines } from '@/core/physics/marsCrust.ts';
import {
  barePlanets,
  harmonicsOf,
  type MagneticPlanet,
  magnetospheres,
  modelRadius,
  planetLines,
} from '@/core/physics/planetFields.ts';
import { GROUPS_LAST, SOLAR_REACH, solarHarmonics, solarLines } from '@/core/physics/solarField.ts';

/** Field lines that turn with a body. */
export interface FieldSource {
  id: string;
  /** Km per unit of length. */
  radius: number;
  /** The lines have faded out here, radii. */
  reach: number;
  /**
   * The model of Uranus has its z axis where the thumb of a right hand points that curls with the
   * spin. The IAU calls the other pole north.
   */
  flipped: boolean;
  /** The lines hold for as long as this stays the same. */
  era: (tdb: number) => number;
  lines: (tdb: number) => Generator<FieldLine, void, void>;
}

/** Radii around Venus and Mars in which the Sun's field is shown. */
export const DRAPED_REACH = 4;

const yearOf = (tdb: number): number => 2000 + tdb / DAYS_PER_JULIAN_YEAR;
/** The Earth's field changes slowly. */
const EARTH_ERA_YEARS = 5;

const planetSource = (id: MagneticPlanet): FieldSource => {
  const radius = bodyById(id)?.radius;
  const polar = radius ? radius.polar / radius.equatorial : 1;
  const { reach } = magnetospheres[id];
  return {
    ...{ id, radius: modelRadius(id), reach, flipped: id === 'uranus' },
    era: (tdb) => (id === 'earth' ? Math.round(yearOf(tdb) / EARTH_ERA_YEARS) : 0),
    lines: (tdb) => planetLines(harmonicsOf(id, yearOf(tdb)), reach, polar),
  };
};

export const fieldSources: readonly FieldSource[] = [
  {
    ...{
      id: 'sun',
      radius: bodyById('sun')!.radius.mean,
      reach: SOLAR_REACH * 0.8,
      flipped: false,
    },
    era: (tdb) => Math.floor(yearOf(tdb) / GROUPS_LAST),
    lines: (tdb) => solarLines(solarHarmonics(tdb)),
  },
  ...(Object.keys(magnetospheres) as MagneticPlanet[]).map(planetSource),
  {
    ...{ id: 'mars', radius: bodyById('mars')!.radius.mean, reach: 1.6, flipped: false },
    era: () => 0,
    lines: crustLines,
  },
];

/** Size of what there is to see around a body: its own lines, or the Sun's around it. */
export const fieldExtent = (id: string): { radius: number; reach: number } =>
  id in barePlanets
    ? { radius: bodyById(id)!.radius.mean, reach: DRAPED_REACH }
    : fieldSources.find((source) => source.id === id)!;

/** How strongly the lines around a body are drawn from where the camera is, 0 to 1. */
export function fieldStrength(
  simulation: Simulation,
  { id, radius, reach }: Pick<FieldSource, 'id' | 'radius' | 'reach'>,
): number {
  const view = simulation.views.get(id);
  if (!view?.available) return 0;
  const away = view.cameraDistance / radius;
  // Dimmer close up, so that the surface can still be seen.
  const near = ramp(away, [1.4, 2.2]) * (0.4 + 0.6 * ramp(away, [3, 7]));
  return view.presence * near * (1 - ramp(away, [14 * reach, 45 * reach]));
}

/** The Sun's field between the planets. */
export const spiralStrength = (simulation: Simulation): number => innerView(simulation);
