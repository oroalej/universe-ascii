import { Group, LineSegments } from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { tripLineFragment, tripLineVertex } from '@/render/shaders/trip.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { drawTrip, type TripLine, unitFor } from '@/scene/tripMarks.ts';

/** Far more than any part of the trip ever needs. */
const MOST_POINTS = 4096;

/** Lines that are different in every frame. */
class Pen extends LineSegments<LiveGeometry<'position' | 'aColor'>, GlowMaterial> {
  constructor() {
    super(
      LiveGeometry.ofSize(MOST_POINTS, { position: 3, aColor: 3 }),
      new GlowMaterial({ vertexShader: tripLineVertex, fragmentShader: tripLineFragment }),
    );
    alwaysDrawn(this, 1);
  }

  /** @param unit km that count as one: the numbers would be too large for the graphics card otherwise */
  write(lines: readonly TripLine[], unit: number): void {
    const { position, aColor } = this.geometry.attributes;
    let used = 0;
    const put = (at: Readonly<Vec3>, [r, g, b]: Readonly<Vec3>, light: number): void => {
      position.setXYZ(used, at[0] / unit, at[1] / unit, at[2] / unit);
      aColor.setXYZ(used, r * light, g * light, b * light);
      used++;
    };
    for (const { points, color, light } of lines) {
      const last = points.length - 1;
      const lit = (i: number): number => light[0] + ((light[1] - light[0]) * i) / last;
      for (let i = 1; i <= last && used + 2 <= MOST_POINTS; i++) {
        put(points[i - 1], color, lit(i - 1));
        put(points[i], color, lit(i));
      }
    }
    this.visible = used > 0;
    // Among stars and galaxies nothing may cover the way.
    this.renderOrder = unit > 1 ? 40 : 1;
    this.material.depthTest = unit === 1;
    this.geometry.send(used);
  }
}

/** The road of the trip, the floor under the machines, and the ways that they really went. */
export class TripLines extends SceneLayer {
  readonly object = new Group();
  private readonly pen = new Pen();

  constructor(...from: ConstructorParameters<typeof SceneLayer>) {
    super(...from);
    this.object.add(this.pen);
  }

  update(): void {
    const { trip } = this.simulation;
    this.object.visible = trip.active;
    if (trip.active) this.pen.write(drawTrip(this.simulation).lines, unitFor(this.simulation));
  }
}
