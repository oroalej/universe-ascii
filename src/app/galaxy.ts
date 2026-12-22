import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { AU_KM } from '@/core/constants.ts';
import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import { GALACTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, multiply } from '@/core/math/mat3.ts';
import { distance, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';

export const GALACTIC_TO_ECLIPTIC = multiply(ICRF_TO_ECLIPTIC, GALACTIC_TO_ICRF);

/** From galactic axes around the galactic centre, kpc, to km from the Sun on ecliptic axes. */
export const locateInGalaxy = ([x, y, z]: Readonly<Vec3>): Vec3 =>
  apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, [
    (x + SUN_GALACTIC_RADIUS_KPC) * KPC_KM,
    y * KPC_KM,
    z * KPC_KM,
  ]);

/** The centre of the Milky Way as seen from the solar system. */
export const GALAXY_POSITION: Readonly<Vec3> = locateInGalaxy([0, 0, 0]);

/** How strongly each part of the Galaxy is drawn from where the camera is, 0 to 1. */
export interface GalaxyParts {
  /** The solar system, which is hidden from outside and from the galactic centre. */
  home: boolean;
  /** Arms, bar and bulge. */
  disc: number;
  /** The crowd of stars around the centre. */
  crowd: number;
  /** Orbits of the stars closest to the black hole. */
  stars: number;
  /** The black hole itself. */
  hole: number;
}

/** Far outside the solar system and far inside the nearest stars: nothing to see in between. */
export const GALAXY_VIEW_KM = 1e13;
const PC_KM = KPC_KM / 1000;
const DISC_FADES = [250 * PC_KM, 2500 * PC_KM];
const CROWD_FADES = { near: [60 * AU_KM, 2000 * AU_KM], far: [250 * PC_KM, 2500 * PC_KM] };
const STARS = { near: [8 * AU_KM, 60 * AU_KM], far: [0.12 * PC_KM, 0.6 * PC_KM] };
const HOLE_FADES = [900 * GRAVITATIONAL_RADIUS_KM, 1800 * GRAVITATIONAL_RADIUS_KM];

const between = (away: number, { near, far }: Record<'near' | 'far', readonly number[]>): number =>
  ramp(away, near) * (1 - ramp(away, far));

export function galaxyParts({ rig }: Simulation): GalaxyParts {
  const away = distance(rig.position, GALAXY_POSITION);
  const home = rig.distance < GALAXY_VIEW_KM && away > KPC_KM;
  if (home) return { home, disc: 0, crowd: 0, stars: 0, hole: 0 };
  return {
    home,
    disc: ramp(away, DISC_FADES),
    crowd: between(away, CROWD_FADES),
    stars: between(away, STARS),
    hole: 1 - ramp(away, HOLE_FADES),
  };
}

/** The Sun goes up and down by only one percent of the size of its orbit. */
export const HEIGHT_FACTOR = 10;
