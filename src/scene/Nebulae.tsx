import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CustomBlending,
  Data3DTexture,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import {
  clusterStars,
  type ExampleStars,
  together,
  youngStars,
} from '@/core/cosmos/exampleStars.ts';
import { drawNebula, FULLEST, type NebulaVolume } from '@/core/cosmos/nebulaShapes.ts';
import { type CosmicPlace, fixedPlaces } from '@/core/cosmos/places.ts';
import { skyAxesOf } from '@/core/cosmos/sky.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { nebulaFragment, nebulaVertex, puffFragment, puffVertex } from '@/render/shaders/cosmos.ts';
import { largerPoints } from '@/scene/createMark.ts';
import { createPoints } from '@/scene/createPoints.ts';
import { createGrain, OVERLAY, toMatrix, Workshop } from '@/scene/volumes.ts';

const PC_KM = MPC_KM / 1e6;
/** Cells along each side of a nebula. */
const VOLUME_SIZE = 76;
/** A nebula turns from a dot into a cloud, and a cluster into stars, between these angles, radians. */
const LARGE = [0.03, 0.07] as const;
/** Star clusters that are kept ready at the same time. */
const MOST_CLUSTERS = 24;

/** Share of a nebula that is not overexposed. */
const EXPOSED_FOR = 0.97;

const DOT_COLORS: Record<string, Vec3> = {
  'Star nursery': [0.95, 0.24, 0.36],
  'Dark cloud': [0.5, 0.2, 0.22],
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

/** All of them as dots, one unit per parsec around the Sun. */
function createDots() {
  const geometry = new BufferGeometry();
  const pick = (values: (place: Place) => readonly number[], size: number) =>
    new Float32BufferAttribute(places.flatMap(values), size);
  geometry.setAttribute(
    'position',
    pick(({ position }) => position.map((km) => km / PC_KM), 3),
  );
  geometry.setAttribute(
    'aColor',
    pick(
      (place) =>
        place.kind === 'nebula'
          ? DOT_COLORS[place.nebula.kind]
          : place.cluster.globular
            ? GLOBULAR
            : OPEN,
      3,
    ),
  );
  geometry.setAttribute(
    'aRadius',
    pick(({ radius }) => [radius / PC_KM], 1),
  );
  const dots = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: puffVertex,
      fragmentShader: puffFragment,
      uniforms: {
        uStrength: { value: 1 },
        uHeight: { value: 1 },
        uLeast: { value: 5 },
        uLarger: { value: 1 },
      },
      ...OVERLAY,
    }),
  );
  dots.onBeforeRender = (renderer: WebGLRenderer) => {
    const { uHeight, uLarger } = dots.material.uniforms;
    uHeight.value = (renderer.getRenderTarget() ?? renderer.domElement).height;
    uLarger.value = largerPoints(renderer);
  };
  return dots;
}

/**
 * Light along the line of sight that only few places in a nebula exceed. Nebulae differ a lot in how
 * bright they are, and each is exposed for this, like a photo.
 */
function fullestColumn(size: number, values: Uint8Array): number {
  const columns = new Float64Array(size * size);
  for (let i = 0; i < size ** 3; i++) {
    const [red, green, blue] = [0, 1, 2].map((k) => (values[i * 4 + k] / 255) ** 2 * FULLEST);
    columns[i % columns.length] += (Math.max(red, green, blue) * 2) / size;
  }
  const lit = columns.filter((light) => light > 1e-3).sort();
  return lit[Math.floor(lit.length * EXPOSED_FOR)] ?? 1;
}

