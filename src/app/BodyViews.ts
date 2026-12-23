import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodies } from '@/core/bodies/index.ts';
import type { BodyDefinition, SpacecraftRealm } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import type { SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import { revolutionsPerDay } from '@/core/ephemeris/spacecraft/index.ts';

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
  /** 1 while the eye can follow it, 0 when the clock runs so fast that it would only flicker. */
  steady: number;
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
    case 'spacecraft':
      if (body.spacecraft?.role === 'station') return 1.4;
      return body.spacecraft?.realm === 'earth' ? 0.8 : 1.1;
    default:
      return 0.75;
  }
}

/** Moons fade in once they are this many marks away from their planet. */
const MOON_FADE_START = 5;
const MOON_FADE_END = 12;
/** Spacecraft come into view on the way to their planet or to the Sun, over these distances in km. */
const SPACECRAFT_FADE: Readonly<Record<SpacecraftRealm, { start: number; end: number }>> = {
  earth: { start: 400_000, end: 200_000 },
  'near-earth': { start: 25e6, end: 12e6 },
  sun: { start: 12 * AU_KM, end: 7 * AU_KM },
  outbound: { start: Infinity, end: Infinity },
};
/** Turns around the Earth per second of real time. */
const FOLLOWED = { easily: 0.5, never: 1.5 };

export interface ViewSettings {
  /** Whether to show satellites and probes other than the one in focus. */
  satellites: boolean;
  focusId: string;
  /** Another craft that the view is about, however far away it is. */
  guest?: string | null;
  /** Simulated seconds per second; 0 while paused. */
  clockRate: number;
  /** How much of each body a story shows, 0 to 1. */
  shown?: ((body: BodyDefinition) => number) | null;
}

const between = (value: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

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
      steady: 1,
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

  /** @param markAngle angle covered by one mark at the centre of the view, radians */
  updateCamera(camera: Readonly<Vec3>, markAngle: number, settings: ViewSettings): void {
    for (const view of this.list) {
      const { body } = view;
      sub(view.local, view.position, camera);
      view.cameraDistance = Math.max(1e-6, Math.hypot(...view.local));
      const smallest = minimumPixels(body) * markAngle * view.cameraDistance;
      view.drawRadius = Math.max(body.radius.mean, smallest);
      view.enlargement = view.drawRadius / body.radius.mean;
      view.pixels = view.drawRadius / (view.cameraDistance * markAngle);
      view.presence = view.available ? 1 : 0;

      // Parents come first in the catalogue, so the parent's values are already current.
      const parent = body.parent ? this.byId.get(body.parent) : undefined;
      if (body.spacecraft && parent) {
        const turns = (Math.abs(settings.clockRate) / 86_400) * revolutionsPerDay(body.id);
        view.steady = between(turns, FOLLOWED.never, FOLLOWED.easily);
        const { start, end } = SPACECRAFT_FADE[body.spacecraft.realm];
        const fade =
          start === Infinity
            ? 1
            : between(Math.log(parent.cameraDistance), Math.log(start), Math.log(end));
        if (body.id !== settings.focusId && body.id !== settings.guest)
          view.presence *= settings.satellites ? fade : 0;
      } else if (body.kind === 'moon' && parent && view.available) {
        const separation = distance(view.position, parent.position);
        const gap = separation / (view.cameraDistance * markAngle) - parent.pixels;
        view.presence = between(gap, MOON_FADE_START, MOON_FADE_END);
      }
      if (settings.shown) view.presence *= settings.shown(body);
    }
  }
}
