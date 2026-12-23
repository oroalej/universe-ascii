import {
  BufferGeometry,
  type Data3DTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  RingGeometry,
  Vector3,
} from 'three';
import { chanceAt } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import {
  BURSTS,
  curtainFragment,
  curtainVertex,
  dropsFragment,
  dropsVertex,
  surfaceFragment,
  surfaceVertex,
} from '@/render/shaders/splashdown.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import type { StirredSea } from '@/scene/stirredSea.ts';

/** Drops that each splash throws up. */
const DROPS = [1300, 420, 160];
/** Seconds after which all water has come down. */
const FALLS = 7;
/** Seconds after which the last foam is gone. */
const CALM = 420;

/** Points around the curtain and from its rim to its foot. */
const AROUND = 220;
const DOWN = 14;

/** A sheet of `AROUND` by `DOWN` squares, whose places are numbers from 0 to 1. */
function sheet(): BufferGeometry {
  const plane = new PlaneGeometry(1, 1, AROUND, DOWN).translate(0.5, 0.5, 0);
  return new BufferGeometry()
    .setAttribute('position', plane.getAttribute('position'))
    .setIndex(plane.getIndex());
}

function drops(): InstancedBufferGeometry {
  const square = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', square.getAttribute('position'));
  geometry.setIndex(square.getIndex());
  const bursts = DROPS.flatMap((count, which) => Array.from({ length: count }, () => which));
  const numbers = bursts.flatMap((_, i) => [30, 31, 32, 33].map((which) => chanceAt(i, which)));
  geometry.setAttribute('aDrop', new InstancedBufferAttribute(new Float32Array(numbers), 4));
  geometry.setAttribute('aBurst', new InstancedBufferAttribute(new Float32Array(bursts), 1));
  geometry.instanceCount = bursts.length;
  return geometry;
}

/** A disc whose rings are closest together in the middle. */
function disc(): BufferGeometry {
  const ring = new RingGeometry(0.02, 1, 96, 90);
  const at = ring.getAttribute('position');
  const places: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const [x, y] = [at.getX(i), at.getY(i)];
    const closer = Math.hypot(x, y) ** 0.8;
    places.push(0, x * closer, y * closer);
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(places, 3))
    .setIndex(ring.getIndex());
}

const look = { transparent: true, depthWrite: false, side: DoubleSide } as const;

/** How the Sun and the sky light the water. */
export type SeaLight = Readonly<Record<'sun' | 'sunlight' | 'skylight', Readonly<Vec3>>>;

/**
 * What a capsule does to the sea: curtains of water, drops, and foam that drifts apart. Helicopters above it raise
 * spray. The waves are drawn with the sea itself. All of it follows from the time since the first touch, so it can also run
 * backwards. It is drawn after films and pictures of splashdowns.
 */
export class Splashdown {
  readonly object = new Group();
  private readonly shared = {
    ...{ uAge: { value: 0 }, uRadius: { value: 2 } },
    ...{ uSun: { value: new Vector3() }, uSunlight: { value: new Vector3() } },
    uSkylight: { value: new Vector3() },
  };
  private readonly surface = new SceneMaterial({
    ...{ ...look, vertexShader: surfaceVertex, fragmentShader: surfaceFragment },
    uniforms: {
      ...{
        uNoise: null as Data3DTexture | null,
        uClock: 0,
        uUp: new Vector3(),
        uEast: new Vector3(),
        uNorth: new Vector3(),
      },
      uWash: [new Vector3(), new Vector3()],
    },
  });
  private readonly flying: readonly Mesh[];

  constructor() {
    Object.assign(this.surface.uniforms, this.shared);
    const curtains = BURSTS.flatMap((_, uBurst) =>
      [0, 1].map((uLow) => {
        const material = new SceneMaterial({
          ...{ ...look, vertexShader: curtainVertex, fragmentShader: curtainFragment },
          uniforms: { uBurst, uLow },
        });
        Object.assign(material.uniforms, this.shared);
        return handPlaced(new Mesh(Splashdown.sheet, material), 6);
      }),
    );
    const material = new SceneMaterial({
      ...{ ...look, vertexShader: dropsVertex, fragmentShader: dropsFragment },
    });
    Object.assign(material.uniforms, this.shared);
    this.flying = [...curtains, handPlaced(new Mesh(drops(), material), 7)];
    this.object.add(handPlaced(new Mesh(disc(), this.surface), 2), ...this.flying);
    this.object.visible = false;
  }

  private static readonly sheet = sheet();

  hide(): void {
    this.object.visible = false;
  }

  show({ view, age, radius, wash }: StirredSea, clock: number, light: SeaLight): void {
    const { object, shared, surface, flying } = this;
    const { local, axes } = view;
    const blows = wash.some(([, , strength]) => strength > 0);
    object.visible = (age > 0 && age < CALM) || blows;
    if (!object.visible) return;
    for (const mesh of object.children) place(mesh, axes!, 1e-3, local);
    for (const mesh of flying) mesh.visible = age > 0 && age < FALLS;
    shared.uAge.value = age;
    shared.uRadius.value = radius;
    shared.uSun.value.fromArray(light.sun);
    shared.uSunlight.value.fromArray(light.sunlight);
    shared.uSkylight.value.fromArray(light.skylight);
    const { uniforms } = surface;
    const axis = (i: number): Vec3 => [axes![i], axes![3 + i], axes![6 + i]];
    uniforms.uNoise.value ??= noiseVolume();
    surface.set({ uClock: clock % 600, uUp: axis(0), uEast: axis(1), uNorth: axis(2) });
    uniforms.uWash.value.forEach((at, i) => at.fromArray(wash[i]));
  }
}
