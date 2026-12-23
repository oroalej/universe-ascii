import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  FloatType,
  HalfFloatType,
  InstancedBufferGeometry,
  LinearFilter,
  LineSegments,
  Matrix3,
  Mesh,
  Points,
  RepeatWrapping,
  RGFormat,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { fetchPacked, dataUrl } from '@/app/data.ts';
import { inBackground } from '@/app/background.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { halfFloats } from '@/core/math/halfFloat.ts';
import { createRandom } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { basins } from '@/core/moon/basins.ts';
import { MOON_RADIUS } from '@/core/moon/drift.ts';
import { around, ballsAt, type BirthRecord, freshMoments, patternsAt } from '@/core/moon/record.ts';
import { birth } from '@/core/moon/story.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import {
  ballFragment,
  ballVertex,
  cloudDiscFragment,
  cloudDiscVertex,
  earthFragment,
  ejectaVertex,
  incomingVertex,
  moonFragment,
  shellFragment,
  shellVertex,
  sparkFragment,
  trailFragment,
  trailVertex,
  worldVertex,
} from '@/render/shaders/moonStory.ts';
import { dustVertex, sprayFragment, sprayVertex } from '@/render/shaders/melt.ts';
import { MeltStream } from '@/scene/MeltStream.ts';
import { geometryOf, joinLines, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced } from '@/scene/parts/placement.ts';
import { samplesDown } from '@/scene/screenSize.ts';
import { unitSphere } from '@/scene/spheres.ts';

/** What the story draws. Lengths of the collision are in thousands of km, as in its record. */

/** The computed collision, once it has been loaded. Loads on the first call. */
export function loadBirth(): () => BirthRecord | null {
  let record: BirthRecord | null = null;
  let asked = false;
  return () => {
    if (!asked) {
      asked = true;
      fetchPacked(dataUrl('moon/birth.bin'))
        .then((data) => inBackground('moonBirth', { data }))
        .then((parsed) => (record = parsed))
        .catch((error: unknown) => console.warn('Could not load the birth of the Moon', error));
    }
    return record;
  };
}

/** How far the ground is from the middle of the Earth and how warm, for each direction, at any time. */
export class GroundMap extends DataTexture {
  private readonly values: Float32Array;

  constructor(across: number, down: number) {
    const values = new Float32Array(across * down * 2);
    super(halfFloats(values), across, down, RGFormat, HalfFloatType);
    this.values = values;
    this.wrapS = RepeatWrapping;
    this.minFilter = this.magFilter = LinearFilter;
  }

  /** @returns the angle by which the map has turned, radians */
  show({ head, heights, warmth }: BirthRecord, hours: number): number {
    const { four, weights } = around(head.moments, hours);
    const { values } = this;
    values.fill(0);
    four.forEach((moment, k) => {
      const [height, warm] = [heights[moment], warmth[moment]];
      const [tall, hot] = [weights[k] * head.height, (weights[k] * head.heat) / 1000];
      for (let i = 0; i < height.length; i++) {
        values[2 * i] += height[i] * tall;
        values[2 * i + 1] += warm[i] * hot;
      }
    });
    this.image.data = halfFloats(values);
    this.needsUpdate = true;
    return four.reduce((sum, moment, k) => sum + weights[k] * head.turned[moment], 0);
  }
}

