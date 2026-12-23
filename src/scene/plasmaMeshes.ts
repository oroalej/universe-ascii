import {
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Group,
  LineSegments,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import {
  flareFragment,
  flareVertex,
  glareFragment,
  glareVertex,
  loopFragment,
  loopVertex,
  prominenceFragment,
  prominenceVertex,
} from '@/render/shaders/eruptions.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';

/** What stands on the surface of a star: curtains and loops of plasma, and flares. */

/** Shines from both sides. */
export const sheet = <U extends object>(
  vertexShader: string,
  fragmentShader: string,
  uniforms: U,
): GlowMaterial<U> =>
  new GlowMaterial({ vertexShader, fragmentShader, uniforms, side: DoubleSide });

/** After the glow of the corona, which is drawn third. */
export const PLASMA_ORDER = 4;

/** Three sheets behind each other, so that a curtain seen end-on has some depth. */
const curtain = (() => {
  const [columns, rows, sheets] = [28, 8, 3];
  const positions: number[] = [];
  const faces: number[] = [];
  for (let sheet = 0; sheet < sheets; sheet++) {
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const at = positions.length / 3;
        positions.push((2 * column) / columns - 1, row / rows, sheet - 1);
        if (row === 0 || column === 0) continue;
        const below = at - columns - 1;
        faces.push(at, at - 1, below, below, at - 1, below - 1);
      }
    }
  }
  return geometryOf({ position: [positions, 3] }, faces);
})();

const createProminenceMaterial = () =>
  new SceneMaterial({
    vertexShader: prominenceVertex,
    fragmentShader: prominenceFragment,
    uniforms: {
      ...{ uLength: 0, uHeight: 0, uLift: 0, uSeed: 0, uTime: 0, uStrength: 0 },
      ...{ uSun: new Vector3(), uRadius: 1 },
    },
    // Bright next to the Sun, dark in front of it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  });

/** A curtain of plasma that hangs over a star. */
export class Prominence extends Mesh<BufferGeometry, ReturnType<typeof createProminenceMaterial>> {
  constructor() {
    super(curtain, createProminenceMaterial());
    handPlaced(this, PLASMA_ORDER);
  }
}

const patch = new PlaneGeometry(2, 2, 16, 16);
const row = (() => {
  const [loops, steps] = [9, 28];
  const positions: number[] = [];
  const pairs: number[] = [];
  for (const size of [1, 0.66, 0.36]) {
    for (let loop = 0; loop < loops; loop++) {
      for (let step = 0; step <= steps; step++) {
        if (step > 0) pairs.push(positions.length / 3 - 1, positions.length / 3);
        positions.push(step / steps, (2 * loop) / (loops - 1) - 1, size);
      }
    }
  }
  return geometryOf({ position: [positions, 3] }, pairs);
})();

const createLoopMaterial = () =>
  sheet(loopVertex, loopFragment, { uHeight: 0, uSeed: 0, uLight: 0, uHeat: 0, uTime: 0 });

/** A row of loops, over an active region or a flare. */
export class Loops extends LineSegments<BufferGeometry, ReturnType<typeof createLoopMaterial>> {
  constructor() {
    super(row, createLoopMaterial());
    handPlaced(this, PLASMA_ORDER);
  }
}

const createGroundMaterial = () =>
  sheet(flareVertex, flareFragment, { uSize: 0, uLight: 0, uSpread: 0, uSeed: 0 });

const createGlareMaterial = () => {
  const material = sheet(glareVertex, glareFragment, { uSize: 0, uLight: 0, uSeed: 0 });
  // It shines over the edge of the Sun, but not through it.
  material.depthTest = false;
  return material;
};

/** A flare: the ground that lights up, the loops over it, and its glare. */
export class Flare extends Group {
  readonly ground = handPlaced(new Mesh(patch, createGroundMaterial()), PLASMA_ORDER);
  readonly loops = new Loops();
  readonly glare = handPlaced(new Mesh(patch, createGlareMaterial()), PLASMA_ORDER);

  constructor() {
    super();
    handPlaced(this, PLASMA_ORDER);
    this.add(this.ground, this.loops, this.glare);
  }

  /** @param axes along the ground, up and across */
  stand(axes: Readonly<Mat3>, size: number, at: Readonly<Vec3>): void {
    for (const part of [this.ground, this.loops, this.glare]) place(part, axes, size, at);
  }
}
