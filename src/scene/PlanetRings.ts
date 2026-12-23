import { BufferGeometry, DoubleSide, Mesh, type Texture, Vector2, Vector3, Vector4 } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import type { RingSystem } from '@/core/bodies/types.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { sub } from '@/core/math/vec3.ts';
import { ringFragment, ringVertex } from '@/render/shaders/rings.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { surfaceMap } from '@/scene/textures.ts';

const SEGMENTS = 256;

/** x, y = unit direction; z = 0 at the inner edge and 1 at the outer edge. */
export const annulus = (() => {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const angle = (i / SEGMENTS) * Math.PI * 2;
    positions.push(Math.cos(angle), Math.sin(angle), 0, Math.cos(angle), Math.sin(angle), 1);
    if (i < SEGMENTS) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  return geometryOf({ position: [positions, 3] }, indices);
})();

const createMaterial = (rings: RingSystem) =>
  new SceneMaterial({
    vertexShader: ringVertex,
    fragmentShader: ringFragment,
    side: DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uRingMap: null as Texture | null,
      uHasRingMap: false,
      uColor: new Vector3(...rings.color),
      uOpacity: rings.opacity,
      uRingRadii: new Vector2(rings.innerRadius, rings.outerRadius),
      uNormal: new Vector3(0, 0, 1),
      uSunPosition: new Vector3(1, 0, 0),
      uSunRadius: 1,
      uPlanet: new Vector4(),
      uPresence: 1,
    },
  });

/** A flat disc of rubble that a planet casts its shadow on. */
export class RingDisc extends Mesh<BufferGeometry, ReturnType<typeof createMaterial>> {
  constructor(rings: RingSystem) {
    super(annulus, createMaterial(rings));
    handPlaced(this, 2);
  }
}

/** The rings of a planet, in the plane of its equator. */
export class PlanetRings extends RingDisc {
  private readonly rings: RingSystem;

  constructor(rings: RingSystem) {
    super(rings);
    this.rings = rings;
  }

  /** @param axes of the planet */
  show(view: BodyView, axes: Readonly<Mat3>, sun: BodyView): void {
    const { texture } = this.rings;
    const map = texture ? surfaceMap(texture) : null;
    this.visible = view.presence > 0 && (!texture || map !== null);
    if (!this.visible) return;
    place(this, axes, view.enlargement, view.local);
    if (map) this.material.set({ uRingMap: map.texture, uHasRingMap: true });
    this.material.set({
      uNormal: [axes[2], axes[5], axes[8]],
      uSunPosition: sub([0, 0, 0], sun.position, view.position),
      uSunRadius: sun.body.radius.mean,
      // The planet itself is the only body that shades its rings noticeably.
      uPlanet: [0, 0, 0, view.body.radius.mean * view.enlargement],
      uPresence: view.presence,
    });
  }
}
