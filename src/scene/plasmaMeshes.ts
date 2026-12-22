import {
  AdditiveBlending,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineSegments,
  type Material,
  type Matrix4,
  Mesh,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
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

/** What stands on the surface of a star: curtains and loops of plasma, and flares. */

const uniformsOf = (names: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(names).map(([name, value]) => [name, { value }]));

export const glowing = (
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, unknown>,
) =>
  new ShaderMaterial({
    ...{ vertexShader, fragmentShader, uniforms: uniformsOf(uniforms) },
    ...{ blending: AdditiveBlending, side: DoubleSide, transparent: true, depthWrite: false },
  });

export function steady<T extends Object3D>(object: T): T {
  object.matrixAutoUpdate = false;
  object.frustumCulled = false;
  // After the glow of the corona, which is drawn third.
  object.renderOrder = 4;
  return object;
}

/** Puts an object at the Sun. `m` holds its axes on ecliptic axes, and `size` is one unit in km. */
export function place(
  matrix: Matrix4,
  m: Readonly<Mat3>,
  size: number,
  [x, y, z]: Readonly<Vec3>,
): void {
  const [a, b, c, d, e, f, g, h, i] = m.map((value) => value * size);
  matrix.set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
}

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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  return geometry;
})();

export const createProminence = () =>
  steady(
    new Mesh(
      curtain,
      new ShaderMaterial({
        vertexShader: prominenceVertex,
        fragmentShader: prominenceFragment,
        uniforms: uniformsOf({
          ...{ uLength: 0, uHeight: 0, uLift: 0, uSeed: 0, uTime: 0, uStrength: 0 },
          ...{ uSun: new Vector3(), uRadius: 1 },
        }),
        // Bright next to the Sun, dark in front of it.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );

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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(pairs);
  return geometry;
})();

export const createLoops = () =>
  steady(
    new LineSegments(
      row,
      glowing(loopVertex, loopFragment, { uHeight: 0, uSeed: 0, uLight: 0, uHeat: 0, uTime: 0 }),
    ),
  );

export function createFlare() {
  const ground = new Mesh(
    patch,
    glowing(flareVertex, flareFragment, { uSize: 0, uLight: 0, uSpread: 0, uSeed: 0 }),
  );
  const loops = createLoops();
  const glare = new Mesh(
    patch,
    glowing(glareVertex, glareFragment, { uSize: 0, uLight: 0, uSeed: 0 }),
  );
  // It shines over the edge of the Sun, but not through it.
  glare.material.depthTest = false;
  const group = steady(new Group());
  group.add(steady(ground), loops, steady(glare));
  return { group, ground, loops, glare };
}

export function setUniforms(material: Material, values: Record<string, number>): void {
  const { uniforms } = material as ShaderMaterial;
  for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
}
