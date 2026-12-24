import { GALAXY_POSITION } from '@/app/galaxy.ts';
import { inScene } from '@/app/voyage.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import type { Galaxy } from '@/core/cosmos/galaxies.ts';
import { distance, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { groupMovedBy, movedBy, TRAVELLERS } from '@/core/voyage/space.ts';

/**
 * Which galaxies move together in the story of our way through space. Only the large ones have a path that was worked
 * out. A small one close to a large one goes along with it, and the others out to 7 Mpc with our group as a whole.
 */
export const CARRIERS = [...TRAVELLERS, 'group'] as const;

const ANDROMEDA = 'ngc-224';
/** By the names in the list of galaxies. The Small Magellanic Cloud goes with the Large one. */
const OWN: Readonly<Record<string, (typeof CARRIERS)[number]>> = {
  [ANDROMEDA]: 'andromeda',
  'ngc-598': 'triangulum',
  'eso056-115': 'lmc',
  'ngc-292': 'lmc',
};
/** Where Andromeda is, Mpc on ecliptic axes. The list has it before the galaxies around it, which shine less. */
let andromeda: Readonly<Vec3> | null = null;
/**
 * Mpc: what circles the Milky Way or Andromeda is closer than the first. Out to the second, galaxies move almost as our
 * group does: 631 ± 20 km/s towards longitude 270 and latitude 27 degrees, Tully et al. 2008, ApJ 676, 184.
 */
const AROUND = 0.35;
const NEIGHBOURHOOD = 7;
const MILKY_WAY = scale([0, 0, 0], GALAXY_POSITION, 1 / MPC_KM);

const known = new WeakMap<Galaxy, number>();

/** What a galaxy moves along with: 0 for nothing, or its place in `CARRIERS`, counted from 1. */
export function carrierOf(galaxy: Galaxy): number {
  let carrier = known.get(galaxy);
  if (carrier === undefined) known.set(galaxy, (carrier = find(galaxy)));
  return carrier;
}

function find({ id, position }: Galaxy): number {
  if (id === ANDROMEDA) andromeda = position;
  const own = OWN[id];
  if (own) return CARRIERS.indexOf(own) + 1;
  if (length(position) > NEIGHBOURHOOD) return 0;
  if (distance(position, MILKY_WAY) < AROUND) return CARRIERS.indexOf('milky-way') + 1;
  if (andromeda && distance(position, andromeda) < AROUND) return CARRIERS.indexOf('andromeda') + 1;
  return CARRIERS.indexOf('group') + 1;
}

/** How far each of them has moved since today, Mpc on ecliptic axes. */
export const carriersMoved = (myr: number): Vec3[] =>
  CARRIERS.map((id) => {
    const moved = inScene(id === 'group' ? groupMovedBy(myr) : movedBy(id, myr));
    return scale(moved, moved, 1 / MPC_KM);
  });
