import { useFrame } from '@react-three/fiber';
import { type ReactNode, useRef } from 'react';
import type { Group } from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';

/** Hides its contents once the camera has backed off further than `within` km. */
export function Nearby({ within, children }: { within: number; children: ReactNode }) {
  const simulation = useSimulation();
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = simulation.rig.distance < within;
  });
  return <group ref={group}>{children}</group>;
}
