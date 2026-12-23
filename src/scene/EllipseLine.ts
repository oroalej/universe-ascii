import { BufferGeometry, Line, Vector3 } from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { orbitFragment, orbitVertex } from '@/render/shaders/lines.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

const HALF_POINTS = 512;

/** Eccentric anomaly offsets from -pi to pi, packed closely around the body for smooth close-ups. */
const ellipse = (() => {
  const offsets: number[] = [];
  for (let i = -HALF_POINTS; i <= HALF_POINTS; i++) {
    const u = i / HALF_POINTS;
    offsets.push(Math.PI * Math.sign(u) * (0.35 * Math.abs(u) + 0.65 * Math.abs(u) ** 3));
  }
  // Three.js takes the vertex count from "position", which the shader does not use.
  const position = new Float32Array(offsets.length * 3);
  return geometryOf({ aOffset: [offsets, 1], position: [position, 3] });
})();

const createMaterial = (color: Readonly<Vec3>, fragmentShader: string) =>
  new GlowMaterial({
    vertexShader: orbitVertex,
    fragmentShader,
    uniforms: {
      uBody: new Vector3(),
      uMajor: new Vector3(),
      uMinor: new Vector3(),
      uAnomaly: 0,
      uColor: new Vector3(...color),
      uStrength: 0,
    },
  });

/** An ellipse that is brightest behind the body on it. Its uniforms say where it is. */
export class EllipseLine extends Line<BufferGeometry, ReturnType<typeof createMaterial>> {
  constructor(color: Readonly<Vec3>, fragmentShader = orbitFragment) {
    super(ellipse, createMaterial(color, fragmentShader));
    alwaysDrawn(this, 1);
  }
}
