/**
 * How the ground flies out of a growing crater: the scaling laws of Housen & Holsapple 2011, Icarus 211, 856, with the
 * numbers that Cheng et al. 2024, Planetary Science Journal 5, 118 fitted for DART and Dimorphos. Metres and seconds.
 */

/** The craft as a ball: its mass, 579.4 kg, and speed are measured, and it counts as dense as water. */
const CRAFT = { radius: 0.517, speed: 6145, dense: 1000 } as const;
/** Weak rubble. */
const GROUND = { dense: 2400, mu: 0.45, nu: 0.4, first: 0.6, last: 1.3, fastest: 0.47, power: 0.3 };

/** Radius that the crater would have if only a little strength holds the ground together, 50 Pa. */
export const CRATER_RADIUS = 24;

/** Seconds after the impact at which ground leaves that lay so far from it. */
export const leavesAt = (away: number): number =>
  (CRAFT.radius / CRAFT.speed) * (away / CRAFT.radius) ** ((1 + GROUND.mu) / GROUND.mu);

/** Radius of the hole after so many seconds: up to there the ground has left. */
export const holeAt = (since: number): number =>
  since <= 0
    ? 0
    : Math.min(
        CRATER_RADIUS,
        CRAFT.radius *
          Math.max(
            GROUND.first,
            ((since * CRAFT.speed) / CRAFT.radius) ** (GROUND.mu / (1 + GROUND.mu)),
          ),
      );

/** How fast it leaves, m/s. */
export function leavesWith(away: number): number {
  const { mu, nu, dense, fastest, power, last, first } = GROUND;
  const from = Math.max(first * CRAFT.radius, away);
  const held = Math.max(0, 1 - from / (last * CRATER_RADIUS)) ** power;
  const scaled = (from / CRAFT.radius) * (dense / CRAFT.dense) ** nu;
  return CRAFT.speed * fastest * scaled ** (-1 / mu) * held;
}
