import type { CraftView } from '@/app/MissionFlight.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import type { CraftLook } from '@/core/missions/index.ts';
import { PICKED_UP } from '@/core/missions/pickedUp.ts';
import { RECOVERY } from '@/core/missions/recovery.ts';
import { blowing } from '@/core/missions/smoke.ts';
import { hawkAt } from '@/scene/pickedUpModel.ts';
import { helicopterAt, type Hover } from '@/scene/recoveryModel.ts';

/** Capsules in the sea, m wide from their middle, and the helicopters above them. */
const AFLOAT: Partial<
  Record<CraftLook, { lead: number; radius: number; helicopterAt: typeof helicopterAt }>
> = {
  afloat: { lead: RECOVERY.lead, radius: 1.95, helicopterAt },
  'orion-afloat': { lead: PICKED_UP.lead, radius: 2.51, helicopterAt: hawkAt },
};

/** What stirs up the sea around a capsule. */
export interface StirredSea {
  view: CraftView;
  /** Seconds since the capsule touched the water, less than 0 before that. */
  age: number;
  /** Of the capsule, m. */
  radius: number;
  helicopters: readonly Hover[];
  /** Where each helicopter blows on the water, m to the east and north, and how hard, 0 to 1. */
  wash: readonly Readonly<Vec3>[];
}

/** The capsule that floats in the sea now or will in a moment, if there is one. */
export function stirredSea({ flight }: Simulation, elapsed: number): StirredSea | null {
  for (const view of flight.list) {
    const sea = view.available && view.axes && AFLOAT[view.look];
    if (!sea) continue;
    const age = view.age - sea.lead;
    const helicopters = ([0, 1] as const).map((which) => sea.helicopterAt(which, age, elapsed));
    const wash = helicopters.map(({ up, east, north }): Vec3 => [east, north, blowing(up)]);
    return { view, age, radius: sea.radius, helicopters, wash };
  }
  return null;
}
