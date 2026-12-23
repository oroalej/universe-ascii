import {
  AdditiveBlending,
  type BufferGeometry,
  DoubleSide,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  PlaneGeometry,
  Vector3,
} from 'three';
import { geometryOf, joinLines } from '@/scene/parts/geometry.ts';
import type { LifeView } from '@/app/life.ts';
import { DEG, TAU } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { zoneFragment } from '@/render/shaders/life.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { Threads } from '@/scene/threads.ts';

const createZoneMaterial = () =>
  new GlowMaterial({
    vertexShader: bodyVertex,
    fragmentShader: zoneFragment,
    side: DoubleSide,
    uniforms: { uRadii: new Vector3(1, 1, 1), uInner: 0, uStrength: 0, uTime: 0 },
  });

/** A flat green ring around the star, where water could be liquid on a planet. */
export class MildZone extends Mesh<PlaneGeometry, ReturnType<typeof createZoneMaterial>> {
  constructor() {
    super(new PlaneGeometry(2, 2), createZoneMaterial());
    alwaysDrawn(this, 1);
  }

  show(zone: LifeView['mild'], at: Readonly<Vec3>, zoom: number, seconds: number): void {
    this.visible = zone !== null && zone.strength > 0;
    if (!zone || !this.visible) return;
    this.position.set(...at);
    this.scale.setScalar(zone.to * zoom);
    this.material.set({ uInner: zone.from / zone.to, uStrength: zone.strength, uTime: seconds });
  }
}

const FALL = { points: 420, turns: 6.5, tail: 0.42 };
const HOT: Readonly<Vec3> = [1, 0.95, 0.9];

/** A planet that spirals down into the star, with the gas that it stirs up behind it. */
export class Plunge extends Threads {
  constructor() {
    super(3, FALL.points);
    this.material.set({ uStrength: 1.8 });
    // It goes on inside: the outer layers of a giant are thinner than air.
    this.material.depthTest = false;
    alwaysDrawn(this, 5);
  }

  /**
   * @param share how far it has come, 0 to 1
   * @param from distance of the orbit
   * @param to where it ends up, inside the star
   */
  show(at: Readonly<Vec3>, from: number, to: number, share: number): void {
    const { position, aColor } = this.geometry.attributes;
    for (let line = 0; line < 3; line++) {
      for (let i = 0; i < FALL.points; i++) {
        const behind = i / (FALL.points - 1);
        const place = Math.max(0, share - FALL.tail * behind);
        // Slowly at first: the deeper it gets, the more gas is in its way.
        const reach =
          (from + (to - from) * place ** 1.8) * (1 + 0.01 * (line - 1) * (1 + 6 * behind));
        const angle = TAU * FALL.turns * place + 40 * DEG;
        const index = line * FALL.points + i;
        const shown = place > 0 && place < 1 ? (1 - behind) ** 1.6 + (i < 5 ? 2 : 0) : 0;
        position.setXYZ(
          index,
          ...([at[0] + reach * Math.cos(angle), at[1] + reach * Math.sin(angle)] as const),
          at[2],
        );
        aColor.setXYZ(
          index,
          HOT[0] * shown,
          HOT[1] * shown * (1 - 0.6 * behind),
          HOT[2] * shown * (1 - behind),
        );
      }
    }
    this.geometry.send();
  }
}

const FIELD = { shells: [1.7, 2.8, 4.8], around: 9, points: 48 };

/** Field lines of a simple magnet around the z axis, in radii of the star. */
export class Magnet extends LineSegments<BufferGeometry, LineBasicMaterial> {
  constructor() {
    const positions: number[] = [];
    const colors: number[] = [];
    FIELD.shells.forEach((shell, row) => {
      // Where the line leaves the star.
      const foot = Math.asin(Math.sqrt(1 / shell));
      for (let k = 0; k < FIELD.around; k++) {
        const longitude = (TAU * (k + 0.5 * (row % 2))) / FIELD.around;
        for (let i = 0; i < FIELD.points; i++) {
          const angle = foot + ((Math.PI - 2 * foot) * i) / (FIELD.points - 1);
          const reach = shell * Math.sin(angle) ** 2;
          const wide = reach * Math.sin(angle);
          const [x, y] = [wide * Math.cos(longitude), wide * Math.sin(longitude)];
          positions.push(x, y, reach * Math.cos(angle));
          const light = reach ** -0.35;
          colors.push(0.62 * light, 0.42 * light, light);
        }
      }
    });
    super(
      geometryOf(
        { position: [positions, 3], color: [colors, 3] },
        joinLines(FIELD.shells.length * FIELD.around, FIELD.points),
      ),
      new LineBasicMaterial({
        ...{ vertexColors: true, blending: AdditiveBlending },
        ...{ transparent: true, depthWrite: false },
      }),
    );
    alwaysDrawn(this, 5);
  }
}
