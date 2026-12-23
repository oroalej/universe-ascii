import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { SceneLayer } from '@/scene/parts/SceneLayer.ts';

type LayerProps<Id extends string> =
  | { of: new (simulation: Simulation) => SceneLayer; id?: undefined }
  /** For layers that there is one of for each body. */
  | { of: new (simulation: Simulation, id: Id) => SceneLayer; id: Id };

/** Puts a layer into the scene and keeps it up to date. The only link between the layers and React. */
export function Layer<Id extends string>({ of, id }: LayerProps<Id>) {
  const simulation = useSimulation();
  const layer = useMemo(() => {
    const Kind = of as new (simulation: Simulation, id?: Id) => SceneLayer;
    return new Kind(simulation, id);
  }, [of, simulation, id]);
  useFrame(({ camera, size, clock }, delta) =>
    layer.update({ camera, size, delta, elapsed: clock.elapsedTime }),
  );
  return <primitive object={layer.object} />;
}
