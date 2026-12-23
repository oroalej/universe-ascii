import {
  AddEquation,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  FloatType,
  Group,
  Matrix3,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  RedFormat,
  RGFormat,
  Vector2,
  Vector3,
} from 'three';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { detailNow } from '@/app/detail.ts';
import { facing, type FallPicture } from '@/app/fall.ts';
import { DEG } from '@/core/constants.ts';
import { GAS_AXIS, GAS_SIDE, phaseAt, placeOnOrbit, sStars } from '@/core/galaxy/sagittariusA.ts';
import { TABLE } from '@/core/gravity/bentLight.ts';
import { centreStars } from '@/core/gravity/centreSky.ts';
import { ECLIPTIC_TO_ICRF, GALACTIC_TO_ICRF } from '@/core/math/frames.ts';
import { apply, type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { lerp, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import {
  fallBodyFragment,
  fallBodyVertex,
  fallFragment,
  fallLightFragment,
  fallLightVertex,
  fallStarVertex,
  fallVertex,
} from '@/render/shaders/fall.ts';
import { starFragment } from '@/render/shaders/points.ts';
import { KEY_LIGHT } from '@/scene/astronaut.ts';
import { createArrow, createBeads, createYou, RING } from '@/scene/fallBody.ts';
import { besideYou, farLights, MOST_LIGHTS } from '@/scene/fallMarks.ts';
import { SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** After the black hole of the usual view, order 19 to 23. */
const ORDER = 26;
/** The straight image of a star, the one bent around the other side, and one that went around the hole. */
const IMAGES = [0, 1, 2];

const glsl = (value: number): string => value.toFixed(6);

const table = (channels: 1 | 2, width: number) =>
  Object.assign(
    new DataTexture(
      new Float32Array(width * channels),
      width,
      1,
      channels === 1 ? RedFormat : RGFormat,
      FloatType,
    ),
    { needsUpdate: true },
  );

/** What all parts know: who watches, and how the picture is projected. */
const sharedUniforms = () => ({
  uLens: 1,
  uUpwards: new Vector3(),
  uSpeed: 0,
  uScale: 1,
  uEdge: 1,
  uStrength: 1,
  uSources: table(1, TABLE.rows),
  uImages: table(2, TABLE.rows * 2),
});

const createSky = () =>
  new Mesh(
    new PlaneGeometry(2, 2),
    new SceneMaterial({
      defines: { SOURCE_DEPTH: glsl(TABLE.depth) },
      vertexShader: fallVertex,
      fragmentShader: fallFragment,
      uniforms: {
        ...sharedUniforms(),
        uNoise: noiseVolume(),
        uToWorld: new Matrix3(),
        uToGalactic: new Matrix3().set(...multiply(transpose(GALACTIC_TO_ICRF), ECLIPTIC_TO_ICRF)),
        uRadius: 10,
        uAxis: new Vector3(...GAS_AXIS),
        uSide: new Vector3(...GAS_SIDE),
        uTime: 0,
        uCover: 1,
        uStride: 1,
        uGas: 1,
        uSky: 1,
      },
      // It adds its light and hides what is behind it by as much as `uCover` says.
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
    }),
  );
type SkyMaterial = ReturnType<typeof createSky>['material'];

const createStars = (
  { positions, colors, lights }: ReturnType<typeof centreStars>,
  sky: SkyMaterial,
) => {
  const thrice = (values: Float32Array) => IMAGES.flatMap(() => Array.from(values));
  const material = new GlowMaterial({
    defines: { IMAGE_TURNS: glsl(TABLE.turns) },
    vertexShader: fallStarVertex,
    fragmentShader: starFragment,
    uniforms: { uLarger: 1 },
  });
  return new SizedPoints(
    geometryOf({
      position: [thrice(positions), 3],
      aColor: [thrice(colors), 3],
      aLight: [thrice(lights), 1],
      aImage: [IMAGES.flatMap((image) => Array.from(lights, () => image)), 1],
    }),
    material.borrow(sky) as unknown as SceneMaterial<{ uLarger: number }>,
  );
};

/** The stars that really circle the black hole close by, brighter than the made-up ones. S2 stands out. */
const namedStars = () => ({
  positions: new Float32Array(sStars.length * 3),
  colors: Float32Array.from(
    sStars.flatMap((_, i) => (i === 0 ? [1.3, 1.1, 0.7] : [0.7, 0.86, 1.3])),
  ),
  lights: Float32Array.from(sStars.map((_, i) => (i === 0 ? 9 : 2.6))),
});

const createLights = (sky: SkyMaterial) =>
  new SizedPoints(
    LiveGeometry.ofSize(MOST_LIGHTS, { position: 3, aColor: 3, aSize: 1 }),
    new GlowMaterial({
      vertexShader: fallLightVertex,
      fragmentShader: fallLightFragment,
      uniforms: { uLarger: 1 },
    }).borrow(sky) as unknown as SceneMaterial<{ uLarger: number }>,
  );

const createBody = (geometry: BufferGeometry, sky: SkyMaterial) =>
  new Mesh(
    geometry,
    new SceneMaterial({
      vertexShader: fallBodyVertex,
      fragmentShader: fallBodyFragment,
      uniforms: {
        uTide: new Vector2(1, 1),
        uBody: new Vector2(1, 1),
        uAxes: new Matrix3(),
        uFromCamera: new Vector3(),
        uGlow: new Vector3(...GAS_GLOW),
        uKey: new Vector3(...KEY_LIGHT),
        // Each has its own.
        uStrength: 1,
      },
    }).borrow(sky),
  );

/** What lights you up from below, besides your lamp: the gas outside, and inside the blue ring of the sky. */
const GAS_GLOW: Vec3 = [1.1, 0.62, 0.22];
const SKY_GLOW: Vec3 = [0.42, 0.55, 1.25];

/** Out along the hole's direction, and in from both sides. As axes of an arrow, in those of the body. */
const PULLS: readonly Mat3[] = [
  [1, 0, 0, 0, 1, 0, 0, 0, 1],
  [1, 0, 0, 0, -1, 0, 0, 0, -1],
];
const SQUEEZES: readonly Mat3[] = [
  [0, 0, -1, 0, 1, 0, 1, 0, 0],
  [0, 0, 1, 0, 1, 0, -1, 0, 0],
];

/** Eyes get used to the light: closer in there is more of it. */
const exposureAt = (r: number): number => Math.min(1, Math.max(0.055, (r / 80) ** 0.85));

/** Your own fall into a black hole: the sky that it bends, the gas around it, and you. */
export class Fall extends SceneLayer {
  private readonly sky = alwaysDrawn(createSky(), ORDER);
  private readonly stars = alwaysDrawn(createStars(centreStars(), this.sky.material), ORDER + 2);
  private readonly named = alwaysDrawn(createStars(namedStars(), this.sky.material), ORDER + 3);
  private readonly lights = alwaysDrawn(createLights(this.sky.material), ORDER + 4);
  private readonly you = alwaysDrawn(
    createBody(new BufferGeometry(), this.sky.material),
    ORDER + 1,
  );
  private readonly helmet = alwaysDrawn(
    createBody(new BufferGeometry(), this.sky.material),
    ORDER + 1,
  );
  private readonly beads = alwaysDrawn(createBody(createBeads(), this.sky.material), ORDER + 1);
  private readonly pulls = PULLS.map(() =>
    alwaysDrawn(createBody(createArrow([1.5, 0.35, 0.2]), this.sky.material), ORDER + 1),
  );
  private readonly squeezes = SQUEEZES.map(() =>
    alwaysDrawn(createBody(createArrow([0.4, 1.5, 0.55]), this.sky.material), ORDER + 1),
  );
  private readonly beside = new Group().add(
    this.you,
    this.helmet,
    this.beads,
    ...this.pulls,
    ...this.squeezes,
  );
  readonly object = new Group().add(this.sky, this.stars, this.named, this.lights, this.beside);
  /** When the stars on orbits were placed last, TDB days. */
  private placed = Infinity;
  private table: FallPicture['sky'] | null = null;
  private dressed = false;

  update({ camera }: FrameState): void {
    const { simulation, object, sky, beside, lights } = this;
    const picture = simulation.fallPicture;
    object.visible = picture !== null && picture.strength > 0;
    if (!picture || !object.visible) return;
    if (!this.dressed) this.dress();
    const { material } = sky;
    const { watcher, view, strength, curtain } = picture;
    material.uniforms.uToWorld.value.setFromMatrix4(camera.matrixWorld);
    material.set({
      uLens: picture.lens / Math.tan((FIELD_OF_VIEW * DEG) / 2),
      uUpwards: picture.upwards as Vec3,
      uSpeed: watcher.speed,
      uScale: watcher.scale,
      uEdge: picture.sky.edge,
      uStrength: strength * curtain,
      uRadius: watcher.r,
      uTime: picture.gasTime,
      uCover: strength,
      uStride: 1 / detailNow().steps,
      uGas: this.settings.gas ? (view === 'far' ? 1.7 : 1.05) * exposureAt(watcher.r) : 0,
      uSky: 0.45 + 0.55 * exposureAt(watcher.r),
    });
    this.sendTable(picture);
    this.placeStars();
    beside.visible =
      view === 'tides' || (view === 'eyes' && facing(simulation.fallTime.seconds) !== null);
    if (beside.visible) this.placeBeside(picture);
    lights.visible = view === 'far';
    if (lights.visible) {
      const { position, aColor, aSize } = lights.geometry.attributes;
      const count = farLights(simulation, picture, (i, at, color, size) => {
        position.setXYZ(i, ...at);
        aColor.setXYZ(i, ...color);
        aSize.setX(i, size);
      });
      lights.geometry.send(count);
    }
  }

  /** Your suit has so many parts that it is only made once somebody falls. */
  private dress(): void {
    const { body, helmet } = createYou();
    this.you.geometry = body;
    this.helmet.geometry = helmet;
    this.dressed = true;
  }

  private sendTable({ sky }: FallPicture): void {
    if (sky === this.table) return;
    this.table = sky;
    const { uSources, uImages } = this.sky.material.uniforms;
    for (const [{ value: texture }, values] of [
      [uSources, sky.sources],
      [uImages, sky.images],
    ] as const) {
      (texture.image.data as Float32Array).set(values);
      texture.needsUpdate = true;
    }
  }

  /** The stars on orbits, where they are on the date. Close to the hole, their directions hardly depend on where you are. */
  private placeStars(): void {
    const { tdb } = this.simulation.clock;
    if (Math.abs(tdb - this.placed) < 1) return;
    this.placed = tdb;
    const { position } = this.named.geometry.attributes;
    sStars.forEach((star, i) => {
      const at = normalize([0, 0, 0], placeOnOrbit(star, phaseAt(star, tdb)));
      for (const image of IMAGES) position.setXYZ(image * sStars.length + i, ...at);
    });
    position.needsUpdate = true;
  }

  private placeBeside(picture: FallPicture): void {
    const { you, helmet, beads, pulls, squeezes, simulation } = this;
    const strength = picture.strength * picture.curtain;
    const { axes, at, body, ring, ringShown, arrows } = besideYou(simulation, picture);
    const pose = (
      mesh: Mesh<BufferGeometry, typeof you.material>,
      turned: Mat3,
      from: Vec3,
      light = 1,
    ) => {
      const { material } = mesh;
      material.uniforms.uAxes.value.set(...turned);
      material.set({ uFromCamera: from, uStrength: strength * light });
    };
    for (const part of [you, helmet]) {
      pose(part, axes, at);
      part.material.set({ uBody: [body.wide, body.long] });
    }
    const { r } = picture.watcher;
    const inside = Math.min(1, Math.max(0, (6 - r) / 4));
    const near = Math.min(1, 30 / r);
    const glow = lerp([0, 0, 0], GAS_GLOW, SKY_GLOW, inside);
    for (const part of [you, helmet]) part.material.set({ uGlow: scale(glow, glow, near) });
    const besides = picture.view === 'tides';
    for (const part of [helmet, ...pulls, ...squeezes]) part.visible = besides;
    pose(beads, axes, at, ringShown);
    beads.material.set({ uTide: [ring.wide, ring.long] });
    const arrow = (mesh: (typeof pulls)[number], own: Mat3, from: Vec3) => {
      const turned = multiply(axes, own);
      const start = apply([0, 0, 0], turned, from);
      pose(mesh, turned, [at[0] + start[0], at[1] + start[1], at[2] + start[2]]);
      mesh.material.set({ uBody: [1, arrows] });
    };
    // Outwards from head and feet, and inwards from both sides, clear of the beads.
    PULLS.forEach((own, i) => arrow(pulls[i], own, [0, 0, 1.02 * body.long]));
    const clear = Math.max(0.75, RING * ring.wide) + 0.14 + arrows;
    SQUEEZES.forEach((own, i) => arrow(squeezes[i], own, [0, 0, -clear]));
  }
}
