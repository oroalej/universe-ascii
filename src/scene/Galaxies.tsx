import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  DataArrayTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  Points,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
} from 'three';
import { dataUrl } from '@/app/data.ts';
import { cosmosParts, magnification } from '@/app/cosmosParts.ts';
import { GALAXY_POSITION } from '@/app/galaxy.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { galaxyStars } from '@/core/cosmos/exampleStars.ts';
import { bulgeOf, type Galaxy, isDisc, lookOf, poseOf } from '@/core/cosmos/galaxies.ts';
import { clearUnder, drawOtherGalaxy, layPicture, MAP_REACH } from '@/core/cosmos/galaxyMaps.ts';
import type { MapPicture } from '@/core/cosmos/galaxyMaps.ts';
import { discToPicture, frameOf, pictures, pictureUrl } from '@/core/cosmos/pictures.ts';
import { discAxes, placeOnSky, skyAt } from '@/core/cosmos/sky.ts';
import { DEG } from '@/core/constants.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { dot, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  galaxiesFragment,
  galaxiesVertex,
  GALAXY_HEIGHT,
  galaxyDotVertex,
} from '@/render/shaders/cosmos.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { createPoints } from '@/scene/createPoints.ts';
import { keepSize } from '@/scene/createMark.ts';
import { OVERLAY, toMatrix, Workshop } from '@/scene/volumes.ts';

const KPC = 1e-3;
/** Galaxies that are drawn as more than a dot at the same time, and different discs among them. */
const MOST = 48;
const LAYERS = 24;
/** Pictures of galaxies that are kept at the same time. */
const LAID_LAYERS = 6;
const MAP_SIZE = 320;
/** Pictures show more detail than the maps. */
const LAID_SIZE = 1024;
/** Width of a galaxy, over its distance, from which on it is more than a dot. */
const LEAST_WIDTH = 0.012;
/** Width from which on it shows its picture. */
const PICTURE_FROM = 0.05;
/** Width from which on single stars show. */
const STARS_FROM = 0.25;

/** Distance from which the dots run together, Mpc. */
const CROWDED = 170;
const VERY_CROWDED = 1200;

type Attributes = Record<
  | 'aCenter'
  | 'aAlong'
  | 'aAcross'
  | 'aPole'
  | 'aLook'
  | 'aTint'
  | 'aPicture'
  | 'aWest'
  | 'aSouth'
  | 'aFacing',
  InstancedBufferAttribute
>;

/** Colours of all the stars together: old and yellow in round galaxies, younger in later types. */
function colorOf({ stage, typed }: Galaxy): Vec3 {
  if (!typed) return [0.95, 0.86, 0.78];
  const young = Math.min(1, Math.max(0, (stage + 1) / 9));
  return [1.08 - 0.5 * young, 0.74 + 0.04 * young, 0.44 + 0.72 * young];
}

/** Every galaxy as a point, one unit per megaparsec around the Sun. The Milky Way is the last one. */
function createDots(galaxies: readonly Galaxy[]) {
  const [positions, colors, sizes, widths]: number[][] = [[], [], [], []];
  for (const galaxy of galaxies) {
    // Absolute magnitudes are a logarithm of the light. A usual large galaxy has -20.
    const light = 10 ** (-0.4 * (galaxy.magnitude + 20));
    const bright = Math.min(1.5, 0.5 + 0.5 * light ** 0.42);
    positions.push(...galaxy.position);
    colors.push(...colorOf(galaxy).map((value) => value * bright));
    sizes.push(Math.min(3, 1.1 + 0.7 * light ** 0.5));
    widths.push(galaxy.width * KPC);
  }
  positions.push(...GALAXY_POSITION.map((km) => km / MPC_KM));
  colors.push(1.5, 1.2, 0.6);
  sizes.push(2.6);
  widths.push(32 * KPC);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aWidth', new Float32BufferAttribute(widths, 1));
  const dots = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: galaxyDotVertex,
      fragmentShader: galaxyFragment,
      uniforms: {
        uStrength: { value: 1 },
        uLarger: { value: 1 },
        uSpan: { value: 1 },
        uLarge: { value: LEAST_WIDTH },
      },
      ...OVERLAY,
    }),
  );
  dots.frustumCulled = false;
  dots.renderOrder = 7;
  keepSize(dots);
  return dots;
}

