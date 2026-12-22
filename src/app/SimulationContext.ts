import { createContext, useContext } from 'react';
import type { Simulation } from '@/app/Simulation.ts';

export const SimulationContext = createContext<Simulation | null>(null);

export function useSimulation(): Simulation {
  const simulation = useContext(SimulationContext);
  if (!simulation) throw new Error('useSimulation needs a SimulationContext provider');
  return simulation;
}
