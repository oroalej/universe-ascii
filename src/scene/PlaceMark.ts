import { BufferGeometry, NormalBlending, Points, Vector3, type WebGLRenderer } from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { markFragment, markVertex } from '@/render/shaders/galaxy.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { sampleDensity } from '@/scene/screenSize.ts';

const createMaterial = (color: Readonly<Vec3>, size: number) =>
  new OverlayMaterial({
    vertexShader: markVertex,
    fragmentShader: markFragment,
    uniforms: { uSize: size, uColor: new Vector3(...color), uStrength: 1 },
    blending: NormalBlending,
  });

/** A ring that keeps its size on the screen, to mark a place. */
export class PlaceMark extends Points<BufferGeometry, ReturnType<typeof createMaterial>> {
  private readonly size: number;

  /** @param size in CSS pixels */
  constructor(color: Readonly<Vec3>, size: number, order = 0) {
    super(geometryOf({ position: [[0, 0, 0], 3] }), createMaterial(color, size));
    this.size = size;
    alwaysDrawn(this, order);
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.set({ uSize: this.size * sampleDensity(renderer) });
  }
}
