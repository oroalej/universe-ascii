import {
  BackSide,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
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
import { dataUrl } from '@/app/data.ts';
import { EARTH_AXES, EARTH_KM, type EarthView, seenOnEarth } from '@/app/earthPast.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { aftermathAt, DAY, dustReach, HOUR, IMPACTOR, waveReach } from '@/core/earth/impact.ts';
import { lavaAt, STRIKE_SECONDS } from '@/core/earth/look.ts';
import { earthMaps, ICE_SHEET, mapsAt } from '@/core/earth/maps.ts';
import { spotAt } from '@/core/earth/places.ts';
import { applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import { addScaled, cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { createRandom } from '@/core/math/noise.ts';
import { ramp } from '@/core/stories/stages.ts';
import {
  airFragment,
  dustFragment,
  earthFragment,
  earthVertex,
  ejectaVertex,
  grainFragment,
  MAX_HOT_SPOTS,
  rockFragment,
  rockVertex,
  swarmVertex,
} from '@/render/shaders/earth.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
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
      ...{ uOlder: null as Texture | null, uYounger: null as Texture | null, uShare: 0 },
      ...{ uMapped: 0, uIslands: 0, uDrift: 0 },
      ...{ uSunward: new Vector3(1, 0, 0), uSeconds: 0, uChroma: 1 },
      ...{ uMolten: 0, uSteam: 0, uHaze: 0, uWater: 1, uSea: new Vector3() },
      ...{ uAir: new Vector3(), uAirStrength: 0.7 },
      ...{ uIceTo: 95, uMapIce: 1, uAntarctica: 0 },
      ...{ uSheetMap: null as Texture | null, uSheets: 0, uSheet: 0 },
      ...{ uPlants: 0, uForest: 0, uClouds: 0, uSeaLevel: 0, uDried: 0, uWarmer: 0, uSahara: 0 },
      ...{ uTodayMap: null as Texture | null, uNightMap: null as Texture | null },
      ...{ uCloudMap: null as Texture | null, uToday: 0, uTodayClouds: 0, uLights: 0 },
      ...{ uFlood: new Vector4(), uFloodHeat: 0 },
      uHotSpots: Array.from({ length: MAX_HOT_SPOTS }, () => new Vector4()),
      uHotSince: new Array<number>(MAX_HOT_SPOTS).fill(-1),
      ...{ uCrater: new Vector3(1, 0, 0), uDust: 0, uWave: 0, uWaveHeight: 0, uGlow: 0 },
      ...{ uDark: 0, uFires: 0, uCraterHeat: 0, uFireball: 0 },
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
    fragmentShader: grainFragment,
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

const GRAINS = 7000;
/** km^3/s^2, km/s */
const EARTH_GM = 398_600.4;
/** Slow rock falls back close by; what is faster than about 11 km/s would leave the Earth. */
const THROWN = { least: 0.9, most: 10.6 };

/** The ellipse of each grain that the impact throws up, from its speed and how steeply it leaves. */
function ejectaOrbits(crater: Readonly<Vec3>) {
  const random = createRandom(66);
  const orbits = new Float32Array(GRAINS * 4);
  const ways = new Float32Array(GRAINS * 3);
  const east = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], crater));
  const north = cross([0, 0, 0], crater, east);
  for (let i = 0; i < GRAINS; i++) {
    const [a, b, c] = [random(), random(), random()];
    // Far more slow rock than fast.
    const speed = THROWN.least + (THROWN.most - THROWN.least) * b ** 1.5;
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
    const angle = 2 * Math.PI * a;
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
    fragmentShader: grainFragment,
    uniforms: { uHeight: 1, uSince: 0, uCrater: new Vector3(), uStrength: 1 },
  });

const createRock = () =>
  new SceneMaterial({
    vertexShader: rockVertex,
    fragmentShader: rockFragment,
    uniforms: {
      ...{ uSunward: new Vector3(), uColor: new Vector3(), uSeconds: 0, uMolten: 0, uLumps: 0.5 },
    },
  });

type GrainMaterial = ReturnType<typeof createSwarm> | ReturnType<typeof createEjecta>;
class Grains<M extends GrainMaterial> extends Points<ReturnType<typeof geometryOf>, M> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.uniforms.uHeight.value = samplesDown(renderer);
  }
}