const flat = (() => {
  const texture = new DataTexture(new Float32Array([6.371, 2]), 1, 1, RGFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
})();

/** The Earth or Theia. */
export class YoungWorld extends Mesh<BufferGeometry, ReturnType<typeof YoungWorld.look>> {
  private static look(rock: Vec3, radius: number) {
    return new SceneMaterial({
      vertexShader: worldVertex,
      fragmentShader: earthFragment,
      uniforms: {
        ...{
          uSurface: flat as Texture,
          uBent: 0,
          uRadius: radius,
          uComputed: 0,
          uWarm: 2,
          uCooled: 0,
        },
        ...{ uMap: null as Texture | null, uCloudMap: null as Texture | null },
        ...{ uHasMap: false, uHasCloudMap: false, uMapGain: 1 },
        ...{ uCrust: 1, uVapour: 0, uSteam: 0, uSea: 0, uLand: 0, uToday: 0 },
        ...{ uRock: new Vector3(...rock), uTime: 0, uRandom: randomVolume() },
        ...{ uNames: new Vector3(), uNamedAt: new Vector3() },
        ...{ uSun: new Vector3(1, 0, 0), uSunPosition: new Vector3(1, 0, 0), uSunRadius: 1 },
        ...{ uMoon: new Vector4(), uAir: new Vector3(), uAirStrength: 0 },
      },
    });
  }
  constructor(rock: Vec3, radius: number) {
    super(unitSphere, YoungWorld.look(rock, radius));
    handPlaced(this);
  }
}

/** Middle of each basin on the axes of the Moon, and the angle of its radius. */
const basinPlaces = basins.map(({ at: [latitude, east], width }) => {
  const [up, along] = [latitude * DEG, east * DEG];
  return new Vector4(
    Math.cos(up) * Math.cos(along),
    Math.cos(up) * Math.sin(along),
    Math.sin(up),
    width / 2 / MOON_RADIUS,
  );
});
/** Shared by everything that knows about the basins. */
const struck = { uBasins: basinPlaces, uSince: basins.map(() => -1) };

export class YoungMoon extends Mesh<BufferGeometry, ReturnType<typeof YoungMoon.look>> {
  private static look() {
    return new SceneMaterial({
      vertexShader: worldVertex,
      fragmentShader: moonFragment,
      uniforms: {
        ...{ ...struck, uRandom: randomVolume() },
        ...{ uSurface: flat as Texture, uBent: 0, uRadius: 1, uMapLod: 0 },
        ...{ uMap: null as Texture | null, uReliefMap: null as Texture | null },
        ...{ uPastMap: null as Texture | null, uHasMaps: false },
        ...{ uAgo: 4.4, uWarm: 2, uSkin: 0, uPale: 0, uKnown: 0 },
        ...{ uRays: new Vector2(), uTime: 0, uSun: new Vector3(1, 0, 0) },
        ...{ uEarthLight: new Vector3(), uEarthWay: new Vector3(1, 0, 0), uToMoon: new Matrix3() },
      },
    });
  }
  constructor() {
    super(unitSphere, YoungMoon.look());
    handPlaced(this);
  }

  /** @param since seconds since each basin was struck, negative before that */
  strike(since: readonly number[]): void {
    this.material.uniforms.uSince.value = [...since];
  }
}

/** Points whose shader works out their size on the screen from their size in space. */
class SizedPoints<
  Geometry extends BufferGeometry,
  Uniforms extends { uHeight: number },
> extends Points<Geometry, SceneMaterial<Uniforms>> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.uniforms.uHeight.value = samplesDown(renderer);
  }
}

const sprayUniforms = () => ({
  uHeight: 1,
  uLeast: 1.25,
  uStrength: 1,
  uOrigins: 0,
  uThick: 1,
  uCooled: 0,
  uSun: new Vector3(1, 0, 0),
});
const DROPS = 16;

/** Everything that the collision throws out, as computed: streams of melt, their spray and the vapour. */
export class Debris {
  private live: LiveGeometry<
    'position' | 'aState' | 'aMatter' | 'aGoing' | 'aOne' | 'aTwo'
  > | null = null;
  private fresh: number[] = [];
  private readonly named = { aOne: -1, aTwo: -1 };
  readonly stream = new MeltStream(new BufferGeometry());
  readonly spray = handPlaced(
    new SizedPoints(
      new InstancedBufferGeometry(),
      new GlowMaterial({
        vertexShader: sprayVertex,
        fragmentShader: sprayFragment,
        uniforms: sprayUniforms(),
      }) as SceneMaterial<ReturnType<typeof sprayUniforms>>,
    ),
    2,
  );
  readonly haze = handPlaced(
    new SizedPoints(
      new BufferGeometry(),
      new GlowMaterial({
        defines: { HAZE: 1 },
        vertexShader: sprayVertex,
        fragmentShader: sprayFragment,
        uniforms: sprayUniforms(),
      }) as SceneMaterial<ReturnType<typeof sprayUniforms>>,
    ),
    3,
  );

