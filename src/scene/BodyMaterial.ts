import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { BodyAppearance } from '@/core/bodies/types.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { drawRivers, RIVER_MAP } from '@/core/missions/titanGround.ts';
import { bodyFragment, bodyVertex, MAX_OCCLUDERS } from '@/render/shaders/body.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { levelOf, surfaceMap } from '@/scene/textures.ts';
import type { Weather } from '@/scene/weather.ts';

const PATTERNS: Record<NonNullable<BodyAppearance['pattern']>, number> = {
  smooth: 0,
  cratered: 1,
  banded: 2,
  rubble: 3,
};

/** The published maps are more colourful than what an eye would see. */
const NATURAL_CHROMA = 0.65;

/** The names of the uniforms for the maps other than that of the surface. */
const EXTRA_MAPS = {
  night: ['uNightMap', 'uHasNightMap'],
  relief: ['uReliefMap', 'uHasReliefMap'],
  clouds: ['uCloudMap', 'uHasCloudMap'],
  rings: ['uRingMap', 'uHasRingMap'],
  site: ['uSiteMap', 'uHasSiteMap'],
} as const;

const uniformsFor = (appearance: BodyAppearance, umbra: Readonly<Vec3>) => ({
  uMap: null as Texture | null,
  uNightMap: null as Texture | null,
  uReliefMap: null as Texture | null,
  uCloudMap: null as Texture | null,
  uRingMap: null as Texture | null,
  uSiteMap: null as Texture | null,
  uHasMap: false,
  uHasNightMap: false,
  uCityLights: 1,
  uHasReliefMap: false,
  uHasCloudMap: false,
  uCloudCover: 1,
  uHasRingMap: false,
  uHasSiteMap: false,
  uMapLod: 0,
  uMapGain: 1,
  uMapMean: 0.5,
  uMapContrast: 1,
  uMapTint: new Vector3(),
  uMapChroma: 1,
  uPattern: PATTERNS[appearance.pattern ?? 'smooth'],
  uColor: new Vector3(...appearance.color),
  uSunPosition: new Vector3(1, 0, 0),
  uSunBody: new Vector3(1, 0, 0),
  uSunRadius: 1,
  uOccluders: Array.from({ length: MAX_OCCLUDERS }, () => new Vector4()),
  uUmbraColor: new Vector3(...umbra),
  uShadowScale: 1,
  uRingRadii: new Vector2(1, 2),
  uRadii: new Vector3(1, 1, 1),
  uGrain: 1,
  uAtmosphere: new Vector3(...(appearance.atmosphere?.color ?? [0, 0, 0])),
  uAtmosphereStrength: appearance.atmosphere ? 0.7 : 0,
  uPresence: 1,
  uDayMean: 0,
  uClose: 0,
  uNightLight: 0.022,
  uPlain: 0,
  uRough: 0,
  uSea: 0,
  uStir: [new Vector4(), new Vector4(), new Vector4()],
  uStirRadius: 2,
  uTime: 0,
  uCraters: appearance.atmosphere ? 0 : 1,
  uMoon: 0,
});

/** The ground, clouds and air of a planet, a moon or a smaller body. */
export class BodyMaterial extends SceneMaterial<ReturnType<typeof uniformsFor>> {
  /**
   * @param umbra light that still reaches the surface in the shadow of another body
   * @param weather clouds and storms that move, for the planets that have them
   */
  constructor(
    appearance: BodyAppearance,
    umbra: Readonly<Vec3> = [0, 0, 0],
    weather: Weather | null = null,
  ) {
    super({
      defines: {
        ...(weather && { [weather.define]: 1 }),
        ...(appearance.site?.rivers && { SITE_RIVERS: 1 }),
      },
      vertexShader: bodyVertex,
      fragmentShader: bodyFragment,
      uniforms: uniformsFor(appearance, umbra),
    });
    Object.assign(this.uniforms, weather?.uniforms);
  }

  /**
   * Shows the map of the surface, once it has loaded.
   * @param radius of the body on the screen, in samples
   */
  showSurface(file: string | undefined, radius: number, naturalColors = false): void {
    const map = file ? surfaceMap(file) : null;
    if (!map) return;
    this.set({
      uMap: map.texture,
      uHasMap: true,
      uMapGain: map.gain,
      uMapMean: map.mean,
      uMapContrast: map.contrast,
      uMapTint: map.tint,
      uMapChroma: naturalColors ? NATURAL_CHROMA : map.chroma,
      uMapLod: levelOf(map, radius),
    });
  }

  /** Shows the shadow of a ring that was not loaded from a file. Its radii are in the unit of the body. */
  shadeWith(ring: Texture, radii: readonly [number, number]): void {
    this.set({ uRingMap: ring, uHasRingMap: true, uRingRadii: radii });
  }

  /** Shows the river beds around a place, which are drawn when they are first needed. */
  showRivers(): void {
    const { uSiteMap, uHasSiteMap } = this.uniforms;
    if (uHasSiteMap.value) return;
    const { size } = RIVER_MAP;
    const map = new DataTexture(drawRivers(), size, size, RedFormat);
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    uSiteMap.value = map;
    uHasSiteMap.value = true;
  }

  /** Shows another map, once it has loaded. Returns whether it is there. */
  show(kind: keyof typeof EXTRA_MAPS, file: string | undefined): boolean {
    const map = file ? surfaceMap(file) : null;
    if (!map) return false;
    const [texture, there] = EXTRA_MAPS[kind];
    this.uniforms[texture].value = map.texture;
    this.uniforms[there].value = true;
    return true;
  }
}
