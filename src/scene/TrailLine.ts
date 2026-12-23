import { Line, Vector3 } from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { trailVertex } from '@/render/shaders/lines.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

const createMaterial = (color: Readonly<Vec3>, fragmentShader: string, strength: number) =>
  new GlowMaterial({
    vertexShader: trailVertex,
    fragmentShader,
    uniforms: { uSpan: 1, uColor: new Vector3(...color), uStrength: strength, uLasting: 0.3 },
  });

/** A line through the places that something passed, which fades with their age in days. */
export class TrailLine extends Line<
  LiveGeometry<'position' | 'aAge'>,
  ReturnType<typeof createMaterial>
> {
  /** Reads the places and ages from two lists that change all the time. */
  constructor(
    { positions, ages }: { positions: Float32Array; ages: Float32Array },
    color: Readonly<Vec3>,
    fragmentShader: string,
    strength = 0,
  ) {
    super(
      new LiveGeometry({ position: [positions, 3], aAge: [ages, 1] }),
      createMaterial(color, fragmentShader, strength),
    );
    alwaysDrawn(this, 1);
  }
}
