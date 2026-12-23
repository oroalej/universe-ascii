import {
  BackSide,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { detailNow } from '@/app/detail.ts';
import { EARTH_AXES, EARTH_KM, type EarthView, FLIES, seenOnEarth } from '@/app/earthPast.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import {
  aftermathAt,
  burstReach,
  DAY,
  dustReach,
  HOUR,
  IMPACTOR,
  WAVE_MAP,
} from '@/core/earth/impact.ts';
import { FLOODS_SHOWN, STRIKE_SECONDS } from '@/core/earth/look.ts';
import { earthMaps, ICE_SHEET, mapsAt } from '@/core/earth/maps.ts';
import { spotAt } from '@/core/earth/places.ts';
import {
  apply,
  applyTranspose,
  identity,
  type Mat3,
  multiply,
  rotationZ,
} from '@/core/math/mat3.ts';
import { addScaled, cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { createRandom } from '@/core/math/noise.ts';
import { ramp } from '@/core/stories/stages.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import {
  airFragment,
  burstFragment,
  burstVertex,
  dustFragment,
  earthFragment,
  earthVertex,
  ejectaVertex,
  lumpFragment,
  MAX_HOT_SPOTS,
  rockFragment,
  rockVertex,
  flashFragment,
  flashVertex,
  streakFragment,
  swarmVertex,
  trailFragment,
  trailVertex,
} from '@/render/shaders/earth.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { samplesDown } from '@/scene/screenSize.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { loadPicture, surfaceMap } from '@/scene/textures.ts';

/** How far the air reaches out in the picture, in radii: much further than in reality, or it would not be seen. */
const AIR_REACH = 1.055;
/** Maps kept on the graphics card: the two of the moment, and those that come next. */
const AHEAD = 5;
const KEPT = 10;

/** Loads the maps of the ancient Earth shortly before they are needed, and lets go of those that have passed. */
class MapStore {
  private readonly maps = new Map<string, Texture | 'loading' | 'failed'>();

  get(file: string): Texture | null {
    const map = this.maps.get(file);
    if (map === undefined) this.load(file);
    return typeof map === 'object' ? map : null;
  }

  /** @param wanted in the order in which they matter */
  keep(wanted: readonly string[]): void {
    // One after the other, so that the next one does not wait for the last.
    const loading = wanted.filter((file) => this.maps.get(file) === 'loading').length;
    const missing = wanted.filter((file) => !this.maps.has(file));
    for (const file of missing.slice(0, Math.max(0, 3 - loading))) this.load(file);
    for (const [file, map] of this.maps) {
      if (this.maps.size <= KEPT) break;
      if (wanted.includes(file) || typeof map !== 'object') continue;
      map.dispose();
      this.maps.delete(file);
    }
  }

  private load(file: string): void {
    this.maps.set(file, 'loading');
    loadPicture(
      dataUrl(`earth/${file}.webp`),
      (texture) => {
        texture.format = RedFormat;
        texture.wrapS = RepeatWrapping;
        texture.minFilter = texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        // Rows of a grey picture need not begin at a multiple of four bytes.
        texture.unpackAlignment = 1;
        this.maps.set(file, texture);
      },
      () => {
        this.maps.set(file, 'failed');
        console.warn(`Could not load the map ${file} of the ancient Earth`);
      },
    );
  }
}

