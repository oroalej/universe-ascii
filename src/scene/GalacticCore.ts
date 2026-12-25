import {
  BackSide,
  BoxGeometry,
  type BufferGeometry,
  CustomBlending,
  Data3DTexture,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LineSegments,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { inBackground } from '@/app/background.ts';
import { detailNow } from '@/app/detail.ts';
import { firstPicture } from '@/app/firstPicture.ts';
import { GALACTIC_TO_ECLIPTIC, galaxyParts, galaxyPlace } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { TAU } from '@/core/constants.ts';
import { youngStars } from '@/core/cosmos/exampleStars.ts';
import {
  carried,
  CORE_SPEED,
  hotClouds,
  radioThreads,
  RING_TURN,
  WIND_LOBES,
  youngClusters,
} from '@/core/galaxy/core.ts';
import { GAS_CELLS, GAS_REACH } from '@/core/galaxy/coreGas.ts';
import { chanceAt, createRandom, randomDirection } from '@/core/math/noise.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { grainVolume } from '@/render/noiseVolume.ts';
import {
  CORE_STEPS,
  coreFragment,
  coreStarVertex,
  coreVertex,
  threadFragment,
  threadVertex,
} from '@/render/shaders/core.ts';
import { puffFragment, puffVertex } from '@/render/shaders/cosmos.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf, joinLines, LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

const PC_KM = KPC_KM / 1000;
/** Everything is in here, pc from the centre to each side. */
const REACH: Readonly<Vec3> = [GAS_REACH[0], GAS_REACH[1], WIND_LOBES.south];

function createGas(values: Uint8Array<ArrayBuffer>) {
  const volume = new Data3DTexture(values, ...GAS_CELLS);
  volume.format = RedFormat;
  volume.type = UnsignedByteType;
  volume.unpackAlignment = 1;
  volume.minFilter = LinearFilter;
  volume.magFilter = LinearFilter;
  volume.wrapS = RepeatWrapping;
  volume.needsUpdate = true;
  return new Mesh(
    new BoxGeometry(...(REACH.map((reach) => 2 * reach) as Vec3)),
    new OverlayMaterial({
      vertexShader: coreVertex,
      fragmentShader: coreFragment,
      side: BackSide,
      uniforms: {
        ...{ uGas: volume, uGrain: grainVolume(), uReach: new Vector3(...REACH) },
        ...{ uEye: new Vector3(), uLaps: 0, uStrength: 1, uSteps: CORE_STEPS },
      },
      // The dust in it hides the stars behind.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
}

/** Points along each thread. */
const THREAD_POINTS = 9;

/** The radio threads. All stand as far from us as the black hole, because their distance is not known. */
function createThreads() {
  const positions: number[] = [];
  const lights: number[] = [];
  let lines = 0;
  radioThreads.forEach(({ place: [x, y, z], length, lean, count, span }, group) => {
    const [up, aside] = [Math.cos(lean), Math.sin(lean)];
    for (let i = 0; i < count; i++) {
      const chance = [1, 2, 3].map((k) => chanceAt(group, i, k) - 0.5);
      const across = count > 1 ? span * (i / (count - 1) - 0.5) : 0;
      // A long thread is a bundle of its own, with ends that do not line up.
      const half = 0.5 * length * (count > 1 ? 1 - 0.7 * (chance[0] + 0.5) * (i % 3 ? 1 : 0) : 1);
      const bend = 0.05 * length * chance[1];
      const light = (0.55 + 0.9 * (chance[2] + 0.5)) * Math.min(1.5, 0.55 + length / 40);
      for (let j = 0; j < THREAD_POINTS; j++) {
        const share = (2 * j) / (THREAD_POINTS - 1) - 1;
        const off = across + bend * (1 - share * share);
        const along = half * share + chance[0] * 0.2 * length * (count > 1 ? 1 : 0);
        positions.push(x, y + along * aside + off * up, z + along * up - off * aside);
        lights.push(light * (1 - Math.abs(share) ** 3 * 0.85));
      }
      lines++;
    }
  });
  return new LineSegments(
    geometryOf({ position: [positions, 3], aLight: [lights, 1] }, joinLines(lines, THREAD_POINTS)),
    new OverlayMaterial({
      vertexShader: threadVertex,
      fragmentShader: threadFragment,
      uniforms: { uStrength: 1 },
    }),
  );
}

/**
 * Example stars of the crowd: as many for each doubling of the distance from the centre, and flatter
 * further out, like the measured layers.
 */
const CROWD = { count: 2400, from: 4, to: 190, flat: [0.6, 0.3] };
/** Stars drawn for each young cluster. */
const CLUSTER_STARS = 130;
const OLD: Readonly<Vec3> = [1, 0.74, 0.42];
const WHITE: Readonly<Vec3> = [1, 0.92, 0.8];

function createStars() {
  const random = createRandom(1990);
  const positions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const homes: number[] = [];
  for (let i = 0; i < CROWD.count; i++) {
    const share = random();
    const radius = CROWD.from * (CROWD.to / CROWD.from) ** share;
    const [x, y, z] = randomDirection(random);
    const flat = CROWD.flat[0] + (CROWD.flat[1] - CROWD.flat[0]) * share;
    positions.push(x * radius, y * radius, z * radius * flat);
    const light = 0.3 + 0.8 * random() ** 3;
    colors.push(...(random() < 0.25 ? WHITE : OLD).map((part) => part * light));
    sizes.push(random() < 0.1 ? 2 : 1);
    homes.push(-1);
  }
  youngClusters.forEach(({ radius }, home) => {
    const {
      positions: places,
      colors: looks,
      sizes: widths,
    } = youngStars(CLUSTER_STARS, radius, [0, 0, 0]);
    positions.push(...places);
    colors.push(...looks);
    sizes.push(...widths);
    homes.push(...widths.fill(home));
  });
  return alwaysDrawn(
    new SizedPoints(
      geometryOf({
        ...{ position: [positions, 3], aColor: [colors, 3] },
        ...{ aSize: [sizes, 1], aHome: [homes, 1] },
      }),
      new OverlayMaterial({
        vertexShader: coreStarVertex(youngClusters.length),
        fragmentShader: galaxyFragment,
        uniforms: {
          ...{ uStrength: 1, uLarger: 1, uMoved: 0 },
          uHomes: youngClusters.map(() => new Vector3()),
        },
      }),
    ),
    20,
  );
}

/** Soft spots: gas that young stars make glow, and the light of the clusters themselves. */
const SPOTS: readonly { place: Vec3; radius: number; color: Readonly<Vec3> }[] = [
  ...hotClouds.map(({ place, radius }) => ({
    ...{ place, radius },
    color: [1.15, 0.36, 0.62] as const,
  })),
  ...youngClusters.map(({ place, radius }) => ({
    ...{ place, radius: 2.5 * radius },
    color: [0.7, 0.95, 1.5] as const,
  })),
];

class Spots extends SizedPoints<
  LiveGeometry<'position'>,
  { uStrength: number; uHeight: number; uLeast: number; uLarger: number }
> {
  constructor() {
    const geometry = new LiveGeometry({ position: [new Float32Array(SPOTS.length * 3), 3] });
    const look: BufferGeometry = geometry;
    look.setAttribute(
      'aColor',
      new Float32BufferAttribute(
        SPOTS.flatMap(({ color }) => color),
        3,
      ),
    );
    look.setAttribute(
      'aRadius',
      new Float32BufferAttribute(
        SPOTS.map(({ radius }) => 2 * radius),
        1,
      ),
    );
    super(
      geometry,
      new OverlayMaterial({
        vertexShader: puffVertex,
        fragmentShader: puffFragment,
        uniforms: { uStrength: 1, uHeight: 1, uLeast: 7, uLarger: 1 },
      }),
    );
    alwaysDrawn(this, 19);
  }

  moveTo(myr: number): void {
    const { position } = this.geometry.attributes;
    SPOTS.forEach(({ place }, i) => position.setXYZ(i, ...carried(place, myr)));
    position.needsUpdate = true;
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    super.onBeforeRender(renderer);
    this.material.set({ uHeight: (renderer.getRenderTarget() ?? renderer.domElement).height });
  }
}

/** How much fainter everything here is from close to the black hole. */
const BEHIND = 0.93;
/** Share of the usual steps through the gas then. */
const BEHIND_STEPS = 0.5;

/** The gas, the young stars and the radio threads around the centre of the Milky Way. */
export class GalacticCore extends SceneLayer {
  private readonly threads = handPlaced(createThreads(), 19);
  private readonly stars = handPlaced(createStars(), 20);
  private readonly spots = handPlaced(new Spots(), 19);
  readonly object = handPlaced(new Group().add(this.threads, this.stars, this.spots));
  private gas: Mesh<BufferGeometry, ReturnType<typeof createGas>['material']> | null = null;
  private started = false;

  constructor(simulation: Simulation) {
    super(simulation);
    void firstPicture.then(() => this.prepare());
  }

  update(): void {
    const { simulation, object, gas } = this;
    const { core: near, inner } = galaxyParts(simulation);
    // Within all this gas, only what is closest to the black hole can be made out.
    const core = near * (1 - BEHIND * inner);
    object.visible = core > 0;
    if (!object.visible) return;
    // The scene works in km around the camera; here one unit is a parsec, which looks the same.
    const local = sub([0, 0, 0], galaxyPlace(simulation), simulation.rig.position);
    place(object, GALACTIC_TO_ECLIPTIC, 1, scale(local, local, 1 / PC_KM));
    const myr = simulation.coreTime.years / 1e6;
    for (const part of [this.threads, this.stars, this.spots]) {
      part.material.uniforms.uStrength.value = core;
    }
    this.spots.moveTo(myr);
    const { uHomes, uMoved } = this.stars.material.uniforms;
    youngClusters.forEach(({ place: at }, i) => uHomes.value[i].set(...carried(at, myr)));
    uMoved.value = CORE_SPEED * myr;
    if (!gas) return;
    const eye = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, local);
    gas.material.set({
      uEye: scale(eye, eye, -1),
      uLaps: (RING_TURN * myr) / TAU,
      uStrength: core,
      uSteps: CORE_STEPS * detailNow().steps * (inner > 0.5 ? BEHIND_STEPS : 1),
    });
  }

  private prepare(): void {
    if (this.started) return;
    this.started = true;
    void inBackground('coreGas', null).then((values) => {
      this.gas = handPlaced(createGas(values), 18);
      this.object.add(this.gas);
    });
  }
}