  /** Puts every piece where it is after some hours. */
  show(record: BirthRecord, hours: number): void {
    const { position, aState, aGoing } = (this.live ??= this.receive(record)).attributes;
    const { head, places, heat, apart } = record;
    const { moments, from } = head;
    const { four, weights } = around(moments, Math.max(hours, moments[from]));
    const known = four.map((i) => Math.max(0, i - from));
    const at = position.array as Float32Array;
    const going = aGoing.array as Float32Array;
    const [a, b, c, d] = known.map((i) => places[i]);
    const [p, q, r, s] = weights.map((weight) => weight * head.place);
    const pace = head.place / Math.max(1e-3, moments[four[2]] - moments[four[1]]);
    for (let i = 0; i < at.length; i++) {
      at[i] = a[i] * p + b[i] * q + c[i] * r + d[i] * s;
      going[i] = (c[i] - b[i]) * pace;
    }
    const state = aState.array as Float32Array;
    const share = weights[2] + weights[3];
    const [before, after] = [known[1], known[2]];
    const [hot, hotter] = [heat[before], heat[after]];
    const [near, far] = [apart[before], apart[after]];
    const warm = head.heat / 1000;
    for (let i = 0; i < hot.length; i++) {
      const inside = hot[i] === 0 || hotter[i] === 0;
      state[2 * i] = inside ? 0 : (hot[i] + (hotter[i] - hot[i]) * share) * warm;
      state[2 * i + 1] = 2 ** ((near[i] + (far[i] - near[i]) * share - 128) / 16);
    }
    position.needsUpdate = aState.needsUpdate = aGoing.needsUpdate = true;
    const { one, two, share: second } = patternsAt(head, this.fresh, hours);
    this.name('aOne', record, one);
    this.name('aTwo', record, two);
    this.stream.material.set({ uShare: second });
  }

  /** How far the Earth had turned when it got its two patterns, and the share of the second. */
  patterns({ head }: BirthRecord, hours: number): Vec3 {
    if (this.fresh.length === 0) this.fresh = freshMoments(head);
    const { one, two, share } = patternsAt(head, this.fresh, hours);
    return [head.turned[head.from + one], head.turned[head.from + two], share];
  }

  private name(which: 'aOne' | 'aTwo', { head, places }: BirthRecord, moment: number): void {
    if (this.named[which] === moment) return;
    this.named[which] = moment;
    const attribute = this.live!.attributes[which];
    const names = attribute.array as Float32Array;
    const from = places[moment];
    for (let i = 0; i < names.length; i++) names[i] = from[i] * head.place;
    attribute.needsUpdate = true;
  }

  private receive({ head, matter }: BirthRecord) {
    const three = (): [Float32Array, number] => [new Float32Array(head.grains * 3), 3];
    const live = new LiveGeometry({
      ...{ position: three(), aGoing: three(), aOne: three(), aTwo: three() },
      aState: [new Float32Array(head.grains * 2), 2],
      aMatter: [Float32Array.from(matter), 1],
    });
    this.fresh = freshMoments(head);
    const many = new InstancedBufferGeometry();
    for (const name of ['position', 'aGoing', 'aState', 'aMatter'] as const)
      many.setAttribute(name, live.attributes[name]);
    many.instanceCount = DROPS;
    this.spray.geometry = many;
    this.haze.geometry = live;
    this.stream.grains = live;
    return live;
  }
}