function createLayers(size: number, count: number): DataArrayTexture {
  const texture = new DataArrayTexture(new Uint8Array(size * size * 4 * count), size, size, count);
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Boxes in which the discs are drawn, all in one go. */
function createDiscs() {
  const maps = createLayers(MAP_SIZE, LAYERS);
  const laid = createLayers(LAID_SIZE, LAID_LAYERS);
  laid.minFilter = LinearMipmapLinearFilter;
  laid.generateMipmaps = true;
  const box = new BoxGeometry(2 * MAP_REACH, 2 * MAP_REACH, 2 * GALAXY_HEIGHT);
  const geometry = new InstancedBufferGeometry();
  geometry.index = box.index;
  geometry.setAttribute('position', box.getAttribute('position'));
  const attribute = (name: keyof Attributes, size: number): InstancedBufferAttribute => {
    const values = new InstancedBufferAttribute(new Float32Array(MOST * size), size);
    values.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, values);
    return values;
  };
  const attributes: Attributes = {
    aCenter: attribute('aCenter', 3),
    aAlong: attribute('aAlong', 3),
    aAcross: attribute('aAcross', 3),
    aPole: attribute('aPole', 4),
    aLook: attribute('aLook', 4),
    aTint: attribute('aTint', 3),
    aPicture: attribute('aPicture', 4),
    aWest: attribute('aWest', 4),
    aSouth: attribute('aSouth', 4),
    aFacing: attribute('aFacing', 1),
  };
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      vertexShader: galaxiesVertex,
      fragmentShader: galaxiesFragment,
      side: BackSide,
      uniforms: { uMaps: { value: maps }, uLaid: { value: laid } },
      ...OVERLAY,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return { mesh, geometry, attributes, maps, laid };
}

interface Layer {
  index: number;
  ready: boolean;
  used: number;
}

const NO_DISC: Readonly<Layer> = { index: -1, ready: true, used: 0 };

/** The layers of a texture. When all are taken, the one that nobody needs any more makes room. */
class Shelf {
  private readonly layers = new Map<string, Layer>();

  constructor(
    readonly texture: DataArrayTexture,
    private readonly count: number,
    /** Works out what a layer shows, and hands it over once it is there. */
    private readonly fill: (galaxy: Galaxy, done: (values: Uint8Array) => void) => void,
  ) {}

  /** The layer for a galaxy, or null while there is no room. Galaxies with the same key share it. */
  layer(key: string, galaxy: Galaxy, frame: number): Layer | null {
    let layer = this.layers.get(key);
    if (!layer) {
      let index = this.layers.size;
      if (index === this.count) {
        const [oldest, old] = [...this.layers].reduce((a, b) => (b[1].used < a[1].used ? b : a));
        if (old.used >= frame - 1 || !old.ready) return null;
        this.layers.delete(oldest);
        index = old.index;
      }
      const added: Layer = { index, ready: false, used: 0 };
      layer = added;
      this.layers.set(key, added);
      this.fill(galaxy, (values) => {
        this.texture.image.data!.set(values, index * values.length);
        this.texture.addLayerUpdate(index);
        this.texture.needsUpdate = true;
        added.ready = true;
      });
    }
    layer.used = frame;
    return layer;
  }

  valuesOf({ index }: Layer): Uint8Array {
    const data = this.texture.image.data as Uint8Array;
    const size = data.length / this.count;
    return data.subarray(index * size, (index + 1) * size);
  }
}

/** The pixels of a picture, no more than `most` along each side. */
async function pixelsOf(
  id: string,
  most = Infinity,
): Promise<{ size: number; pixels: Uint8ClampedArray }> {
  const image = new Image();
  image.src = dataUrl(pictureUrl(id));
  await image.decode();
  const size = Math.min(image.width, most);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, size, size);
  return { size, pixels: context.getImageData(0, 0, size, size).data };
}

