import {
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type IUniform,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  Points,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import {
  type ActiveMoon,
  enceladusActivity,
  pastPlanet,
  plumeStrength,
  sunFrom,
  tritonSunLatitude,
} from '@/app/plumes.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { dot, scale, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import {
  flightSeconds,
  groundFrame,
  launchSpeed,
  leaning,
  pullOf,
} from '@/core/plumes/ballistics.ts';
import { geysers, grainSpeeds } from '@/core/plumes/enceladus.ts';
import { hotSpotLight, hotSpots, plumes, plumesAt } from '@/core/plumes/io.ts';
import { CLOUD_KM, COLUMN_KM, darkPlumes, tritonState, WIND_KMS } from '@/core/plumes/triton.ts';
import {
  cloudFragment,
  cloudVertex,
  columnFragment,
  columnVertex,
  geyserVertex,
  hotSpotVertex,
  ioVertex,
  MOST_PLUMES,
  puffFragment,
} from '@/render/shaders/plumes.ts';
import { spread } from '@/scene/grains.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Grains for each plume on Io. */
const IO_GRAINS = 900;
/** Grains in the jets of Enceladus together, and around each of them. */
const JET_GRAINS = 9000;
const VEIL_GRAINS = 30;
/** Simulated seconds per second at which the grains still move at their true speed. */
const FASTEST: Record<ActiveMoon, number> = { io: 120, enceladus: 600, triton: 1200 };

const createPuffMaterial = <U extends object>(vertexShader: string, own: U) =>
  new GlowMaterial({
    vertexShader,
    fragmentShader: puffFragment,
    uniforms: { uSun: new Vector3(1, 0, 0), uHalfHeight: 1, uLight: 0, ...own },
  });

/** Grains that shine in the light of the Sun. Their shader knows how they fly. */
class Puffs<U extends object> extends Points<
  BufferGeometry,
  ReturnType<typeof createPuffMaterial<U>>
> {
  constructor(geometry: BufferGeometry, vertexShader: string, own: U) {
    super(geometry, createPuffMaterial(vertexShader, own));
    handPlaced(this, 2);
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    const { height } = renderer.getRenderTarget() ?? renderer.domElement;
    (this.material.uniforms.uHalfHeight as IUniform<number>).value = height / 2;
  }
}

/** Random numbers for a grain, different for each `which`. */
const random = (grain: number, which: number): number =>
  spread((grain * 7 + which * 1733) % 5200, (grain + which) % 3);
/** Around 0, mostly between -1 and 1. */
const bell = (grain: number, which: number): number =>
  random(grain, which) + random(grain, which + 1) + random(grain, which + 2) - 1.5;

const onUnitBall = ({ radius }: BodyDefinition, ground: Vec3): number[] =>
  ground.map((value) => value / radius.mean);

function createIoPlumes(io: BodyDefinition) {
  const [vents, ups, seeds, indices]: number[][] = [[], [], [], []];
  /** Streams of grains that leave the vent side by side, which show as threads. */
  const THREADS = 26;
  plumes.forEach((plume, index) => {
    const { ground, up } = groundFrame(io.radius, plume);
    const vent = onUnitBall(io, ground);
    for (let i = 0; i < IO_GRAINS; i++) {
      const grain = index * IO_GRAINS + i;
      const loose = i % 3 === 0;
      const thread = Math.floor(random(grain, 1) * THREADS) + index * THREADS;
      // Giants open out like an umbrella. The others have a dense column in the middle.
      const share = loose ? random(grain, 2) : random(thread, 3);
      const lean = 54 * DEG * share ** (plume.giant ? 0.55 : 0.85) + bell(grain, 4) * 0.03;
      const way = (loose ? random(grain, 5) : (thread % THREADS) / THREADS) * TAU;
      vents.push(...vent);
      ups.push(...up);
      seeds.push(
        ...[Math.max(0.005, lean), way + bell(grain, 6) * 0.09, random(grain, 7)],
        loose ? 0.24 : 0.09,
      );
      indices.push(index);
    }
  });
  return new Puffs(
    geometryOf({
      position: [vents, 3],
      aUp: [ups, 3],
      aSeed: [seeds, 4],
      aPlume: [indices, 1],
    }),
    ioVertex,
    {
      uPlumes: Array.from({ length: MOST_PLUMES }, () => new Vector4()),
      uFlights: new Array<number>(MOST_PLUMES).fill(0),
    },
  );
}

function createHotSpots(io: BodyDefinition) {
  const places = hotSpots.flatMap((spot) => onUnitBall(io, groundFrame(io.radius, spot).ground));
  const lights = hotSpots.map(() => 0);
  return new Puffs(geometryOf({ position: [places, 3], aLight: [lights, 1] }), hotSpotVertex, {});
}

