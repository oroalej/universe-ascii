import {
  BackSide,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix3,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  type ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { CONE, frontSpeed, vapourAt } from '@/app/collisions/dartLook.ts';
import { detailNow } from '@/app/detail.ts';
import { holeAt } from '@/core/collisions/ejecta.ts';
import { apply, applyTranspose, type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { createRandom, randomDirection } from '@/core/math/noise.ts';
import {
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { asteroidFragment } from '@/render/shaders/dartCrash.ts';
import {
  burstFragment,
  burstVertex,
  patchVertex,
  shardFragment,
  shardVertex,
} from '@/render/shaders/dartImpact.ts';
import { DART_HALF, ROSA } from '@/scene/collisions/craftModels.ts';
import { type ImpactSite, PATCH } from '@/app/collisions/impactSite.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import type { FrameState } from '@/scene/parts/SceneLayer.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

const KM_PER_METRE = 1e-3;
/** Steps along each line of sight through the dust. */
const STEPS = 60;
/** Rings of points of the fine ground, and points on each. */
const RINGS = 170;
const AROUND = 240;
/** Pieces of the craft. */
const SHARDS = 5200;
/** The front of DART is this far ahead of its middle, m, and it flies this fast, m/s. */
const NOSE = 1.3;
const SPEED = 6145;

/** Fine ground: rings that lie closer together near the middle. */
function patchGeometry({ at, axes, height }: ImpactSite): BufferGeometry {
  const points: number[] = [];
  const spots: number[] = [];
  const corners: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) {
    const share = ring / RINGS;
    const away = PATCH * (0.35 * share + 0.65 * share ** 2.2);
    for (let k = 0; k < AROUND; k++) {
      const turn = (2 * Math.PI * (k + 0.5 * (ring % 2))) / AROUND;
      const [x, y] = [away * Math.cos(turn), away * Math.sin(turn)];
      const spot = apply([0, 0, 0], axes, [x, y, height(x, y)]);
      points.push(at[0] + spot[0], at[1] + spot[1], at[2] + spot[2]);
      spots.push(x, y);
      if (ring === RINGS) continue;
      const [a, b] = [ring * AROUND + k, ring * AROUND + ((k + 1) % AROUND)];
      corners.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    }
  }
  const geometry = geometryOf({ position: [points, 3], aSpot: [spots, 2] }, corners);
  geometry.computeVertexNormals();
  return geometry;
}

const createPatch = () =>
  new SceneMaterial({
    defines: { PATCH: 1 },
    vertexShader: patchVertex,
    fragmentShader: asteroidFragment,
    uniforms: { uHere: new Matrix3(), uHole: 0, uHeat: new Vector3(), uCut: 0 },
  });

const createShards = () =>
  new SceneMaterial({
    vertexShader: shardVertex,
    fragmentShader: shardFragment,
    side: DoubleSide,
    uniforms: { uSince: -1, uSample: 1e-3, uSunView: new Vector3(), uFades: 1 },
  });

const createBurst = () =>
  new GlowMaterial({
    vertexShader: burstVertex,
    fragmentShader: burstFragment,
    side: BackSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uAxes: new Matrix3(), uEye: new Vector3(), uAhead: new Vector3(), uSun: new Vector3() },
      ...{
        uSince: 0,
        uHole: 1,
        uFront: 1,
        uReach: 1,
        uCone: new Matrix3(),
        uHalf: new Vector2(...CONE.half),
      },
      ...{
        uDust: 0,
        uVapour: 0,
        uGlow: new Vector3(),
        uHot: 0,
        uRound: 84,
        uSteps: STEPS,
        uStride: 0.075,
      },
      ...{ uSides: [new Vector4(), new Vector4()], uRandom: randomVolume() },
    },
  });

/** What the camera sees now. */
export interface ImpactNow {
  /** From the camera to the place, km. */
  seen: Vec3;
  /** The axes of the place as columns, on ecliptic axes. */
  axes: Mat3;
  sunward: Vec3;
  /** Seconds since the impact. */
  since: number;
  /** Angle of one sample of the picture. */
  sample: number;
  toView: FrameState['camera']['matrixWorldInverse'];
}

/** The impact of DART from close by: the ground that opens, pieces of the craft, vapour and the sheet of debris. */
export class DartImpact {
  readonly object = new Group();
  private readonly patch: Mesh<BufferGeometry, ReturnType<typeof createPatch>>;
  private readonly shards: Mesh<InstancedBufferGeometry, ReturnType<typeof createShards>>;
  private readonly burst = handPlaced(new Mesh(new SphereGeometry(1, 24, 12), createBurst()), 4);
  /** Where the solar arrays hit, and when. */
  private readonly sides: readonly (readonly [spot: Vec3, before: number])[];

