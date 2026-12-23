import { TAU } from '@/core/constants.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { createRandom } from '@/core/math/noise.ts';

/** The disc of a galaxy that takes part, on galactic axes. */
export interface MeetingDisc {
  /** The axis that it spins around, counter-clockwise when seen from its tip. */
  spin: Readonly<Vec3>;
  /** How fast the pattern of its arms turns, km/s per kpc. An example, except for the Milky Way. */
  turning: number;
}

/**
 * In the order of `MEMBERS`. Andromeda: van der Marel et al. 2012, ApJ 753, 9. The other two follow from how
 * they lie on our sky, as in `galaxyLooks.ts`, and from which of their sides moves towards us. The arms of
 * the Milky Way: Dias et al. 2019, MNRAS 486, 5726.
 */
export const DISCS: readonly MeetingDisc[] = [
  { spin: [0, 0, -1], turning: 28.2 },
  { spin: normalize([0, 0, 0], [-0.412, -0.767, -0.492]), turning: 16 },
  { spin: [0.167, 0.973, -0.163], turning: 25 },
  { spin: [-0.298, -0.954, -0.029], turning: 20 },
];

/** Stars of the two small galaxies: examples in a disc with the measured scale length, kpc. */
const SMALL = [
  // Corbelli et al. 2014, A&A 572, A23.
  { member: 2, count: 900, scale: 1.8, arms: 2, wound: 2.6 },
  // Van der Marel, Cioni & Alves 2004, arXiv astro-ph/0404192.
  { member: 3, count: 420, scale: 1.3, arms: 1, wound: 1.4 },
] as const;

/** Places around the middle of each small galaxy, kpc, and which galaxy each star belongs to. */
export function smallGalaxyStars(): { places: number[]; members: number[] } {
  const random = createRandom(33);
  const places: number[] = [];
  const members: number[] = [];
  for (const { member, count, scale, arms, wound } of SMALL) {
    const { spin } = DISCS[member];
    const along = cross([0, 0, 0], [0, 0, 1], spin);
    normalize(along, along);
    const across = cross([0, 0, 0], spin, along);
    for (let i = 0; i < count; i++) {
      const radius = -scale * Math.log((1 - random()) * (1 - random()));
      const arm = (Math.floor(random() * arms) * TAU) / arms;
      // Two in three stars stand close to an arm. The arms trail.
      const spread = random() < 0.66 ? 0.5 * (random() + random() - 1) : TAU * random();
      const angle = arm - wound * Math.log(0.3 + radius / scale) + spread;
      const height = 0.12 * scale * (random() + random() - 1);
      for (let axis = 0; axis < 3; axis++) {
        const flat = Math.cos(angle) * along[axis] + Math.sin(angle) * across[axis];
        places.push(radius * flat + height * spin[axis]);
      }
      members.push(member);
    }
  }
  return { places, members };
}
