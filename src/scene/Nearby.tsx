import { useFrame } from '@react-three/fiber';
import { type ReactNode, useRef } from 'react';
import type { Group } from 'three';
import { galaxyParts } from '@/app/galaxy.ts';
import { useSimulation } from '@/app/SimulationContext.ts';

/** Hides the solar system while the camera is outside it. */
export function Nearby({ children }: { children: ReactNode }) {
  const simulation = useSimulation();
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = galaxyParts(simulation).home;
  });
  return <group ref={group}>{children}</group>;
}
