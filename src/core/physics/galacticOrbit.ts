import type { Vec3 } from '@/core/math/vec3.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';

/**
 * The Sun's orbit around the Milky Way, in kiloparsecs and millions of years.
 *
 * Axes are galactic: x from the Sun towards the galactic centre, y along the rotation, z to the
 * north galactic pole, with the galactic centre at the origin.
 */

/** Distance to the galactic centre. GRAVITY Collaboration 2018, A&A 615, L15. */
export const SUN_GALACTIC_RADIUS_KPC = 8.122;
/** Height above the middle of the disc. Bennett & Bovy 2019, MNRAS 482, 1417. */
const SUN_HEIGHT_KPC = 0.0208;
/** IAU 2015 Resolution B2: a parsec is 648000/pi au. */
export const KPC_KM = 3.085677581491367e16;
const SECONDS_PER_MYR = 1e6 * 365.25 * 86_400;
/** km/s to kpc per million years. */
const KMS = SECONDS_PER_MYR / KPC_KM;

/** Speed of a circular orbit, km/s. Eilers et al. 2019, ApJ 871, 120, valid from 5 to 25 kpc. */
const circularSpeed = (radius: number): number => 229.0 - 1.7 * (radius - SUN_GALACTIC_RADIUS_KPC);

/**
 * The pull back towards the middle of the disc grows with height like a spring, as long as the Sun
 * stays inside the disc: 4 pi G rho, with rho = 0.097 solar masses per cubic parsec (McKee,
 * Parravano & Hollenbach 2015, ApJ 814, 13) and G = 4.30091e-3 pc (km/s)^2 per solar mass.
 * In (km/s)^2 per kpc^2.
 */
const VERTICAL_PULL = 4 * Math.PI * 4.30091e-3 * 0.097 * 1e6;

export interface GalacticPoint {
  /** Millions of years from now; negative in the past. */
  myr: number;
  position: Vec3;
}

type Phase = [number, number, number, number, number, number];

/** Time derivative of position [kpc] and velocity [km/s], per million years. */
function rate([x, y, z, u, v, w]: Phase): Phase {
  const radius = Math.hypot(x, y);
  const inward = -((circularSpeed(radius) / radius) ** 2);
  return [u * KMS, v * KMS, w * KMS, inward * x * KMS, inward * y * KMS, -VERTICAL_PULL * z * KMS];
}

const step = (state: Phase, slope: Phase, h: number): Phase =>
  state.map((value, i) => value + slope[i] * h) as Phase;

/**
 * Follows the Sun from today. The Galaxy is taken as smooth and unchanging, which leaves out the
 * pull of the spiral arms and the bar, so distant times are a good guess and not a record.
 *
 * @param span millions of years to cover; negative goes into the past
 */
export function sunGalacticPath(span: number, points: number): GalacticPoint[] {
  const [u, v, w] = motionFrames.find((frame) => frame.id === 'galaxy')!.galacticVelocity;
  let state: Phase = [-SUN_GALACTIC_RADIUS_KPC, 0, SUN_HEIGHT_KPC, u, v, w];
  const h = span / (points - 1);
  const path: GalacticPoint[] = [];
  for (let i = 0; i < points; i++) {
    path.push({ myr: i * h, position: [state[0], state[1], state[2]] });
    // Classical Runge-Kutta; steps of under a million years are far finer than the orbit needs.
    const a = rate(state);
    const b = rate(step(state, a, h / 2));
    const c = rate(step(state, b, h / 2));
    const d = rate(step(state, c, h));
    state = state.map((value, k) => value + (h / 6) * (a[k] + 2 * b[k] + 2 * c[k] + d[k])) as Phase;
  }
  return path;
}