const createGlobe = () =>
  new SceneMaterial({
    vertexShader: earthVertex,
    fragmentShader: earthFragment,
    uniforms: {
      ...{ uOlder: null as Texture | null, uYounger: null as Texture | null, uShare: 0, uMoves: 1 },
      ...{ uRandom: randomVolume(), uMapped: 0, uIslands: 0, uDrift: 0 },
      ...{ uSunward: new Vector3(1, 0, 0), uSeconds: 0, uChroma: 1 },
      ...{ uMolten: 0, uSteam: 0, uHaze: 0, uWater: 1, uSea: new Vector3() },
      ...{ uAir: new Vector3(), uAirStrength: 0.7 },
      ...{ uIceTo: 95, uMapIce: 1, uAntarctica: 0 },
      ...{ uSheetMap: null as Texture | null, uSheets: 0, uSheet: 0 },
      ...{
        uPlants: 0,
        uForest: 0,
        uGrass: 0,
        uClose: 0,
        uClouds: 0,
        uSeaLevel: 0,
        uDried: 0,
        uWarmer: 0,
        uSahara: 0,
      },
      ...{ uTodayMap: null as Texture | null, uNightMap: null as Texture | null },
      ...{ uCloudMap: null as Texture | null, uToday: 0, uTodayClouds: 0, uLights: 0 },
      uFlood: Array.from({ length: FLOODS_SHOWN }, () => new Vector4()),
      uFloodState: Array.from({ length: FLOODS_SHOWN }, () => new Vector2()),
      uHotSpots: Array.from({ length: MAX_HOT_SPOTS }, () => new Vector4()),
      uHotSince: new Array<number>(MAX_HOT_SPOTS).fill(-1),
      ...{ uCrater: new Vector3(1, 0, 0), uDust: 0, uGlow: 0 },
      ...{ uWaveMap: null as Texture | null, uHours: 0, uWaveHeight: 0 },
      ...{ uDark: 0, uFires: 0, uCraterHeat: 0, uFireball: 0, uFlash: 0 },
    },
  });

const createAir = () =>
  new GlowMaterial({
    vertexShader: earthVertex,
    fragmentShader: airFragment,
    side: BackSide,
    uniforms: {
      ...{ uSunward: new Vector3(), uAir: new Vector3(), uAirStrength: 0.7 },
      ...{ uMiddle: new Vector3(), uRadii: new Vector2(), uShine: new Vector3() },
    },
  });

const ROCKS = 5200;
const createSwarm = () =>
  new SceneMaterial({
    vertexShader: swarmVertex,
    fragmentShader: lumpFragment,
    uniforms: { uHeight: 1, uSeconds: 0, uRadius: 1, uAmount: 1, uSunSide: new Vector3() },
  });

/** The dust between them, as a flat disc around the growing Earth. In radii of today. */
const DUST = { inner: 1.3, outer: 90 };
const createDust = () =>
  new GlowMaterial({
    vertexShader: earthVertex,
    fragmentShader: dustFragment,
    side: DoubleSide,
    uniforms: { uSeconds: 0, uAmount: 1, uSunSide: new Vector3() },
  });

const GRAINS = 12_000;
/** They leave in so many bundles. */
const BUNDLES = 46;
/** km^3/s^2, km/s */
const EARTH_GM = 398_600.4;
/** Steps along a line of sight through the fire, and where it ends, in units of how far it has got. */
const BURST_STEPS = 38;
const BURST_EDGE = 1.35;
/** By then the cloud over the great impact has thinned out, seconds. */
const BURST_ENDS = 1800;
/** Slow rock falls back close by; what is faster than about 11 km/s would leave the Earth. */
const THROWN = { least: 0.6, most: 10.6 };

/** The ellipse of each grain that the impact throws up, from its speed and how steeply it leaves. */
function ejectaOrbits(crater: Readonly<Vec3>) {
  const random = createRandom(66);
  const orbits = new Float32Array(GRAINS * 4);
  const ways = new Float32Array(GRAINS * 3);
  const east = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], crater));
  const north = cross([0, 0, 0], crater, east);
  const bundles = Array.from({ length: BUNDLES }, () => ({
    angle: 2 * Math.PI * random(),
    wide: 0.02 + 0.13 * random() ** 2,
    fastest: 0.45 + 0.55 * random(),
  }));
  for (let i = 0; i < GRAINS; i++) {
    const [a, b, c] = [random(), random(), random()];
    const bundle = bundles[Math.floor(BUNDLES * random() ** 1.4)];
    // Some of it flies between the bundles.
    const loose = random() < 0.25;
    // Far more slow rock than fast.
    const fastest = loose ? 0.6 : bundle.fastest;
    const speed = THROWN.least + (THROWN.most - THROWN.least) * fastest * b ** 2.6;
    const steep = (38 + 16 * c) * (Math.PI / 180);
    const energy = speed ** 2 / 2 - EARTH_GM / EARTH_KM;
    const half = -EARTH_GM / (2 * energy) / EARTH_KM;
    const swing = EARTH_KM * speed * Math.cos(steep);
    const stretched = Math.sqrt(1 - swing ** 2 / (EARTH_GM * half * EARTH_KM));
    const start = Math.acos(Math.max(-1, Math.min(1, (1 - 1 / half) / stretched)));
    const began =
      2 *
      Math.atan2(
        Math.sqrt(1 + stretched) * Math.sin(start / 2),
        Math.sqrt(1 - stretched) * Math.cos(start / 2),
      );
    orbits.set([half, stretched, start - stretched * Math.sin(start), began], 4 * i);
    const angle = loose ? 2 * Math.PI * a : bundle.angle + bundle.wide * 2 * (a + random() - 1);
    const way = scale([0, 0, 0], east, Math.cos(angle));
    ways.set(addScaled(way, way, north, Math.sin(angle)), 3 * i);
  }
  return geometryOf({
    position: [new Float32Array(GRAINS * 3), 3],
    aOrbit: [orbits, 4],
    aWay: [ways, 3],
  });
}