const TRAIL = 14;

/** What the debris has become: balls that bump, stick, and leave one Moon. */
export class Balls {
  readonly balls = handPlaced(
    new SizedPoints(
      LiveGeometry.ofSize(1, { position: 3, aRadius: 1, aColor: 3 }),
      new SceneMaterial({
        vertexShader: ballVertex,
        fragmentShader: ballFragment,
        uniforms: {
          ...{ uHeight: 1, uLeast: 1.8, uStrength: 1, uWarm: 2 },
          ...{ uSunView: new Vector3(), uRandom: randomVolume() },
        },
      }),
    ),
  );
  readonly trails = handPlaced(
    new LineSegments(
      LiveGeometry.ofSize(1, { position: 3, aRadius: 1, aBehind: 1 }),
      new GlowMaterial({
        vertexShader: trailVertex,
        fragmentShader: trailFragment,
        uniforms: { uTurn: 0, uTurnAt: birth.moon.distance / 1000, uStrength: 0 },
      }),
    ),
    3,
  );
  private found = new Float32Array(0);
  /** Place and radius of the one that becomes the Moon, 1000 km. */
  readonly moon: [x: number, y: number, z: number, radius: number] = [0, 0, 0, 0];

  show(record: BirthRecord, hours: number): void {
    const many = record.head.balls;
    if (this.found.length === 0) this.receive(record);
    const { found } = this;
    const count = ballsAt(record, hours, found);
    for (let k = 0; k < 4; k++) this.moon[k] = found[k];
    const { position, aRadius } = this.balls.geometry.attributes;
    const trail = this.trails.geometry.attributes;
    for (let i = 0; i < many; i++) {
      const there = i < count;
      // The largest has a ground of its own.
      const radius = there && i > 0 ? found[4 * i + 3] : 0;
      const [x, y, z] = there ? found.subarray(4 * i, 4 * i + 3) : [0, 0, 0];
      position.setXYZ(i, x, y, z);
      aRadius.setX(i, radius);
      const shown = there ? found[4 * i + 3] : 0;
      for (let k = i * TRAIL; k < (i + 1) * TRAIL; k++) {
        trail.position.setXYZ(k, x, y, z);
        trail.aRadius.setX(k, shown);
      }
    }
    for (const attribute of [position, aRadius, trail.position, trail.aRadius])
      attribute.needsUpdate = true;
  }

  private receive({ head, same, matter }: BirthRecord): void {
    const many = head.balls;
    this.found = new Float32Array(4 * many);
    const colors = new Float32Array(3 * many);
    for (let i = 0; i < many; i++) {
      const ofTheia = same[i] < matter.length && matter[same[i]] >= 2;
      const light = 0.75 + 0.5 * ((i * 0.618034) % 1);
      colors.set([light, light * (ofTheia ? 0.96 : 0.9), light * (ofTheia ? 1.02 : 0.85)], 3 * i);
    }
    this.balls.geometry = new LiveGeometry({
      position: [new Float32Array(3 * many), 3],
      aRadius: [new Float32Array(many), 1],
      aColor: [colors, 3],
    });
    const behind = Float32Array.from({ length: many * TRAIL }, (_, k) => (k % TRAIL) / (TRAIL - 1));
    this.trails.geometry = new LiveGeometry(
      {
        position: [new Float32Array(3 * many * TRAIL), 3],
        aRadius: [new Float32Array(many * TRAIL), 1],
        aBehind: [behind, 1],
      },
      joinLines(many, TRAIL),
    );
  }
}

