import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  ClampToEdgeWrapping,
  CustomBlending,
  Data3DTexture,
  DataTexture,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RGBAFormat,
  type Texture,
  UnsignedByteType,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { inBackground } from '@/app/background.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { dataUrl } from '@/app/data.ts';
import { detailNow } from '@/app/detail.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { Outcome } from '@/core/background/jobs.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import {
  clusterStars,
  type ExampleStars,
  together,
  youngStars,
} from '@/core/cosmos/exampleStars.ts';
import type { Nebula } from '@/core/cosmos/nebulae.ts';
import { type NebulaShape, nebulaShapes } from '@/core/cosmos/nebulaShapes.ts';
import { frameOf, pictures, pictureUrl, stopAt } from '@/core/cosmos/pictures.ts';
import { type CosmicPlace, fixedPlaces } from '@/core/cosmos/places.ts';
import { skyAxesOf } from '@/core/cosmos/sky.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { grainVolume } from '@/render/noiseVolume.ts';
import { nebulaFragment, nebulaVertex, puffFragment, puffVertex } from '@/render/shaders/cosmos.ts';
import { GlowingPoints, SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { loadPicture } from '@/scene/textures.ts';

const PC_KM = MPC_KM / 1e6;
/** Cells along each side of a nebula. */
const VOLUME_SIZE = 76;
/** A nebula turns from a dot into a cloud, and a cluster into stars, between these angles, radians. */
const LARGE = [0.03, 0.07] as const;
/** Places looked at along each line of sight. The haze seen from inside a cloud needs fewer. */
const STEPS = { usual: 60, inside: 20 };
/** Star clusters that are kept ready at the same time. */
const MOST_CLUSTERS = 24;

const DOT_COLORS: Record<string, Vec3> = {
  'Star nursery': [0.95, 0.24, 0.36],
  'Dark cloud': [0.5, 0.2, 0.22],
  'Bubble around a hot star': [0.62, 0.42, 1],
  'Remains of an exploded star': [0.35, 0.65, 0.9],
  'Shell of a dying star': [0.28, 0.9, 0.7],
};
const OPEN: Vec3 = [0.36, 0.56, 1.05];
const GLOBULAR: Vec3 = [0.95, 0.72, 0.4];

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Place = Extract<CosmicPlace, { kind: 'nebula' | 'star cluster' }>;
const places = fixedPlaces.filter(
  (place): place is Place => place.kind === 'nebula' || place.kind === 'star cluster',
);

const colorOf = (place: Place): Vec3 => {
  if (place.kind === 'nebula') return DOT_COLORS[place.nebula.kind];
  return place.cluster.globular ? GLOBULAR : OPEN;
};

/** All of them as dots, one unit per parsec around the Sun. */
class Dots extends SizedPoints<
  BufferGeometry,
  { uStrength: number; uHeight: number; uLeast: number; uLarger: number }
> {
  constructor() {
    super(
      geometryOf({
        position: [places.flatMap(({ position }) => position.map((km) => km / PC_KM)), 3],
        aColor: [places.flatMap(colorOf), 3],
        aRadius: [places.map(({ radius }) => radius / PC_KM), 1],
      }),
      new OverlayMaterial({
        vertexShader: puffVertex,
        fragmentShader: puffFragment,
        uniforms: { uStrength: 1, uHeight: 1, uLeast: 5, uLarger: 1 },
      }),
    );
    alwaysDrawn(this, 20);
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    super.onBeforeRender(renderer);
    this.material.set({ uHeight: (renderer.getRenderTarget() ?? renderer.domElement).height });
  }
}

/** What the other thread worked out about a nebula, with its shape. */
interface NebulaVolume extends Outcome<'nebula'> {
  shape: NebulaShape;
}

function createCloud({ values, fullest }: Pick<NebulaVolume, 'values' | 'fullest'>) {
  const volume = new Data3DTexture(values, VOLUME_SIZE, VOLUME_SIZE, VOLUME_SIZE);
  volume.format = RGBAFormat;
  volume.type = UnsignedByteType;
  volume.minFilter = LinearFilter;
  volume.magFilter = LinearFilter;
  volume.needsUpdate = true;
  return new Mesh(
    new BoxGeometry(2, 2, 2),
    new OverlayMaterial({
      vertexShader: nebulaVertex,
      fragmentShader: nebulaFragment,
      side: BackSide,
      uniforms: {
        uVolume: volume,
        uGrain: grainVolume(),
        uEye: new Vector3(),
        uExposure: 1 / fullest,
        uStrength: 1,
        uSteps: STEPS.usual,
        uPicture: null as Texture | null,
        uFrame: new Vector4(),
        uColumn: null as Texture | null,
        uMeet: 1,
        uAround: new Vector4(),
      },
      // The dust in it hides the stars behind.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
}

/** Where the lines of sight of the picture of a nebula meet, in units of the box around it. */
const meetingOf = ({ id, radius }: Nebula, { reach }: NebulaShape): number =>
  (stopAt(id) * radius) / reach;

/** Lays the picture of a telescope over a nebula, once it has loaded. Without one, the shape stays. */
function addPicture(cloud: ReturnType<typeof createCloud>, nebula: Nebula, volume: NebulaVolume) {
  const picture = pictures[nebula.id];
  const { columns, shape } = volume;
  if (!picture || !columns) return;
  loadPicture(
    dataUrl(pictureUrl(nebula.id)),
    (texture) => {
      texture.wrapS = ClampToEdgeWrapping;
      texture.wrapT = ClampToEdgeWrapping;
      texture.generateMipmaps = false;
      texture.minFilter = LinearFilter;
      const column = new DataTexture(columns, VOLUME_SIZE, VOLUME_SIZE, RedFormat, HalfFloatType);
      column.minFilter = LinearFilter;
      column.magFilter = LinearFilter;
      column.needsUpdate = true;
      const { east, north, half } = frameOf(picture, nebula);
      cloud.material.set({
        uPicture: texture,
        uColumn: column,
        uMeet: meetingOf(nebula, shape),
        uAround: [...picture.around, picture.outside],
        uFrame: [east / shape.reach, north / shape.reach, half / shape.reach, 1],
      });
    },
    () => console.warn(`Could not load the picture of ${nebula.name}; using its shape alone`),
  );
}

/** The gas and the stars of one place. */
interface Model {
  group: Group;
  axes: Mat3;
  /** Half the width of the box around the gas, km. */
  reach: number;
  cloud: ReturnType<typeof createCloud> | null;
  stars: GlowingPoints;
}

const nebulaStars = ({ shape }: NebulaVolume): ExampleStars => {
  const marked: ExampleStars = {
    positions: new Float32Array(shape.stars.flatMap(({ position }) => position)),
    colors: new Float32Array(shape.stars.flatMap(({ color }) => [...color])),
    sizes: new Float32Array(shape.stars.map(({ size }) => size)),
  };
  const { cluster } = shape;
  return cluster
    ? together([youngStars(cluster.count, cluster.radius, cluster.middle ?? [0, 0, 0]), marked])
    : marked;
};

/** Nebulae and star clusters of the Milky Way: dots from afar, clouds and stars from close by. */
export class Nebulae extends SceneLayer {
  readonly object = new Group();
  private readonly dots = new Dots();
  private readonly models = new Map<Place, Model>();
  private readonly started = new Set<Place>();

  constructor(simulation: Simulation) {
    super(simulation);
    // Never drawn: it has the shader of all nebulae translated before the first one is visited.
    const example = createCloud({ values: new Uint8Array(0), fullest: 1 });
    example.visible = false;
    this.object.add(this.dots, example);
  }

  update(): void {
    const { simulation, object } = this;
    const { cosmos, rig } = simulation;
    const { nebulae: strength } = cosmosParts(simulation);
    object.visible = strength > 0 || cosmos.place(rig.focusId) !== undefined;
    if (!object.visible) return;
    const camera = rig.position;
    const [x, y, z] = camera.map((km) => -km / PC_KM);
    this.dots.position.set(x, y, z);
    this.dots.material.set({ uStrength: strength });
    this.dots.visible = strength > 0;
    const offset: Vec3 = [0, 0, 0];
    for (const place of places) {
      sub(offset, place.position, camera);
      const angle = place.radius / length(offset);
      const shown = angle > LARGE[0];
      if (shown) this.start(place);
      const model = this.models.get(place);
      if (!model) continue;
      model.group.visible = shown;
      if (shown) this.pose(model, offset, smooth(...LARGE, angle));
    }
  }

  /** Works out what a place looks like from close by. */
  private start(place: Place): void {
    if (this.started.has(place)) return;
    this.started.add(place);
    if (place.kind === 'nebula') {
      const { nebula } = place;
      const shape = nebulaShapes[nebula.id]();
      const meet = pictures[nebula.id] ? meetingOf(nebula, shape) : null;
      void inBackground('nebula', { id: nebula.id, size: VOLUME_SIZE, meet }).then((outcome) => {
        const volume = { ...outcome, shape };
        const cloud = createCloud(volume);
        addPicture(cloud, nebula, volume);
        this.add(place, shape.reach * PC_KM, cloud, nebulaStars(volume));
      });
      return;
    }
    const { radius, globular, distance } = place.cluster;
    this.add(place, place.radius, null, clusterStars(radius, globular, Math.round(distance)));
    const clusters = [...this.models.keys()].filter(({ kind }) => kind === 'star cluster');
    if (clusters.length > MOST_CLUSTERS) this.remove(clusters[0]);
  }

  private add(place: Place, reach: number, cloud: Model['cloud'], examples: ExampleStars): void {
    const stars = handPlaced(new GlowingPoints(examples), 22);
    const group = new Group();
    const axes = skyAxesOf(place.position);
    if (cloud) group.add(handPlaced(cloud, 21));
    group.add(stars);
    this.models.set(place, { group, axes, reach, cloud, stars });
    this.object.add(group);
  }

  private remove(place: Place): void {
    const model = this.models.get(place)!;
    this.object.remove(model.group);
    model.stars.geometry.dispose();
    model.stars.material.dispose();
    this.models.delete(place);
    this.started.delete(place);
  }

  /** Everything is measured in parsecs around the camera. */
  private pose(model: Model, offset: Readonly<Vec3>, strength: number): void {
    const { axes, reach, cloud, stars } = model;
    const middle = offset.map((km) => km / PC_KM) as Vec3;
    place(stars, axes, 1, middle);
    // The stars of a pictured cluster would hide the picture.
    const pictured = cloud?.material.uniforms.uFrame.value.w === 1;
    stars.material.set({ uStrength: strength * (pictured ? 0.4 : 1) });
    if (!cloud) return;
    place(cloud, axes, reach / PC_KM, middle);
    // Gas is thin: from inside a large cloud you hardly see it, only the smaller ones in it.
    const inside = smooth(0.25, 1.3, length(middle) / (reach / PC_KM));
    const eye = applyTranspose([0, 0, 0], axes, offset);
    cloud.material.set({
      uStrength: strength * (0.1 + 0.9 * inside),
      uSteps: (inside < 0.4 ? STEPS.inside : STEPS.usual) * detailNow().steps,
      uEye: scale(eye, eye, -1 / reach),
    });
  }
}
