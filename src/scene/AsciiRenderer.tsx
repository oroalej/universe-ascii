import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { AsciiPipeline } from '@/render/ascii/AsciiPipeline.ts';
import { createGlyphAtlas } from '@/render/ascii/glyphAtlas.ts';
import { FRAME } from '@/scene/priorities.ts';
import { useSettings } from '@/state/settings.ts';

interface AsciiRendererProps {
  onReady: () => void;
  /** Called with null once the problem is over. */
  onError: (error: unknown) => void;
}

/** Takes over R3F's render call and draws the scene as characters. */
export function AsciiRenderer({ onReady, onError }: AsciiRendererProps) {
  const simulation = useSimulation();
  const renderer = useThree((state) => state.gl);
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const fontPx = useSettings((state) => state.fontPx);
  const pipeline = useMemo(() => new AsciiPipeline(), []);
  const announced = useRef(false);

  useEffect(() => {
    let cancelled = false;
    createGlyphAtlas(fontPx, pixelRatio)
      .then((atlas) => {
        if (!cancelled) pipeline.setAtlas(atlas);
      })
      .catch((error: unknown) => {
        if (!cancelled) onError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [fontPx, onError, pixelRatio, pipeline]);

  useEffect(() => {
    // The browser may take the graphics card away, for example after sleep. It often comes back.
    const canvas = renderer.domElement;
    const onLost = () => onError(new Error('The browser stopped the graphics. Reload to resume.'));
    const onRestored = () => onError(null);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [onError, renderer]);

  useEffect(() => {
    simulation.captureText = () => pipeline.toText(renderer);
    return () => {
      simulation.captureText = null;
    };
  }, [pipeline, renderer, simulation]);

  useEffect(() => () => pipeline.dispose(), [pipeline]);

  useFrame(({ gl, scene, camera }) => {
    const { width, height } = gl.domElement;
    pipeline.resize(width, height);
    if (!pipeline.ready) return;
    // The grid is rounded up to whole characters, so widen the view by the same amount.
    (camera as PerspectiveCamera).setViewOffset(
      width,
      height,
      0,
      0,
      pipeline.gridWidth,
      pipeline.gridHeight,
    );
    pipeline.vividness = useSettings.getState().toggles.strongColors ? 1 : 0;
    pipeline.render(gl, scene, camera);
    if (!announced.current) {
      announced.current = true;
      onReady();
    }
  }, FRAME.render);

  return null;
}
