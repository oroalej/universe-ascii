import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodies } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import type { SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';

/** What the renderer needs to know about a body this frame. All in km on ecliptic axes. */
export interface BodyView {
  readonly body: BodyDefinition;
  /** False when there is no position for this date. */
  available: boolean;
  /** Relative to the solar system barycentre. */
  position: Vec3;
  /** Relative to the camera. */
  local: Vec3;
  cameraDistance: number;
  /** Radius to draw: the true radius, or larger when that would vanish at this distance. */
  drawRadius: number;
  /** Factor by which the drawing exceeds the true size; 1 = true scale. */
  enlargement: number;
  /** 0 when hidden (for example a moon that merges with its planet), 1 when fully shown. */
  presence: number;
  /** Radius on screen, in marks. */
  pixels: number;
  /** Position on the canvas in CSS pixels; null when off screen or behind the camera. */
  screen: { x: number; y: number } | null;
}

/**
 * Sizes on screen are counted in marks: a third of the height of a character, about the smallest
 * dot that still reads as a dot.
 */
export const MARKS_PER_CHARACTER = 3;

/** Smallest drawn radius in marks, growing gently with real size. */
function minimumPixels(body: BodyDefinition): number {
  const size = Math.log10(Math.max(1, body.radius.mean));
  switch (body.kind) {
    case 'star':
      return 5;
    case 'planet':
      return Math.max(1.9, 1.9 + (size - 3.4) * 1.6);
    case 'dwarf-planet':
      return 1.1;
    default:
      return 0.75;
  }
}

/** Moons fade in once they are this many marks away from their planet. */
const MOON_FADE_START = 5;
const MOON_FADE_END = 12;

export class BodyViews {
  /** Rendered pixels per mark, which sets how fine a surface map has to be. */
  samplesPerMark = 1;
  readonly list: readonly BodyView[];
  private readonly byId: ReadonlyMap<string, BodyView>;

  constructor() {
    this.list = bodies.map((body) => ({
      body,
      available: false,
      position: [0, 0, 0],
      local: [0, 0, 0],
      cameraDistance: 1,
      drawRadius: body.radius.mean,
      enlargement: 1,
      presence: 0,
      pixels: 0,
      screen: null,
    }));
    this.byId = new Map(this.list.map((view) => [view.body.id, view]));
  }

  get(id: string): BodyView | undefined {
    return this.byId.get(id);
  }

  updatePositions(snapshot: SystemSnapshot): void {
    for (const view of this.list) {
      const state = snapshot.get(view.body.id);
      view.available = state !== undefined;
      if (state) apply(view.position, ICRF_TO_ECLIPTIC, state.position);
    }
  }

  /**
   * @param markAngle angle covered by one mark at the centre of the view, radians
   * @param sizeBoost extra factor on the minimum drawn size
   */
  updateCamera(camera: Readonly<Vec3>, markAngle: number, sizeBoost: number): void {
    for (const view of this.list) {
      const { body } = view;
      sub(view.local, view.position, camera);
      view.cameraDistance = Math.max(1e-6, Math.hypot(...view.local));
      const smallest = minimumPixels(body) * sizeBoost * markAngle * view.cameraDistance;
      view.drawRadius = Math.max(body.radius.mean, smallest);
      view.enlargement = view.drawRadius / body.radius.mean;
      view.pixels = view.drawRadius / (view.cameraDistance * markAngle);
      view.presence = view.available ? 1 : 0;

      // Parents come first in the catalogue, so the parent's values are already current.
      const parent = body.kind === 'moon' && body.parent ? this.byId.get(body.parent) : undefined;
      if (parent && view.available) {
        const separation = distance(view.position, parent.position);
        const gap = separation / (view.cameraDistance * markAngle) - parent.pixels;
        const fade = (gap - MOON_FADE_START) / (MOON_FADE_END - MOON_FADE_START);
        view.presence = Math.min(1, Math.max(0, fade));
      }
    }
  }
}
