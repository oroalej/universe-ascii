import { BufferGeometry, Group, Mesh } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import {
  axesAt,
  cloudAxes,
  CLOUDS_END,
  cloudsAt,
  eruptionView,
  type FlyingCloud,
} from '@/app/eruptions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { TAU } from '@/core/constants.ts';
import { apply, identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { dot } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import {
  cloudPoint,
  cloudRing,
  type CloudShape,
  SOLAR_RADIUS_KM,
} from '@/core/physics/plasmaCloud.ts';
import {
  activeRegions,
  eruptionsBetween,
  flareLight,
  flareLoops,
  prominencesAt,
} from '@/core/physics/solarEruptions.ts';
import {
  cloudFragment,
  cloudVertex,
  coreFragment,
  coreVertex,
} from '@/render/shaders/eruptions.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { Flare, Loops, PLASMA_ORDER, Prominence, sheet } from '@/scene/plasmaMeshes.ts';

const MOST = { prominences: 40, regions: 10, flares: 10, clouds: 24 };
/** Distance of the core compared with that of the front. */
const CORE = 0.86;
/** Loops over a flare are gone after this many days. */
const LOOPS_LAST = 0.6;

/** The skin of a cloud as a tube, with its front at a distance of 1. */
function skinOf(shape: CloudShape): BufferGeometry {
  const [rings, sides] = [72, 40];
  const positions: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const ring = cloudRing(shape, (2 * i) / rings - 1);
    for (let j = 0; j <= sides; j++) {
      const at = positions.length / 3;
      positions.push(...cloudPoint(ring, (TAU * j) / sides));
      if (i === 0 || j === 0) continue;
      const before = at - sides - 1;
      faces.push(at, at - 1, before, before, at - 1, before - 1);
    }
  }
  const geometry = geometryOf({ position: [positions, 3] }, faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** Turns of the threads around each other from one foot to the other. */
const TWIST = 1.6;

/** Tubes inside each other, which make up the core. */
function coreOf(shape: CloudShape): BufferGeometry {
  const [rings, sides] = [72, 24];
  const positions: number[] = [];
  const threads: number[] = [];
  const faces: number[] = [];
  for (const depth of [0.3, 0.58]) {
    for (let i = 0; i <= rings; i++) {
      const along = (2 * i) / rings - 1;
      const ring = cloudRing(shape, along);
      for (let j = 0; j <= sides; j++) {
        const at = positions.length / 3;
        const turn = (TAU * j) / sides;
        // The core trails behind the front, with a dark gap in between.
        positions.push(...cloudPoint(ring, turn, depth).map((value) => value * CORE));
        threads.push(along, turn + depth * 9);
        if (i === 0 || j === 0) continue;
        const before = at - sides - 1;
        faces.push(at, at - 1, before, before, at - 1, before - 1);
      }
    }
  }
  return geometryOf({ position: [positions, 3], aThread: [threads, 2] }, faces);
}

/** A number from 0 to 10 that stays with a name. */
const seedOf = (id: string): number =>
  ([...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) / 9973) * 10;

const createSkinMaterial = () =>
  sheet(cloudVertex, cloudFragment, { uStrength: 0, uSeed: 0, uTime: 0 });
const createCoreMaterial = () =>
  sheet(coreVertex, coreFragment, { uStrength: 0, uSeed: 0, uTime: 0, uTwist: TWIST * Math.PI });

/** A cloud of plasma on its way out. One of them serves for different eruptions in turn. */
class Cloud extends Group {
  /** The eruption that it shows. */
  eruptionId = '';
  private axes = identity();
  private readonly skin = handPlaced(
    new Mesh(new BufferGeometry(), createSkinMaterial()),
    PLASMA_ORDER,
  );
  private readonly core = handPlaced(
    new Mesh(new BufferGeometry(), createCoreMaterial()),
    PLASMA_ORDER,
  );

  constructor() {
    super();
    handPlaced(this, PLASMA_ORDER);
    this.add(this.skin, this.core);
  }

  show(
    { eruption, cloud, distance }: FlyingCloud,
    { strength, time, sun }: { strength: number; time: number; sun: BodyView },
  ): void {
    const { skin, core } = this;
    const seed = seedOf(eruption.id);
    if (this.eruptionId !== eruption.id) {
      this.eruptionId = eruption.id;
      this.axes = cloudAxes(cloud);
      skin.geometry.dispose();
      core.geometry.dispose();
      skin.geometry = skinOf(cloud);
      core.geometry = coreOf(cloud);
    }
    const radii = distance / SOLAR_RADIUS_KM;
    // It thins out on the way. In truth it does so much faster than it is drawn here.
    const thin = radii ** -0.28 * Math.min(1, (CLOUDS_END - distance) / (0.4 * CLOUDS_END));
    const appears = Math.min(1, (radii - 1) / 0.4);
    // One that has grown past the camera would only cover the others.
    const inView = 1 - ramp(distance / sun.cameraDistance, [0.5, 1.1]);
    const light = strength * thin * appears * inView;
    this.visible = light > 0.01;
    if (!this.visible) return;
    // From afar the threads inside cannot be told apart.
    core.visible = distance > 0.12 * sun.cameraDistance || radii < 10;
    // The plume is brightest while it is low.
    const glow = light * (0.45 + 0.55 * Math.exp(-(radii - 1) / 2.5));
    core.material.set({ uStrength: glow, uSeed: seed, uTime: time });
    skin.material.set({ uStrength: light * 0.75, uSeed: seed, uTime: time });
    for (const part of [skin, core]) place(part, this.axes, distance, sun.local);
  }
}

/** What the Sun throws out: prominences, flares, and the clouds of plasma that fly away. */
export class Eruptions extends SceneLayer {
  private readonly prominences = Array.from({ length: MOST.prominences }, () => new Prominence());
  private readonly regions = Array.from({ length: MOST.regions }, () => new Loops());
  private readonly flares = Array.from({ length: MOST.flares }, () => new Flare());
  private readonly clouds = Array.from({ length: MOST.clouds }, () => new Cloud());
  readonly object = new Group();
  /** Seconds that the plasma has been moving for. */
  private flow = 0;

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(...this.prominences, ...this.regions, ...this.flares, ...this.clouds);
  }

  update({ delta }: FrameState): void {
    const { toggles, motion } = this.settings;
    const { simulation } = this;
    const { snapshot, clock } = simulation;
    const { tdb } = snapshot;
    const view = eruptionView(simulation, toggles.solarWind && motion === null);
    if (clock.playing) this.flow += Math.min(delta, 0.1);
    const sun = simulation.views.get('sun');
    this.object.visible = sun !== undefined && !Number.isNaN(tdb);
    if (!this.object.visible || !sun) return;
    const surface = view.prominences > 0 || view.flares > 0;
    const axes = surface ? bodyAxes(sun.body, tdb) : null;
    this.showProminences(axes, tdb, sun, view.prominences);
    this.showRegions(axes, tdb, sun, view.prominences);
    this.showFlares(axes, tdb, sun, view.flares);
    this.showClouds(tdb, sun, view.clouds);
  }

  private showProminences(axes: Mat3 | null, tdb: number, sun: BodyView, strength: number): void {
    const standing = strength > 0 ? prominencesAt(tdb) : [];
    this.prominences.forEach((mesh, index) => {
      const prominence = standing[index];
      mesh.visible = prominence !== undefined && axes !== null;
      if (!mesh.visible || !axes) return;
      const { place: site, tilt, length, height, light, lift, id } = prominence;
      place(mesh, multiply(axes, axesAt(site, tilt)), sun.drawRadius, sun.local);
      mesh.material.set({
        uLength: length / SOLAR_RADIUS_KM,
        uHeight: height / SOLAR_RADIUS_KM,
        uLift: lift / SOLAR_RADIUS_KM,
        uSeed: seedOf(id),
        uTime: this.flow,
        uStrength: light * strength,
        uRadius: sun.drawRadius,
        uSun: sun.local,
      });
    });
  }

  private showRegions(axes: Mat3 | null, tdb: number, sun: BodyView, strength: number): void {
    const regions = strength > 0 ? activeRegions(tdb) : [];
    this.regions.forEach((loops, index) => {
      const region = regions[index];
      loops.visible = region !== undefined && axes !== null;
      if (!loops.visible || !axes) return;
      const seed = seedOf(region.id);
      const at = multiply(axes, axesAt(region.place, (seed - 5) * 0.12));
      place(loops, at, sun.drawRadius, sun.local);
      loops.material.set({
        uHeight: region.height / SOLAR_RADIUS_KM,
        uHeat: 0.25,
        uLight: 0.5 * strength,
        uSeed: seed,
        uTime: this.flow * 0.4,
      });
    });
  }

  private showFlares(axes: Mat3 | null, tdb: number, sun: BodyView, shown: number): void {
    const burning =
      shown > 0 ? eruptionsBetween(tdb - LOOPS_LAST, tdb).filter(({ flare }) => flare) : [];
    // The latest ones, should there be too many.
    burning.reverse();
    this.flares.forEach((mesh, index) => {
      const { id, flare, place: site } = burning[index] ?? {};
      const arcade = flare && flareLoops(flare, tdb);
      mesh.visible = Boolean(arcade && axes);
      if (!flare || !site || !arcade || !axes) return;
      const seed = seedOf(id!);
      const at = multiply(axes, axesAt(site, (seed - 5) * 0.12));
      mesh.stand(at, sun.drawRadius, sun.local);
      // Each class shines ten times as strongly as the last. The eye would only see the strongest.
      const strength = Math.min(1.6, (flare.flux / 1e-4) ** 0.3);
      // Hidden once the Sun itself is in the way.
      const facing = dot(apply([0, 0, 0], at, [0, 1, 0]), sun.local) / -sun.cameraDistance;
      const over = Math.min(1, Math.max(0, (facing + 0.3) / 0.3));
      mesh.glare.material.set({
        uSize: sun.drawRadius * (0.35 + 0.45 * strength),
        uLight: flareLight(flare, tdb) * (0.5 + 0.8 * strength) * over * shown,
        uSeed: seed,
      });
      mesh.ground.material.set({
        uSize: 0.09 + 0.1 * strength,
        uLight: flareLight(flare, tdb) * (0.5 + strength) * shown,
        uSpread: 1 - Math.exp((flare.start - tdb) * 30),
        uSeed: seed,
      });
      mesh.loops.material.set({
        uHeight: arcade.height / SOLAR_RADIUS_KM,
        uHeat: arcade.heat,
        uLight: arcade.light * (0.35 + 0.65 * Math.min(1, strength)) * shown,
        uSeed: seed,
        uTime: this.flow,
      });
    });
  }

  private showClouds(tdb: number, sun: BodyView, strength: number): void {
    const flying = strength > 0 ? cloudsAt(tdb).slice(0, MOST.clouds) : [];
    // A cloud keeps its place in the pool, because its shape is only worked out once.
    const waiting = new Map(flying.map((cloud) => [cloud.eruption.id, cloud]));
    const free: Cloud[] = [];
    const look = { strength, time: this.flow, sun };
    for (const drawn of this.clouds) {
      const cloud = waiting.get(drawn.eruptionId);
      waiting.delete(drawn.eruptionId);
      if (cloud) drawn.show(cloud, look);
      else free.push(drawn);
    }
    for (const drawn of free) drawn.visible = false;
    for (const cloud of waiting.values()) free.pop()!.show(cloud, look);
  }
}
