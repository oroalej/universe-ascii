import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Data3DTexture,
  DataTexture,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  Line,
  LinearFilter,
  Mesh,
  RedFormat,
  RGBAFormat,
  Vector2,
  Vector3,
} from 'three';
import { inBackground } from '@/app/background.ts';
import { cosmosParts, magnification } from '@/app/cosmosParts.ts';
import { detailNow } from '@/app/detail.ts';
import { firstPicture } from '@/app/firstPicture.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_CENTER, galaxyParts, galaxyPlace } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import type { MilkyWayMaps } from '@/core/background/jobs.ts';
import { TAU } from '@/core/constants.ts';
import { createMilkyWay } from '@/core/galaxy/milkyWay.ts';
import { TURNING } from '@/core/galaxy/rotation.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { distance, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import {
  DISC_STEPS,
  discFragment,
  discVertex,
  dottedFragment,
  galaxyFragment,
  galaxyVertex,
  sunPathFragment,
  sunPathVertex,
} from '@/render/shaders/galaxy.ts';
import { SUN_PATH_MYR, sunPlaceAt, wholeSunPath } from '@/core/galaxy/sunPath.ts';
import { galaxyMoment } from '@/scene/galaxyMarks.ts';
import { SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';

/** Dots around the circle that the Sun's path is compared with. */
const DOTS = 96;
/** Cells of the map along each side. */
const MAP_SIZE = 1024;
/** From further away the Milky Way is a dot among the other galaxies, km. */
const FARTHEST_KM = 2500 * KPC_KM;
const BACKDROP = 0.45;
/** Share of the usual steps through it then. */
const BACKDROP_STEPS = 0.6;

function createTextures({ map, bar, mapHalves, barHalves }: MilkyWayMaps) {
  const mapTexture = new DataTexture(mapHalves, map.size, map.size, RGBAFormat, HalfFloatType);
  const barTexture = new Data3DTexture(barHalves, ...bar.size);
  barTexture.format = RedFormat;
  barTexture.type = HalfFloatType;
  barTexture.unpackAlignment = 1;
  for (const texture of [mapTexture, barTexture]) {
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
  }
  return { mapTexture, barTexture };
}

/** How the picture is taken from a place, kpc from the centre on galactic axes. */
function exposureFrom([x, y, z]: Readonly<Vec3>) {
  const away = Math.hypot(x, y, z);
  const close = 1 - ramp(away, [1.2, 16]);
  // Next to the disc small clouds are in view, also far from the centre.
  const above = Math.hypot(Math.max(0, Math.hypot(x, y) - 12), z);
  return {
    uNear: 1 - ramp(above, [9, 24]),
    uExposure: Math.exp(-1.9 * close),
    uContrast: 1.35 + 0.35 * close,
  };
}

/** The arms, the bar and the stars, once their maps have been worked out. */
class TurningGalaxy {
  readonly disc: Mesh<
    BoxGeometry,
    OverlayMaterial<{
      uStrength: number;
      uSteps: number;
      uNear: number;
      uExposure: number;
      uContrast: number;
    }>
  >;
  readonly stars: SizedPoints<BufferGeometry, { uStrength: number; uLarger: number }>;
  private readonly model: ReturnType<typeof createMilkyWay>;
  private readonly places: LiveGeometry<'position' | 'aLight'>;
  /** What the shaders of both share: where we are, and how far everything has turned. */
  private readonly shared: SceneMaterial<{
    uEye: Vector3;
    uArmsTurned: Vector2;
    uBarTurned: Vector2;
    uWarpTurned: number;
  }>;
  /** Millions of years from today. */
  private shown = 0;

  constructor(maps: MilkyWayMaps) {
    const { map, bar } = maps;
    const { mapTexture, barTexture } = createTextures(maps);
    this.model = createMilkyWay(map, bar);
    this.shared = new SceneMaterial({
      uniforms: {
        uMap: mapTexture,
        uMapReach: map.reach,
        uBar: barTexture,
        uBarReach: new Vector3(...bar.reach),
        uEye: new Vector3(),
        uArmsTurned: new Vector2(1, 0),
        uBarTurned: new Vector2(1, 0),
        uWarpTurned: 0,
      },
    });
    const discMaterial = new OverlayMaterial({
      vertexShader: discVertex,
      fragmentShader: discFragment,
      side: BackSide,
      uniforms: {
        ...{ uStrength: 1, uSteps: DISC_STEPS, uNoise: noiseVolume() },
        ...{ uNear: 0, uExposure: 1, uContrast: 1.35 },
      },
    }).borrow(this.shared);
    this.disc = alwaysDrawn(new Mesh(new BoxGeometry(36, 36, 7), discMaterial), 11);

    const { positions, light, colors, sizes } = this.model;
    this.places = new LiveGeometry({ position: [positions, 3], aLight: [light, 1] });
    const geometry: BufferGeometry = this.places;
    geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
    const starMaterial = new OverlayMaterial({
      vertexShader: galaxyVertex,
      fragmentShader: galaxyFragment,
      uniforms: { uStrength: 1, uLarger: 1 },
    }).borrow(this.shared);
    this.stars = alwaysDrawn(new SizedPoints(geometry, starMaterial), 12);
  }

  /** @param eye the camera on galactic axes, kpc */
  lookFrom(eye: Readonly<Vec3>): void {
    this.shared.set({ uEye: eye });
  }

  /** Turns everything to where it is at a time in millions of years from today. */
  moveTo(myr: number): void {
    if (myr === this.shown) return;
    this.shown = myr;
    this.model.moveTo(myr);
    const { position, aLight } = this.places.attributes;
    position.needsUpdate = true;
    aLight.needsUpdate = true;
    const [arms, turn] = [TURNING.arms * myr, TURNING.bar * myr];
    this.shared.set({
      uArmsTurned: [Math.cos(arms), Math.sin(arms)],
      uBarTurned: [Math.cos(turn), Math.sin(turn)],
      uWarpTurned: TURNING.warp * myr,
    });
  }
}

/** The way of the Sun around the Galaxy. */
function createSunPath() {
  const places = wholeSunPath.flatMap(({ position }) => position);
  const ages = wholeSunPath.map(({ myr }) => -myr);
  return new Line(
    geometryOf({ position: [places, 3], aAge: [ages, 1] }),
    new OverlayMaterial({
      vertexShader: sunPathVertex,
      fragmentShader: sunPathFragment,
      uniforms: { uSpan: SUN_PATH_MYR, uNow: 0, uHeight: 1, uStrength: 1.7 },
    }),
  );
}

/** A dotted circle to compare it with. */
function createCircle() {
  const around = Array.from({ length: 721 }, (_, i) => i / 720);
  const places = around.flatMap((share) => [
    SUN_GALACTIC_RADIUS_KPC * Math.cos(TAU * share),
    SUN_GALACTIC_RADIUS_KPC * Math.sin(TAU * share),
    0,
  ]);
  const dots = around.map((share) => share * DOTS);
  return new Line(
    geometryOf({ position: [places, 3], aAge: [dots, 1] }),
    new OverlayMaterial({
      vertexShader: sunPathVertex,
      fragmentShader: dottedFragment,
      uniforms: { uHeight: 1, uNow: 0, uStrength: 1.9 },
    }),
  );
}

/** The Milky Way from outside, with the path the Sun has taken around it. */
export class GalaxyView extends SceneLayer {
  private readonly circle = alwaysDrawn(createCircle(), 13);
  private readonly path = alwaysDrawn(createSunPath(), 14);
  private readonly sun = new PlaceMark([2.4, 2.0, 0.6], 26, 15);
  private turning: TurningGalaxy | null = null;
  private started = false;
  readonly object = handPlaced(new Group().add(this.circle, this.path, this.sun));

  constructor(simulation: Simulation) {
    super(simulation);
    // Ready before anyone goes there.
    void firstPicture.then(() => this.prepare());
  }

  update(): void {
    const { simulation, object: group, path, circle, sun } = this;
    const { galaxy, fall, reach, trip, voyage: told } = this.settings;
    const parts = galaxyParts(simulation);
    const { milkyWay, stars, nebulae } = cosmosParts(simulation);
    const { rig, cosmos } = simulation;
    const visiting = cosmos.place(rig.focusId);
    if (galaxy || fall || visiting || reach || trip || told) this.prepare();
    const drawn = this.turning;
    const home = galaxyPlace(simulation);
    group.visible = parts.sky < 1 && parts.disc > 0 && distance(rig.position, home) < FARTHEST_KM;
    if (!group.visible) return;
    // The scene works in km around the camera; here one unit is a kiloparsec, which looks the same.
    // From closer by, everything looks larger.
    const unit = KPC_KM * magnification(simulation);
    const eye = sub([0, 0, 0], rig.position, home).map((km) => km / unit) as Vec3;
    place(group, GALACTIC_TO_ECLIPTIC, 1, scale([0, 0, 0], eye, -1));
    // Seen from the Sun or a nebula, everything stands where it is today.
    const { height, ...moment } = galaxyMoment(simulation);
    const { voyage } = simulation;
    const myr = voyage.years !== 0 ? voyage.myr : rig.focusId === GALAXY_CENTER ? moment.myr : 0;
    path.material.set({ uNow: myr, uHeight: height });
    const [x, y, z] = sunPlaceAt(myr);
    sun.position.set(x, y, z * height);
    for (const object of [path, circle, sun]) {
      object.visible = parts.disc > 0.5 && milkyWay > 0.5 && nebulae < 0.5 && !visiting;
      // The trip has a way of its own there.
      if ((trip || parts.bubbles + parts.streams > 0) && object !== sun) object.visible = false;
      if (voyage.active) object.visible = false;
    }
    if (!drawn) return;
    if (parts.disc > 0) drawn.moveTo(myr);
    // The glow of the whole Galaxy would drown the nebulae in front of it.
    const behind = visiting && milkyWay > 0 ? 1 : nebulae;
    const strength = parts.disc * (1 + (BACKDROP - 1) * behind);
    drawn.disc.visible = strength > 0;
    const inGalaxy = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, eye);
    // As a dim backdrop it does not have to be as smooth.
    const smoothness = behind > 0.5 ? BACKDROP_STEPS : 1;
    const uSteps = DISC_STEPS * smoothness * detailNow().steps;
    drawn.disc.material.set({ uStrength: strength, uSteps, ...exposureFrom(inGalaxy) });
    drawn.stars.visible = strength * stars > 0;
    drawn.stars.material.set({ uStrength: strength * stars });
    drawn.lookFrom(inGalaxy);
  }

  /** The arms and the bar, which join in once they have been worked out. */
  private prepare(): void {
    if (this.started) return;
    this.started = true;
    void inBackground('milkyWay', { size: MAP_SIZE }).then((maps) => {
      this.turning = new TurningGalaxy(maps);
      this.object.add(this.turning.disc, this.turning.stars);
    });
  }
}