const radiusOf = (galaxy: Galaxy): number => (galaxy.width * KPC) / 2;

/** Loads a picture that lies on the disc of a galaxy, and finds where. */
async function loadPicture(galaxy: Galaxy): Promise<MapPicture> {
  const frame = frameOf(pictures[galaxy.id]!, placeOnSky(galaxy.position));
  const radius = radiusOf(galaxy);
  // About one pixel for each cell of the layer, so that shrinking it evens out what is smaller.
  const wanted = Math.ceil((frame.half / radius / MAP_REACH) * LAID_SIZE);
  const { size, pixels } = await pixelsOf(galaxy.id, wanted);
  const axes = discAxes(galaxy.position, poseOf(galaxy));
  const { east, north } = skyAt(galaxy.position);
  const onSky = (axis: number): [number, number] => {
    const [x, y, z] = [axes[axis], axes[3 + axis], axes[6 + axis]];
    return [x * east[0] + y * east[1] + z * east[2], x * north[0] + y * north[1] + z * north[2]];
  };
  const toPicture = discToPicture(frame, radius, { along: onSky(0), across: onSky(1) });
  return { size, pixels, toPicture };
}

/** Where a picture that faces us is, for `galaxiesVertex`, and the way to us. */
interface Facing {
  west: [...Vec3, number];
  south: [...Vec3, number];
  toUs: Vec3;
}

function facingOf(galaxy: Galaxy, axes: Mat3): Facing | null {
  const picture = pictures[galaxy.id];
  if (!picture?.facing) return null;
  const { east, north, half } = frameOf(picture, placeOnSky(galaxy.position));
  const sky = skyAt(galaxy.position);
  const share = (axis: Vec3, middle: number): [...Vec3, number] => {
    const [x, y, z] = applyTranspose([0, 0, 0], axes, axis);
    const scale = -radiusOf(galaxy) / (2 * half);
    return [x * scale, y * scale, z * scale, 0.5 + middle / (2 * half)];
  };
  return { west: share(sky.east, east), south: share(sky.north, north), toUs: sky.toUs };
}

/** From how far off our line of sight a picture that faces us starts and ends to show, as cosines. */
const FACES = [Math.cos(40 * DEG), Math.cos(16 * DEG)] as const;

/** What does not change about a galaxy while it is in view. */
interface Model {
  axes: Mat3;
  /** Null for a round galaxy. */
  look: string | null;
  bulge: { light: number; radius: number };
  tint: Vec3;
  facing: Facing | null;
}

const NOWHERE: Facing['west'] = [0, 0, 0, 0];

/** How much a picture that faces us shows from where the camera is, from 0 to 1. */
function facesUs(toUs: Readonly<Vec3>, camera: Readonly<Vec3>, { position }: Galaxy): number {
  const way = normalize([0, 0, 0], sub([0, 0, 0], camera, position));
  const t = Math.min(1, Math.max(0, (dot(way, toUs) - FACES[0]) / (FACES[1] - FACES[0])));
  return t * t * (3 - 2 * t);
}

const YELLOW: Readonly<Vec3> = [1, 0.74, 0.46];

class GalaxyModels {
  readonly group = new Group();
  private readonly dots: ReturnType<typeof createDots>;
  private readonly discs = createDiscs();
  private readonly models = new Map<Galaxy, Model>();
  private readonly workshop = new Workshop();
  private stars: {
    key: string;
    points: ReturnType<typeof createPoints>;
  } | null = null;
  private readonly maps = new Shelf(this.discs.maps, LAYERS, (galaxy, done) =>
    this.workshop.add(drawOtherGalaxy(lookOf(galaxy), MAP_SIZE), done),
  );
  private readonly laid = new Shelf(this.discs.laid, LAID_LAYERS, (galaxy, done) => {
    const loading = pictures[galaxy.id]!.facing
      ? pixelsOf(galaxy.id, LAID_SIZE).then(({ pixels }) => done(new Uint8Array(pixels.buffer)))
      : loadPicture(galaxy).then((picture) =>
          this.workshop.add(layPicture(LAID_SIZE, picture), done),
        );
    loading.catch(() => console.warn(`Could not load the picture of ${galaxy.name}`));
  });
  private frame = 0;

