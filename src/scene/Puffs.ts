import {
  type Data3DTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { smokeFragment, smokeVertex } from '@/render/shaders/smoke.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

/** Numbers of a ball: its place, its radius, how dense and how hot it is, its own number, and its colour. */
const NUMBERS = 10;

const DARK: Readonly<Vec3> = [0, 0, 0];

const material = () =>
  new SceneMaterial({
    vertexShader: smokeVertex,
    fragmentShader: smokeFragment,
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...{ uSun: new Vector3(1, 0, 0), uSunlight: new Vector3(1, 1, 1) },
      ...{ uSkylight: new Vector3(), uUp: new Vector3(0, 0, 1), uGround: 1e9 },
      ...{ uFireFrom: new Vector3(), uFireTo: new Vector3(), uFirelight: new Vector3() },
      uRandom: null as Data3DTexture | null,
    },
  });

/** Many soft balls, drawn from the furthest to the nearest. They are listed anew in every frame. */
export class Puffs {
  readonly object: Mesh<InstancedBufferGeometry, ReturnType<typeof material>>;
  private readonly list: Float32Array;
  private readonly far: Float32Array;
  private readonly order: number[] = [];
  private readonly sent: readonly InstancedBufferAttribute[];
  private count = 0;

  constructor(private readonly most: number) {
    const square = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', square.getAttribute('position'));
    geometry.setIndex(square.getIndex());
    this.sent = [
      ['aPlace', 3],
      ['aLook', 4],
      ['aTone', 3],
    ].map(([name, size]) => {
      const numbers = new Float32Array(most * Number(size));
      const attribute = new InstancedBufferAttribute(numbers, Number(size));
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(String(name), attribute);
      return attribute;
    });
    this.list = new Float32Array(most * NUMBERS);
    this.far = new Float32Array(most);
    this.object = alwaysDrawn(new Mesh(geometry, material()), 2);
    this.object.visible = false;
  }

  /** Forgets those of the last frame. */
  clear(): void {
    this.count = 0;
  }

  /**
   * @param place relative to the camera, km
   * @param radius km
   */
  add(
    place: Readonly<Vec3>,
    radius: number,
    look: { density: number; heat: number; seed: number; tone: Readonly<Vec3> },
  ): void {
    if (this.count === this.most || look.density < 0.004) return;
    const away = Math.hypot(...place);
    // One around the camera would only be fog that flickers.
    const near = Math.min(1, Math.max(0, away / radius - 0.9));
    if (near === 0) return;
    this.list.set(
      [...place, radius, look.density * near, look.heat, look.seed % 61, ...look.tone],
      this.count * NUMBERS,
    );
    this.far[this.count] = away;
    this.count++;
  }

  /** @param ground how far the ground is below the camera, km. Far away without one. */
  show(light: {
    sun: Readonly<Vec3>;
    up: Readonly<Vec3>;
    ground: number;
    sunlight: Readonly<Vec3>;
    skylight: Readonly<Vec3>;
    /** A flame close by: its two ends relative to the camera, km, and the colour of its light. */
    flame?: Readonly<Record<'from' | 'to' | 'light', Readonly<Vec3>>> | null;
  }): void {
    const { object, order, far, list, sent, count } = this;
    object.visible = count > 0;
    if (count === 0) return;
    order.length = 0;
    for (let i = 0; i < count; i++) order.push(i);
    order.sort((a, b) => far[b] - far[a]);
    order.forEach((from, to) => {
      let at = from * NUMBERS;
      for (const { array, itemSize } of sent) {
        for (let k = 0; k < itemSize; k++) array[to * itemSize + k] = list[at++];
      }
    });
    for (const attribute of sent) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    object.geometry.instanceCount = count;
    const { uniforms } = object.material;
    uniforms.uRandom.value ??= randomVolume();
    object.material.set({
      ...{ uSun: light.sun, uUp: light.up, uGround: light.ground },
      ...{ uSunlight: light.sunlight, uSkylight: light.skylight },
      uFireFrom: light.flame?.from ?? DARK,
      uFireTo: light.flame?.to ?? DARK,
      uFirelight: light.flame?.light ?? DARK,
    });
  }
}
