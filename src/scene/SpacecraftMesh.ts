import { Group, Mesh, SphereGeometry, Vector3 } from 'three';
import { attitudeOf } from '@/app/attitude.ts';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { dot, normalize, sub } from '@/core/math/vec3.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import {
  spacecraftDotFragment,
  spacecraftFragment,
  spacecraftVertex,
} from '@/render/shaders/spacecraft.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { createSpacecraft } from '@/scene/spacecraftModels.ts';

/** Radius on screen, in marks, below which a model would only be a smudge. */
const MODEL_PIXELS = 3;
const KM_PER_METRE = 1e-3;
const dotGeometry = new SphereGeometry(1, 12, 8);

const createHullMaterial = ({ spacecraft }: BodyDefinition) =>
  new SceneMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftFragment,
    vertexColors: true,
    uniforms: {
      uSun: new Vector3(),
      uUp: new Vector3(),
      uSunlight: 1,
      uEarthlight: 1,
      // Far from the Earth, only starlight reaches the shaded side, such as the mirror of Webb.
      uFill: spacecraft?.realm === 'earth' ? 0.13 : 0.3,
      uLamp: 0,
      uPresence: 1,
    },
  });

const createDotMaterial = ({ appearance }: BodyDefinition) =>
  new SceneMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftDotFragment,
    vertexColors: true,
    uniforms: { uColor: new Vector3(...appearance.color), uStrength: 1 },
  });

/** A spacecraft: a dot from afar, and a simple model up close. */
export class SpacecraftMesh extends SceneLayer {
  private readonly view: BodyView;
  private readonly material: ReturnType<typeof createHullMaterial>;
  private readonly model = handPlaced(new Group());
  /** Solar panels that turn towards the Sun, if it has any. */
  private readonly wings: Mesh | null;
  private readonly dot: Mesh<SphereGeometry, ReturnType<typeof createDotMaterial>>;
  readonly object = new Group();

  constructor(simulation: Simulation, id: string) {
    super(simulation);
    const view = simulation.views.get(id);
    if (!view) throw new Error(`Unknown body ${id}`);
    const { body } = view;
    this.view = view;
    const { hull, panels } = createSpacecraft(body);
    this.material = createHullMaterial(body);
    this.model.add(alwaysDrawn(new Mesh(hull, this.material)));
    this.wings = panels && alwaysDrawn(new Mesh(panels, this.material));
    if (this.wings) this.model.add(this.wings);
    this.dot = alwaysDrawn(new Mesh(dotGeometry, createDotMaterial(body)));
    this.object.add(this.model, this.dot);
  }

  update(): void {
    const { simulation, view, model, wings, material, dot: marker } = this;
    const strength = view.presence * view.steady;
    const sun = simulation.views.get('sun');
    const earth = simulation.views.get('earth');
    model.visible = marker.visible = false;
    // A trip draws its own, in more detail.
    if (strength === 0 || !sun || !earth || simulation.trip.active) return;

    const { position, local, enlargement } = view;
    const sunlight = sunlitFraction(
      position,
      sun.position,
      sun.body.radius.mean,
      earth.position,
      earth.body.radius.mean,
    );
    if (view.pixels < MODEL_PIXELS) {
      marker.visible = true;
      marker.position.set(...local);
      marker.scale.setScalar(view.drawRadius);
      marker.material.set({ uStrength: strength * (0.6 + 0.6 * sunlight) });
      return;
    }

    const m = attitudeOf(simulation, view.body);
    if (!m) return;
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.position, position));
    model.visible = true;
    place(model, m, KM_PER_METRE * enlargement, local);
    const sunInside = applyTranspose([0, 0, 0], m, toSun);
    if (wings) wings.rotation.y = Math.atan2(sunInside[0], sunInside[2]);

    const up = normalize([0, 0, 0], sub([0, 0, 0], position, earth.position));
    const near = view.body.spacecraft?.realm === 'earth';
    material.set({
      uSun: toSun,
      uUp: up,
      uSunlight: sunlight,
      uEarthlight: near ? Math.max(0, dot(up, toSun)) : 0,
      uPresence: strength,
    });
  }
}
