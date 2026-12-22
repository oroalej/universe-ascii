import type { BodyAppearance } from '@/core/bodies/types.ts';
import type { Exoplanet, NearbyStar } from '@/core/stars/catalogue.ts';
import { balanceTemperature } from '@/core/stars/light.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

/** Sizes in Earth radii at which planets change: Fulton et al. 2017, AJ 154, 109, and Neptune. */
const LARGEST_ROCKY = 1.7;
const LARGEST_NEPTUNE = 6;
/** Thirteen times Jupiter's mass, in Earth masses: heavier ones glow by themselves. */
const BROWN_DWARF_MASS = 4130;

type Color = readonly [number, number, number];

/** What a planet of this size and warmth may look like. No telescope has seen the surface of one. */
function guess(
  planet: Exoplanet,
  kelvin: number,
): { color: Color; pattern: 'banded' | 'smooth' | 'cratered' } {
  if (planet.mass > BROWN_DWARF_MASS) return { color: [0.85, 0.3, 0.32], pattern: 'banded' };
  if (planet.radius > LARGEST_NEPTUNE) {
    if (kelvin > 900) return { color: [0.42, 0.45, 0.72], pattern: 'banded' };
    if (kelvin > 180) return { color: [0.85, 0.82, 0.74], pattern: 'banded' };
    return { color: [0.86, 0.68, 0.48], pattern: 'banded' };
  }
  if (planet.radius > LARGEST_ROCKY) {
    if (kelvin > 700) return { color: [0.62, 0.55, 0.62], pattern: 'smooth' };
    return { color: [0.36, 0.62, 0.8], pattern: 'smooth' };
  }
  if (kelvin > 900) return { color: [0.72, 0.36, 0.22], pattern: 'cratered' };
  if (kelvin > 320) return { color: [0.72, 0.58, 0.42], pattern: 'cratered' };
  if (kelvin > 180) return { color: [0.55, 0.6, 0.62], pattern: 'cratered' };
  return { color: [0.74, 0.82, 0.88], pattern: 'cratered' };
}

export function exoplanetLook(star: NearbyStar, planet: Exoplanet): BodyAppearance {
  const { color, pattern } = guess(planet, balanceTemperature(star, planet));
  // The light of a red star leaves little blue to reflect.
  const light = drawnStarColor(star.temperature);
  const lit = color.map((value, i) => value * (0.45 + 0.65 * light[i]));
  const hazy = planet.radius > LARGEST_ROCKY;
  return {
    color: [lit[0], lit[1], lit[2]],
    pattern,
    ...(hazy && { atmosphere: { color: [lit[0], lit[1], lit[2]], height: 500 } }),
  };
}
