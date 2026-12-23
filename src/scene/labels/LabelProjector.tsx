import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { useSimulation } from '@/app/SimulationContext.ts';
import { Names } from '@/scene/labels/Names.ts';

/** Places the HTML names next to their bodies, once everything else in the scene has moved. */
export function LabelProjector() {
  const simulation = useSimulation();
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const names = useMemo(() => new Names(simulation), [simulation]);
  useFrame(({ camera, size }) => names.update(camera, size, pixelRatio));
  return null;
}