/** The Earth from its birth to today. */
export class EarthPast extends SceneLayer {
  private readonly earth = bodyById('earth')!;
  private readonly maps = new MapStore();
  /** The last pair of maps that was complete, for when the next one is late. */
  private shown: { older: Texture; younger: Texture; share: number } | null = null;
  private readonly crater = spotAt('chicxulub', -66e6);
  private readonly globe = handPlaced(new Mesh(unitSphere, createGlobe()));
  private readonly air = handPlaced(new Mesh(unitSphere, createAir()), 2);
  private readonly rock = handPlaced(new Mesh(unitSphere, createRock()));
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
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(this.globe, this.rock, this.swarm, this.dust, this.ejecta, this.air);
  }

  update({ elapsed }: FrameState): void {
    const view = this.simulation.earthView;
    this.object.visible = view !== null;
    if (!view) return;
    this.updateMaps(view);
    this.updateGround(view, elapsed);
    this.updateStrikes(view);
    this.updateImpact(view);
    this.updateAir(view);
    this.updateSwarm(view, elapsed);
    this.updateRock(view, elapsed);
    place(this.globe, view.axes, view.radius, view.middle);
  }

  private updateMaps({ moment, look }: EarthView): void {
    const { globe, maps } = this;
    const { from, to, share } = mapsAt(moment);
    const file = (index: number) => earthMaps[Math.min(earthMaps.length - 1, index)].file;
    // Already during the haze, long before the first of them shows.
    if (moment > -2500e6) {
      const wanted = Array.from({ length: AHEAD + 1 }, (_, i) => file(from + i));
      maps.keep(this.settings.earth ? wanted : []);
      const [older, younger] = [maps.get(file(from)), maps.get(file(to))];
      if (older && younger) this.shown = { older, younger, share };
      // It stays at the end of the last pair until the next has loaded.
      else if (this.shown) this.shown.share = 1;
    }
    const { shown } = this;
    globe.material.set({
      uOlder: shown?.older ?? null,
      uYounger: shown?.younger ?? null,
      uShare: shown?.share ?? 0,
      uMapped: shown ? look.mapped : 0,
    });
    if (look.sheets > 0 || moment > -8e6) {
      const sheets = maps.get(ICE_SHEET.file);
      globe.material.set({ uSheetMap: sheets, uSheets: sheets ? look.sheets : 0 });
    } else globe.material.set({ uSheets: 0 });
  }

  private updateGround({ look, moment, seconds, sunward }: EarthView, elapsed: number): void {
    const { globe, earth } = this;
    const { clouds, strongColors } = this.settings.toggles;
    const { appearance } = earth;
    // The photographs of today, a little before they are needed.
    if (moment > -40e6) {
      const today = surfaceMap(appearance.texture!);
      const night = surfaceMap(appearance.nightTexture!);
      const cover = surfaceMap(appearance.cloudTexture!);
      globe.material.set({
        uTodayMap: today?.texture ?? null,
        uNightMap: night?.texture ?? null,
        uCloudMap: cover?.texture ?? null,
        uToday: today ? look.today : 0,
        uLights: night ? look.lights : 0,
        uTodayClouds: cover ? ramp(moment, -12_000, -2000) : 0,
      });
    } else globe.material.set({ uToday: 0, uLights: 0, uTodayClouds: 0 });
    globe.material.set({
      ...{ uSunward: sunward, uSeconds: elapsed, uChroma: strongColors ? 1.12 : 0.8 },
      ...{ uMolten: look.molten, uSteam: look.steam, uHaze: look.haze, uWater: look.water },
      ...{ uSea: look.sea, uAir: look.air, uIslands: look.islands, uDrift: seconds * 0.012 },
      ...{ uIceTo: look.iceTo, uMapIce: look.mapIce, uAntarctica: look.antarctica },
      ...{ uSheet: look.sheet, uPlants: look.plants, uForest: look.forest },
      uClouds: clouds ? look.clouds * look.water : 0,
      ...{ uSeaLevel: look.seaLevel, uDried: look.dried, uWarmer: look.warmer },
      uSahara: look.sahara,
      uAirStrength: 0.35 + 0.4 * look.water + 0.3 * look.haze,
    });
    const flood = lavaAt(moment);
    if (flood) {
      const [x, y, z] = spotAt(flood.spot, moment);
      globe.material.set({
        uFlood: [x, y, z, (flood.reach * flood.spread) / EARTH_KM / 0.8],
        uFloodHeat: flood.heat,
      });
    } else globe.material.set({ uFlood: [0, 0, 1, 0] });
  }

  private updateStrikes({ strikes }: EarthView): void {
    const { uHotSpots, uHotSince } = this.globe.material.uniforms;
    for (let i = 0; i < MAX_HOT_SPOTS; i++) {
      const strike = strikes[i];
      uHotSpots.value[i].set(...(strike?.way ?? [0, 0, 1]), strike?.reach ?? 0);
      uHotSince.value[i] = strike?.since ?? -1;
    }
  }

  private updateImpact(view: EarthView): void {
    const { globe, ejecta, crater } = this;
    const { sinceImpact } = view;
    const { fireball, glow, dark, fires, crater: heat } = aftermathAt(sinceImpact);
    globe.material.set({
      uCrater: crater,
      uDust: sinceImpact > 0 ? (1.03 * dustReach(sinceImpact)) / EARTH_KM + 0.05 : 0,
      uWave: waveReach(sinceImpact) / EARTH_KM,
      // It is 4.5 km high near the crater and lower with every hour. Here it only fades.
      uWaveHeight:
        ramp(sinceImpact, 120, 300) *
        (1 - 0.35 * ramp(sinceImpact, HOUR, DAY)) *
        (1 - ramp(sinceImpact, 1.7 * DAY, 2.2 * DAY)),
      ...{
        uGlow: glow,
        uDark: Math.max(0, dark),
        uFires: fires,
        uCraterHeat: heat,
        uFireball: fireball,
      },
    });
    ejecta.visible = sinceImpact > 1 && sinceImpact < 9 * HOUR;
    if (!ejecta.visible) return;
    place(ejecta, view.axes, view.radius, view.middle);
    ejecta.material.set({
      uSince: sinceImpact,
      uCrater: crater,
      uStrength: 1 - ramp(sinceImpact, 5 * HOUR, 9 * HOUR),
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
    const { asteroid, strikes, sunward, markAngle } = view;
    const coming = strikes.find(({ since }) => since < 0);
    rock.visible = asteroid !== null || coming !== undefined;
    if (!rock.visible) return;
    if (asteroid) {
      const least = 0.9 * markAngle * length(asteroid);
      place(rock, TUMBLED, Math.max(IMPACTOR.width / 2, least), asteroid);
      rock.material.set({ uColor: [0.3, 0.27, 0.25], uMolten: 0, uLumps: 0.42 });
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
        uColor: [0.5, 0.42, 0.36],
        uMolten: 0.8 * large,
        uLumps: 0.4 - 0.3 * large,
      });
    }
    rock.material.set({ uSunward: sunward, uSeconds: elapsed });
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