  /**
   * @param axes the axes of DART and those of the debris as columns, on those of the place, and which way the Sun is
   * for DART
   */
  constructor(
    private readonly site: ImpactSite,
    ground: ShaderMaterial,
    { craft, cone, sun }: { craft: Mat3; cone: Mat3; sun: Vec3 },
  ) {
    this.patch = handPlaced(new Mesh(patchGeometry(site), createPatch().borrow(ground)));
    this.patch.material.uniforms.uHere.value.set(...site.axes);
    const { flying, sides } = breakApart(site, craft, sun);
    this.sides = sides;
    this.shards = handPlaced(new Mesh(flying, createShards()));
    this.burst.material.uniforms.uCone.value.set(...cone);
    this.object.add(this.patch, this.shards, this.burst);
  }

  /** Whether the fine ground is drawn instead of the rough one. */
  isNear = (seen: Vec3, since: number): boolean => length(seen) < 1.6 && since < 60;

  /** @param moon the axes of Dimorphos, and @param moonAt where it is from the camera, km */
  show(now: ImpactNow, moon: Mat3, moonAt: Vec3, dust: number): void {
    const { patch, shards, burst, sides } = this;
    const { seen, axes, sunward, since, sample, toView } = now;
    const hole = since > 0 ? holeAt(since) : 0;
    const { kelvin, strength } = vapourAt(since);

    patch.visible = this.isNear(seen, since);
    if (patch.visible) {
      place(patch, moon, KM_PER_METRE, moonAt);
      const heat = since < 0 ? 0 : 2.4 / (1 + since / 0.004) + 0.5 * Math.exp(-since / 0.15);
      patch.material.set({
        uHole: hole,
        uHeat: scale([0, 0, 0], drawnStarColor(Math.max(1200, 0.55 * kelvin)), heat),
      });
    }

    shards.visible = since > -0.001 && since < 0.25;
    if (shards.visible) {
      place(shards, axes, KM_PER_METRE, seen);
      shards.material.set({
        ...{ uSince: since, uSample: sample, uFades: 1 - ramp(since, 0.08, 0.25) },
        uSunView: new Vector3(...sunward).transformDirection(toView),
      });
    }

    const first = -Math.max(...sides.map(([, before]) => before));
    const vapour = since > first && since < 0.3 ? 1 - ramp(since, 0.02, 0.3) : 0;
    burst.visible = since > first && (vapour > 0 || dust > 0);
    if (!burst.visible) return;
    const front = Math.max(0.4, frontSpeed(Math.max(0, since)) * Math.max(0, since));
    const reach = Math.max(1.4 * front, vapour * 12000 * (since - first)) + 5 * hole + 4;
    place(burst, axes, 1.05 * reach * KM_PER_METRE, seen);
    const { material } = burst;
    // Far from the hole the sheet is thin. From far away the eye gets used to that, until it sees all of it.
    const far = Math.min(1000 * length(seen), 1.3 * front) / Math.max(0.6, hole);
    const seenThin = 0.65 * Math.max(1, (1 + far / 1.6) / 19) ** 1.05;
    // It covers less of the picture then, so that more steps are no problem.
    const wide = Math.log(Math.max(2, reach / Math.max(0.3, hole)));
    const steps = 1 + ramp(wide, 3.5, 6);
    const local = (way: Readonly<Vec3>) => applyTranspose([0, 0, 0], axes, way);
    const { elements } = toView;
    material.uniforms.uAxes.value.set(...axes);
    material.set({
      ...{ uEye: scale([0, 0, 0], local(seen), -1000), uSun: local(sunward), uSince: since },
      uAhead: local([-elements[2], -elements[6], -elements[10]]),
      ...{
        uHole: Math.max(0.05, hole),
        uFront: front,
        uReach: reach,
        uVapour: vapour,
        uDust: since > 0 ? dust * seenThin : 0,
      },
      uGlow: scale([0, 0, 0], drawnStarColor(kelvin), 2.6 * strength ** 0.6),
      uHot: since < 0 ? 0.9 : strength ** 0.55,
      uSteps: Math.round(STEPS * steps * detailNow().steps),
      uStride: Math.max(0.075, (3.6 * wide) / (2 * STEPS)),
    });
    sides.forEach(([spot, before], i) => material.uniforms.uSides.value[i].set(...spot, before));
  }

