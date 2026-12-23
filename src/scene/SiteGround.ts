import {
  BufferAttribute,
  BufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Mesh,
  RepeatWrapping,
  type Texture,
  Vector3,
} from 'three';
import { dataUrl, fetchPacked } from '@/app/data.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { type Mat3, multiply } from '@/core/math/mat3.ts';
import { addScaled, length, type Vec3 } from '@/core/math/vec3.ts';
import { LANDING_PLACE, poleNames, SITE_GRID } from '@/core/missions/southPole.ts';
import { ramp } from '@/core/stories/stages.ts';
import { bodyFragment, GROUND_REPEATS } from '@/render/shaders/body.ts';
import { poleVertex } from '@/render/shaders/poleGround.ts';
import type { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { uprightAt } from '@/scene/GroundPatch.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { loadPicture } from '@/scene/textures.ts';

/** It takes the place of the ball for a camera that is lower than this and closer to the landing place, km. */
const SHOWN = { below: 141, within: 1100 };
/**
 * The hills rise, and their light comes on, while the camera comes down from one of these heights to the other, km. Where
 * they are flat, they look like the ball. Without a story no camera gets lower than 139 km. Where Starship circles the
 * Moon, 120 km high, they are up already, so that nothing changes on its way down.
 */
const RISES = { high: 138, low: 123 };
/** Level rings follow the last one of the hills, as far as the horizon ever is, km. */
const BEYOND = { rings: 36, to: 1800 };
/** Rounding of the stored heights, as a share of the distance and in km: as in `tools/moon-site/build_site.py`. */
const ROUNDED = [1.2e-4, 2e-5] as const;

/** East, north and up at the landing place, on the axes of the Moon. */
const SITE_AXES = uprightAt(LANDING_PLACE.latitude * DEG, LANDING_PLACE.longitude * DEG);

const { from, to, around, rings } = SITE_GRID;
/** The first direction comes twice, for the picture of the light that ends there. */
const COLUMNS = around + 1;
const ROWS = rings + BEYOND.rings;
const awayOf = (ring: number): number =>
  ring < rings
    ? from * (to / from) ** (ring / (rings - 1))
    : to * (BEYOND.to / to) ** ((ring - rings + 1) / BEYOND.rings);

/** Work that is done bit by bit, so that no frame waits for all of it. */
type Steps<T> = Generator<undefined, T>;
/** Time for it in one frame, ms. */
const BUDGET = 4;

/** Heights in km and light in the shade, from the packed file. */
function* unpack(data: ArrayBuffer): Steps<{ heights: Float32Array; shade: Uint8Array }> {
  const bytes = new Uint8Array(data);
  const count = around * rings;
  const heights = new Float32Array(count);
  let before = new Float64Array(around);
  let row = new Float64Array(around);
  for (let ring = 0, at = 0; ring < rings; ring++) {
    const step = Math.max(awayOf(ring) * ROUNDED[0], ROUNDED[1]);
    let [left, corner] = [0, 0];
    for (let i = 0; i < around; i++, at++) {
      const folded = bytes[at] + 256 * bytes[at + count];
      const steps = folded & 1 ? -(folded + 1) / 2 : folded / 2;
      left = left + before[i] - corner + steps * step;
      corner = before[i];
      row[i] = left;
      heights[at] = left;
    }
    [before, row] = [row, before];
    yield;
  }
  const shade = bytes.slice(2 * count, 3 * count);
  for (let i = 1; i < count; i++) shade[i] = (shade[i] + shade[i - 1]) & 255;
  return { heights, shade };
}

/** The hills as a shape. */
function* build(data: ArrayBuffer, radius: number): Steps<BufferGeometry> {
  const { heights, shade } = yield* unpack(data);
  // The first point is the landing place itself.
  const count = 1 + ROWS * COLUMNS;
  const points = new Float32Array(3 * count);
  const height = new Float32Array(count);
  const hill = new Uint16Array(4 * count);
  hill[2] = shade[0] * 257;
  for (let ring = 0, at = 1; ring < ROWS; ring++) {
    const angle = awayOf(ring) / radius;
    const [flat, down] = [radius * Math.sin(angle), -2 * radius * Math.sin(angle / 2) ** 2];
    const outer = Math.min(ring, rings - 1);
    for (let i = 0; i < COLUMNS; i++, at++) {
      const turn = (2 * Math.PI * i) / around;
      const from = outer * around + (i % around);
      points[3 * at] = Math.sin(turn) * flat;
      points[3 * at + 1] = Math.cos(turn) * flat;
      points[3 * at + 2] = down;
      height[at] = ring < rings ? heights[from] : 0;
      hill[4 * at] = (i / around) * 65535;
      hill[4 * at + 1] = (outer / (rings - 1)) * 65535;
      hill[4 * at + 2] = shade[from] * 257;
    }
    yield;
  }
  const corners = new Uint32Array(3 * around * (2 * ROWS - 1));
  let at = 0;
  for (let i = 0; i < around; i++) corners.set([0, i + 2, i + 1], 3 * at++);
  for (let ring = 1; ring < ROWS; ring++) {
    for (let i = 0; i < around; i++) {
      const outer = 1 + ring * COLUMNS + i;
      const inner = outer - COLUMNS;
      const next = 3 * at;
      corners[next] = inner;
      corners[next + 1] = inner + 1;
      corners[next + 2] = outer;
      corners[next + 3] = outer;
      corners[next + 4] = inner + 1;
      corners[next + 5] = outer + 1;
      at += 2;
    }
    yield;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  geometry.setAttribute('aHeight', new BufferAttribute(height, 1));
  geometry.setAttribute('aHill', new BufferAttribute(hill, 4, true));
  geometry.setIndex(new BufferAttribute(corners, 1));
  return geometry;
}

const createMaterial = (ground: BodyMaterial, radius: number) => {
  const axes = SITE_AXES;
  const up: Vec3 = [axes[2] * radius, axes[5] * radius, axes[8] * radius];
  return new SceneMaterial({
    defines: { POLE_GROUND: '' },
    vertexShader: poleVertex,
    fragmentShader: bodyFragment,
    uniforms: {
      uRadius: radius,
      uRise: 0,
      uSiteAxes: new Matrix3().set(...axes),
      uSiteGround: new Vector3(
        ...up.map((value) => value - Math.floor(value / GROUND_REPEATS) * GROUND_REPEATS),
      ),
      uLight: null as Texture | null,
    },
  }).borrow(ground);
};

/**
 * The hills around the south pole of the Moon, for a camera above the landing place of Starship. They are drawn instead of
 * the ball, and not on top of it: see `core/missions/southPole.ts`.
 */
export class SiteGround {
  readonly object: Mesh<BufferGeometry, ReturnType<typeof createMaterial>>;
  private readonly radius: number;
  private steps: Steps<BufferGeometry> | null = null;
  private ready = false;
  /** Whether the graphics card has drawn it before. Until its shader is translated, the ball stays. */
  private drawn = false;

  /** @param ground of the whole ball, whose maps and light it shares */
  constructor({ radius }: BodyDefinition, ground: BodyMaterial) {
    this.radius = radius.mean;
    this.object = handPlaced(new Mesh(new BufferGeometry(), createMaterial(ground, this.radius)));
    this.object.visible = false;
    this.object.onBeforeRender = () => {
      this.drawn = true;
    };
    void this.load();
  }

  /**
   * Follows the camera, and says whether the hills are in view and the ball is not needed.
   * @param local the middle of the Moon, relative to the camera, km
   * @param axes of the Moon
   */
  show(local: Readonly<Vec3>, axes: Readonly<Mat3>): boolean {
    const { object, radius } = this;
    this.prepare();
    const turned = multiply(axes, SITE_AXES);
    const at = addScaled([0, 0, 0], local, [turned[2], turned[5], turned[8]], radius);
    const height = length(local) - radius;
    object.visible =
      this.ready && height < SHOWN.below && length(at) < Math.hypot(SHOWN.within, height);
    if (!object.visible) return false;
    place(object, turned, 1, at);
    const share = ramp(height, RISES.high, RISES.low);
    object.material.set({ uRise: share * share * (3 - 2 * share) });
    return this.drawn;
  }

  hide(): void {
    this.object.visible = false;
  }

  private async load(): Promise<void> {
    try {
      const picture = new Promise<Texture>((done, fail) => {
        loadPicture(dataUrl('moon/south-pole.webp'), done, () => fail(new Error('No light')));
      });
      const [data, light] = await Promise.all([
        fetchPacked(dataUrl('moon/south-pole.bin')),
        picture,
      ]);
      light.wrapS = RepeatWrapping;
      light.minFilter = LinearMipmapLinearFilter;
      light.magFilter = LinearFilter;
      light.anisotropy = 8;
      this.object.material.set({ uLight: light });
      this.steps = build(data, this.radius);
      // Worked out ahead of time, or the view would stop for a moment on the way down.
      poleNames();
    } catch (error) {
      // The level ground stays.
      console.warn('Could not load the hills of the south pole', error);
    }
  }

  /** Works on the shape for a moment. */
  private prepare(): void {
    const end = performance.now() + BUDGET;
    while (this.steps && performance.now() < end) {
      const step = this.steps.next();
      if (!step.done) continue;
      this.object.geometry = step.value;
      this.steps = null;
      this.ready = true;
    }
  }
}
