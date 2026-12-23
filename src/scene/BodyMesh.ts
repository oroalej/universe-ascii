import { BufferGeometry, Group, Mesh, Vector4 } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { dayBlur } from '@/app/weather.ts';
import { moonsOf } from '@/core/bodies/index.ts';
import { longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, identity } from '@/core/math/mat3.ts';
import { add, addScaled, distance, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { GroundPatch } from '@/scene/GroundPatch.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlanetRings } from '@/scene/PlanetRings.ts';
import { shapeGeometry } from '@/scene/shapes.ts';
import { SiteGround } from '@/scene/SiteGround.ts';
import { sphereFor, unitSphere } from '@/scene/spheres.ts';
import { airStrength, marsCloseUp, seenFromMars } from '@/scene/MissionAir.ts';
import { stirredSea } from '@/scene/stirredSea.ts';
import { approach, createWeather, type Weather } from '@/scene/weather.ts';

/** Below this size on screen a body is a dot, and eclipses and maps cannot be seen. */
const DETAIL_PIXELS = 3;
/** Speckles on the ground are as fine for the size of a body as on comet 67P, which reaches so many km. */
const GRAIN = 2.62;
/** The first power stations for street lighting opened in London and New York in 1882. */
const FIRST_CITY_LIGHTS = calendarToTdb(1882, 1, 1);
/** Heights in radii at which a map begins to lose its colours, and over which it does. */
const PLAIN = { from: 0.45, over: 0.35 };
/** Radius on the screen from which the measured shape of a comet gets made-up details, marks. */
const ROUGH_PIXELS = 6;
/** Waves are drawn below this height, radii, and are gone at twice that. */
const SEA_BELOW = 0.0004;
/** How bright the edge of a body with air is. */
const AIR = 0.7;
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
  /** Made when the camera first comes close to the ground. */
  private patch: GroundPatch | null = null;
  /** For the Moon: the hills around the landing place of Starship. Made when its story is first shown. */
  private hills: SiteGround | null = null;
  /** For Mars close up: see `marsCloseUp`. */
  private readonly mars = { uMars: { value: [0, 0] }, uMarsEye: { value: [0, 0, 0] } };
  private visited = false;

  constructor(simulation: Simulation, id: string) {
    super(simulation);
    const view = simulation.views.get(id);
    if (!view) throw new Error(`Unknown body ${id}`);
    const { appearance } = view.body;
    this.view = view;
    this.weather = createWeather(id);
    const umbra = id === 'moon' ? COPPER : undefined;
    const material = new BodyMaterial(appearance, umbra, this.weather);
    if (id === 'mars') Object.assign(material.uniforms, this.mars);
    this.ground = handPlaced(new Mesh<BufferGeometry, BodyMaterial>(unitSphere, material));
    this.object.add(this.ground);
    this.rings = appearance.rings ? new PlanetRings(appearance.rings) : null;
    if (this.rings) this.object.add(this.rings);
  }

  update({ delta, elapsed }: FrameState): void {
    const { simulation, view, ground, rings } = this;
    const sun = simulation.views.get('sun');
    if (!sun) return;
    ground.visible = view.presence > 0;
    this.hills?.hide();
    if (ground.visible) this.updateGround(sun, delta, elapsed);
    rings?.show(view, this.axes, sun);
    if (rings?.visible) rings.material.set({ uPresence: view.presence * seenFromMars(simulation) });
  }

  /** Whether the hills are in view, so that the ball is not needed. */
  private showHills(mission: string): boolean {
    const { axes, ground, simulation, view } = this;
    const { active, story } = simulation.mission;
    if (!this.hills) {
      // Without its story no camera gets low enough to tell them from the ball.
      if (!active || story.id !== mission) return false;
      this.hills = new SiteGround(view.body, ground.material);
      this.object.add(this.hills.object);
    }
    return this.hills.show(view.local, axes);
  }

  private isNear(): boolean {
    const { local, enlargement, body } = this.view;
    // The cloud tops of Jupiter keep their colours next to a plume.
    if (this.simulation.collision.active) return false;
    return enlargement === 1 && GroundPatch.fits(local, this.axes, semiAxes(body.radius));
  }

  /** What changes for a camera next to a craft in a mission. */
  private closeLook(near: boolean) {
    const { simulation, view } = this;
    const { appearance, radius } = view.body;
    // All that comes with the ground of Mars close up goes by the height of the camera, however far away the craft is.
    const closeUp = this.mars.uMars.value[0];
    const { fromAfar } = simulation.missionCamera;
    const beside = closeUp > 0 || fromAfar < 0.5;
    const byCraft = Math.min(1, Math.max(0, (0.7 - fromAfar) / 0.4));
    const place = applyTranspose([0, 0, 0], this.axes, view.local);
    const radii = semiAxes(radius);
    // In radii, above the flattened ground.
    const height = Math.hypot(...place.map((value, i) => value / radii[i])) - 1;
    const plain = near
      ? 1
      : beside
        ? Math.min(1, Math.max(0, (PLAIN.from - height) / PLAIN.over))
        : 0;
    return {
      // Over the night side there is not much else to see.
      uNightLight: 0.022 + 0.178 * (closeUp > 0 ? Math.max(closeUp, byCraft) : beside ? 1 : 0),
      uPlain: appearance.site?.texture ? 0 : 0.85 * plain,
      uMoon: beside && view.body.id === 'moon' ? 1 : 0,
      // Close to a craft the air is drawn by itself.
      uAtmosphereStrength: appearance.atmosphere ? AIR * (beside ? 1 - airStrength(height) : 1) : 0,
      // Waves are only as large as a sample from this low.
      uSea: beside ? Math.min(1, Math.max(0, 2 - height / SEA_BELOW)) : 0,
      uRough: appearance.shape && view.body.kind === 'comet' && view.pixels > ROUGH_PIXELS ? 1 : 0,
    };
  }

  /** Tells the sea where a capsule has fallen into it, and where the wind of helicopters blows on it. */
  private stir(seen: boolean, elapsed: number): void {
    const { uStir, uStirRadius } = this.ground.material.uniforms;
    const sea = seen ? stirredSea(this.simulation, elapsed) : null;
    for (const slot of uStir.value) slot.w = 0;
    if (!sea) return;
    const { local, axes } = sea.view;
    uStirRadius.value = sea.radius;
    uStir.value[0].set(...local, sea.age);
    sea.wash.forEach(([east, north, strength], i) => {
      const at = apply([0, 0, 0], axes!, [0, east * 1e-3, north * 1e-3]);
      uStir.value[i + 1].set(...add(at, at, local), strength);
    });
  }

  private updateGround(sun: BodyView, delta: number, elapsed: number): void {
    const { simulation, view, ground, weather } = this;
    const { id, appearance, radius } = view.body;
    const { material } = ground;
    const { tdb } = simulation.snapshot;
    if (!Number.isNaN(tdb)) this.axes = bodyAxes(view.body, tdb);

    const samples = view.pixels * simulation.views.samplesPerMark;
    // A dot needs no shape of its own, so that is only loaded for whoever comes closer.
    if (view.pixels >= DETAIL_PIXELS || this.settings.focusId === id) this.visited = true;
    const shape = this.visited && appearance.shape ? shapeGeometry(appearance.shape) : null;
    // Only one ground is drawn: the hills where they are, or else the patch or the ball.
    const hilly = appearance.hills !== undefined && this.showHills(appearance.hills);
    ground.visible = !hilly;
    const near = !shape && !hilly && this.isNear();
    if (near) {
      this.patch ??= new GroundPatch(semiAxes(radius), appearance.site);
      material.show('site', appearance.site?.texture);
      if (appearance.site?.rivers) material.showRivers();
      this.patch.follow(view.local, this.axes, semiAxes(radius));
      ground.geometry = this.patch;
    } else if (!shape) ground.geometry = sphereFor(samples);
    else if (ground.geometry !== shape) {
      ground.geometry = shape;
      material.defines.MEASURED_SHAPE = '';
      material.needsUpdate = true;
    }
    if (id === 'mars') {
      const { uMars, uMarsEye } = marsCloseUp(simulation);
      this.mars.uMars.value = uMars;
      this.mars.uMarsEye.value = uMarsEye;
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
      uClose: near ? 1 : 0,
      ...this.closeLook(near),
      uTime: elapsed % 3600,
    });
    if (id === 'earth') this.stir(uniforms.uSea.value > 0, elapsed);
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
