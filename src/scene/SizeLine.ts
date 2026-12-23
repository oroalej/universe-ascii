import {
  BufferGeometry,
  CustomBlending,
  type Data3DTexture,
  Group,
  Mesh,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  type Texture,
  Vector2,
  Vector3,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { LINE_SUN, type SizeView } from '@/app/sizes.ts';
import { ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { BodyAppearance } from '@/core/bodies/types.ts';
import { AU_KM, DEG, TAU } from '@/core/constants.ts';
import { scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { planetOrbits, type SizeEntry } from '@/core/sizes/index.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import { holeVertex } from '@/render/shaders/blackHole.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { aroundFragment, giantFragment } from '@/render/shaders/giants.ts';
import { sizeHoleFragment } from '@/render/shaders/sizeHoles.ts';
import { coronaVertex } from '@/render/shaders/sun.ts';
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { GlowingPoints } from '@/scene/GlowingPoints.ts';
import { MapLines } from '@/scene/MapLines.ts';
import { OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { flatness } from '@/scene/Star.ts';
import {
  CORONA_RADII,
  coronaQuad,
  starColors,
  type StarColors,
  SUN_COLORS,
} from '@/scene/starMaterials.ts';
import { levelOf, surfaceMap } from '@/scene/textures.ts';

/** The camera is this many units away from what it looks at, whatever its size. */
const VIEW_UNITS = 1e4;
/** Something this small on the screen, in marks, is left out. */
const VANISHES = 0.6;
/** Strength of the light around a star. All of them at full strength would fill the sky. */
const GLOW = { focus: 0.6, other: 0.2 };
/** Turns of a planet per second. */
const PLANET_SPIN = 0.03;
/** Light falls on the planets from the front left. */
const LAMP: Readonly<Vec3> = [-0.62, -0.72, 0.32];
/**
 * Angle between our line of sight and the axis of the gas. Only that of M87* was measured, from its jet:
 * Lu et al. 2023. For Sagittarius A* more than 50 degrees is unlikely. The others are examples.
 */
const GAS_TILTS: Record<string, number> = {
  'size-gaia-bh3': 68,
  'size-sagittarius-a': 32,
  'size-andromeda': 52,
  'size-m87': 17,
  'size-cosmic-horseshoe': 60,
  'size-ton-618': 70,
};
/** Quasars shine because a dense flat disc feeds them. Only M87* has a jet that was seen this close to it. */
const THIN_DISCS = ['size-ton-618'];
const JETS = ['size-m87'];
/** Gravitational radii per light-travel time that the gas advances in a second of real time. */
const GAS_PACE = 9;
/**
 * The gas around the next larger black hole would fill the sky, so it only lights up from this far
 * away, in radii of the hole.
 */
const GAS_SHOWS = [7, 14];
/** Tilt of the solar system towards the camera, so that the orbits are open circles. */
const ORBITS_TILT = 58 * DEG;
const RING_STEPS = 220;

/** How a star looks from close by. */
interface Looks {
  /** Large bubbles along the radius, small ones inside each, and how much they stand out. */
  bubbles: number;
  finer: number;
  contrast: number;
  /** Dust in front of it, 0 to 1. */
  dust?: number;
  /** Brightness of the clumps in its atmosphere, and how many radii of the star they reach. */
  clumps?: readonly [strength: number, reach: number];
  wind?: number;
  arm?: number;
}

/**
 * Red supergiants have a few bubbles of 400 to 500 Suns, with granules of 50 to 100 inside: Chiavassa et
 * al. 2009. Hot stars do not boil, and only show faint spots.
 */
const LOOKS: Record<string, Looks> = {
  // Bubbles of 30,000 km, the supergranules: Rieutord & Rincon 2010. The smaller ones do not show.
  [LINE_SUN]: { bubbles: 23, finer: 2.5, contrast: 0.5, clumps: [0.5, 1.35] },
  'size-sirius': { bubbles: 9, finer: 2.5, contrast: 0.16 },
  // Its wind of 3,150 km/s is full of lumps: Brands et al. 2022.
  'size-r136a1': { bubbles: 5, finer: 2.6, contrast: 0.42, wind: 1.7 },
  'size-aldebaran': { bubbles: 6.5, finer: 2.8, contrast: 0.8, clumps: [0.25, 1.3] },
  // Its wind has one arm, which reaches 1.25 to 3 radii: Chesneau et al. 2014.
  'size-rigel': { bubbles: 5, finer: 2.6, contrast: 0.36, arm: 0.5 },
  // Clumps of gas out to 1.7 radii: Ohnaka et al. 2017.
  'size-antares': { bubbles: 2.4, finer: 3.4, contrast: 0.95, clumps: [0.6, 1.7] },
  'size-betelgeuse': { bubbles: 2.1, finer: 3.6, contrast: 0.88, clumps: [0.6, 1.8] },
  'size-vy-canis-majoris': {
    ...{ bubbles: 2.3, finer: 4, contrast: 1 },
    ...{ dust: 0.75, clumps: [1.1, 3] },
  },
  'size-woh-g64': { bubbles: 2.2, finer: 4.2, contrast: 1, dust: 0.45, clumps: [0.9, 2.6] },
};

/** What does not hide anything: the line sorts itself from back to front, see `order`. */
const FLAT = { transparent: true, depthTest: false, depthWrite: false } as const;

const colorsOf = ({ id, temperature }: SizeEntry): StarColors =>
  id === LINE_SUN ? SUN_COLORS : starColors(temperature!);

function createDiscMaterial(entry: SizeEntry) {
  const looks = LOOKS[entry.id];
  const { cool, hot } = colorsOf(entry).disc;
  return new SceneMaterial({
    defines: entry.id === LINE_SUN ? { MAP: 1 } : {},
    vertexShader: bodyVertex,
    fragmentShader: giantFragment,
    uniforms: {
      uNoise: noiseVolume(),
      uTime: 0,
      uRadii: new Vector3(1, 1, 1),
      uFlat: 0,
      uCool: new Vector3(...cool),
      uHot: new Vector3(...hot),
      uBubbles: looks.bubbles,
      uFiner: looks.finer,
      uContrast: looks.contrast,
      uDust: looks.dust ?? 0,
      uMap: null as Texture | null,
      uHasMap: false,
      uMapLod: 0,
    },
    ...FLAT,
  });
}

function createCoronaMaterial(entry: SizeEntry) {
  const looks = LOOKS[entry.id];
  const { cool, hot } = colorsOf(entry).corona;
  return new OverlayMaterial({
    vertexShader: coronaVertex,
    fragmentShader: aroundFragment,
    uniforms: {
      uNoise: noiseVolume(),
      uTime: 0,
      uSize: 1,
      uStrength: 1,
      uDisc: 1 / CORONA_RADII,
      uCool: new Vector3(...cool),
      uHot: new Vector3(...hot),
      uClumps: new Vector2(...(looks.clumps ?? [0, 2])),
      uWind: looks.wind ?? 0,
      uArm: looks.arm ?? 0,
    },
  });
}

/** What the things in the line go by in one frame. */
interface LineFrame {
  /** Real time that went by while the clock ran, seconds. */
  seconds: number;
  /** Since the last frame, whether or not the clock runs. */
  delta: number;
  /** Units of the scene per km. */
  unit: number;
}

/** One thing in the line. */
abstract class Piece {
  /** From back to front. */
  abstract readonly objects: readonly Object3D[];
  readonly view: SizeView;
  protected readonly simulation: Simulation;

  constructor(simulation: Simulation, view: SizeView) {
    this.simulation = simulation;
    this.view = view;
  }

  abstract update(frame: LineFrame): void;

  /** @param rank place in the line from back to front */
  arrange(rank: number, shown: boolean, unit: number): void {
    const [x, y, z] = this.view.local;
    this.objects.forEach((object, i) => {
      object.visible = shown;
      object.renderOrder = 30 + 2 * rank + i;
      object.position.set(x * unit, y * unit, z * unit);
    });
  }

  protected get isFocus(): boolean {
    return this.simulation.rig.focusId === this.view.entry.id;
  }

  /** Radius on the screen, in samples. */
  protected get samples(): number {
    return Math.max(1, this.view.pixels) * this.simulation.views.samplesPerMark;
  }
}

class StarPiece extends Piece {
  private readonly disc: Mesh<BufferGeometry, ReturnType<typeof createDiscMaterial>>;
  private readonly corona: Mesh<BufferGeometry, ReturnType<typeof createCoronaMaterial>>;
  readonly objects: readonly Object3D[];

  constructor(simulation: Simulation, view: SizeView) {
    super(simulation, view);
    this.disc = new Mesh(unitSphere, createDiscMaterial(view.entry));
    this.corona = new Mesh(coronaQuad, createCoronaMaterial(view.entry));
    this.objects = [this.corona, this.disc];
  }

  update({ seconds, delta, unit }: LineFrame): void {
    const { view, disc, corona } = this;
    const size = view.drawRadius * unit;
    disc.scale.setScalar(size);
    disc.material.set({
      uRadii: [size, size, size],
      uFlat: flatness(view.pixels),
      uTime: seconds,
    });
    const { uStrength } = corona.material.uniforms;
    const glow = this.isFocus ? GLOW.focus : GLOW.other;
    uStrength.value += (glow - uStrength.value) * Math.min(1, 3 * delta);
    corona.material.set({ uTime: seconds, uSize: size * CORONA_RADII });
    if (view.entry.id !== LINE_SUN) return;
    const map = surfaceMap(bodyById('sun')!.appearance.texture!);
    if (!map) return;
    disc.material.set({
      uMap: map.texture,
      uHasMap: true,
      uMapLod: levelOf(map, this.samples),
    });
  }
}

class PlanetPiece extends Piece {
  private readonly appearance: BodyAppearance;
  private readonly mesh: Mesh<BufferGeometry, BodyMaterial>;
  readonly objects: readonly Object3D[];

  constructor(simulation: Simulation, view: SizeView) {
    super(simulation, view);
    this.appearance = bodyById(view.entry.id.replace('size-', ''))!.appearance;
    const material = Object.assign(new BodyMaterial(this.appearance), FLAT);
    this.mesh = new Mesh<BufferGeometry, BodyMaterial>(unitSphere, material);
    this.objects = [this.mesh];
  }

  update({ seconds, unit }: LineFrame): void {
    const { appearance, mesh } = this;
    const size = this.view.entry.radius * unit;
    mesh.scale.setScalar(size);
    mesh.rotation.z = seconds * PLANET_SPIN * TAU;
    mesh.material.set({
      uRadii: [size, size, size],
      uSunPosition: scale([0, 0, 0], LAMP, 2e4 * size),
      uSunRadius: 100 * size,
    });
    mesh.material.showSurface(appearance.texture, this.samples);
    mesh.material.show('clouds', appearance.cloudTexture);
  }
}

function createHoleMaterial({ id }: SizeEntry) {
  const tilt = GAS_TILTS[id] * DEG;
  return new SceneMaterial({
    defines: {
      ...(THIN_DISCS.includes(id) && { THIN: 1 }),
      ...(JETS.includes(id) && { JET: 1 }),
    },
    vertexShader: holeVertex,
    fragmentShader: sizeHoleFragment,
    uniforms: {
      uNoise: null as Data3DTexture | null,
      uEye: new Vector3(),
      uAxis: new Vector3(0, -Math.cos(tilt), Math.sin(tilt)),
      uSide: new Vector3(1, 0, 0),
      uTime: 0,
      uStrength: 1,
      uStride: 1,
    },
    // The light of the gas is added, and the hole covers what is behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    ...FLAT,
  });
}

class HolePiece extends Piece {
  private readonly hole: Mesh<BufferGeometry, ReturnType<typeof createHoleMaterial>>;
  readonly objects: readonly Object3D[];

  constructor(simulation: Simulation, view: SizeView) {
    super(simulation, view);
    this.hole = new Mesh(new PlaneGeometry(2, 2), createHoleMaterial(view.entry));
    this.objects = [this.hole];
  }

  /** Its shader fills the whole picture and finds the hole by itself. */
  override arrange(rank: number, shown: boolean): void {
    super.arrange(rank, shown, 0);
  }

  update({ seconds, delta }: LineFrame): void {
    const { view, hole } = this;
    // Lengths in the shader are in gravitational radii: half of the radius of the horizon.
    const gravitational = view.entry.radius / 2;
    const away = view.cameraDistance / view.entry.radius;
    const lit = this.isFocus ? 1 : ramp(away, GAS_SHOWS);
    const { uStrength } = hole.material.uniforms;
    hole.material.set({
      uNoise: noiseVolume(),
      uEye: scale([0, 0, 0], view.local, -1 / gravitational),
      uTime: seconds * GAS_PACE,
      uStride: 1 / detailNow().steps,
      uStrength: uStrength.value + (lit - uStrength.value) * Math.min(1, 3 * delta),
    });
  }
}

/** The orbits of the planets, with the planets where they are on the date. */
class OrbitsPiece extends Piece {
  private readonly circles = MapLines.circles(
    planetOrbits.map(({ axis }) => axis),
    RING_STEPS,
    [0.45, 0.7, 1],
  );
  private readonly planets: GlowingPoints;
  readonly objects: readonly Object3D[];

  constructor(simulation: Simulation, view: SizeView) {
    super(simulation, view);
    this.circles.material.set({ uStrength: 0.55 });
    const bodies = ['sun', ...planetOrbits.map(({ id }) => id)];
    const colors = bodies.flatMap((id) => bodyById(id)!.appearance.color);
    this.planets = new GlowingPoints({
      positions: new Float32Array(bodies.length * 3),
      colors: new Float32Array(colors.map((value) => 1.7 * value)),
      sizes: new Float32Array(bodies.map((_, i) => (i ? 3.4 : 6))),
    });
    this.objects = [this.circles, this.planets];
  }

  update({ unit }: LineFrame): void {
    const { views } = this.simulation;
    for (const object of this.objects) {
      object.scale.setScalar(AU_KM * unit);
      object.rotation.x = ORBITS_TILT;
    }
    const sun = views.get('sun')!.position;
    const places = this.planets.geometry.getAttribute('position');
    planetOrbits.forEach(({ id, axis }, i) => {
      const [x, y] = sub([0, 0, 0], views.get(id)!.position, sun);
      const far = Math.hypot(x, y) || 1;
      places.setXYZ(i + 1, (axis * x) / far, (axis * y) / far, 0);
    });
    places.needsUpdate = true;
  }
}

const PIECES: Record<SizeEntry['kind'], new (simulation: Simulation, view: SizeView) => Piece> = {
  star: StarPiece,
  planet: PlanetPiece,
  'black-hole': HolePiece,
  orbits: OrbitsPiece,
};

/**
 * Sorts round things that do not touch from back to front: the length of the line of sight that
 * just grazes each one.
 */
const order = ({ cameraDistance, entry }: SizeView): number =>
  cameraDistance ** 2 - entry.radius ** 2;

/** Planets, stars and black holes next to each other at their true sizes. */
export class SizeLine extends SceneLayer {
  private readonly pieces = this.simulation.sizeViews.list.map(
    (view) => new PIECES[view.entry.kind](this.simulation, view),
  );
  readonly object = new Group().add(
    ...this.pieces.flatMap(({ objects }) => objects.map((object) => alwaysDrawn(object))),
  );
  private seconds = 0;

  update({ delta }: FrameState): void {
    const { simulation, object, pieces } = this;
    object.visible = simulation.sizeViews.active;
    if (!object.visible) return;
    if (simulation.clock.playing) this.seconds += delta;
    // From a planet to the largest black hole, sizes differ too much for one unit of length.
    const unit = VIEW_UNITS / simulation.rig.distance;
    const frame = { delta, seconds: this.seconds, unit };
    const sorted = [...pieces].sort((a, b) => order(b.view) - order(a.view));
    sorted.forEach((piece, rank) => {
      const { entry, pixels, drawRadius } = piece.view;
      const shown = pixels > VANISHES || entry.id === LINE_SUN;
      // The dot that stands for the Sun must not get lost in the light of its neighbours.
      const dot = drawRadius > entry.radius;
      piece.arrange(dot ? sorted.length : rank, shown, unit);
      if (shown) piece.update(frame);
    });
  }
}
