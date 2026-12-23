import type { TumblingRotation } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { type Mat3, multiply, rotationX, rotationZ } from '@/core/math/mat3.ts';

/** Angle after some hours, reduced so that it stays exact far from the epoch. */
const angleAfter = (hours: number, period: number): number => ((hours / period) % 1) * 2 * Math.PI;

/**
 * Body-fixed to ICRF for a body that tumbles freely: `Rz(90 + ra) Rx(90 - dec)` puts the direction
 * that stays put on z, and `Rz(around) Rx(tilt) Rz(turn)` are the Euler angles of the motion, two of
 * which run evenly while the third stays the same (Landau & Lifshitz, Mechanics, section 33).
 */
export function tumblingBodyToIcrf(model: TumblingRotation, tdb: number, out: Mat3): Mat3 {
  const hours = (tdb - model.epoch) * 24;
  const still = multiply(rotationZ((90 + model.ra) * DEG), rotationX((90 - model.dec) * DEG));
  const axis = multiply(rotationZ(angleAfter(hours, model.around)), rotationX(model.tilt * DEG));
  const turned = multiply(multiply(still, axis), rotationZ(angleAfter(hours, model.turn)));
  for (let i = 0; i < 9; i++) out[i] = turned[i];
  return out;
}
