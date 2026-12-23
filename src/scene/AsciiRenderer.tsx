import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { DETAILS, detailNow } from '@/app/detail.ts';
import { pictureDrawn } from '@/app/firstPicture.ts';
import { Quality } from '@/app/Quality.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { AsciiPipeline } from '@/render/ascii/AsciiPipeline.ts';
import { createGlyphAtlas } from '@/render/ascii/glyphAtlas.ts';
import { GpuTimer } from '@/render/GpuTimer.ts';
import { ShaderGate } from '@/render/ShaderGate.ts';
import { FRAME } from '@/scene/priorities.ts';
import { useSettings } from '@/state/settings.ts';

/** The first picture waits for all of its shaders, but no longer than this, in milliseconds. */
const LONGEST_WAIT = 4000;
/** Frames between two looks for things that have joined the scene and are still hidden. */
const LOOK_AROUND = 20;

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
  const size = useThree((state) => state.size);
  const fontPx = useSettings((state) => state.fontPx * DETAILS[state.level].larger);
  const pipeline = useMemo(() => new AsciiPipeline(), []);
  const gate = useMemo(() => new ShaderGate(), []);
  const quality = useMemo(() => new Quality(DETAILS.length - 1), []);
  const timer = useMemo(() => new GpuTimer(renderer), [renderer]);
  const announced = useRef(false);
  const waitingSince = useRef<number | null>(null);
  const frames = useRef(0);

  useEffect(() => {
    // Looking for errors in a shader waits for the graphics card.
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
  }, [renderer]);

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

  useEffect(
    () =>
      useSettings.subscribe((now, before) => {
        if (!now.adapts) quality.reset();
        else if (now.level === before.level) quality.restart();
        if (now.level !== quality.level) now.setLevel(quality.level);
      }),
    [quality],
  );
  useEffect(() => quality.restart(), [quality, size]);

  useFrame(({ gl, scene, camera }, delta) => {
    const { width, height } = gl.domElement;
    pipeline.resize(width, height, detailNow().finest);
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

    const first = !announced.current;
    const prepared = !first || pipeline.prepare(gl);
    pipeline.aim(gl);
    const missing = gate.hold(gl, scene, camera, first);
    if (first && (missing || !prepared)) {
      waitingSince.current ??= performance.now();
      if (performance.now() - waitingSince.current < LONGEST_WAIT) {
        gate.release();
        return;
      }
    }
    timer.start();
    pipeline.render(gl, scene, camera);
    timer.stop();
    gate.release();
    const { adapts, level, setLevel } = useSettings.getState();
    const work = timer.read();
    if (adapts && !first && !missing) quality.sample(delta * 1000, work);
    if (level !== quality.level) setLevel(quality.level);
    if (first) {
      announced.current = true;
      pictureDrawn();
      onReady();
    } else if (!missing && --frames.current <= 0) {
      pipeline.aim(gl);
      if (gate.prepareNext(gl, scene, camera)) frames.current = LOOK_AROUND;
    }
  }, FRAME.render);

  return null;
}
