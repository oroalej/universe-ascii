import { type RefObject, useEffect } from 'react';
import { focusBody } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visitorInView } from '@/app/visitors.ts';
import { useSimulation } from '@/app/SimulationContext.ts';

const RADIANS_PER_PIXEL = 0.005;
const CLICK_SLOP_PX = 5;
const PICK_RADIUS_PX = 26;

/** Drag to orbit, wheel or pinch to zoom, tap a body to fly to it. */
export function usePointerControls(target: RefObject<HTMLElement | null>): void {
  const simulation = useSimulation();

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let travelled = 0;
    let pinched = false;

    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (pointers.size === 0) {
        travelled = 0;
        pinched = false;
      }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // A name is a button. It keeps its own click until the press turns into a drag or a pinch.
      if (event.target instanceof HTMLButtonElement && pointers.size === 1) return;
      for (const id of pointers.keys()) element.setPointerCapture(id);
    };

    const onMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      if (pointers.size === 2) {
        const before = spread();
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const after = spread();
        if (before > 0 && after > 0) simulation.rig.zoom(before / after);
        pinched = true;
        return;
      }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      travelled += Math.hypot(dx, dy);
      if (travelled >= CLICK_SLOP_PX) element.setPointerCapture(event.pointerId);
      simulation.rig.rotate(-dx * RADIANS_PER_PIXEL, dy * RADIANS_PER_PIXEL);
    };

    const onUp = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId) || pointers.size > 0) return;
      const onName = event.target instanceof HTMLButtonElement;
      if (event.type === 'pointerup' && !onName && !pinched && travelled < CLICK_SLOP_PX) {
        const bounds = element.getBoundingClientRect();
        const [x, y] = [event.clientX - bounds.left, event.clientY - bounds.top];
        const id = pick(simulation, x, y) ?? simulation.pickPlace?.(x, y);
        if (id) focusBody(simulation, id);
      }
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // Line and page modes report rows or screens instead of pixels.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const delta = Math.max(-240, Math.min(240, event.deltaY * unit));
      // Trackpad pinches arrive as ctrl + wheel with small deltas.
      simulation.rig.zoom(Math.exp(delta * (event.ctrlKey ? 0.012 : 0.0022)));
    };

    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      element.removeEventListener('wheel', onWheel);
    };
  }, [simulation, target]);
}

/** The nearest drawn body or star to a point on the canvas, other than the one already in focus. */
function pick(simulation: Simulation, x: number, y: number): string | null {
  const { views, starViews, sizeViews, rig } = simulation;
  const drawn = [
    ...views.list
      .filter(({ presence, steady }) => presence * steady >= 0.5)
      .map(({ body, screen }) => ({ id: body.id, screen })),
    ...(starViews.current?.bodies ?? []).map(({ place, screen }) => ({ id: place.id, screen })),
    ...sizeViews.list.map(({ entry, screen }) => ({ id: entry.id, screen })),
    ...starViews.map.map(({ star, screen }) => ({ id: star.id, screen })),
  ];
  const inFocus = visitorInView(simulation) ?? rig.focusId;
  let best: { id: string; gap: number } | null = null;
  for (const { id, screen } of drawn) {
    if (!screen || id === inFocus) continue;
    const gap = Math.hypot(screen.x - x, screen.y - y);
    if (gap < PICK_RADIUS_PX && (!best || gap < best.gap)) best = { id, gap };
  }
  return best?.id ?? null;
}
