import type { MachineId } from '@/core/trip/machines.ts';
import { apolloCapsule } from '@/scene/machines/apollo.ts';
import { blackbird } from '@/scene/machines/blackbird.ts';
import { concorde } from '@/scene/machines/concorde.ts';
import { hypercar } from '@/scene/machines/hypercar.ts';
import { maglev } from '@/scene/machines/maglev.ts';
import { newHorizons } from '@/scene/machines/newHorizons.ts';
import { parker } from '@/scene/machines/parker.ts';
import type { MachineGeometry } from '@/scene/machines/shapes.ts';
import { starship } from '@/scene/machines/starship.ts';
import { station } from '@/scene/machines/station.ts';
import { thrust } from '@/scene/machines/thrust.ts';
import { voyager } from '@/scene/machines/voyager.ts';
import { x15 } from '@/scene/machines/x15.ts';
import { x43 } from '@/scene/machines/x43.ts';

/** The shape of each machine. Building one takes up to a tenth of a second, so `worker.ts` does it. */
export const MODELS: Record<MachineId, () => MachineGeometry> = {
  ...{ starship, parker, voyager, 'new-horizons': newHorizons, apollo: apolloCapsule, station },
  ...{ x43, x15, blackbird, concorde, thrust, maglev, car: hypercar },
};
