import {
  BackSide,
  BoxGeometry,
  CustomBlending,
  Data3DTexture,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { CraftView } from '@/app/MissionFlight.ts';
import { detailNow } from '@/app/detail.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { addScaled, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  type Climb,
  type Flame,
  padClouds,
  type Start,
  trailBehind,
  TRAIL_NUMBERS,
} from '@/core/missions/smoke.ts';
import {
  SMOKE_CELLS,
  SMOKE_FASTEST,
  SMOKE_FROM,
  SMOKE_TO,
  SmokeGrid,
} from '@/core/missions/SmokeGrid.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import {
  smokeVolumeFragment,
  smokeVolumeVertex,
  TRAIL_POINTS,
} from '@/render/shaders/smokeVolume.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';

/** Steps along each line of sight. Most of them cross air or end in smoke that hides the rest. */
const STEPS = 120;
/** Seconds of the flight between two new sets of cells. */
const RENEWS = 0.03;

/** Colours of steam, of dark smoke and of the trail. */
const TONES = [new Vector3(0.95, 0.95, 0.96), new Vector3(0.74, 0.64, 0.53), new Vector3()];

const cellTexture = (data: Uint8Array): Data3DTexture =>
  Object.assign(new Data3DTexture(data as Uint8Array<ArrayBuffer>, ...SMOKE_CELLS), {
    ...{ format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter },
    unpackAlignment: 1,
  });

const createMaterial = (grid: SmokeGrid) =>
  new SceneMaterial({
    vertexShader: smokeVolumeVertex,
    fragmentShader: smokeVolumeFragment,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    // Its light has already been multiplied by how much it hides.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uCells: cellTexture(grid.cells), uFlow: cellTexture(grid.flow) },
      uNoise: null as Data3DTexture | null,
      ...{ uEye: new Vector3(), uFrom: new Vector3(), uTo: new Vector3() },
      ...{ uCellsFrom: new Vector3(...SMOKE_FROM), uCellsTo: new Vector3(...SMOKE_TO) },
      ...{ uPad: 0, uFastest: SMOKE_FASTEST, uTime: 0, uLumps: 20, uSteps: STEPS },
      ...{ uSun: new Vector3(), uSunlight: new Vector3(), uSkylight: new Vector3() },
      uTones: TONES,
      uTrail: Array.from({ length: TRAIL_POINTS }, () => new Vector4()),
      ...{ uTrailDense: new Float32Array(TRAIL_POINTS), uTrails: 0 },
      ...{ uFlameFrom: new Vector3(), uFlameTo: new Vector3(), uFlameWide: new Vector2(6, 10) },
      ...{ uFlame: 0, uFirelight: new Vector3() },
    },
  });

/** The clouds of a launch and the trail of its rocket, seen through from every side. */
export class SmokeVolume {
  private readonly grid = new SmokeGrid();
  readonly object: Mesh<BoxGeometry, ReturnType<typeof createMaterial>>;
  private readonly trail = new Float32Array(TRAIL_POINTS * TRAIL_NUMBERS);
  /** What the cells show now. */
  private shown: { t: number; start: Start; any: boolean } | null = null;

  constructor() {
    // After the flames, which it takes into account.
    this.object = handPlaced(new Mesh(new BoxGeometry(1, 1, 1), createMaterial(this.grid)), 4);
    this.object.visible = false;
  }

  hide(): void {
    this.object.visible = false;
  }

  /** @param t seconds of the flight, and `elapsed` those of the viewer */
  show(
    t: number,
    { local, axes }: CraftView,
    { start, climb, flame }: { start: Start; climb: Climb | null; flame: Flame | null },
    light: Readonly<Record<'sun' | 'sunlight' | 'skylight' | 'firelight', Readonly<Vec3>>>,
  ): void {
    const { object, trail } = this;
    const sun = applyTranspose([0, 0, 0], axes!, light.sun);
    const pad = this.fill(t, start, sun);
    const trails = climb !== null && trailBehind(t, climb, start, trail);
    object.visible = pad || trails;
    if (!object.visible) return;

    const from: Vec3 = pad ? [...SMOKE_FROM] : [1e9, 1e9, 1e9];
    const to: Vec3 = pad ? [...SMOKE_TO] : [-1e9, -1e9, -1e9];
    const { uniforms } = object.material;
    if (trails) {
      for (let i = 0; i < TRAIL_POINTS; i++) {
        const [x, y, z, radius, dense] = trail.subarray(TRAIL_NUMBERS * i);
        uniforms.uTrail.value[i].set(x, y, z, radius);
        uniforms.uTrailDense.value[i] = dense;
        [x, y, z].forEach((value, k) => {
          from[k] = Math.min(from[k], value - radius);
          to[k] = Math.max(to[k], value + radius);
        });
      }
    }
    const size = sub([0, 0, 0], to, from);
    const middle = apply([0, 0, 0], axes!, addScaled([0, 0, 0], from, size, 0.5));
    place(object, axes!, scale(size, size, 1e-3), addScaled(middle, local, middle, 1e-3));
    uniforms.uNoise.value ??= noiseVolume();
    object.material.set({
      ...{ uFrom: from, uTo: to, uPad: pad ? 1 : 0, uTrails: trails ? 1 : 0, uTime: t + 100 },
      uEye: scale([0, 0, 0], applyTranspose([0, 0, 0], axes!, local), -1e3),
      ...{ uSun: sun, uSunlight: light.sunlight, uSkylight: light.skylight },
      // The clouds grow, and so do their billows.
      uLumps: Math.min(48, 13 + 1.5 * Math.max(0, t - start.ignition)),
      uFlame: flame?.strength ?? 0,
      uFirelight: light.firelight,
      uSteps: Math.round(STEPS * detailNow().steps),
      ...(flame && { uFlameFrom: flame.from, uFlameTo: flame.to, uFlameWide: flame.wide }),
    });
    TONES[2].set(...start.trail.tone);
  }

  /** Fills the cells for a moment. Returns whether there is something in them. */
  private fill(t: number, start: Start, sun: Readonly<Vec3>): boolean {
    const { grid, shown } = this;
    if (shown && shown.start === start && Math.abs(shown.t - t) < RENEWS) return shown.any;
    grid.clear();
    const any = padClouds(t, start, (puff) => grid.add(puff));
    if (any) {
      grid.finish(sun);
      const { uCells, uFlow } = this.object.material.uniforms;
      uCells.value.needsUpdate = true;
      uFlow.value.needsUpdate = true;
    }
    this.shown = { t, start, any };
    return any;
  }
}
