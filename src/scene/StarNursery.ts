import {
  BackSide,
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type SphereGeometry,
  Vector3,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import type { LifeView } from '@/app/life.ts';
import { AU_KM } from '@/core/constants.ts';
import { scale } from '@/core/math/vec3.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { ramp } from '@/core/stars/starLife.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { shellVertex } from '@/render/shaders/life.ts';
import { nurseryFragment } from '@/render/shaders/nursery.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { unitSphere } from '@/scene/spheres.ts';

/** The shader counts in these, km. */
const UNIT = 100 * AU_KM;
/** Steps through the cloud along each line of sight. */
const STEPS = 26;
/**
 * Where the magnetic field of a young star stops the disc, in radii of the star. Estimates go up to about 7: Bouvier et al.
 * 2007, Protostars and Planets V, 479.
 */
const EDGE = 5;

/** Around a young star as bright as the Sun, dust evaporates at 1,500 K, near 0.1 au: Dullemond & Monnier 2010, ARA&A 48, 205. */
const DUST_MELTS = 0.1 * AU_KM;
/** Water froze from about 2.7 au on, as asteroids show: Lecar et al. 2006, ApJ 640, 1115. */
const SNOW_LINE = 2.7 * AU_KM;

const createMaterial = () =>
  new OverlayMaterial({
    vertexShader: shellVertex,
    fragmentShader: nurseryFragment,
    side: BackSide,
    // Dust also hides what is behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      uRandom: randomVolume(),
      uCenter: new Vector3(),
      uStar: 0,
      uCloud: 1,
      uDust: 0,
      uPacked: 0,
      uOpened: 0,
      uDisc: 1,
      uEdge: 0,
      uRim: 0,
      uSnow: 1,
      uGas: 0,
      uGaps: 0,
      uReach: 1,
      uJets: 0,
      uStreams: 0,
      uLit: 0,
      uTime: 0,
      uSteps: STEPS,
    },
  });

/** The cloud, the disc and the jets around a star that is being born. */
export class StarNursery extends Mesh<SphereGeometry, ReturnType<typeof createMaterial>> {
  constructor() {
    super(unitSphere, createMaterial());
    alwaysDrawn(this, 4);
  }

  /** @param deepest how far away things can be drawn, km */
  show({ nursery, local, drawRadius, state }: LifeView, deepest: number, seconds: number): void {
    this.visible = nursery !== null;
    if (!nursery) return;
    const { cloud, disc, jets, streams } = nursery;
    // Around the camera: the shader works out by itself what is where.
    this.scale.setScalar(0.5 * deepest);
    const born = state.light > 0 ? 1 : 0;
    const radius = born * state.radius * SUN_RADIUS_KM;
    /** Light thins out with the square of the distance. */
    const warmth = Math.sqrt(state.light);
    this.material.set({
      uCenter: scale([0, 0, 0], local, 1 / UNIT),
      uStar: born * (drawRadius / UNIT),
      uCloud: cloud.radius / UNIT,
      // A smaller cloud has to be denser to hide as much.
      uDust: cloud.strength * Math.sqrt(62.5 / (cloud.radius / UNIT)),
      uPacked: cloud.packed,
      uOpened: 0.95 * ramp(jets.length / cloud.radius, 0.02, 3),
      uDisc: disc.radius / UNIT,
      uEdge: (disc.inner ?? EDGE * radius) / UNIT,
      // A disc of crumbs has neither.
      uRim: disc.inner ? 0 : (DUST_MELTS * warmth) / UNIT,
      uSnow: disc.inner ? 1e6 : (SNOW_LINE * warmth) / UNIT,
      uGas: disc.strength,
      uGaps: disc.gaps,
      uReach: Math.max(jets.length / UNIT, 1e-3),
      uJets: jets.strength,
      // Only where the star is not drawn larger than it is.
      uStreams: drawRadius > 1.2 * radius ? 0 : streams,
      uLit: Math.max(born, 0.8 * cloud.packed ** 2),
      uTime: seconds,
      uSteps: Math.round(STEPS * detailNow().steps),
    });
  }
}
