import { LineSegments, Vector3 } from 'three';
import { collisionSpots } from '@/app/collisions/marks.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { addScaled, cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { mapLineFragment, mapLineVertex } from '@/render/shaders/stars.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Ends of lines that there is room for. */
const ROOM = 64;
/** Half the length of a tick, in marks of the picture. */
const TICK = 5;

/** Lines of a known length next to a collision. Their names come from `CollisionNames`. */
export class CollisionScales extends SceneLayer {
  readonly object = alwaysDrawn(
    new LineSegments(
      LiveGeometry.ofSize(ROOM, { position: 3, aLight: 1 }),
      new OverlayMaterial({
        vertexShader: mapLineVertex,
        fragmentShader: mapLineFragment,
        uniforms: { uStrength: 1, uColor: new Vector3(0.75, 0.82, 0.9) },
      }),
    ),
    7,
  );

  constructor(simulation: Simulation) {
    super(simulation);
  }

  update(): void {
    const view = this.simulation.collisionView;
    const scales = view && this.settings.toggles.labels ? collisionSpots(view).scales : [];
    this.object.visible = scales.length > 0;
    if (!view || scales.length === 0) return;
    const { geometry } = this.object;
    const { position, aLight } = geometry.attributes;
    let count = 0;
    const line = (from: Vec3, to: Vec3, light: number) => {
      for (const at of [from, to]) {
        if (count >= ROOM) return;
        position.setXYZ(count, ...at);
        aLight.setX(count++, light);
      }
    };
    for (const { from, to, ticks, strength } of scales) {
      const [a, b] = [view.seen(from), view.seen(to)];
      line(a, b, strength);
      const way = sub([0, 0, 0], b, a);
      const aside = normalize([0, 0, 0], cross([0, 0, 0], way, a));
      for (const place of [from, ...ticks.map(({ at }) => at)]) {
        const at = view.seen(place);
        const half = TICK * view.markAngle * Math.hypot(...at);
        line(
          addScaled([0, 0, 0], at, aside, -half),
          addScaled([0, 0, 0], at, aside, half),
          strength,
        );
      }
    }
    geometry.send(count);
  }
}