  constructor(private readonly galaxies: readonly Galaxy[]) {
    this.dots = createDots(galaxies);
    this.group.add(this.dots, this.discs.mesh);
  }

  /** `camera` in megaparsecs from the Sun, `span` the distance from what it looks at. */
  update(
    camera: Readonly<Vec3>,
    { span, strength, magnified }: { span: number; strength: number; magnified: number },
    delta: number,
  ): void {
    this.frame += 1;
    const [cx, cy, cz] = camera;
    this.dots.position.set(-cx, -cy, -cz);
    const { uniforms } = this.dots.material;
    uniforms.uSpan.value = Math.max(span, 0.4);
    // From afar thousands of them share a character.
    uniforms.uStrength.value = strength / (1 + span / CROWDED + (span / VERY_CROWDED) ** 2);

    const large: { galaxy: Galaxy; width: number }[] = [];
    for (const galaxy of this.galaxies) {
      const [x, y, z] = galaxy.position;
      const away = Math.hypot(x - cx, y - cy, z - cz);
      const width = (galaxy.width * KPC * magnified) / away;
      if (width > LEAST_WIDTH) large.push({ galaxy, width });
    }
    large.sort((a, b) => b.width - a.width);
    const least = Math.max(LEAST_WIDTH, large[MOST]?.width ?? 0);
    uniforms.uLarge.value = least / magnified;

    const { geometry, attributes, mesh } = this.discs;
    let count = 0;
    let closest: Galaxy | null = null;
    const hidden = new Map<string, number>();
    // The largest first, so that they get their pictures.
    for (const { galaxy, width } of large.slice(0, MOST)) {
      const model = this.modelOf(galaxy);
      const layer = model.look === null ? NO_DISC : this.maps.layer(model.look, galaxy, this.frame);
      if (!layer?.ready) continue;
      const laid = width / magnified > PICTURE_FROM ? this.pictureOf(galaxy) : null;
      const [x, y, z] = galaxy.position;
      const radius = (galaxy.width * KPC * magnified) / 2;
      const { axes, bulge } = model;
      const facing = laid && model.facing ? facesUs(model.facing.toUs, camera, galaxy) : 0;
      const { covers } = pictures[galaxy.id] ?? {};
      if (covers) hidden.set(covers, facing);
      const kept = strength * (1 - (hidden.get(galaxy.id) ?? 0));
      const shown = kept * Math.min(1, Math.max(0, (width - least) / least));
      attributes.aCenter.setXYZ(count, x - cx, y - cy, z - cz);
      attributes.aAlong.setXYZ(count, axes[0] * radius, axes[3] * radius, axes[6] * radius);
      attributes.aAcross.setXYZ(count, axes[1] * radius, axes[4] * radius, axes[7] * radius);
      attributes.aPole.setXYZW(count, axes[2] * radius, axes[5] * radius, axes[8] * radius, shown);
      const round = Math.max(0.35, galaxy.stage <= -4 ? galaxy.ratio : 0.75);
      attributes.aLook.setXYZW(count, layer.index, bulge.light, bulge.radius, round);
      attributes.aTint.setXYZ(count, ...model.tint);
      const { around = [1, 1, 1], outside = 1 } = pictures[galaxy.id] ?? {};
      attributes.aPicture.setXYZW(
        ...([
          count,
          ...(around.map((v) => (model.facing ? 1 : v) * outside) as Vec3),
          laid?.index ?? -1,
        ] as const),
      );
      const { west = NOWHERE, south = NOWHERE } = model.facing ?? {};
      attributes.aWest.setXYZW(count, ...west);
      attributes.aSouth.setXYZW(count, ...south);
      attributes.aFacing.setX(count, model.facing ? facing : -1);
      count++;
      if (!closest && width > STARS_FROM) closest = galaxy;
    }
    geometry.instanceCount = count;
    mesh.visible = count > 0;
    for (const values of Object.values(attributes)) values.needsUpdate = true;
    this.showStars(closest, camera, strength);
    this.workshop.run(delta);
  }

