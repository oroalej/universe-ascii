import { attitudeOf } from '@/app/attitude.ts';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { dot, normalize, sub } from '@/core/math/vec3.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import { CraftModel } from '@/scene/CraftModel.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { createSpacecraft } from '@/scene/spacecraftModels.ts';

/** A satellite, a telescope or a probe of today. */
export class SpacecraftMesh extends SceneLayer {
  private readonly view: BodyView;
  private readonly craft: CraftModel;

  constructor(simulation: Simulation, id: string) {
    super(simulation);
    const view = simulation.views.get(id);
    if (!view) throw new Error(`Unknown body ${id}`);
    const { body } = view;
    this.view = view;
    // Far from the Earth, only starlight reaches the shaded side, such as the mirror of Webb.
    const fill = body.spacecraft?.realm === 'earth' ? 0.13 : 0.3;
    this.craft = new CraftModel(createSpacecraft(body), body.appearance.color, fill);
  }

  get object() {
    return this.craft.object;
  }

  update(): void {
    const { simulation, view, craft } = this;
    const strength = view.presence * view.steady;
    const sun = simulation.views.get('sun');
    const earth = simulation.views.get('earth');
    // A trip draws its own, in more detail.
    if (strength === 0 || !sun || !earth || simulation.trip.active) return craft.show(null);

    const { position, local, enlargement, drawRadius, pixels } = view;
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.position, position));
    const up = normalize([0, 0, 0], sub([0, 0, 0], position, earth.position));
    const near = view.body.spacecraft?.realm === 'earth';
    craft.show({
      ...{ local, enlargement, drawRadius, pixels, toSun, up, strength },
      axes: attitudeOf(simulation, view.body),
      sunlight: sunlitFraction(
        position,
        sun.position,
        sun.body.radius.mean,
        earth.position,
        earth.body.radius.mean,
      ),
      earthlight: near ? Math.max(0, dot(up, toSun)) : 0,
    });
  }
}
