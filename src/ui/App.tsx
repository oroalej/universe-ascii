import { useEffect, useState } from 'react';
import { parseView, type SharedView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { SimulationContext } from '@/app/SimulationContext.ts';
import { useSettings } from '@/state/settings.ts';
import { Hud } from '@/ui/Hud.tsx';
import { Splash } from '@/ui/Splash.tsx';
import { Stage } from '@/ui/Stage.tsx';

function supportsWebGL2(): boolean {
  return document.createElement('canvas').getContext('webgl2') !== null;
}

function applyView(simulation: Simulation, view: SharedView): void {
  const settings = useSettings.getState();
  if (view.motion) settings.setMotion(view.motion);
  if (view.focus) {
    simulation.flyTo(view.focus, {
      ...(view.distance !== null && { distance: view.distance }),
      ...(view.yaw !== null && { yaw: view.yaw }),
      ...(view.pitch !== null && { pitch: view.pitch }),
    });
    simulation.rig.settle();
    settings.setFocus(view.focus);
    simulation.clock.rate = 1;
  } else {
    // At real speed the overview would look frozen.
    simulation.clock.rate = 86_400;
  }
}

export function App() {
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const view = parseView(window.location.hash);
    const start = supportsWebGL2()
      ? Simulation.create(view.tdb)
      : Promise.reject(new Error('This page needs WebGL 2, which this browser does not offer.'));
    start
      .then((created) => {
        if (cancelled) return;
        applyView(created, view);
        setSimulation(created);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {simulation && (
        <SimulationContext value={simulation}>
          <Stage onReady={() => setDrawn(true)} />
          <Hud />
        </SimulationContext>
      )}
      {!drawn && <Splash error={error} />}
    </>
  );
}