function createGeysers(enceladus: BodyDefinition) {
  const [vents, ups, leans, seeds]: number[][] = [[], [], [], []];
  const pull = pullOf(enceladus);
  // A few outshine the rest.
  const shares = geysers.map((_, index) => 0.06 + random(index, 23) ** 5);
  const total = shares.reduce((sum, share) => sum + share, 0);
  let grain = 0;
  geysers.forEach((geyser, index) => {
    const frame = groundFrame(enceladus.radius, geyser);
    const vent = onUnitBall(enceladus, frame.ground);
    /** Grains that leave within some degrees of a direction. */
    const add = (count: number, zenith: number, width: number, light: number) => {
      const lean = leaning(frame, zenith, geyser.azimuth);
      for (const speed of grainSpeeds(pull, count)) {
        grain++;
        const off = leaning(frame, 90, random(grain, 1) * 360);
        const turn = Math.tan(bell(grain, 2) * width * DEG);
        const direction = lean.map((value, axis) => value + off[axis] * turn);
        const size = Math.hypot(...direction);
        vents.push(...vent);
        ups.push(...frame.up);
        leans.push(...direction.map((value) => value / size));
        seeds.push(speed, random(grain, 5), light);
      }
    };
    // Narrow jets, in a veil that comes out of the whole crack.
    add(Math.round((JET_GRAINS * shares[index]) / total), geyser.zenith, 1.6, 0.2);
    add(VEIL_GRAINS, 0.4 * geyser.zenith, 14, 0.045);
  });
  return new Puffs(
    geometryOf({
      position: [vents, 3],
      aUp: [ups, 3],
      aLean: [leans, 3],
      aSeed: [seeds, 3],
    }),
    geyserVertex,
    { uTime: 0 },
  );
}

/** Runs from 0 to 1 along x. */
const ribbon = new PlaneGeometry(1, 2, 60, 8).translate(0.5, 0, 0);
const pipe = new CylinderGeometry(1, 1.4, 1, 10, 1, true).translate(0, 0.5, 0);

const createSmokeMaterial = (
  vertexShader: string,
  fragmentShader: string,
  { up, east, seed, unit }: { up: Vec3; east: Vec3; seed: number; unit: number },
  shadow: number,
) =>
  new SceneMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      ...{ uUp: new Vector3(...up), uEast: new Vector3(...east), uSun: new Vector3(1, 0, 0) },
      ...{ uStrength: 0, uDrift: 0, uSeed: seed },
      ...{ uLength: CLOUD_KM / unit, uHeight: COLUMN_KM.height / unit },
      ...{ uWidth: COLUMN_KM.radius / unit, uShadow: shadow },
    },
    ...{ blending: NormalBlending, side: DoubleSide, transparent: true, depthWrite: false },
    forceSinglePass: true,
  });

type Smoke = Mesh<BufferGeometry, ReturnType<typeof createSmokeMaterial>>;

/** A dark column on Triton, the cloud that the wind draws out of it, and the shadow of that cloud. */
function createSmoke({ radius }: BodyDefinition, index: number): Smoke[] {
  const { up, east } = groundFrame(radius, darkPlumes[index]);
  const shared = { up, east, seed: 3.1 + index * 5.7, unit: radius.mean };
  const cloud = (shadow: number) => createSmokeMaterial(cloudVertex, cloudFragment, shared, shadow);
  return [
    handPlaced(new Mesh(ribbon, cloud(1)), 1),
    handPlaced(new Mesh(pipe, createSmokeMaterial(columnVertex, columnFragment, shared, 0)), 1.1),
    handPlaced(new Mesh(ribbon, cloud(0)), 1.2),
  ];
}

/** What one moon throws out. Its parts stand on the axes that turn with the moon. */
abstract class MoonActivity extends SceneLayer {
  readonly object = new Group();
  protected readonly body: BodyDefinition;
  private readonly moon: ActiveMoon;

  constructor(simulation: Simulation, moon: ActiveMoon) {
    super(simulation);
    this.moon = moon;
    this.body = bodyById(moon)!;
  }

  update({ delta }: FrameState): void {
    const { simulation, object, moon } = this;
    const { toggles, motion } = this.settings;
    const shown = toggles.skyLights && motion === null && !Number.isNaN(simulation.snapshot.tdb);
    const strength = shown ? plumeStrength(simulation, moon) : 0;
    object.visible = strength > 0 && this.isActive();
    if (!object.visible) return;
    this.show(strength, this.passing(delta));
    const { body, local, enlargement } = simulation.views.get(moon)!;
    const axes = bodyAxes(body, simulation.snapshot.tdb);
    // One unit is the mean radius of the moon.
    for (const part of object.children) place(part, axes, body.radius.mean * enlargement, local);
  }

