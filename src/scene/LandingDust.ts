import { DoubleSide, Group, Mesh, RingGeometry } from 'three';
import { axesAlong } from '@/app/Turning.ts';
import { DEG } from '@/core/constants.ts';
import { addScaled, type Vec3 } from '@/core/math/vec3.ts';
import { dustFragment, dustVertex } from '@/render/shaders/dust.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';

/**
 * It leaves the ground at 2.6 degrees: Immer et al., "Apollo video photogrammetry estimation of plume impingement
 * effects". How dense it looks, and its streaks, are drawn after the film of the landing.
 */
const SLOPE = 2.6 * DEG;
export interface Dusty {
  /** How much of it there is, as a share of that of the landing of Eagle. */
  most: number;
  /** How far out it is drawn, m. */
  reach: number;
  /** Heights of the craft at which the first of it flies, and all of it, m. */
  from: number;
  full: number;
}

/** Armstrong first saw it from about 100 feet, and more and more of it further down. */
export const EAGLE_DUST = { reach: 60, from: 30, full: 9 } as const;
/** Drawn this far above the ground, so that both do not flicker, m. */
const ABOVE = 0.09;
/** Widths of the sheet on its way out, per second. It flies off as fast as an eye can still follow. */
const PACE = 2.4;

/** The dust that the engines of a lander blow away over the ground of the Moon. */
export class LandingDust {
  readonly object = new Group();
  private readonly material = new SceneMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uReach: 1, uSlope: Math.tan(SLOPE), uFlown: 0, uPower: 0, uSunlight: 1 },
  });

  constructor(private readonly dusty: Dusty) {
    this.material.set({ uReach: dusty.reach });
    // Two sheets, one above the other, give it some depth.
    for (const height of [0, 0.5]) {
      const ring = new RingGeometry(0.01, 1, 72, 20).rotateY(Math.PI / 2).translate(height, 0, 0);
      this.object.add(handPlaced(new Mesh(ring, this.material), 2));
    }
  }

  hide(): void {
    this.object.visible = false;
  }

  /**
   * @param ground below the craft, relative to the camera, km
   * @param height of the engine above it, m
   * @param power of the engine, 0 to 1
   */
  show(
    ground: Readonly<Vec3>,
    up: Readonly<Vec3>,
    { height, power, sunlight, delta }: Record<'height' | 'power' | 'sunlight' | 'delta', number>,
  ): void {
    const { most, from, full } = this.dusty;
    const share = Math.min(1, Math.max(0, (from - height) / (from - full)));
    const strength = most * power * share * share * (3 - 2 * share);
    this.object.visible = strength > 0.01;
    if (!this.object.visible) return;
    const { uFlown } = this.material.uniforms;
    // The noise repeats only far out, and small numbers keep it sharp.
    uFlown.value = (uFlown.value + PACE * delta) % 4000;
    this.material.set({ uPower: strength, uSunlight: sunlight });
    const at = addScaled([0, 0, 0], ground, up, ABOVE * 1e-3);
    for (const sheet of this.object.children) place(sheet, axesAlong(up, [0, 0, 1]), 1e-3, at);
  }
}
