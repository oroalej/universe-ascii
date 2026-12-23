import { Group, Mesh, type PlaneGeometry, type SphereGeometry } from 'three';
import type { Vec3 } from '@/core/math/vec3.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { unitSphere } from '@/scene/spheres.ts';
import {
  CORONA_RADII,
  coronaQuad,
  createCoronaMaterial,
  createDiscMaterial,
  type StarColors,
} from '@/scene/starMaterials.ts';

/** Between these radii in marks, the surface of a star gives way to an even dot. */
const DOT = { from: 14, over: 8 };

/** How much of the surface of a star gives way to an even dot, 0 to 1, for a radius in marks. */
export const flatness = (pixels: number): number =>
  Math.min(1, Math.max(0, (DOT.from - pixels) / DOT.over));

/** A glowing sphere and the light around it. */
export class Star extends Group {
  readonly disc: Mesh<SphereGeometry, ReturnType<typeof createDiscMaterial>>;
  readonly corona: Mesh<PlaneGeometry, ReturnType<typeof createCoronaMaterial>>;

  constructor(colors: StarColors) {
    super();
    this.disc = alwaysDrawn(new Mesh(unitSphere, createDiscMaterial(colors)));
    this.corona = alwaysDrawn(new Mesh(coronaQuad, createCoronaMaterial(colors)), 3);
    this.add(this.disc, this.corona);
  }

  /**
   * @param at its middle, relative to the camera
   * @param size its radius
   * @param seconds of real time: surface and corona shimmer in it, as decoration
   */
  show(at: Readonly<Vec3>, size: number, seconds: number): void {
    const { disc, corona } = this;
    disc.position.set(...at);
    corona.position.set(...at);
    disc.scale.setScalar(size);
    disc.material.set({ uRadii: [size, size, size], uTime: seconds });
    corona.material.set({ uSize: size * CORONA_RADII, uTime: seconds });
  }

  /** @param colors of the light, already dimmed if it should be */
  recolor({ disc, corona }: StarColors): void {
    this.disc.material.set({ uCool: disc.cool, uHot: disc.hot });
    this.corona.material.set({ uCool: corona.cool, uHot: corona.hot });
  }
}