  /** The boulders in the way of the craft: the middle and the radius of each, m. */
  get blocks(): Vector4[] {
    return [this.site.atabaque, this.site.bodhran].map(
      ({ at, wide }) => new Vector4(...at, 0.42 * wide),
    );
  }
}

/** Pieces of the craft: each starts where its part of the craft meets a boulder or the ground, at that moment. */
function breakApart(site: ImpactSite, craft: Mat3, sun: Vec3) {
  const random = createRandom(610);
  const flight = apply([0, 0, 0], craft, [0, 0, -1]);
  const blocks = [site.atabaque, site.bodhran].map(({ at, wide }) => ({ at, r: 0.42 * wide }));
  const from: number[] = [];
  const flies: number[] = [];
  const sums = blocks.map(() => ({ spot: [0, 0, 0] as Vec3, before: 0, many: 0 }));
  for (let k = 0; k < SHARDS; k++) {
    // Most pieces are those of the solar arrays, which are much larger than the box.
    const side = random() < 0.5 ? 1 : -1;
    const onArray = k < 0.8 * SHARDS;
    const across = (random() - 0.5) * ROSA.wide;
    // The arrays are turned to the Sun around their arms.
    const tilt = Math.atan2(side * sun[0], sun[2]);
    const spot: Vec3 = onArray
      ? [
          side * across * Math.cos(tilt),
          side * (DART_HALF + 0.54 + ROSA.long * random()),
          -across * Math.sin(tilt),
        ]
      : [1.2 * (random() - 0.5), 1.3 * (random() - 0.5), 1.1 - 2.3 * random()];
    const start = addScaled([0, 0, 0], apply([0, 0, 0], craft, spot), flight, -NOSE);
    // How far it is to the ground, and to a boulder in front of that.
    let way = (site.height(start[0], start[1]) - start[2]) / flight[2];
    let facing: Vec3 = [0, 0, 1];
    blocks.forEach(({ at, r }, i) => {
      const off = sub([0, 0, 0], start, at);
      const along = dot(off, flight);
      const inside = r * r - (dot(off, off) - along * along);
      if (inside <= 0) return;
      const until = -along - Math.sqrt(inside);
      if (until >= way) return;
      way = until;
      facing = normalize([0, 0, 0], addScaled([0, 0, 0], off, flight, until));
      const sum = sums[i];
      addScaled(sum.spot, sum.spot, addScaled([0, 0, 0], start, flight, until), 1);
      sum.before -= until / SPEED;
      sum.many++;
    });
    const hit = addScaled([0, 0, 0], start, flight, way);
    // Aside along what it hit, and back a little.
    const aside = randomDirection(random);
    addScaled(aside, aside, facing, 0.55 - dot(aside, facing));
    aside[2] = Math.abs(aside[2]) + 0.08;
    normalize(aside, aside);
    const speed = 130 * 10 ** (1.25 * random());
    from.push(...hit, way / SPEED);
    const size = onArray ? 0.05 + 0.34 * random() ** 3 : 0.04 + 0.22 * random() ** 3;
    flies.push(...scale(aside, aside, speed), size);
  }
  const flying = new InstancedBufferGeometry();
  const shape = new PlaneGeometry(1, 1);
  flying.setAttribute('position', shape.getAttribute('position'));
  flying.setIndex(shape.getIndex());
  flying.setAttribute('aFrom', new InstancedBufferAttribute(new Float32Array(from), 4));
  flying.setAttribute('aFlies', new InstancedBufferAttribute(new Float32Array(flies), 4));
  flying.instanceCount = SHARDS;
  const sides = sums.map(
    ({ spot, before, many }) =>
      [scale([0, 0, 0], spot, 1 / Math.max(1, many)), before / Math.max(1, many)] as const,
  );
  return { flying, sides };
}

/** The axes of the cone of debris as columns, on ecliptic axes: its wide side lies from north to south on Dimorphos. */
export function coneAxes(moon: Mat3): Mat3 {
  const north: Vec3 = [moon[2], moon[5], moon[8]];
  const z = CONE.axis;
  const x = normalize([0, 0, 0], addScaled([0, 0, 0], north, z, -dot(north, z)));
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
/** Axes on those of the place instead of ecliptic ones. */
export const seenFrom = (place_: Mat3, axes: Mat3): Mat3 => multiply(transpose(place_), axes);
