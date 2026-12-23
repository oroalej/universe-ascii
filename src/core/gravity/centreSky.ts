import { createRandom, randomDirection } from '@/core/math/noise.ts';
import { GALACTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { normalize, type Vec3 } from '@/core/math/vec3.ts';

/** How many of the stars around the black hole are drawn. Within one parsec of it there are about a million. */
export const CENTRE_STARS = 9000;
/** Height over width of the cluster: Gallego-Cano et al. 2020, A&A 634, A71. */
const FLATNESS = 0.71;
/** Share of them that are in the disc of the Milky Way, far behind the cluster. */
const IN_DISC = 0.3;
/** Red giants, orange and yellow ones, and the young hot stars that were a surprise there. */
const KINDS: readonly (readonly [share: number, color: Vec3])[] = [
  [0.45, [1, 0.62, 0.36]],
  [0.32, [1, 0.82, 0.6]],
  [0.11, [1, 0.97, 0.92]],
  [0.12, [0.62, 0.78, 1.2]],
];

/**
 * Example stars for the sky at the middle of the Milky Way: unit vectors on ecliptic axes, colours, and brightness.
 * How many there are of each brightness follows from a cluster that gets thinner with the power 1.4 of the distance.
 */
export function centreStars() {
  const random = createRandom(4_297_000);
  const positions = new Float32Array(CENTRE_STARS * 3);
  const colors = new Float32Array(CENTRE_STARS * 3);
  const lights = new Float32Array(CENTRE_STARS);
  for (let i = 0; i < CENTRE_STARS; i++) {
    const [x, y, z] = randomDirection(random);
    const inDisc = random() < IN_DISC;
    // A squashed cloud, or a thin band.
    const height = inDisc ? 0.09 * (random() + random() - 1) : z * FLATNESS;
    const direction = normalize(
      [0, 0, 0],
      inDisc ? [x, y, height * Math.hypot(x, y)] : [x, y, height],
    );
    const seen = apply([0, 0, 0], ICRF_TO_ECLIPTIC, apply([0, 0, 0], GALACTIC_TO_ICRF, direction));
    let kind = random();
    const color = (KINDS.find(([share]) => (kind -= share) < 0) ?? KINDS[1])[1];
    positions.set(seen, i * 3);
    colors.set(color, i * 3);
    // Light falls with the square of the distance, and the number within a distance grows with its power 1.6.
    lights[i] = Math.min(9, 0.03 * random() ** (-2 / 1.6));
  }
  return { positions, colors, lights };
}
