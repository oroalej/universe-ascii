import type { Vec3 } from '@/core/math/vec3.ts';
import type { MachineId } from '@/core/trip/machines.ts';

/** Colours of their dots, lines and names. */
export const MACHINE_COLORS: Record<MachineId, Readonly<Vec3>> = {
  starship: [0.82, 0.9, 1],
  parker: [1, 0.78, 0.25],
  voyager: [0.95, 0.9, 0.8],
  'new-horizons': [1, 0.6, 0.3],
  apollo: [0.75, 0.85, 1],
  station: [0.45, 0.8, 1],
  x43: [0.55, 0.65, 1],
  x15: [0.75, 0.6, 1],
  blackbird: [0.8, 0.5, 0.95],
  concorde: [0.95, 0.95, 1],
  thrust: [0.5, 0.95, 0.7],
  maglev: [0.4, 0.9, 0.95],
  car: [1, 0.4, 0.35],
};
