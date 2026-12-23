import { LineSegments } from 'three';
import { threadFragment, threadVertex } from '@/render/shaders/magnetism.ts';
import { joinLines, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

const createMaterial = () =>
  new GlowMaterial({
    vertexShader: threadVertex,
    fragmentShader: threadFragment,
    uniforms: { uStrength: 0 },
  });

/** Lines of equal length whose points change all the time. Positions are relative to the camera. */
export class Threads extends LineSegments<
  LiveGeometry<'position' | 'aColor'>,
  ReturnType<typeof createMaterial>
> {
  constructor(lines: number, points: number) {
    const sizes = { position: 3, aColor: 3 };
    super(LiveGeometry.ofSize(lines * points, sizes, joinLines(lines, points)), createMaterial());
    this.visible = false;
    alwaysDrawn(this, 1);
  }
}
