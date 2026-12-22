import { useSyncExternalStore } from 'react';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { Simulation } from '@/app/Simulation.ts';

/** Re-renders a few times per second so that readouts follow the simulation. */
export function useLive(): Simulation {
  const simulation = useSimulation();
  useSyncExternalStore(simulation.subscribe, simulation.getVersion);
  return simulation;
}