const createEjecta = () =>
  new SceneMaterial({
    vertexShader: ejectaVertex,
    fragmentShader: streakFragment,
    uniforms: { uHeight: 1, uSince: 0, uCrater: new Vector3(), uStrength: 1 },
  });

const createBurst = () =>
  new OverlayMaterial({
    vertexShader: burstVertex,
    fragmentShader: burstFragment,
    side: BackSide,
    // Smoke also hides what is behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uRandom: randomVolume(), uFrom: new Vector3(), uMiddle: new Vector3(), uGround: 1 },
      ...{ uUp: new Vector3(), uSunward: new Vector3(), uHeat: 0, uStrength: 0, uAge: 0 },
      ...{ uSeconds: 0, uSteps: BURST_STEPS, uEdge: BURST_EDGE },
    },
  });

const createRock = () =>
  new SceneMaterial({
    vertexShader: rockVertex,
    fragmentShader: rockFragment,
    uniforms: {
      ...{ uSunward: new Vector3(), uColor: new Vector3(), uSeconds: 0, uMolten: 0, uLumps: 0.5 },
      ...{ uFlies: new Vector3(), uThrough: 0, uEarthlight: new Vector4() },
    },
  });

const createTrail = () =>
  new GlowMaterial({
    vertexShader: trailVertex,
    fragmentShader: trailFragment,
    side: DoubleSide,
    uniforms: {
      ...{ uHead: new Vector3(), uTail: new Vector3(), uWide: new Vector2() },
      ...{ uSeconds: 0, uThrough: 0, uGone: 0, uLong: 1 },
    },
  });
const createFlash = () =>
  new GlowMaterial({
    vertexShader: flashVertex,
    fragmentShader: flashFragment,
    depthTest: false,
    uniforms: { uStrength: 0, uSeconds: 0 },
  });
/** Half its width, km. */
const FLASH_KM = 900;

/** Half its width at the body and at its far end, km. */
const TRAIL_WIDE = { head: 15, tail: 26 };

type GrainMaterial = ReturnType<typeof createSwarm> | ReturnType<typeof createEjecta>;
class Grains<M extends GrainMaterial> extends Points<ReturnType<typeof geometryOf>, M> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.uniforms.uHeight.value = samplesDown(renderer);
  }
}

interface Pair {
  older: Texture;
  younger: Texture;
  share: number;
}
/** The map that a pair looks more like. */
const closest = ({ older, younger, share }: Pair): Texture => (share < 0.5 ? older : younger);
/** Seconds in which one map turns into another that does not follow it. */
const TURNS = 1.6;