  private modelOf(galaxy: Galaxy): Model {
    let model = this.models.get(galaxy);
    if (!model) {
      model = {
        axes: discAxes(galaxy.position, poseOf(galaxy)),
        look: isDisc(galaxy) ? JSON.stringify(lookOf(galaxy)) : null,
        bulge: bulgeOf(galaxy),
        tint: YELLOW.map((v, i) => (v + (pictures[galaxy.id]?.around[i] ?? v)) / 2) as Vec3,
        facing: null,
      };
      model.facing = facingOf(galaxy, model.axes);
      this.models.set(galaxy, model);
    }
    return model;
  }

  /** The layer with the picture of a galaxy, once it is there. */
  private pictureOf(galaxy: Galaxy): Layer | null {
    if (!pictures[galaxy.id]) return null;
    const layer = this.laid.layer(galaxy.id, galaxy, this.frame);
    return layer?.ready ? layer : null;
  }

  /** Stars, nurseries and star clusters of the galaxy that fills the picture. */
  private showStars(galaxy: Galaxy | null, camera: Readonly<Vec3>, strength: number): void {
    const laid = galaxy && this.pictureOf(galaxy);
    // Where a picture lies on the disc, it shows the stars.
    const key = galaxy ? `${galaxy.id} ${laid ? 'pictured' : ''}` : '';
    if (this.stars && this.stars.key !== key) {
      const { points } = this.stars;
      this.group.remove(points);
      points.geometry.dispose();
      points.material.dispose();
      this.stars = null;
    }
    if (!galaxy) return;
    const { axes, bulge, look, facing } = this.modelOf(galaxy);
    if (!this.stars) {
      let map: Uint8Array | null = null;
      if (look !== null) {
        map = this.maps.valuesOf(this.maps.layer(look, galaxy, this.frame)!);
        if (laid && !facing) map = clearUnder(map, MAP_SIZE, this.laid.valuesOf(laid), LAID_SIZE);
      }
      const points = createPoints(galaxyStars(map, MAP_SIZE, bulge, galaxy.index + 1));
      points.matrixAutoUpdate = false;
      points.renderOrder = 9;
      this.group.add(points);
      this.stars = { key, points };
    }
    const { points } = this.stars;
    const middle = galaxy.position.map((mpc, i) => mpc - camera[i]) as Vec3;
    const width = (galaxy.width * KPC) / Math.hypot(...middle);
    points.matrix.copy(toMatrix(axes, (galaxy.width * KPC) / 2, middle));
    // Around a picture there are fewer of them, as the picture shows that there is little there.
    const covered = !laid ? 0 : facing ? facesUs(facing.toUs, camera, galaxy) : 1;
    const left = 1 - covered * (1 - (pictures[galaxy.id]?.outside ?? 1));
    points.material.uniforms.uStrength.value =
      strength * left * Math.min(1, (width - STARS_FROM) / STARS_FROM);
  }
}

/** Every other galaxy with a known distance. */
export function Galaxies() {
  const simulation = useSimulation();
  const group = useMemo(() => new Group(), []);
  const drawn = useMemo<{ models: GalaxyModels | null }>(() => ({ models: null }), []);

  useFrame((_, delta) => {
    const { galaxies } = simulation.cosmos;
    const { galaxies: strength } = cosmosParts(simulation);
    group.visible = strength > 0 && galaxies.length > 0;
    if (!group.visible) return;
    if (!drawn.models) {
      drawn.models = new GalaxyModels(galaxies);
      group.add(drawn.models.group);
    }
    const { rig } = simulation;
    const camera = rig.position.map((km) => km / MPC_KM) as Vec3;
    const magnified = magnification(simulation);
    drawn.models.update(camera, { span: rig.distance / MPC_KM, strength, magnified }, delta);
  });

  return <primitive object={group} />;
}
