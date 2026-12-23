import { BufferGeometry, Group, Mesh, Vector4 } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visitorInView } from '@/app/visitors.ts';
import { dayBlur } from '@/app/weather.ts';
import { moonsOf } from '@/core/bodies/index.ts';
import { longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, identity } from '@/core/math/mat3.ts';
import { addScaled, distance, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlanetRings } from '@/scene/PlanetRings.ts';
import { shapeGeometry } from '@/scene/shapes.ts';
import { sphereFor, unitSphere } from '@/scene/spheres.ts';
import { approach, createWeather, type Weather } from '@/scene/weather.ts';

/** Below this size on screen a body is a dot, and eclipses and maps cannot be seen. */
const DETAIL_PIXELS = 3;
/** A body gets its measured shape once its radius takes up this many marks. A dot takes up 0.75. */
const SHAPE_PIXELS = 1;
/** Speckles on the ground are as fine for the size of a body as on comet 67P, which reaches so many km. */
const GRAIN = 2.62;
/** The first power stations for street lighting opened in London and New York in 1882. */
const FIRST_CITY_LIGHTS = calendarToTdb(1882, 1, 1);
/** Sunlight bent through Earth's atmosphere turns the eclipsed Moon copper red. */
const COPPER = [0.24, 0.07, 0.03] as const;
/** Fills the uniform array with the moons or planet that could cast a shadow here. */
function updateOccluders(simulation: Simulation, view: BodyView, sun: Vec3, out: Vector4[]): void {
  const { body } = view;
  const neighbours = [...moonsOf(body.id)];
  if (body.kind === 'moon' && body.parent) {
    const parent = simulation.views.get(body.parent);
    if (parent) neighbours.push(parent.body);
  }
  const sunDistance = distance(sun, view.position);
  const candidates = neighbours
    .map((neighbour) => simulation.views.get(neighbour.id))
    .filter((other): other is BodyView => other?.available ?? false)
    .map((other) => {
      const offset = sub([0, 0, 0], other.position, view.position);
      const range = Math.hypot(...offset);
      // The shadow that arrives now left the other body a moment ago, when it was further back.
      const state = simulation.snapshot.get(other.body.id);
      const moved = apply([0, 0, 0], ICRF_TO_ECLIPTIC, state?.velocity ?? [0, 0, 0]);
      addScaled(offset, offset, moved, -range / SPEED_OF_LIGHT_KMS);
      return {
        offset,
        radius: other.body.radius.mean,
        range,
        sunward: distance(other.position, sun),
      };
    })
    .filter((c) => c.sunward < sunDistance)
    .sort((a, b) => b.radius / b.range - a.radius / a.range);
  out.forEach((slot, i) => {
    const c = candidates[i];
    if (c) slot.set(c.offset[0], c.offset[1], c.offset[2], c.radius);
    else slot.set(0, 0, 0, 0);
  });
}

/** A planet, a moon or a smaller body, with its weather and its rings. */
export class BodyMesh extends SceneLayer {
  private readonly view: BodyView;
  private readonly weather: Weather | null;
  private readonly ground: Mesh<BufferGeometry, BodyMaterial>;
  private readonly rings: PlanetRings | null;
  readonly object = new Group();
  private axes = identity();
  private shape: BufferGeometry | null = null;

  constructor(simulation: Simulation, id: string) {
    super(simulation);
    const view = simulation.views.get(id);
    if (!view) throw new Error(`Unknown body ${id}`);
    const { appearance } = view.body;
    this.view = view;
    this.weather = createWeather(id);
    const umbra = id === 'moon' ? COPPER : undefined;
    const material = new BodyMaterial(appearance, umbra, this.weather);
    this.ground = handPlaced(new Mesh<BufferGeometry, BodyMaterial>(unitSphere, material));
    this.object.add(this.ground);
    this.rings = appearance.rings ? new PlanetRings(appearance.rings) : null;
    if (this.rings) this.object.add(this.rings);
  }

  update({ delta }: FrameState): void {
    const { simulation, view, ground, rings } = this;
    const sun = simulation.views.get('sun');
    if (!sun) return;
    ground.visible = view.presence > 0;
    if (ground.visible) this.updateGround(sun, delta);
    rings?.show(view, this.axes, sun);
  }

  private updateGround(sun: BodyView, delta: number): void {
    const { simulation, view, ground, weather } = this;
    const { id, appearance, radius } = view.body;
    const { material } = ground;
    const { tdb } = simulation.snapshot;
    if (!Number.isNaN(tdb)) this.axes = bodyAxes(view.body, tdb);

    const samples = view.pixels * simulation.views.samplesPerMark;
    // Before the camera gets there, but not for a dot far away.
    const near = view.pixels > SHAPE_PIXELS || id === simulation.rig.focusId;
    if (appearance.shape && !this.shape && (near || id === visitorInView(simulation))) {
      this.shape = shapeGeometry(appearance.shape, appearance.shapeSteps);
    }
    const { shape } = this;
    if (!shape) ground.geometry = sphereFor(samples);
    else if (ground.geometry !== shape) {
      ground.geometry = shape;
      material.defines.MEASURED_SHAPE = '';
      material.needsUpdate = true;
    }
    // A measured shape is in km already, the sphere has a radius of 1.
    const size = scale([0, 0, 0], shape ? [1, 1, 1] : semiAxes(radius), view.enlargement);
    place(ground, this.axes, size, view.local);

    const { uniforms } = material;
    const toSun = sub([0, 0, 0], sun.position, view.position);
    const sunInside = applyTranspose([0, 0, 0], this.axes, toSun);
    material.set({
      uSunPosition: toSun,
      uSunBody: normalize(sunInside, sunInside),
      uSunRadius: sun.body.radius.mean,
      uRadii: size,
      uGrain: GRAIN / longestRadius(radius),
      uShadowScale: 1 / view.enlargement,
      uPresence: view.presence,
    });
    if (view.pixels < DETAIL_PIXELS) {
      for (const slot of uniforms.uOccluders.value) slot.set(0, 0, 0, 0);
      return;
    }

    const { toggles } = this.settings;
    const uDayMean = approach(uniforms.uDayMean.value, dayBlur(simulation, id), delta);
    material.set({
      uDayMean,
      uCityLights: tdb >= FIRST_CITY_LIGHTS ? 1 : 0,
      uCloudCover: toggles.clouds ? 1 : 0,
    });
    weather?.update(simulation, delta);
    updateOccluders(simulation, view, sun.position, uniforms.uOccluders.value);
    material.showSurface(appearance.texture, samples, !toggles.strongColors);
    material.show('night', appearance.nightTexture);
    material.show('relief', appearance.reliefTexture);
    material.show('clouds', appearance.cloudTexture);
    const { rings } = appearance;
    if (rings && material.show('rings', rings.texture)) {
      const { innerRadius, outerRadius } = rings;
      material.set({
        uRingRadii: [innerRadius * view.enlargement, outerRadius * view.enlargement],
      });
    }
  }
}
