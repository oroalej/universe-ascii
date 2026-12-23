import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  type Data3DTexture,
  Group,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { seenFrom, type TideView } from '@/app/tides.ts';
import { AU_KM, TAU } from '@/core/constants.ts';
import { multiply, rotationX, transpose } from '@/core/math/mat3.ts';
import { heatColor } from '@/core/math/starColor.ts';

import { add, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import type { TideRecord } from '@/core/tides/record.ts';
import {
  burstAt,
  BURSTS,
  cloudRadius,
  discRadius,
  EVENT,
  GRAVITATIONAL_KM,
  HOLE,
  LEFTOVER_RADIUS,
  lightAt,
  STAR_KM,
  starAt,
  TORN,
  UNIT_DAYS,
  VISITOR_KM,
  visitorLaps,
  warmthAt,
} from '@/core/tides/tornStar.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { holeVertex } from '@/render/shaders/blackHole.ts';
import { coronaVertex } from '@/render/shaders/sun.ts';
import {
  cloudFragment,
  flashFragment,
  gasFragment,
  gasVertex,
  tornDiscFragment,
} from '@/render/shaders/tides.ts';
import { MapLines } from '@/scene/MapLines.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { flatness, Star } from '@/scene/Star.ts';
import { coronaQuad, SUN_COLORS } from '@/scene/starMaterials.ts';
import {
  fallsOf,
  type Gas,
  type GasGeometry,
  Grains,
  loadRecord,
  middleAt,
  placesAt,
  readGas,
  spacingAt,
} from '@/scene/tideGrains.ts';

/** Radius of the dark disc of a hole that does not spin, in G M / c^2. */
const SHADOW = Math.sqrt(27);
/** Width of a piece of gas on the screen, in distances to its neighbours, and around it that of its light. */
const GRAIN_SIZE = 3.4;
const HALO_SIZE = 18;
/** Light of one piece, and of its halo. */
const GAS_LIGHT = 0.02;
const HALO_LIGHT = 0.007;
/** Each of so many pieces has a halo. */
const HALO_EVERY = 5;
/** Between these times the round star gives way to the computed gas. */
const ROUND_UNTIL = [-1.9, -0.7] as const;
/** And what is left of it comes together again. */
const GATHERS = [4, 16] as const;

const gasUniforms = (size: number, least: number, glow: number) => ({
  uHole: new Vector4(),
  uHeight: 1,
  uSize: size,
  uLeast: least,
  uThin: 0.4,
  uGlow: glow,
  uFlicker: 0,
  uKeeps: 0.55,
  uTime: 0,
  uGm: HOLE.gm,
});

const createGas = (defines: Record<string, number> = {}) =>
  new GlowMaterial({
    defines,
    vertexShader: gasVertex,
    fragmentShader: gasFragment,
    uniforms: gasUniforms(GRAIN_SIZE, 1.8, GAS_LIGHT),
  });
const createHalo = (defines: Record<string, number> = {}) =>
  new GlowMaterial({
    defines,
    vertexShader: gasVertex,
    fragmentShader: gasFragment,
    uniforms: gasUniforms(HALO_SIZE, 5, HALO_LIGHT),
  });

const createDisc = () =>
  new SceneMaterial({
    vertexShader: holeVertex,
    fragmentShader: tornDiscFragment,
    uniforms: {
      uRandom: null as Data3DTexture | null,
      uEye: new Vector3(),
      uToOrbit: new Matrix3(),
      uEnds: new Vector2(6, 100),
      uStrength: 0,
      uLumps: 1,
      uTime: 0,
      uStride: 1,
      uHit: new Vector4(),
    },
    // The light of the gas is added, and it covers what is behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    transparent: false,
    depthTest: false,
    depthWrite: false,
  });

const createCloud = () =>
  new OverlayMaterial({
    vertexShader: holeVertex,
    fragmentShader: cloudFragment,
    uniforms: { uCenter: new Vector3(), uTime: 0, uStrength: 0, uTint: new Vector3() },
  });

const createFlash = (color: Vec3, puff: 0 | 1) =>
  new GlowMaterial({
    vertexShader: coronaVertex,
    fragmentShader: flashFragment,
    uniforms: { uSize: 1, uStrength: 0, uColor: new Vector3(...color), uPuff: puff, uSeed: 0 },
  });

/** The way of the star around the hole, in its radii. */
function createPath(): MapLines {
  const steps = 260;
  const reach = 40;
  const places = Array.from({ length: steps + 1 }, (_, i) => {
    const u = (2 * i) / steps - 1;
    return starAt(reach * Math.sign(u) * Math.abs(u) ** 1.7);
  });
  const lights = places.map((_, i) => 0.5 + 0.5 * Math.cos((TAU / 2) * ((2 * i) / steps - 1)));
  return new MapLines(
    places.slice(1).flatMap((to, i) => [...places[i], ...to]),
    lights.slice(1).flatMap((light, i) => [lights[i], light]),
    [0.45, 0.7, 1],
  );
}

/** Tilt of the way of what falls through the disc, radians. An example. */
const VISITOR_TILT = 1.08;
/** Where it is, relative to the hole, km on the axes of the orbit. */
export function visitorAt(days: number): Vec3 {
  const angle = TAU * visitorLaps(days);
  return [
    VISITOR_KM * Math.cos(angle),
    VISITOR_KM * Math.sin(angle) * Math.cos(VISITOR_TILT),
    VISITOR_KM * Math.sin(angle) * Math.sin(VISITOR_TILT),
  ];
}
/** When it crosses the disc next to a moment, days. */
const crossingAt = (days: number): number =>
  BURSTS.seen[0] + (Math.round(visitorLaps(days) * 2) * BURSTS.every) / 24;

/** From this many days before the first burst the visitor is shown. */
export const VISITOR_FROM = BURSTS.seen[0] - 2;

/** Two orbits of our planets, to show how large everything is. Radii in km. */
export const TIDE_SCALES = [
  { id: 'tide-earth-orbit', radius: AU_KM },
  { id: 'tide-neptune-orbit', radius: 30.07 * AU_KM },
] as const;
/** A circle is shown while it is about as large as the view, in distances of the camera. */
export const scaleStrength = (radius: number, away: number): number => {
  const size = radius / away;
  return ramp(size, 0.05, 0.12) * (1 - ramp(size, 0.75, 1.3));
};

/** The star of AT2019qiz: how a black hole tears it apart, and what becomes of its gas. */
export class TornStar extends SceneLayer {
  private readonly record = loadRecord('star');
  private gas: Gas | null = null;
  private readonly star = new Star(SUN_COLORS);
  /** Hides whatever is behind the hole. */
  private readonly shadow = alwaysDrawn(
    new Mesh(unitSphere, new MeshBasicMaterial({ color: 0 })),
    -6,
  );
  private readonly disc = alwaysDrawn(new Mesh(new PlaneGeometry(2, 2), createDisc()), -5);
  private readonly cloud = alwaysDrawn(new Mesh(new PlaneGeometry(2, 2), createCloud()), 6);
  private readonly computed: GasGeometry = LiveGeometry.ofSize(1, { position: 3, aGrain: 2 });
  private readonly torn = new Grains<BufferGeometry, ReturnType<typeof gasUniforms>>(
    this.computed,
    createGas(),
  );
  private readonly tornHalo = new Grains<BufferGeometry, ReturnType<typeof gasUniforms>>(
    this.computed,
    createHalo(),
  );
  private readonly falling = new Grains<BufferGeometry, ReturnType<typeof gasUniforms>>(
    new BufferGeometry(),
    createGas({ FALLS: 1 }),
  );
  private readonly fallingHalo = new Grains<BufferGeometry, ReturnType<typeof gasUniforms>>(
    new BufferGeometry(),
    createHalo({ FALLS: 1 }),
  );
  private readonly path = createPath();
  private readonly scales = TIDE_SCALES.map(({ radius }) =>
    MapLines.circles([radius / STAR_KM], 200, [0.45, 0.7, 1]),
  );
  private readonly visitorPath = MapLines.circles([VISITOR_KM / STAR_KM], 180, [0.6, 0.75, 1]);
  private readonly visitor = alwaysDrawn(new Mesh(coronaQuad, createFlash([0.6, 0.78, 1], 0)), 5);
  /** So that what is left of the star can be found from afar. */
  private readonly leftover = alwaysDrawn(new Mesh(coronaQuad, createFlash([1, 0.72, 0.4], 0)), 5);
  private readonly bursts = [1, -1].map(() =>
    alwaysDrawn(new Mesh(coronaQuad, createFlash([0.6, 0.82, 1], 1)), 5),
  );
  /** The light of the gas that falls back. */
  private readonly flare = alwaysDrawn(new Mesh(coronaQuad, createFlash([0.62, 0.8, 1], 0)), 5);
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    const { path, scales, visitorPath: way } = this;
    for (const lines of [path, ...scales, way]) {
      handPlaced(lines, 4);
      // Unlike on a map, the star, the gas and the hole hide them.
      lines.material.depthTest = true;
    }
    this.object.add(this.shadow, this.disc, this.star, this.cloud, path, ...scales, way);
    this.object.add(this.visitor, this.leftover, ...this.bursts, this.flare);
    for (const grains of [this.torn, this.falling]) this.object.add(handPlaced(grains));
    for (const halo of [this.tornHalo, this.fallingHalo]) this.object.add(handPlaced(halo, 3));
  }

  update({ elapsed }: FrameState): void {
    const { simulation, object } = this;
    const view = simulation.tideView;
    object.visible = view?.story.id === 'star';
    if (!view || !object.visible) return;
    const record = this.record();
    if (record && !this.gas) this.gas = this.receive(record);
    const time = view.moment / UNIT_DAYS;
    this.updateHole(view, elapsed);
    this.updateStar(view, time, elapsed);
    if (record && this.gas) this.updateGas(view, record, this.gas, time, elapsed);
    this.updateCloud(view, elapsed);
    this.updateFlare(view);
    this.updateLines(view, time);
    this.updateVisitor(view);
  }

  /** Makes room for the pieces of gas once they are known. */
  private receive(record: TideRecord): Gas {
    const gas = readGas(record);
    const { count } = record;
    const grains = new Float32Array(count * 2);
    gas.depth.forEach((depth, i) => (grains[2 * i] = depth));
    const live = new LiveGeometry({
      position: [new Float32Array(count * 3), 3],
      aGrain: [grains, 2],
    });
    (live as BufferGeometry).setAttribute('aFrom', new BufferAttribute(gas.from, 3));
    this.torn.geometry = live;
    const some = Array.from({ length: Math.floor(count / HALO_EVERY) }, (_, i) => i * HALO_EVERY);
    const share = (from: BufferGeometry, index: number[]): BufferGeometry => {
      const geometry = new BufferGeometry();
      for (const name in from.attributes) geometry.setAttribute(name, from.attributes[name]);
      return geometry.setIndex(index);
    };
    this.tornHalo.geometry = share(live, some);
    this.falling.geometry = fallsOf(record, gas);
    const free = this.falling.geometry.getAttribute('position').count;
    this.fallingHalo.geometry = share(
      this.falling.geometry,
      some.filter((i) => i < free),
    );
    return gas;
  }

  private updateHole({ axes, middle, eye, moment }: TideView, elapsed: number): void {
    const { shadow, disc } = this;
    const away = length(middle) / GRAVITATIONAL_KM;
    // Light that would pass within 5.2 of the hole falls in: Synge 1966, MNRAS 131, 463.
    const seen = away > 6 ? SHADOW * Math.sqrt(1 - 2 / away) : 2;
    shadow.position.set(...middle);
    shadow.scale.setScalar(seen * GRAVITATIONAL_KM);
    const strength = ramp(moment, 22, 70);
    disc.visible = strength > 0;
    if (!disc.visible) return;
    const [x, y] = visitorAt(crossingAt(moment));
    disc.material.set({
      uRandom: randomVolume(),
      uToOrbit: new Matrix3().set(...transpose(axes)),
      uEye: scale([0, 0, 0], eye, 1 / GRAVITATIONAL_KM),
      uEnds: [6, discRadius(moment) / GRAVITATIONAL_KM],
      uStrength: strength,
      uLumps: 1 - 0.85 * ramp(moment, 60, 500),
      uTime: elapsed,
      uStride: 1 / detailNow().steps,
      uHit: [
        ...[x / GRAVITATIONAL_KM, y / GRAVITATIONAL_KM, 60],
        moment > VISITOR_FROM ? 0.9 * burstAt(moment) : 0,
      ],
    });
  }

  private updateStar(view: TideView, time: number, elapsed: number): void {
    const { star } = this;
    // The gas that takes its place shines through it before it shrinks away. Later it gathers again.
    const round = 1 - ramp(time, ...ROUND_UNTIL);
    const size =
      time < 1
        ? this.gas
          ? 0.3 + 0.7 * Math.min(1, 1.8 * round)
          : 1
        : LEFTOVER_RADIUS * ramp(time, ...GATHERS);
    const at = seenFrom(view, scale([0, 0, 0], starAt(time), STAR_KM));
    const pixels = (size * STAR_KM) / (length(at) * view.markAngle);
    this.leftover.visible = time > 1 && time < 1500 && pixels < 3;
    if (this.leftover.visible) {
      this.leftover.position.set(...at);
      const strength = ramp(time, ...GATHERS) * (1 - ramp(pixels, 0.5, 3));
      this.leftover.material.set({
        uSize: 8 * view.markAngle * length(at),
        uStrength: 1.3 * strength,
      });
    }
    star.visible = size > 0 && pixels > 0.25 && (time < 1 ? round > 0 || !this.gas : true);
    if (!star.visible) return;
    star.show(at, size * STAR_KM, elapsed);
    star.disc.material.set({ uFlat: flatness(pixels) });
    star.corona.material.set({ uStrength: time < 1 ? 0.75 * round : 0.7 });
  }

  private updateGas(
    view: TideView,
    record: TideRecord,
    gas: Gas,
    time: number,
    elapsed: number,
  ): void {
    const { torn, tornHalo, falling, fallingHalo, simulation } = this;
    const together = time <= TORN.end;
    const some = time > ROUND_UNTIL[0] - 0.4 && time * UNIT_DAYS < 1200;
    torn.visible = tornHalo.visible = some && together;
    falling.visible = fallingHalo.visible = some && !together;
    if (!some) return;
    const { axes, middle } = view;
    let at = middle;
    if (together) {
      const positions = (torn.geometry as GasGeometry).attributes.position.array as Float32Array;
      const grains = (torn.geometry as GasGeometry).attributes.aGrain.array as Float32Array;
      placesAt(record, time, positions);
      spacingAt(record, gas, time, grains);
      (torn.geometry as GasGeometry).send();
      at = seenFrom(view, scale([0, 0, 0], middleAt(record, time), STAR_KM));
    }
    const near = ramp(simulation.rig.distance / STAR_KM, 40, 1500);
    for (const grains of together ? [torn, tornHalo] : [falling, fallingHalo]) {
      place(grains, axes, STAR_KM, at);
      grains.material.set({
        uHole: [...middle, GRAVITATIONAL_KM],
        uTime: time,
        uFlicker: elapsed,
        uKeeps: 0.55 - 0.25 * near,
      });
    }
    // There is less and less of it along each line of sight.
    const brighter = 1 + 1.6 * ramp(simulation.rig.distance / STAR_KM, 12, 60) + 60 * near;
    // It takes over from the round star.
    const there = time < 0 ? ramp(time, ROUND_UNTIL[0] - 0.4, ROUND_UNTIL[0] + 0.5) : 1;
    (together ? torn : falling).material.set({ uGlow: GAS_LIGHT * there * brighter });
    (together ? tornHalo : fallingHalo).material.set({
      uGlow: HALO_LIGHT * there * (1 + 4 * near),
    });
  }

  private updateCloud({ middle, moment }: TideView, elapsed: number): void {
    const { cloud } = this;
    const radius = cloudRadius(moment);
    // It shows next to the disc, instead of hiding it as in reality.
    const strength = 0.46 * (lightAt(moment) / lightAt(30.6)) ** 0.45 * (1 - ramp(moment, 90, 190));
    cloud.visible = moment > 2 && strength > 0.01;
    if (!cloud.visible) return;
    // From inside it would fill the view.
    const inside = ramp(length(middle) / radius, 0.9, 1.7);
    cloud.material.set({
      uCenter: scale([0, 0, 0], middle, 1 / radius),
      uTime: elapsed,
      uStrength: strength * (0.12 + 0.88 * inside),
      uTint: heatColor(warmthAt(moment)),
    });
  }

  /** The brightest it gets is after a month, as was measured. */
  private updateFlare({ middle, moment }: TideView): void {
    const { flare } = this;
    const strength =
      (lightAt(moment) / lightAt(EVENT.peak)) ** 0.7 *
      ramp(moment, 12, TORN.firstBack + 4) *
      (1 - ramp(moment, 110, 200));
    flare.visible = strength > 0.01;
    if (!flare.visible) return;
    flare.position.set(...middle);
    flare.material.set({ uSize: 0.42 * length(middle), uStrength: 0.7 * strength });
  }

  private updateLines({ axes, middle, moment }: TideView, time: number): void {
    const { path, scales, visitorPath: way } = this;
    const { orbits } = this.settings.toggles;
    const away = length(middle);
    path.visible = orbits && time < 60;
    place(path, axes, STAR_KM, middle);
    path.material.set({ uStrength: 0.4 * (1 - ramp(time, 25, 60)) });
    scales.forEach((circle, i) => {
      const strength = scaleStrength(TIDE_SCALES[i].radius, away);
      circle.visible = orbits && strength > 0 && time > 40;
      place(circle, axes, STAR_KM, middle);
      circle.material.set({ uStrength: 0.45 * strength });
    });
    way.visible = orbits && moment > VISITOR_FROM;
    place(way, multiply(axes, rotationX(VISITOR_TILT)), STAR_KM, middle);
    way.material.set({ uStrength: 0.4 });
  }

  private updateVisitor(view: TideView): void {
    const { visitor, bursts } = this;
    const { moment } = view;
    visitor.visible = moment > VISITOR_FROM;
    const crossing = crossingAt(moment);
    const past = (moment - crossing) * 24;
    const strength = visitor.visible ? burstAt(moment) : 0;
    if (visitor.visible) {
      const at = seenFrom(view, visitorAt(moment));
      visitor.position.set(...at);
      visitor.material.set({ uSize: 9 * view.markAngle * length(at), uStrength: 1.7 });
    }
    // Hot gas that is thrown out on both sides of the disc.
    const from = visitorAt(crossing);
    const age = (past + BURSTS.last / 2) / BURSTS.last;
    bursts.forEach((burst, i) => {
      burst.visible = strength > 0.02 && age > 0;
      if (!burst.visible) return;
      const rise = (i ? -1 : 1) * VISITOR_KM * (0.03 + 0.26 * age);
      const at = seenFrom(view, add([0, 0, 0], from, [0, 0, rise]));
      burst.position.set(...at);
      burst.material.set({
        uSize: VISITOR_KM * (0.12 + 0.42 * age),
        uStrength: 0.8 * strength * (1.15 - 0.6 * age),
        uSeed: (crossing * 7.31 + 3 * i) % 50,
      });
    });
  }
}