/** The Earth from its birth to today. */
export class EarthPast extends SceneLayer {
  private readonly earth = bodyById('earth')!;
  private readonly maps = new MapStore();
  /** The last pair of maps that was complete, for when the next one is late. */
  private shown: Pair | null = null;
  /** After a jump to another age, one map turns into the other: since when, in the time of the scene. */
  private turning: { from: Texture; since: number } | null = null;
  /** When the first map came, in the time of the scene. */
  private arrived: number | null = null;
  private readonly crater = spotAt('chicxulub', -66e6);
  private readonly globe = handPlaced(new Mesh(unitSphere, createGlobe()));
  private readonly air = handPlaced(new Mesh(unitSphere, createAir()), 2);
  private readonly rock = handPlaced(new Mesh(unitSphere, createRock()));
  private readonly trail = handPlaced(new Mesh(new PlaneGeometry(1, 2, 48, 8), createTrail()), 2);
  private readonly flash = handPlaced(new Mesh(new PlaneGeometry(2, 2), createFlash()), 4);
  private readonly swarm = handPlaced(
    new Grains(
      geometryOf({
        position: [new Float32Array(ROCKS * 3), 3],
        aLuck: [Float32Array.from({ length: ROCKS * 4 }, createRandom(4567)), 4],
      }),
      createSwarm(),
    ),
  );
  private readonly dust = handPlaced(
    new Mesh(new RingGeometry(DUST.inner, DUST.outer, 96, 24), createDust()),
    1,
  );
  private readonly ejecta = handPlaced(new Grains(ejectaOrbits(this.crater), createEjecta()));
  private readonly burst = handPlaced(new Mesh(unitSphere, createBurst()), 3);
  private wave: Texture | 'loading' | null = null;
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(
      this.globe,
      this.rock,
      this.swarm,
      this.dust,
      this.ejecta,
      this.air,
      this.trail,
      this.flash,
      this.burst,
    );
  }

  update({ elapsed }: FrameState): void {
    const view = this.simulation.earthView;
    this.object.visible = view !== null;
    if (!view) return;
    this.updateMaps(view, elapsed);
    this.updateGround(view, elapsed);
    this.updateStrikes(view);
    this.updateImpact(view, elapsed);
    this.updateBurst(view, elapsed);
    this.updateAir(view);
    this.updateSwarm(view, elapsed);
    this.updateRock(view, elapsed);
    this.updateTrail(view, elapsed);
    place(this.globe, view.axes, view.radius, view.middle);
  }

  private updateMaps({ moment, look }: EarthView, elapsed: number): void {
    const { globe, maps } = this;
    const { from, to, share } = mapsAt(moment);
    const file = (index: number) => earthMaps[Math.min(earthMaps.length - 1, index)].file;
    // Already during the haze, long before the first of them shows.
    if (moment > -2500e6) {
      const wanted = Array.from({ length: AHEAD + 1 }, (_, i) => file(from + i));
      maps.keep(this.settings.earth ? wanted : []);
      const [older, younger] = [maps.get(file(from)), maps.get(file(to))];
      if (older && younger) {
        const { shown } = this;
        const follows =
          !shown || [shown.older, shown.younger].some((map) => map === older || map === younger);
        if (!follows && shown.older !== shown.younger)
          this.turning = { from: closest(shown), since: elapsed };
        this.shown = { older, younger, share };
        this.arrived ??= elapsed;
      }
      // It stays at the end of the last pair until the next has loaded.
      else if (this.shown) this.shown.share = 1;
    }
    let { shown } = this;
    const { turning } = this;
    const turned = turning ? ramp(elapsed, turning.since, turning.since + TURNS) : 1;
    if (turning && shown && turned < 1) {
      const share = turned * turned * (3 - 2 * turned);
      shown = { older: turning.from, younger: closest(shown), share };
    } else this.turning = null;
    globe.material.set({
      uOlder: shown?.older ?? null,
      uYounger: shown?.younger ?? null,
      uShare: shown?.share ?? 0,
      uMoves: this.turning ? 0 : 1,
      uMapped: look.mapped * this.mapsIn(elapsed),
    });
    if (look.sheets > 0 || moment > -8e6) {
      const sheets = maps.get(ICE_SHEET.file);
      globe.material.set({ uSheetMap: sheets, uSheets: sheets ? look.sheets : 0 });
    } else globe.material.set({ uSheets: 0 });
  }

  /** How far the first map has come into view: its land rises out of the sea. */
  private mapsIn(elapsed: number): number {
    return this.arrived === null ? 0 : ramp(elapsed, this.arrived, this.arrived + TURNS);
  }

  private updateGround(
    { look, lava, moment, seconds, sunward, middle }: EarthView,
    elapsed: number,
  ): void {
    const { globe, earth } = this;
    const { clouds, strongColors } = this.settings.toggles;
    const { appearance } = earth;
    // Until its map is here, an age that has one shows no land rather than land that is made up.
    const islands = look.islands * (1 - look.mapped * (1 - this.mapsIn(elapsed)));
    const cover = clouds && look.water > 0 ? surfaceMap(appearance.cloudTexture!) : null;
    globe.material.set({
      uCloudMap: cover?.texture ?? null,
      uTodayClouds: ramp(moment, -12_000, -2000),
    });
    // The photographs of today, a little before they are needed.
    if (moment > -40e6) {
      const today = surfaceMap(appearance.texture!);
      const night = surfaceMap(appearance.nightTexture!);
      globe.material.set({
        uTodayMap: today?.texture ?? null,
        uNightMap: night?.texture ?? null,
        uToday: today ? look.today : 0,
        uLights: night ? look.lights : 0,
      });
    } else globe.material.set({ uToday: 0, uLights: 0 });
    globe.material.set({
      ...{ uSunward: sunward, uSeconds: elapsed, uChroma: strongColors ? 1.12 : 0.8 },
      ...{ uMolten: look.molten, uSteam: look.steam, uHaze: look.haze, uWater: look.water },
      ...{ uSea: look.sea, uAir: look.air, uIslands: islands, uDrift: seconds * 0.012 },
      ...{ uIceTo: look.iceTo, uMapIce: look.mapIce, uAntarctica: look.antarctica },
      ...{ uSheet: look.sheet, uPlants: look.plants, uForest: look.forest },
      uGrass: look.grass,
      uClouds: cover ? look.clouds * look.water : 0,
      ...{ uSeaLevel: look.seaLevel, uDried: look.dried, uWarmer: look.warmer },
      uSahara: look.sahara,
      uClose: 1 - ramp(length(middle) / EARTH_KM, 1.15, 1.8),
      uAirStrength: 0.35 + 0.4 * look.water + 0.3 * look.haze,
    });
    const { uFlood, uFloodState } = globe.material.uniforms;
    lava.forEach((flood, i) => {
      uFloodState.value[i].set(flood?.heat ?? 0, flood?.bare ?? 0);
      if (!flood) return;
      const [x, y, z] = spotAt(flood.spot, moment);
      uFlood.value[i].set(x, y, z, (flood.reach * flood.spread) / EARTH_KM / 0.8);
    });
  }

  private updateStrikes({ strikes }: EarthView): void {
    const { uHotSpots, uHotSince } = this.globe.material.uniforms;
    for (let i = 0; i < MAX_HOT_SPOTS; i++) {
      const strike = strikes[i];
      uHotSpots.value[i].set(...(strike?.way ?? [0, 0, 1]), strike?.reach ?? 0);
      uHotSince.value[i] = strike?.since ?? -1;
    }
  }

  private updateImpact(view: EarthView, elapsed: number): void {
    const { globe, ejecta, crater } = this;
    const { sinceImpact, trail } = view;
    const wave = this.waveMap(view);
    const { fireball, flash, glow, dark, fires, crater: heat } = aftermathAt(sinceImpact);
    globe.material.set({
      uCrater: crater,
      uDust: sinceImpact > 0 ? (1.03 * dustReach(sinceImpact)) / EARTH_KM + 0.05 : 0,
      ...{ uWaveMap: wave, uHours: sinceImpact / HOUR },
      // It is 4.5 km high near the crater and lower with every hour. Here it only fades.
      uWaveHeight:
        (wave ? ramp(sinceImpact, 90, 900) : 0) *
        (1 - 0.35 * ramp(sinceImpact, HOUR, DAY)) *
        (1 - ramp(sinceImpact, 1.7 * DAY, 2.2 * DAY)),
      ...{
        uGlow: glow,
        uDark: Math.max(0, dark),
        uFires: fires,
        uCraterHeat: heat,
        uFireball: fireball,
        uFlash: sinceImpact < 0 ? 0.45 * (trail?.through ?? 0) ** 2 : flash,
      },
    });
    this.flash.visible = flash > 0.01;
    if (this.flash.visible) {
      const at = seenOnEarth(view, scale([0, 0, 0], crater, view.radius + 8));
      const size = FLASH_KM * (0.35 + 0.65 * ramp(sinceImpact, 0, 6));
      place(this.flash, identity(), size, at);
      this.flash.material.set({ uStrength: 1.3 * flash, uSeconds: elapsed });
    }
    ejecta.visible = sinceImpact > 1 && sinceImpact < 9 * HOUR;
    if (!ejecta.visible) return;
    place(ejecta, view.axes, view.radius, view.middle);
    ejecta.material.set({
      uSince: sinceImpact,
      uCrater: crater,
      uStrength: 1 - ramp(sinceImpact, 5 * HOUR, 9 * HOUR),
    });
  }

  /** When the wave arrives where. Loaded shortly before the impact. */
  private waveMap({ moment, sinceImpact }: EarthView): Texture | null {
    if (this.wave === null && moment > -90e6 && sinceImpact < 3 * DAY) {
      this.wave = 'loading';
      fetchBinary(dataUrl(WAVE_MAP.file)).then(
        (bytes) => {
          const { wide, high } = WAVE_MAP;
          const map = new DataTexture(new Uint16Array(bytes), wide, high, RedFormat, HalfFloatType);
          map.wrapS = RepeatWrapping;
          map.minFilter = map.magFilter = LinearFilter;
          map.needsUpdate = true;
          this.wave = map;
        },
        () => console.warn('Could not load the wave of the impact'),
      );
    }
    return typeof this.wave === 'object' ? this.wave : null;
  }

  /** The cloud of fire and smoke over the great impact, or over the last of the earlier ones. */
  private updateBurst(view: EarthView, elapsed: number): void {
    const { burst, crater } = this;
    const { sinceImpact, strikes, axes, middle, radius, sunward } = view;
    const strike = strikes.findLast(({ since }) => since >= 0);
    let look = { way: crater, reach: 0, heat: 0, strength: 0, age: 0 };
    if (sinceImpact > 0 && sinceImpact < BURST_ENDS) {
      look = {
        way: crater,
        reach: burstReach(sinceImpact),
        heat: 1.3 * Math.exp(-sinceImpact / 260) + 3 * Math.exp(-sinceImpact / 22),
        // At first there is only light.
        strength: ramp(sinceImpact, 4, 22) * (1 - ramp(sinceImpact, 500, BURST_ENDS)),
        age: ramp(sinceImpact, 40, 900),
      };
    } else if (strike) {
      const { way, reach, since } = strike;
      look = {
        way,
        reach: reach * EARTH_KM * (1.15 - Math.exp(-1.5 * since)),
        heat: 1.2 * Math.exp(-0.7 * since),
        strength: 1 - ramp(since, 1.1, STRIKE_SECONDS.glows),
        age: ramp(since, 0.2, 2.4),
      };
    }
    burst.visible = look.strength > 0;
    if (!burst.visible) return;
    const from = seenOnEarth(view, scale([0, 0, 0], look.way, radius));
    const unit = 1 / look.reach;
    place(burst, axes, 1.02 * BURST_EDGE * look.reach, from);
    burst.material.set({
      uFrom: scale([0, 0, 0], from, unit),
      uMiddle: scale([0, 0, 0], middle, unit),
      uGround: radius * unit,
      uUp: apply([0, 0, 0], axes, look.way),
      ...{ uSunward: sunward, uHeat: look.heat, uStrength: look.strength, uAge: look.age },
      ...{ uSeconds: elapsed, uSteps: Math.round(BURST_STEPS * detailNow().steps) },
    });
  }

  private updateAir({ look, middle, radius, sunward, sinceImpact }: EarthView): void {
    const { air } = this;
    place(air, identity(), AIR_REACH * radius, middle);
    const { glow } = aftermathAt(sinceImpact);
    const all = glow * ramp(sinceImpact, HOUR, 4 * HOUR);
    const hot = 0.3 * look.molten + 0.5 * all;
    air.material.set({
      ...{ uSunward: sunward, uAir: look.air, uMiddle: middle },
      uRadii: [radius, AIR_REACH * radius],
      uAirStrength: 0.25 + 0.5 * look.water + 0.35 * look.haze + 0.3 * look.steam,
      uShine: [hot, 0.3 * hot, 0.08 * hot],
    });
  }

  private updateSwarm({ look, middle, moment, sunward }: EarthView, elapsed: number): void {
    const { swarm, dust } = this;
    const amount =
      1 - 0.55 * ramp(moment, -4560e6, -4535e6) - 0.45 * ramp(moment, -4520e6, -4482e6);
    swarm.visible = dust.visible = amount > 0;
    if (!swarm.visible) return;
    // On its own axes: the disc of the rocks, a little tilted so that it is not seen from the edge.
    place(swarm, DISC, EARTH_KM, middle);
    place(dust, DISC, EARTH_KM, middle);
    const side = applyTranspose([0, 0, 0], DISC, sunward);
    swarm.material.set({
      uSeconds: elapsed,
      uRadius: look.radius,
      uAmount: amount,
      uSunSide: side,
    });
    dust.material.set({ uSeconds: elapsed, uAmount: amount, uSunSide: side });
  }

  /** The asteroid, or an earlier body on its way down. */
  private updateRock(view: EarthView, elapsed: number): void {
    const { rock } = this;
    const { asteroid, strikes, sunward, middle, markAngle, trail, seconds } = view;
    const coming = strikes.find(({ since }) => since < 0);
    rock.visible = asteroid !== null || coming !== undefined;
    if (!rock.visible) return;
    if (asteroid) {
      const least = 0.9 * markAngle * length(asteroid);
      // It tumbles slowly. How fast it really did is not known.
      const axes = multiply(TUMBLED, rotationZ(0.16 * seconds));
      place(rock, axes, Math.max(IMPACTOR.width / 2, least), asteroid);
      const down = normalize([0, 0, 0], addScaled([0, 0, 0], middle, asteroid, -1));
      const flies = normalize([0, 0, 0], apply([0, 0, 0], view.axes, FLIES));
      const height = length(addScaled([0, 0, 0], middle, asteroid, -1)) - view.radius;
      const shines = 0.3 * (view.radius / (view.radius + height)) ** 2;
      rock.material.set({
        ...{ uColor: [0.36, 0.33, 0.31], uMolten: 0, uLumps: 0.42 },
        ...{ uFlies: flies, uThrough: trail?.through ?? 0, uEarthlight: [...down, shines] },
      });
    } else if (coming) {
      const { way, since, size } = coming;
      // It falls faster and faster, from the side. How it really came is not known.
      const far = view.radius * 5 * (-since / STRIKE_SECONDS.before) ** 1.4;
      const aside = normalize([0, 0, 0], cross([0, 0, 0], way, [0.2, -0.3, 1]));
      const from = scale([0, 0, 0], way, view.radius + 0.75 * far);
      const at = seenOnEarth(view, addScaled(from, from, aside, 0.9 * far));
      place(rock, TUMBLED, Math.max(size, 1.1 * markAngle * length(at)), at);
      const large = ramp(size, 100, 400);
      rock.material.set({
        ...{ uColor: [0.5, 0.42, 0.36], uMolten: 0.8 * large, uLumps: 0.4 - 0.3 * large },
        ...{ uThrough: 0, uEarthlight: [0, 0, 1, 0] },
      });
    }
    rock.material.set({ uSunward: sunward, uSeconds: elapsed });
  }

  /** The glowing air behind the asteroid, from where the air begins down to the ground. */
  private updateTrail({ trail }: EarthView, elapsed: number): void {
    const { trail: band } = this;
    band.visible = trail !== null;
    if (!trail) return;
    const { head, tail, through, gone } = trail;
    const long = length(addScaled([0, 0, 0], tail, head, -1));
    const grown = 1 + 1.5 * gone;
    const wide = [TRAIL_WIDE.head * grown, TRAIL_WIDE.tail * grown] as const;
    band.material.set({
      ...{ uHead: head, uTail: tail, uWide: wide, uSeconds: elapsed },
      ...{ uThrough: through, uGone: gone, uLong: long / wide[1] },
    });
  }
}

const TUMBLED: Mat3 = [0.36, 0.48, -0.8, -0.8, 0.6, 0, 0.48, 0.64, 0.6];

/** The disc of rocks leans towards the camera. */
const DISC: Mat3 = (() => {
  const [tilt, lean] = [0.24, 0.16];
  const front: Vec3 = [EARTH_AXES[0], EARTH_AXES[3], EARTH_AXES[6]];
  const right: Vec3 = [EARTH_AXES[1], EARTH_AXES[4], EARTH_AXES[7]];
  const up: Vec3 = [EARTH_AXES[2], EARTH_AXES[5], EARTH_AXES[8]];
  const z = addScaled(
    [0, 0, 0],
    addScaled([0, 0, 0], up, front, Math.tan(tilt)),
    right,
    Math.tan(lean),
  );
  normalize(z, z);
  const y = normalize([0, 0, 0], cross([0, 0, 0], z, front));
  const x = cross([0, 0, 0], y, z);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
})();
