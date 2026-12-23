import { type BufferGeometry, Points, type WebGLRenderer } from 'three';
import type { ExampleStars } from '@/core/cosmos/exampleStars.ts';
import { dotVertex } from '@/render/shaders/blackHole.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { largerPoints } from '@/scene/screenSize.ts';

/** Points that keep their size on sharp screens. Their shader multiplies it by `uLarger`. */
export class SizedPoints<
  Geometry extends BufferGeometry,
  Uniforms extends { uLarger: number },
> extends Points<Geometry, SceneMaterial<Uniforms>> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.uniforms.uLarger.value = largerPoints(renderer);
  }
}

/** Glowing points of a fixed size on the screen, such as stars. */
export class GlowingPoints extends SizedPoints<
  BufferGeometry,
  { uStrength: number; uLarger: number }
> {
  constructor({ positions, colors, sizes }: ExampleStars, order = 0) {
    super(
      geometryOf({ position: [positions, 3], aColor: [colors, 3], aSize: [sizes, 1] }),
      new OverlayMaterial({
        vertexShader: dotVertex,
        fragmentShader: galaxyFragment,
        uniforms: { uStrength: 1, uLarger: 1 },
      }),
    );
    alwaysDrawn(this, order);
  }
}
