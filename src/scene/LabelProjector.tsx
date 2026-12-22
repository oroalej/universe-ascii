import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';
import { cellSize } from '@/render/ascii/glyphAtlas.ts';
import { SUB_Y } from '@/render/ascii/shapeTable.ts';
import { useSettings } from '@/state/settings.ts';

export const APEX_LABEL = 'solar-apex';
/** Label text metrics in CSS pixels; keep in step with `.label` in styles.css. */
const LETTER_WIDTH = 7.3;
const LINE_HEIGHT = 16;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const point = new Vector3();

function priority(view: BodyView, focusId: string): number {
  const { id, kind, parent } = view.body;
  if (id === focusId) return 0;
  if (kind === 'star') return 1;
  if (kind === 'planet') return 2;
  if (kind === 'moon') return parent === focusId ? 3 : 4;
  return kind === 'dwarf-planet' ? 5 : 6;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Places the HTML names next to their bodies, on the character grid, without overlaps. */
export function LabelProjector() {
  const simulation = useSimulation();
  const size = useThree((state) => state.size);
  const pixelRatio = useThree((state) => state.viewport.dpr);

  useFrame(({ camera }) => {
    const { toggles, focusId, fontPx, motion } = useSettings.getState();
    const cell = cellSize(fontPx, pixelRatio);
    const cellWidth = cell.width / pixelRatio;
    const cellHeight = cell.height / pixelRatio;
    const samplePx = cellHeight / SUB_Y;

    const project = (x: number, y: number, z: number) => {
      point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      if (point.z >= 0) return null;
      const scale =
        size.height / 2 / Math.tan(((camera as { fov?: number }).fov ?? 45) * (Math.PI / 360));
      const sx = size.width / 2 + (point.x / -point.z) * scale;
      const sy = size.height / 2 - (point.y / -point.z) * scale;
      const inside = sx > -20 && sy > -20 && sx < size.width + 20 && sy < size.height + 20;
      return inside ? { x: sx, y: sy } : null;
    };

    for (const view of simulation.views.list) {
      view.screen = view.available ? project(...view.local) : null;
    }

    const placed: Box[] = [];
    const place = (id: string, x: number, y: number, required: boolean) => {
      const element = simulation.labels.get(id);
      if (!element) return;
      const left = Math.round(x / cellWidth) * cellWidth;
      const top = Math.round((y - LINE_HEIGHT / 2) / cellHeight) * cellHeight;
      const width = (element.textContent?.length ?? 0) * LETTER_WIDTH + 8;
      const box = { left, top, right: left + width, bottom: top + LINE_HEIGHT };
      const free = required || !placed.some((other) => overlaps(box, other));
      element.hidden = !free;
      if (!free) return;
      placed.push(box);
      element.style.transform = `translate(${left}px, ${top}px)`;
    };

    const ordered = [...simulation.views.list].sort(
      (a, b) => priority(a, focusId) - priority(b, focusId),
    );
    for (const view of ordered) {
      const { id } = view.body;
      const visible =
        toggles.labels && view.presence > 0.5 && isRelevant(view, focusId, simulation.rig.distance);
      if (!visible || !view.screen || isCovered(simulation, view, samplePx)) {
        const element = simulation.labels.get(id);
        if (element) element.hidden = true;
        continue;
      }
      const offset = Math.min(view.pixels * samplePx, size.width / 3) + 8;
      place(id, view.screen.x + offset, view.screen.y, id === focusId);
    }

    placeApex(simulation, motion, project, place);
  });

  return null;
}

/** Close to a planet, names of far-off asteroids and other planets' moons would only be clutter. */
function isRelevant(view: BodyView, focusId: string, zoom: number): boolean {
  const { id, kind, parent } = view.body;
  if (id === focusId || kind === 'star' || kind === 'planet') return true;
  if (kind === 'moon' && parent === focusId) return true;
  return view.cameraDistance < zoom * 40;
}

/** True when a nearer body's disc hides this one. */
function isCovered(simulation: Simulation, view: BodyView, samplePx: number): boolean {
  const own = view.screen;
  if (!own) return true;
  return simulation.views.list.some((other) => {
    if (other === view || !other.screen || other.presence === 0) return false;
    if (other.cameraDistance >= view.cameraDistance) return false;
    const reach = other.pixels * samplePx;
    return reach > 6 && Math.hypot(other.screen.x - own.x, other.screen.y - own.y) < reach;
  });
}

function placeApex(
  simulation: Simulation,
  motion: string | null,
  project: (x: number, y: number, z: number) => { x: number; y: number } | null,
  place: (id: string, x: number, y: number, required: boolean) => void,
): void {
  const element = simulation.labels.get(APEX_LABEL);
  const frame = motionFrames.find((f) => f.id === motion);
  const sun = simulation.views.get('sun');
  if (!element) return;
  element.hidden = true;
  if (!frame || !sun) return;
  const tip = apexPoint(simulation, frame.velocity);
  const screen = project(...tip);
  if (screen) place(APEX_LABEL, screen.x + 8, screen.y, false);
}

/** A point ahead of the Sun along its motion, relative to the camera. */
export function apexPoint(
  simulation: Simulation,
  velocityIcrf: readonly [number, number, number],
): [number, number, number] {
  const sun = simulation.views.get('sun');
  const [x, y, z] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, [...velocityIcrf]);
  const scale = (simulation.rig.distance * 0.32) / Math.hypot(x, y, z);
  const [sx, sy, sz] = sun?.local ?? [0, 0, 0];
  return [sx + x * scale, sy + y * scale, sz + z * scale];
}
