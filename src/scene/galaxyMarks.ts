import { GALACTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, multiply } from '@/core/math/mat3.ts';
import { add, scale, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC, sunGalacticPath } from '@/core/physics/galacticOrbit.ts';

export const GALACTIC_TO_ECLIPTIC = multiply(ICRF_TO_ECLIPTIC, GALACTIC_TO_ICRF);

/** The Sun's path over the last lap and a bit, newest first. */
export const SUN_PATH_MYR = 280;
export const sunPath = sunGalacticPath(-SUN_PATH_MYR, 561);

/** Relative to the galactic centre, kpc in galactic axes, to relative to the Sun, km. */
function locate(galactic: Readonly<Vec3>): Vec3 {
  const fromSun = add([0, 0, 0], galactic, [SUN_GALACTIC_RADIUS_KPC, 0, 0]);
  return apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, scale(fromSun, fromSun, KPC_KM));
}

const past = (myr: number): Vec3 =>
  locate(sunPath[Math.round((myr / SUN_PATH_MYR) * (sunPath.length - 1))].position);

/** Names shown in the view of the Galaxy, most important first. */
export const galaxyMarks: readonly { id: string; label: string; position: Vec3 }[] = [
  { id: 'galaxy-past-60', label: '60 million years ago', position: past(60) },
  { id: 'galaxy-past-120', label: '120 million years ago', position: past(120) },
  { id: 'galaxy-past-180', label: '180 million years ago', position: past(180) },
  { id: 'galaxy-center', label: 'Centre of the Milky Way', position: locate([0, 0, 0]) },
];
