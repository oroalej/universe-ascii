import { BackSide, Mesh, type SphereGeometry, Vector2, Vector3 } from 'three';
import { detailNow } from '@/app/detail.ts';
import { scale } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stars/starLife.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { mantleFragment, shellVertex } from '@/render/shaders/life.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { PLASMA_ORDER } from '@/scene/plasmaMeshes.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { starColors } from '@/scene/starMaterials.ts';
import type { StarPlace } from '@/scene/starPlasma.ts';

/** In radii of the star. */
const REACH = 2.1;
const STEPS = 12;
/** Change of the logarithm of the radius per second at which the gas is at its liveliest. */
const LIVELY = 0.28;
/**
 * Giants never come to rest: shocks run outwards through their atmospheres, and gas falls back in between
 * (Freytag, Liljegren & Höfner 2017, A&A 600, A137).
 */
const RESTLESS = { rise: 0.42, sink: 0.3 };
/** Radii compared with the Sun between which a star becomes that restless. */
const GIANT = [30, 150];
/** Kelvin above which a shrinking star no longer has an outside of cool gas that could sink. */
const HOT = { from: 7000, over: 3000 };
/** Radius in marks from which on there is room for it. */
const ROOM = [5, 14];
/** Radii per second at which gas rises and sinks, at rest and at its liveliest. A sketch: in reality it takes months and more. */
const PACE = [0.22, 0.9];

export interface Change {
  /** Change of the logarithm of the radius per second of the story. */
  swelling: number;
  kelvin: number;
}

const createMaterial = () =>
  new OverlayMaterial({
    vertexShader: shellVertex,
    fragmentShader: mantleFragment,
    side: BackSide,
    uniforms: {
      uCenter: new Vector3(),
      uReach: REACH,
      uRise: 0,
      uSink: 0,
      uFlow: new Vector2(),
      uTime: 0,
      uHot: new Vector3(),
      uCool: new Vector3(),
      uSteps: STEPS,
      uRandom: randomVolume(),
    },
  });

/** How much a giant of this size is stirred up without changing for good, 0 to 1. */
export const restlessness = (radius: number, kelvin: number): number =>
  ramp(Math.log10(radius), Math.log10(GIANT[0]), Math.log10(GIANT[1])) *
  ramp(7000 - kelvin, 0, 1500);

/** Gas that rises from a star while it swells, and sinks onto it while it shrinks. */
export class StarMantle extends Mesh<SphereGeometry, ReturnType<typeof createMaterial>> {
  /** Moves on faster while the star changes faster, without a jump. */
  private readonly flow = { up: 0, down: 0, last: 0 };

  constructor() {
    super(unitSphere, createMaterial());
    alwaysDrawn(this, PLASMA_ORDER);
  }

  update(star: StarPlace, { swelling, kelvin }: Change, shown: boolean, seconds: number): void {
    const { flow, material } = this;
    const { local, size, pixels, radius } = star;
    const rest = restlessness(radius, kelvin);
    const lively = (rate: number) => Math.min(1, Math.max(0, rate / LIVELY));
    const cool = 1 - ramp(kelvin, HOT.from, HOT.from + HOT.over);
    const up = lively(swelling);
    const down = lively(-swelling) * cool;
    const step = Math.min(0.1, Math.max(0, seconds - flow.last));
    flow.last = seconds;
    flow.up += step * (PACE[0] + (PACE[1] - PACE[0]) * up) * 2.2;
    flow.down += step * (PACE[0] + (PACE[1] - PACE[0]) * down) * 1.6;
    const clear = shown ? ramp(pixels, ROOM[0], ROOM[1]) : 0;
    // While it swells for good, little gets back to it, and the other way round.
    const rise = clear * Math.max(up, RESTLESS.rise * rest * (1 - down));
    const sink = clear * Math.max(down, RESTLESS.sink * rest * (1 - up));
    this.visible = Math.max(rise, sink) > 0.01;
    if (!this.visible) return;
    this.position.set(...local);
    this.scale.setScalar(size * REACH);
    const { hot, cool: dark } = starColors(kelvin).corona;
    material.set({
      uCenter: scale([0, 0, 0], local, 1 / size),
      uRise: rise,
      uSink: sink,
      uFlow: [flow.up, flow.down],
      uTime: seconds,
      uHot: hot,
      uCool: dark,
      uSteps: Math.round(STEPS * detailNow().steps),
    });
  }
}
