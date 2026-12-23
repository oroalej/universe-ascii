import {
  type Camera,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  type Scene,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { MARKS_PER_CHARACTER } from '@/app/BodyViews.ts';
import { cometNow } from '@/app/comets.ts';
import { characterPx } from '@/app/detail.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { cometActivity, type CometId } from '@/core/physics/cometTails.ts';
import { comaFragment, comaVertex, tailFragment, tailVertex } from '@/render/shaders/comets.ts';
import { createTailGrains, fillDust, fillGas, type TailGrains } from '@/scene/cometGrains.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/**
 * Ionised carbon monoxide glows blue, and dust reflects the light of the Sun. Around the nucleus,
 * carbon vapour adds some green.
 */
const COLORS: Record<'gas' | 'dust' | 'coma' | 'dustyComa', Vec3> = {
  gas: [0.34, 0.62, 1.35],
  dust: [1.2, 0.98, 0.68],
  coma: [0.6, 1.05, 0.85],
  dustyComa: [1.02, 1, 0.76],
};
const GRAINS = { gas: 1300, dust: 2600 };
/** How bright a tail is drawn. True ones are far too faint to see next to the Sun. */
const LIGHT = { gas: 0.085, dust: 0.32 };
/** Days per second at which gusts of the wind can still be followed, and at which they blur. */
const GUSTS = [1.5, 5] as const;
/** Smallest size in characters at which it is worth drawing. */
const SMALLEST = 0.3;

const canvas = new Vector2();

const createMaterial = <U extends object>(
  vertexShader: string,
  fragmentShader: string,
  color: Vec3,
  own: U,
) =>
  new GlowMaterial({
    ...{ vertexShader, fragmentShader },
    uniforms: { uHead: new Vector3(), uColor: new Vector3(...color), uStrength: 0, ...own },
  });

const createTailMaterial = (color: Vec3) =>
  createMaterial(tailVertex, tailFragment, color, { uLength: 1, uPixels: 1 });

/** One of the two tails, made of soft dots. */
class Tail extends Points<
  LiveGeometry<'position' | 'aSize' | 'aLight'>,
  ReturnType<typeof createTailMaterial>
> {
  readonly grains: TailGrains;

  constructor(count: number, color: Vec3) {
    const grains = createTailGrains(count);
    super(
      new LiveGeometry({
        position: [grains.position, 3],
        aSize: [grains.size, 1],
        aLight: [grains.light, 1],
      }),
      createTailMaterial(color),
    );
    this.grains = grains;
    alwaysDrawn(this, 1);
  }

  override onBeforeRender(renderer: WebGLRenderer, _: Scene, camera: Camera): void {
    const height = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(canvas).y;
    this.material.set({ uPixels: (camera.projectionMatrix.elements[5] * height) / 2 });
  }
}

const createComaMaterial = (color: Vec3) =>
  createMaterial(comaVertex, comaFragment, color, { uRadius: 1 });

/** The haze around the nucleus. */
class Coma extends Mesh<PlaneGeometry, ReturnType<typeof createComaMaterial>> {
  constructor(color: Vec3) {
    super(new PlaneGeometry(2, 2), createComaMaterial(color));
    alwaysDrawn(this, 1);
  }
}

/** The glowing head of a comet and its two tails, while it is close enough to the Sun. */
export class CometTail extends SceneLayer {
  private readonly id: CometId;
  private readonly coma: Coma;
  private readonly gas = new Tail(GRAINS.gas, COLORS.gas);
  private readonly dust = new Tail(GRAINS.dust, COLORS.dust);
  readonly object: Group;
  /** What the tails show now. */
  private readonly drawn = { tdb: Number.NaN, calm: 0 };

  constructor(simulation: Simulation, id: CometId) {
    super(simulation);
    this.id = id;
    this.coma = new Coma(COLORS[cometActivity[id].dustTail ? 'dustyComa' : 'coma']);
    this.object = new Group().add(this.dust, this.gas, this.coma);
  }

  update({ size, camera }: FrameState): void {
    const { simulation, id, coma, gas, dust, drawn } = this;
    coma.visible = gas.visible = dust.visible = false;
    const view = simulation.views.get(id);
    if (!view?.available) return;
    const comet = cometNow(simulation, id);
    if (!comet || comet.now.awake === 0) return;
    const { now } = comet;
    const character = characterPx();
    const pixels = (camera.projectionMatrix.elements[5] * size.height) / 2;
    const smallest = (SMALLEST * character * view.cameraDistance) / pixels;
    const extent = Math.max(now.gasTail, now.dustTail, now.coma);
    if (extent < smallest) return;

    // Faint comets are drawn dimmer, but by far less than they are.
    const light = now.awake * (0.6 + 0.4 * ramp(extent, [1e5, 4e7]));
    // From inside, the haze around the nucleus is too thin to see.
    const outside = ramp(view.cameraDistance / now.coma, [0.05, 0.8]);
    coma.visible = outside > 0;
    const mark = (character / MARKS_PER_CHARACTER) * (view.cameraDistance / pixels);
    coma.material.set({
      uHead: view.local,
      uRadius: Math.max(now.coma / 2, 2.5 * mark),
      uStrength: light * outside,
    });

    const { clock } = simulation;
    const speed = clock.playing ? Math.abs(clock.rate) / SECONDS_PER_DAY : 0;
    const calm = ramp(speed, GUSTS);
    const { tdb } = simulation.snapshot;
    const changed = drawn.tdb !== tdb || drawn.calm !== calm;
    for (const [tail, length, strength] of [
      [gas, now.gasTail, LIGHT.gas],
      [dust, now.dustTail, LIGHT.dust],
    ] as const) {
      if (length < smallest) continue;
      tail.visible = true;
      tail.material.set({ uHead: view.local, uLength: length, uStrength: strength * light });
    }
    if (!changed) return;
    drawn.tdb = tdb;
    drawn.calm = calm;
    if (now.gasTail) fillGas(gas.grains, comet, tdb, calm);
    if (now.dustTail) fillDust(dust.grains, comet, tdb);
    for (const { geometry } of [gas, dust]) geometry.send();
  }
}
