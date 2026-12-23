import { type Camera, type PerspectiveCamera, Vector3 } from 'three';
import { MARKS_PER_CHARACTER } from '@/app/BodyViews.ts';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { characterPx } from '@/app/detail.ts';
import { DEG } from '@/core/constants.ts';
import { length, type Vec3 } from '@/core/math/vec3.ts';
import { cellSize } from '@/render/ascii/glyphAtlas.ts';

/** Label text metrics in CSS pixels; keep in step with `.label` in styles.css. */
export const LETTER_WIDTH = 7.3;
const LINE_HEIGHT = 16;
/** Places up to this far outside the canvas still count as on it, CSS pixels. */
const MARGIN = 20;

/** On the canvas, in CSS pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const point = new Vector3();

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * Puts HTML names on the character grid, over the scene. Within a frame, who comes first gets the
 * room. A name that nobody places is hidden.
 */
export class LabelBoard {
  width = 1;
  height = 1;
  /** Size of a mark, in which bodies are measured, in CSS pixels. */
  markPx = 1;
  /** CSS pixels per unit of slope, in the middle of the picture. */
  focalLength = 1;
  /** Names sit in rows and columns of this size, CSS pixels. */
  readonly cell = { width: 1, height: 1 };
  private camera: Camera | null = null;
  private readonly taken: Box[] = [];
  /** Names that something else says better in this frame. */
  private readonly claimed = new Set<string>();
  private shown = new Set<string>();
  private shownBefore = new Set<string>();

  constructor(private readonly labels: ReadonlyMap<string, HTMLElement>) {}

  /** Clears the board for a new frame. */
  begin(camera: Camera, size: { width: number; height: number }, pixelRatio: number): void {
    const cell = cellSize(characterPx(), pixelRatio);
    this.cell.width = cell.width / pixelRatio;
    this.cell.height = cell.height / pixelRatio;
    this.markPx = this.cell.height / MARKS_PER_CHARACTER;
    this.camera = camera;
    this.width = size.width;
    this.height = size.height;
    const { fov = FIELD_OF_VIEW } = camera as Partial<PerspectiveCamera>;
    this.focalLength = size.height / 2 / Math.tan((fov * DEG) / 2);
    this.taken.length = 0;
    this.claimed.clear();
    [this.shown, this.shownBefore] = [this.shownBefore, this.shown];
    this.shown.clear();
  }

  /** Hides the names that nobody placed in this frame. */
  finish(): void {
    for (const id of this.shownBefore) {
      const element = this.shown.has(id) ? undefined : this.labels.get(id);
      if (element) element.hidden = true;
    }
  }

  /** Where something is on the screen, from its place relative to the camera; null if it is not. */
  readonly project = (x: number, y: number, z: number): ScreenPoint | null => {
    if (!this.camera) return null;
    point.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    if (point.z >= 0) return null;
    const sx = this.width / 2 + (point.x / -point.z) * this.focalLength;
    const sy = this.height / 2 - (point.y / -point.z) * this.focalLength;
    const inside =
      sx > -MARGIN && sy > -MARGIN && sx < this.width + MARGIN && sy < this.height + MARGIN;
    return inside ? { x: sx, y: sy } : null;
  };

  /** Pixels for something this wide, over its distance: the average over the picture. */
  pixelsOf(slope: number): number {
    return (slope * this.height) / (FIELD_OF_VIEW * DEG);
  }

  /** Same for something at a place relative to the camera. */
  outlineOf(radius: number, at: Readonly<Vec3>): number {
    return this.pixelsOf(radius / length(at));
  }

  /** Changes what a name says. */
  write(id: string, text: string): void {
    const element = this.labels.get(id);
    if (element && element.textContent !== text) element.textContent = text;
  }

  /** Keeps a name off the board for the rest of the frame, because another one stands in for it. */
  claim(id: string): void {
    this.claimed.add(id);
  }

  /** Says where a click on a name leads, for names that change what they are about. */
  link(id: string, place: string | null): void {
    const element = this.labels.get(id);
    if (element && element.dataset.place !== (place ?? '')) element.dataset.place = place ?? '';
  }

  /** Length of what a name says, in CSS pixels. */
  widthOf(id: string): number {
    return (this.labels.get(id)?.textContent?.length ?? 0) * LETTER_WIDTH;
  }

  /** Slides a long name back in from the right edge of the screen. */
  slideIn(id: string, x: number): number {
    return Math.min(x, Math.max(4, this.width - this.widthOf(id) - 12));
  }

  /** Shows a name, unless another one is in the way. `required` ones do not care. */
  place(id: string, x: number, y: number, required = false): boolean {
    const element = this.labels.get(id);
    if (!element || this.claimed.has(id)) return false;
    const { width: cellWidth, height: cellHeight } = this.cell;
    const left = Math.round(x / cellWidth) * cellWidth;
    const top = Math.round((y - LINE_HEIGHT / 2) / cellHeight) * cellHeight;
    const right = left + this.widthOf(id) + 8;
    const box = { left, top, right, bottom: top + LINE_HEIGHT };
    if (!required && this.taken.some((other) => overlaps(box, other))) return false;
    this.taken.push(box);
    this.shown.add(id);
    if (element.hidden) element.hidden = false;
    element.style.transform = `translate(${left}px, ${top}px)`;
    return true;
  }
}
