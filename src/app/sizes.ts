import { type CameraPose, farSeconds } from '@/app/CameraRig.ts';
import { FIELD_OF_VIEW, type Simulation } from '@/app/Simulation.ts';
import { DEG } from '@/core/constants.ts';
import { addScaled, distance, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { placeInLine, roomOf, sizeEntry, type SizeEntry, sizes } from '@/core/sizes/index.ts';
import { LIGHT_YEAR_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';

/** An entry of the line-up as it is drawn this frame. Km on ecliptic axes. */
export interface SizeView {
  readonly entry: SizeEntry;
  readonly position: Readonly<Vec3>;
  /** Relative to the camera. */
  local: Vec3;
  cameraDistance: number;
  /** The true radius, except for the Sun: it stays a dot when it would vanish. */
  drawRadius: number;
  /** True radius on the screen, in marks. */
  pixels: number;
  /** Position on the canvas in CSS pixels; null when off screen or behind the camera. */
  screen: { x: number; y: number } | null;
}

/** An empty place between the stars, more than a light-year from the Sun and from any other. */
const LINE_POSITION: Readonly<Vec3> = [0, 0, 2.6 * LIGHT_YEAR_KM];
/** The larger ones stand further along this axis. */
const ALONG: Readonly<Vec3> = [1, 0, 0];
/** Distances from the line within which only the line is shown, km. */
export const LINE_REACH_KM = [0.9 * LIGHT_YEAR_KM, 1.5 * LIGHT_YEAR_KM];

/** The Sun of the line-up, which is drawn as a dot of this radius at least, in marks. */
export const LINE_SUN = 'size-sun';
const SMALLEST_SUN = 1.6;

export function locateSize({ id }: SizeEntry, out: Vec3 = [0, 0, 0]): Vec3 {
  return addScaled(out, LINE_POSITION, ALONG, placeInLine.get(id)!);
}

export const fromLine = (position: Readonly<Vec3>): number => distance(position, LINE_POSITION);

export class SizeViews {
  /** Whether the camera is at the line. */
  active = false;
  /** Width of one mark at a distance of 1, for the scale of the picture. */
  markAngle = 0;
  readonly list: readonly SizeView[] = sizes.map((entry) => ({
    entry,
    position: locateSize(entry),
    local: [0, 0, 0],
    cameraDistance: 1,
    drawRadius: entry.radius,
    pixels: 0,
    screen: null,
  }));

  /**
   * @param markAngle angle covered by one mark at the centre of the view, radians
   * @param hidden while something else fills this part of space, such as the gas of the dying Sun
   */
  update(camera: Readonly<Vec3>, markAngle: number, hidden = false): void {
    this.active = !hidden && fromLine(camera) < LINE_REACH_KM[1];
    if (!this.active) return;
    this.markAngle = markAngle;
    for (const view of this.list) {
      const { entry } = view;
      sub(view.local, view.position, camera);
      view.cameraDistance = Math.max(1e-6, length(view.local));
      const mark = markAngle * view.cameraDistance;
      view.pixels = entry.radius / mark;
      view.drawRadius =
        entry.id === LINE_SUN ? Math.max(entry.radius, SMALLEST_SUN * mark) : entry.radius;
    }
  }
}

/** Three figures are as many as any of these sizes is known to. */
export const threeFigures = (value: number): string =>
  Number(value.toPrecision(3)).toLocaleString('en-US');

/** "764 × Sun". Fractions say more than decimals with many zeros. */
export function timesSun(ratio: number): string {
  return ratio < 0.5 ? `1/${threeFigures(1 / ratio)} of the Sun` : `${threeFigures(ratio)} × Sun`;
}
export const widthInSuns = ({ radius }: SizeEntry): number => radius / SUN_RADIUS_KM;

/** Length of the scale bar: the largest 1, 2 or 5 with zeros that is at most this wide, in Suns. */
export function roundWidth(most: number): number {
  const unit = 10 ** Math.floor(Math.log10(most) + 1e-9);
  const step = most / unit;
  return unit * (step >= 5 ? 5 : step >= 2 ? 2 : 1);
}

/** What the picture covers at the distance of the line-up. Widths in Suns. */
export interface PictureScale {
  /** One CSS pixel. */
  pixel: number;
  /** The smallest thing that is more than a dot. */
  smallest: number;
  /** From the left edge to the right one. */
  widest: number;
  /** How many times too large the Sun is drawn. */
  sunEnlarged: number;
  sunInView: boolean;
}

/** @param width of the view in CSS pixels, and its height */
export function pictureScale(
  { rig, sizeViews }: Simulation,
  width: number,
  height: number,
): PictureScale {
  const suns = rig.distance / (2 * SUN_RADIUS_KM);
  const pixel = (2 * Math.tan((FIELD_OF_VIEW * DEG) / 2) * suns) / height;
  const sun = sizeViews.list.find(({ entry }) => entry.id === LINE_SUN)!;
  return {
    pixel,
    smallest: 2 * SMALLEST_SUN * sizeViews.markAngle * suns,
    widest: pixel * width,
    sunEnlarged: sun.drawRadius / sun.entry.radius,
    sunInView: sun.screen !== null,
  };
}

/** Distances of the camera in radii of what it looks at: a black hole needs room for its gas. */
const DISTANCES: Record<SizeEntry['kind'], number> = {
  planet: 6,
  star: 6,
  orbits: 5.2,
  'black-hole': 27,
};
/** The same for the last one, so that the dot of the Sun is still in the picture. */
const WHOLE_LINE = 42;
/** Closest distance, in the same radii. */
const CLOSEST: Record<SizeEntry['kind'], number> = {
  planet: 1.15,
  star: 1.15,
  orbits: 0.4,
  'black-hole': 4.5,
};
/** In front of the line, with the small ones on the left. */
const FRONT = { yaw: -Math.PI / 2, pitch: 0.09 };

export function sizePose(simulation: Simulation, entry: SizeEntry): CameraPose {
  const radii = entry === sizes.at(-1) ? WHOLE_LINE : DISTANCES[entry.kind];
  return { ...FRONT, distance: simulation.fitDistance(entry.radius * radii) };
}

/** How close the camera may come to an entry, km. */
export const closestTo = ({ kind, radius }: SizeEntry): number => radius * CLOSEST[kind];

/** The largest of all, from far enough to see its neighbours, km. */
export const LINE_ZOOM_KM = 40 * roomOf(sizes.at(-1)!);

/** Seconds between two neighbours in the line: long enough to feel the difference. */
const STEP_SECONDS = { shortest: 2.8, longest: 6 };
export const stepSeconds = (from: number, to: number, separation: number): number =>
  Math.min(
    STEP_SECONDS.longest,
    Math.max(STEP_SECONDS.shortest, 1.3 * farSeconds(from, to, separation)),
  );

/** The entry before or after another one, if any. */
export function neighbour(id: string, step: 1 | -1): SizeEntry | undefined {
  return sizes[sizes.findIndex((entry) => entry.id === id) + step];
}

/** Seconds that the tour stays at each entry. */
const STAY_SECONDS = 5;

/** Goes from one entry to the next larger one by itself. It waits while the clock is paused. */
export class SizeTour {
  playing = false;
  private stayed = 0;

  start(): void {
    this.playing = true;
    this.stayed = 0;
  }

  stop(): void {
    this.playing = false;
  }

  /** The entry to go on to, once it is time for it. */
  advance(simulation: Simulation, seconds: number): SizeEntry | null {
    const { rig, clock } = simulation;
    // Whoever takes the camera wants to look around.
    if (!sizeEntry(rig.focusId) || rig.steered) this.stop();
    if (!this.playing || !clock.playing || rig.flying) return null;
    this.stayed += seconds;
    if (this.stayed < STAY_SECONDS) return null;
    this.stayed = 0;
    const next = neighbour(rig.focusId, 1);
    if (!next) this.stop();
    return next ?? null;
  }
}