  protected isActive(): boolean {
    return true;
  }

  /** @param seconds of the simulation that go by in this frame */
  protected abstract show(strength: number, seconds: number): void;

  /** Direction of the Sun, on the axes of the moon. */
  protected get sun(): Vec3 {
    return sunFrom(this.simulation, this.moon);
  }

  /** Share of the sunlight that the planet lets through. */
  protected get sunlight(): number {
    return pastPlanet(this.simulation, this.moon);
  }

  /** Simulated seconds that go by, no faster than the eye can follow. */
  private passing(delta: number): number {
    const { clock } = this.simulation;
    const rate = clock.playing ? clock.rate : 0;
    return Math.min(delta, 0.1) * Math.sign(rate) * Math.min(Math.abs(rate), FASTEST[this.moon]);
  }
}

class IoVolcanoes extends MoonActivity {
  private readonly volcanoes = createIoPlumes(this.body);
  private readonly lava = createHotSpots(this.body);
  private readonly pull = pullOf(this.body);
  private readonly flights = plumes.map((_, index) => random(index, 11) * 40);

  constructor(simulation: Simulation) {
    super(simulation, 'io');
    this.object.add(this.lava, this.volcanoes);
  }

  protected show(strength: number, seconds: number): void {
    const { volcanoes, lava, pull, flights, sun, sunlight } = this;
    const { tdb } = this.simulation.snapshot;
    const { uPlumes, uFlights } = volcanoes.material.uniforms;
    plumesAt(tdb).forEach(({ height, reach, strength: activity, plume }, index) => {
      flights[index] += seconds / flightSeconds(pull, launchSpeed(pull, height));
      uFlights.value[index] = flights[index];
      // It grows and sinks as it starts and dies down.
      const size = (0.4 + 0.6 * activity) / pull.radius;
      uPlumes.value[index].set(height * size, reach * size, activity, plume.giant ? 1 : 0);
    });
    volcanoes.material.set({ uSun: sun, uLight: strength * (0.08 + 0.92 * sunlight) });

    const light = lava.geometry.getAttribute('aLight');
    hotSpots.forEach((spot, index) => light.setX(index, hotSpotLight(spot, index, tdb)));
    light.needsUpdate = true;
    // In the shadow of Jupiter all of Io is as dark as at night.
    lava.material.set({ uSun: scale([0, 0, 0], sun, sunlight), uLight: strength });
  }
}

class EnceladusGeysers extends MoonActivity {
  private readonly ice = createGeysers(this.body);
  private readonly pull = pullOf(this.body);
  private seconds = 40_000;

  constructor(simulation: Simulation) {
    super(simulation, 'enceladus');
    this.object.add(this.ice);
  }

  protected show(strength: number, seconds: number): void {
    const { ice, sun, sunlight } = this;
    const { gm, radius } = this.pull;
    this.seconds += seconds;
    // Four times the ice does not fit into the brightness of a screen, so it is drawn as twice.
    const light = Math.sqrt(enceladusActivity(this.simulation));
    ice.material.set({
      uTime: this.seconds / Math.sqrt(radius ** 3 / gm),
      uSun: sun,
      uLight: strength * light * (0.05 + 0.95 * sunlight),
    });
  }
}

class TritonPlumes extends MoonActivity {
  private readonly smoke = darkPlumes.flatMap((_, index) => createSmoke(this.body, index));
  private seconds = 0;

  constructor(simulation: Simulation) {
    super(simulation, 'triton');
    this.object.add(...this.smoke);
    // The smoke is dark, and so it comes after whatever shines around it.
    this.object.renderOrder = 1;
  }

  protected override isActive(): boolean {
    const { snapshot } = this.simulation;
    return tritonState(snapshot.tdb, tritonSunLatitude(this.simulation)) !== 'unlikely';
  }

  protected show(strength: number, seconds: number): void {
    const { smoke, sun } = this;
    this.seconds += seconds;
    for (const { material } of smoke) {
      // They need the Sun to be seen at all.
      const { x, y, z } = material.uniforms.uUp.value;
      material.set({
        uDrift: (this.seconds * WIND_KMS) / CLOUD_KM,
        uSun: sun,
        uStrength: dot([x, y, z], sun) > -0.1 ? strength : 0,
      });
    }
  }
}

/** Volcanoes on Io, and geysers on Enceladus and Triton. */
export class MoonPlumes extends SceneLayer {
  private readonly moons = [
    new IoVolcanoes(this.simulation),
    new EnceladusGeysers(this.simulation),
    new TritonPlumes(this.simulation),
  ];
  readonly object = new Group().add(...this.moons.map(({ object }) => object));

  update(frame: FrameState): void {
    for (const moon of this.moons) moon.update(frame);
  }
}