function createCloud({ size, values }: NebulaVolume, grain: Data3DTexture) {
  const volume = new Data3DTexture(values, size, size, size);
  volume.format = RGBAFormat;
  volume.type = UnsignedByteType;
  volume.minFilter = LinearFilter;
  volume.magFilter = LinearFilter;
  volume.needsUpdate = true;
  return new Mesh(
    new BoxGeometry(2, 2, 2),
    new ShaderMaterial({
      vertexShader: nebulaVertex,
      fragmentShader: nebulaFragment,
      side: BackSide,
      uniforms: {
        uVolume: { value: volume },
        uGrain: { value: grain },
        uEye: { value: new Vector3() },
        uExposure: { value: 1 / fullestColumn(size, values) },
        uStrength: { value: 1 },
      },
      ...OVERLAY,
      // The dust in it hides the stars behind.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
}

/** The gas and the stars of one place. */
interface Model {
  group: Group;
  axes: Mat3;
  /** Half the width of the box around the gas, km. */
  reach: number;
  cloud: ReturnType<typeof createCloud> | null;
  stars: ReturnType<typeof createPoints>;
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

class NebulaModels {
  readonly group = new Group();
  readonly dots = createDots();
  private readonly models = new Map<Place, Model>();
  private readonly started = new Set<Place>();
  private readonly grain = createGrain();
  private readonly workshop = new Workshop();

  constructor() {
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 20;
    this.group.add(this.dots);
  }

  update(camera: Readonly<Vec3>, strength: number, delta: number): void {
    const [x, y, z] = camera.map((km) => -km / PC_KM);
    this.dots.position.set(x, y, z);
    this.dots.material.uniforms.uStrength.value = strength;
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
    this.workshop.run(delta);
  }

  /** Works out what a place looks like from close by. */
  private start(place: Place): void {
    if (this.started.has(place)) return;
    this.started.add(place);
    if (place.kind === 'nebula') {
      this.workshop.add(drawNebula(place.nebula.id, VOLUME_SIZE), (volume) => {
        const cloud = createCloud(volume, this.grain);
        this.add(place, volume.shape.reach * PC_KM, cloud, nebulaStars(volume));
      });
      return;
    }
    const { radius, globular, distance } = place.cluster;
    this.add(place, place.radius, null, clusterStars(radius, globular, Math.round(distance)));
    const clusters = [...this.models.keys()].filter(({ kind }) => kind === 'star cluster');
    if (clusters.length > MOST_CLUSTERS) this.remove(clusters[0]);
  }

  private add(place: Place, reach: number, cloud: Model['cloud'], examples: ExampleStars): void {
    const stars = createPoints(examples);
    const group = new Group();
    const axes = skyAxesOf(place.position);
    for (const [i, object] of [cloud, stars].entries()) {
      if (!object) continue;
      object.frustumCulled = false;
      object.matrixAutoUpdate = false;
      object.renderOrder = 21 + i;
      group.add(object);
    }
    this.models.set(place, { group, axes, reach, cloud, stars });
    this.group.add(group);
  }

  private remove(place: Place): void {
    const model = this.models.get(place)!;
    this.group.remove(model.group);
    model.stars.geometry.dispose();
    model.stars.material.dispose();
    this.models.delete(place);
    this.started.delete(place);
  }

  /** Everything is measured in parsecs around the camera. */
  private pose(model: Model, offset: Readonly<Vec3>, strength: number): void {
    const { axes, reach, cloud, stars } = model;
    const middle = offset.map((km) => km / PC_KM) as Vec3;
    stars.matrix.copy(toMatrix(axes, 1, middle));
    stars.material.uniforms.uStrength.value = strength;
    if (!cloud) return;
    cloud.matrix.copy(toMatrix(axes, reach / PC_KM, middle));
    cloud.material.uniforms.uStrength.value = strength;
    const [x, y, z] = applyTranspose([0, 0, 0], axes, offset);
    cloud.material.uniforms.uEye.value.set(-x / reach, -y / reach, -z / reach);
  }
}

/** Nebulae and star clusters of the Milky Way: dots from afar, clouds and stars from close by. */
export function Nebulae() {
  const simulation = useSimulation();
  const models = useMemo(() => new NebulaModels(), []);

  useFrame((_, delta) => {
    const { nebulae } = cosmosParts(simulation);
    models.group.visible =
      nebulae > 0 || simulation.cosmos.place(simulation.rig.focusId) !== undefined;
    if (models.group.visible) models.update(simulation.rig.position, nebulae, delta);
  });

  return <primitive object={models.group} />;
}
