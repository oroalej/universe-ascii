import { DEG } from '@/core/constants.ts';
import { skyAxes, PARSEC_KM } from '@/core/stars/position.ts';
import { type Vec3 } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * GW170817, two neutron stars that collided, and all that was seen of it.
 *
 * Masses in Suns, spins and energy: LIGO and Virgo Collaborations 2019, GWTC-1, Phys. Rev. X 9, 031040,
 * table III. The masses may be off by 8 percent, but their mix that sets the pace of the wave is known to 0.1.
 */
export const EVENT = {
  masses: [1.46, 1.27],
  /** km, give or take 1.4, for both: Abbott et al. 2018, Phys. Rev. Lett. 121, 161101. */
  radius: 11.9,
  /** At least this many Suns turned into waves: GWTC-1. */
  radiated: 0.04,
  /** Everything reaches us slowed down by this share: Abbott et al. 2019, Phys. Rev. X 9, 011001. */
  redshift: 0.0099,
  /** Megaparsecs, give or take 2.4: Cantiello et al. 2018, ApJL 854, L31. */
  distance: 40.7,
  /** Of the light, degrees: Abbott et al. 2017, ApJL 848, L12. */
  ra: 197.450_354,
  dec: -23.381_484,
  /** The end of the wave at the Earth: Abbott et al. 2017, Phys. Rev. Lett. 119, 161101. */
  arrival: calendarToTdb(2017, 8, 17, 12, 41, 4.4),
  /** Seconds that the wave was followed for, from this many swings per second on: the same paper. */
  followed: 100,
  heardFrom: 24,
  /** The burst of gamma rays, seconds: ApJL 848, L12; Goldstein et al. 2017, ApJL 848, L14. */
  flash: { delay: 1.734, lasts: 2 },
  /** When the heavy star in the middle most likely fell in, seconds: Gill et al. 2019, ApJ 876, 139. */
  collapse: 0.98,
  /** Days until the first picture of the light, X-rays and radio waves: ApJL 848, L12. */
  found: 10.87 / 24,
  xrays: 9,
  radio: 16,
  /** From the middle of its galaxy, arcseconds to the east and north: Coulter et al. 2017, GCN 21529. */
  offset: { east: 5.3, north: 8.8 },
} as const;

/** The three parts of the cloud, in Suns and shares of the speed of light: Villar et al. 2017, ApJL 851, L21. */
export const CLOUD = {
  blue: { mass: 0.02, speed: 0.266 },
  purple: { mass: 0.047, speed: 0.152 },
  red: { mass: 0.011, speed: 0.137 },
} as const;

/** The jet: Mooley et al. 2022, Nature 610, 273. Degrees from our line of sight, and from its middle to its edge. */
export const JET = { tilt: 21.3, width: 5 } as const;

/** Earth masses of gold: Côté et al. 2018, ApJ 855, 99. */
export const GOLD = [3, 13] as const;

export const DISTANCE_KM = EVENT.distance * 1e6 * PARSEC_KM;
/** One arcsecond there, km. */
export const ARCSECOND_KM = (DISTANCE_KM * DEG) / 3600;

/** Away from us, and east and north on the sky there, on ecliptic axes. */
export const SKY = skyAxes({ ra: EVENT.ra, dec: EVENT.dec } as Parameters<typeof skyAxes>[0]);
export const KILONOVA_POSITION: Readonly<Vec3> = SKY.away.map((v) => v * DISTANCE_KM) as Vec3;