/** x, y = unit direction; z = 0 at the inner edge and 1 at the outer edge. */
const annulus = (() => {
  const [around_, across] = [128, 6];
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= around_; i++) {
    const angle = (TAU * i) / around_;
    for (let k = 0; k <= across; k++) {
      positions.push(Math.cos(angle), Math.sin(angle), k / across);
      if (i === around_ || k === across) continue;
      const at = i * (across + 1) + k;
      index.push(at, at + 1, at + across + 1, at + 1, at + across + 2, at + across + 1);
    }
  }
  return geometryOf({ position: [positions, 3] }, index);
})();

/** Layers of the flat cloud around the Earth, so that it is not thin from the side. */
/** The bulge that the tides raise in the seas, as a clear shell. */
export const createBulge = () =>
  handPlaced(
    new Mesh(
      unitSphere,
      new GlowMaterial({
        vertexShader: shellVertex,
        fragmentShader: shellFragment,
        uniforms: { uColor: new Vector3(0.22, 0.55, 1), uStrength: 0 },
      }),
    ),
    3,
  );

const LAYERS = [-1, -0.45, 0, 0.45, 1];
export const cloudLayers = () =>
  LAYERS.map((layer) =>
    handPlaced(
      new Mesh(
        annulus,
        new GlowMaterial({
          vertexShader: cloudDiscVertex,
          fragmentShader: cloudDiscFragment,
          side: DoubleSide,
          uniforms: {
            ...{ uRandom: randomVolume(), uEdges: new Vector2(7, 40), uLayer: layer },
            ...{ uStrength: 0, uWarm: 3, uLap: 0 },
          },
        }),
      ),
      2,
    ),
  );

const GRAINS_OF_DUST = 26_000;
/** What is too small to be followed. Only the balls are computed; this shows that there is more. */
export function createDust() {
  const random = createRandom(4_510);
  const orbits = new Float32Array(4 * GRAINS_OF_DUST);
  for (let i = 0; i < GRAINS_OF_DUST; i++) {
    // Most of it is close to the Earth.
    const away = 7.4 + 46 * random() ** 1.9;
    const high = (random() + random() + random() - 1.5) * 0.05 * away;
    orbits.set([away, TAU * random(), high, random()], 4 * i);
  }
  return handPlaced(
    new SizedPoints(
      geometryOf({
        position: [new Float32Array(3 * GRAINS_OF_DUST), 3],
        aOrbit: [orbits, 4],
      }),
      new GlowMaterial({
        vertexShader: dustVertex,
        fragmentShader: sprayFragment,
        uniforms: {
          ...{ uHeight: 1, uLeast: 1.25, uStrength: 0, uWarm: 2 },
          ...{ uLap: 0, uLapAt: 25, uSwept: 60 },
        },
      }),
    ),
    2,
  );
}

const RUBBLE = 900;
/** What each basin throws up. */
export function createEjecta(): Points {
  const random = createRandom(20_261_223);
  const count = basins.length * RUBBLE;
  const seeds = Float32Array.from({ length: 4 * count }, random);
  const which = Float32Array.from({ length: count }, (_, i) => Math.floor(i / RUBBLE));
  const points = new Points(
    geometryOf({
      position: [new Float32Array(3 * count), 3],
      aSeed: [seeds, 4],
      aBasin: [which, 1],
    }),
    new GlowMaterial({ vertexShader: ejectaVertex, fragmentShader: sparkFragment }),
  );
  return handPlaced(points);
}

const TAIL = 26;
/** The rocks that come down on the Moon. */
export function createIncoming() {
  const count = basins.length * TAIL;
  return handPlaced(
    new SizedPoints(
      geometryOf({
        position: [new Float32Array(3 * count), 3],
        aBasin: [Float32Array.from({ length: count }, (_, i) => Math.floor(i / TAIL)), 1],
        aBehind: [Float32Array.from({ length: count }, (_, i) => (i % TAIL) / (TAIL - 1)), 1],
      }),
      new SceneMaterial({
        vertexShader: incomingVertex,
        fragmentShader: sparkFragment,
        uniforms: { uHeight: 1 },
      }),
    ),
  );
}
