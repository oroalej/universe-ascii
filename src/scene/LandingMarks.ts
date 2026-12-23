import { NormalBlending, Points, type WebGLRenderer } from 'three';
import { landingMarks } from '@/app/landings.ts';
import { landingSites } from '@/core/landings/index.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { landingFragment, landingVertex } from '@/render/shaders/landings.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { sampleDensity } from '@/scene/screenSize.ts';

const CREWED: Readonly<Vec3> = [1, 0.78, 0.2];
const ROBOT: Readonly<Vec3> = [0.25, 0.95, 1];
/** CSS pixels. */
const SIZE = 13;
const CHOSEN_SIZE = 34;

const createMaterial = () =>
  new OverlayMaterial({
    vertexShader: landingVertex,
    fragmentShader: landingFragment,
    uniforms: { uDensity: 1 },
    // Sites behind the horizon are left out beforehand.
    blending: NormalBlending,
  });

class SiteMarks extends Points<
  LiveGeometry<'position' | 'aColor' | 'aSize'>,
  ReturnType<typeof createMaterial>
> {
  constructor() {
    super(
      LiveGeometry.ofSize(landingSites.length, { position: 3, aColor: 3, aSize: 1 }),
      createMaterial(),
    );
    alwaysDrawn(this, 3);
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.set({ uDensity: sampleDensity(renderer) });
  }
}

/** Marks where something from Earth came down. They keep their size on the screen. */
export class LandingMarks extends SceneLayer {
  readonly object = new SiteMarks();

  update(): void {
    const { simulation, object: points } = this;
    const marks = landingMarks(simulation);
    points.visible = marks.length > 0;
    if (!points.visible) return;
    const { siteId } = this.settings;
    const { position, aColor, aSize } = points.geometry.attributes;
    marks.forEach(({ site, place: at, strength }, i) => {
      const [r, g, b] = site.crewed ? CREWED : ROBOT;
      position.setXYZ(i, ...at);
      aColor.setXYZ(i, r, g, b);
      aSize.setX(i, (site.id === siteId ? CHOSEN_SIZE : SIZE) * strength);
    });
    points.geometry.send(marks.length);
  }
}
