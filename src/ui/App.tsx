import { useCallback, useEffect, useState } from 'react';
import { applyView } from '@/app/actions.ts';
import { parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { SimulationContext } from '@/app/SimulationContext.ts';
import { ErrorBoundary } from '@/ui/ErrorBoundary.tsx';
import { Hud } from '@/ui/Hud.tsx';
import { Splash } from '@/ui/Splash.tsx';
import { Stage } from '@/ui/Stage.tsx';

function supportsWebGL2(): boolean {
  return document.createElement('canvas').getContext('webgl2') !== null;
}

export function App() {
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(false);

  const onReady = useCallback(() => setDrawn(true), []);
  const onError = useCallback((reason: unknown) => {
    if (reason === null) setError(null);
    else setError(reason instanceof Error ? reason.message : String(reason));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const view = parseView(window.location.hash);
    const start = supportsWebGL2()
      ? Simulation.create(view.tdb)
      : Promise.reject(new Error('This page needs WebGL 2, which this browser does not offer.'));
    start
      .then((created) => {
        if (cancelled) return;
        created.aspect = window.innerWidth / window.innerHeight;
        applyView(created, view);
        setSimulation(created);
      })
      .catch((reason: unknown) => {
        if (!cancelled) onError(reason);
      });
    return () => {
      cancelled = true;
    };
  }, [onError]);

  useEffect(() => {
    if (!simulation) return;
    // Opening a shared link in a tab that already runs the app only changes the hash.
    const onHashChange = () => {
      const view = parseView(window.location.hash);
      if (view.tdb !== null) simulation.clock.set(view.tdb);
      applyView(simulation, view);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [simulation]);

  return (
    <>
      {simulation && (
        <SimulationContext value={simulation}>
          <ErrorBoundary onError={onError}>
            <Stage onReady={onReady} onError={onError} />
            <Hud />
          </ErrorBoundary>
        </SimulationContext>
      )}
      {(!drawn || error !== null) && <Splash error={error} />}
    </>
  );
}
