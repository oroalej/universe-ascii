import { type BufferGeometry, DoubleSide, Group, LineSegments, Mesh } from 'three';
import { addScaled, cross, length, lerp, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { strokeFragment, strokeVertex } from '@/render/shaders/lines.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

export interface Stroke {
  color: Readonly<Vec3>;
  /** Brightness, for all of it or for each point. */
  light: number | ((index: number) => number);
  /** CSS pixels. Without it, the line is as thin as can be. */
  width?: number;
  /** Leaves out every other piece between two points. */
  dashed?: boolean;
}

/** Filled anew for each piece, of which there are thousands in a frame. */
const [along, middle, side, corner]: Vec3[] = [0, 1, 2, 3].map(() => [0, 0, 0]);

/**
 * Lines that are drawn anew in every frame, from places relative to the camera in km. That keeps them exact next to
 * something small on a path of millions of km.
 */
export class Strokes extends Group {
  private readonly thin: LineSegments<LiveGeometry<'position' | 'aColor'>, GlowMaterial>;
  private readonly wide: Mesh<BufferGeometry, GlowMaterial>;
  private readonly corners: LiveGeometry<'position' | 'aColor'>;
  private readonly used = { thin: 0, wide: 0 };
  private pixel = 1e-3;
  private unit = 1;

  /** @param most pieces of either kind */
  constructor(
    private readonly most: { thin: number; wide: number },
    order = 1,
  ) {
    super();
    const look = { vertexShader: strokeVertex, fragmentShader: strokeFragment };
    const material = new GlowMaterial({ ...look, side: DoubleSide });
    const sizes = { position: 3, aColor: 3 };
    this.thin = new LineSegments(LiveGeometry.ofSize(most.thin * 2, sizes), material);
    const index = Array.from({ length: most.wide }, (_, i) => i * 4).flatMap((i) => [
      ...[i, i + 1, i + 2],
      ...[i + 2, i + 1, i + 3],
    ]);
    this.corners = LiveGeometry.ofSize(most.wide * 4, sizes, index);
    this.wide = new Mesh(this.corners, material);
    this.add(alwaysDrawn(this.thin, order), alwaysDrawn(this.wide, order));
  }

  /** The angle that a CSS pixel covers. */
  get pixelAngle(): number {
    return this.pixel;
  }

  /**
   * @param pixel the angle that a CSS pixel covers
   * @param unit km that count as one for the graphics card, which cannot multiply the distances of galaxies in km.
   * Everything then looks the same, but only stands in front of what is further away where this is 1.
   */
  begin(pixel: number, unit = 1): void {
    this.pixel = pixel;
    this.unit = unit;
    this.used.thin = this.used.wide = 0;
  }

  piece(
    from: Readonly<Vec3>,
    to: Readonly<Vec3>,
    color: Readonly<Vec3>,
    [start, end]: readonly [start: number, end: number],
    width = 0,
  ): void {
    if (start <= 0 && end <= 0) return;
    const { thin, corners, used, most, unit } = this;
    if (width === 0) {
      if (used.thin >= most.thin) return;
      const { position, aColor } = thin.geometry.attributes;
      const at = 2 * used.thin++;
      position.setXYZ(at, from[0] / unit, from[1] / unit, from[2] / unit);
      position.setXYZ(at + 1, to[0] / unit, to[1] / unit, to[2] / unit);
      aColor.setXYZ(at, color[0] * start, color[1] * start, color[2] * start);
      aColor.setXYZ(at + 1, color[0] * end, color[1] * end, color[2] * end);
      return;
    }
    if (used.wide >= most.wide) return;
    const { position, aColor } = corners.attributes;
    const at = 4 * used.wide++;
    cross(side, sub(along, to, from), lerp(middle, from, to, 0.5));
    normalize(side, side);
    for (let i = 0; i < 4; i++) {
      const place = i < 2 ? from : to;
      const light = i < 2 ? start : end;
      const half = (i % 2 ? 0.5 : -0.5) * width * this.pixel * length(place);
      addScaled(corner, place, side, half);
      position.setXYZ(at + i, corner[0] / unit, corner[1] / unit, corner[2] / unit);
      aColor.setXYZ(at + i, color[0] * light, color[1] * light, color[2] * light);
    }
  }

  /** A line through points. */
  through(points: readonly Readonly<Vec3>[], { color, light, width, dashed }: Stroke): void {
    const lightAt = typeof light === 'number' ? () => light : light;
    for (let i = 1; i < points.length; i++) {
      if (dashed && i % 2 === 0) continue;
      this.piece(points[i - 1], points[i], color, [lightAt(i - 1), lightAt(i)], width);
    }
  }

  /** An arrow whose head keeps its size on the screen. */
  arrow(from: Readonly<Vec3>, to: Readonly<Vec3>, stroke: Stroke, head = 9): void {
    this.through([from, to], stroke);
    const along: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const size = Math.min(0.45 * length(along), head * this.pixel * length(to));
    normalize(along, along);
    const side = normalize([0, 0, 0], cross([0, 0, 0], along, to));
    for (const sign of [-0.55, 0.55]) {
      const back = addScaled([0, 0, 0], to, along, -size);
      this.through([to, addScaled(back, back, side, sign * size)], stroke);
    }
  }

  finish(): void {
    const { thin, wide, corners, used } = this;
    thin.visible = used.thin > 0;
    wide.visible = used.wide > 0;
    if (thin.visible) thin.geometry.send(used.thin * 2);
    if (wide.visible) {
      corners.send(used.wide * 4);
      corners.setDrawRange(0, used.wide * 6);
    }
  }
}
