import {
  BackSide,
  CustomBlending,
  Data3DTexture,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RepeatWrapping,
  RGBAFormat,
  SphereGeometry,
  Texture,
  Vector2,
  Vector3,
} from 'three';
import { alongTrack, type CometTracks, fireballFilm, groundAxes } from '@/app/collisions/comet.ts';
import { GROUND, type Strike } from '@/app/collisions/cometLook.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import { dataUrl, onDemand } from '@/app/data.ts';
import { detailNow } from '@/app/detail.ts';
import {
  fireballAt,
  type FireballFilm,
  type FireballNow,
  PULL,
  SPEED,
} from '@/core/collisions/fireball.ts';
import { fragments } from '@/core/collisions/comet.ts';
import { apply, applyTranspose, identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { add, cross, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { ramp } from '@/core/stories/stages.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { crashSiteFragment, crashSiteVertex, SITE_LIGHTS } from '@/render/shaders/crashSite.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { loadPicture } from '@/scene/textures.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

/** Steps along each line of sight through the fireball. */
const STEPS = 76;

const cloudPicture = onDemand(
  'clouds.webp',
  () =>
    new Promise<Texture>((done, fail) =>
      loadPicture(
        dataUrl('collisions/clouds.webp'),
        (texture) =>
          done(
            Object.assign(texture, {
              ...{ wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: true },
              ...{ minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 },
            }),
          ),
        () => fail(new Error('no picture of the clouds')),
      ),
    ),
);

const cellTexture = (cells: readonly number[]) =>
  Object.assign(
    new Data3DTexture(
      new Uint8Array(4 * cells[0] * cells[1] * cells[2]),
      cells[0],
      cells[1],
      cells[2],
    ),
    { format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, unpackAlignment: 1 },
  );

const vectors = () => Array.from({ length: SITE_LIGHTS }, () => new Vector3());

const createMaterial = () =>
  new GlowMaterial({
    vertexShader: crashSiteVertex,
    fragmentShader: crashSiteFragment,
    side: BackSide,
    depthTest: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uBefore: null as Texture | null, uAfter: null as Texture | null, uShare: 0 },
      ...{ uLow: new Vector3(), uHigh: new Vector3(), uLean: 0 },
      ...{ uFrom: new Vector3(), uTo: new Vector3(), uSince: 0, uFirst: 0, uBack: new Vector3() },
      ...{
        uFlown: new Vector2(),
        uPull: PULL,
        uThick: 1,
        uHot: 5000,
        uGlow: 0,
        uRolled: 0,
        uStreaks: 0,
      },
      ...{ uWarm: 0, uFire: 0, uClouds: null as Texture | null, uClose: 0, uGround: GROUND },
      ...{ uAxes: new Matrix3(), uEye: new Vector3(), uSun: new Vector3() },
      ...{ uLights: vectors(), uGlows: vectors(), uReach: 1, uWave: new Vector3() },
      ...{ uPixel: 1e-3, uSteps: STEPS, uRandom: randomVolume() },
    },
  });

/** How bright the fire makes everything around it, by seconds since the piece reached the clouds. */
const LIT = wayThrough([
  [-6, 0],
  [-2.5, 0.35],
  [-0.4, 1.8],
  [0.1, 7],
  [0.8, 5],
  [2.5, 3.2],
  [6, 2.8],
  [12, 2.1],
  [30, 1.5],
  [60, 0.7],
  [130, 0],
]);
/** How hot gas is that looks bright, in K: like an eye that gets used to it. By seconds since the impact. */
const BRIGHT = wayThrough([
  [0.3, 3000],
  [2, 2300],
  [14, 2200],
  [20, 2000],
  [29, 1500],
  [50, 880],
  [85, 700],
]);
/** Light from the tunnel below the clouds. */
const UNDER = wayThrough([
  [-0.5, 0],
  [0.6, 5],
  [2.5, 3.6],
  [6, 1.8],
  [12, 0.9],
  [30, 0.4],
  [70, 0],
]);

/** The place where a piece hits Jupiter: clouds from close by, and the fireball that a simulation gave. */
export class CrashSite {
  readonly object = handPlaced(new Mesh(new SphereGeometry(1, 16, 8), createMaterial()), 5);
  /** Which frames of the simulation are on the graphics card. */
  private cells: { frame: number; texture: Data3DTexture }[] = [];

  constructor() {
    this.object.visible = false;
  }

  /**
   * @param axes of Jupiter on ecliptic axes
   * @param close how much of the clouds is drawn from close by, 0 to 1
   */
  show(
    view: CollisionView,
    tracks: CometTracks,
    strike: Strike | null,
    axes: Mat3,
    sunward: Vec3,
    close: number,
  ): void {
    const { object } = this;
    const film = fireballFilm();
    const clouds = cloudPicture();
    object.visible = strike !== null && film !== null && (close > 0 || strike.since > -5);
    if (!strike || !film || !object.visible) return;
    const { piece, since, site, slowed } = strike;
    // Back to where the piece came from, aside, and up.
    const [east, north, up] = piece.from;
    const flat = Math.hypot(east, north);
    const x: Vec3 = [east / flat, north / flat, 0];
    const y = cross([0, 0, 0], [0, 0, 1], x);
    const own: Mat3 = [x[0], y[0], 0, x[1], y[1], 0, 0, 0, 1];
    const local = multiply(multiply(axes, groundAxes(piece)), own);
    const at = view.seen(add([0, 0, 0], view.body('jupiter'), apply([0, 0, 0], axes, site)));
    place(object, identity(), 1e3, [0, 0, 0]);
    const { material } = object;
    const back: Vec3 = [flat, 0, up];
    material.uniforms.uAxes.value.fromArray([0, 3, 6, 1, 4, 7, 2, 5, 8].map((i) => local[i]));
    material.set({
      ...{ uEye: applyTranspose([0, 0, 0], local, scale([0, 0, 0], at, -1)) },
      ...{ uSun: applyTranspose([0, 0, 0], local, sunward), uBack: back, uSince: since },
      ...{ uClouds: clouds, uClose: clouds ? close : 0, uPixel: 0.35 * view.markAngle },
    });
    const now = fireballAt(film, Math.max(since, film.frames[0].time));
    const falling = alongTrack(tracks.pieces[fragments.indexOf(piece)], view.moment);
    const from = sub([0, 0, 0], falling, apply([0, 0, 0], axes, site));
    this.light(now, since, back, slowed, applyTranspose([0, 0, 0], local, from));
    const fades = 1 - ramp(since, 900, 1500);
    const burning = now !== null && since > -5 && fades > 0;
    material.set({ uFire: burning ? fades : 0 });
    if (burning) this.fill(film, now, since, slowed);
  }

  private fill(film: FireballFilm, now: FireballNow, since: number, slowed: boolean): void {
    const { material } = this.object;
    const [before, after] = now.frames.map((frame) => this.cellsOf(film, frame, now.frames));
    const high = now.to[2] - now.from[2];
    // It gets thinner while it spreads.
    const [then, flown] = now.flown;
    const thick =
      ((slowed ? 24 : 36) / high) * (then / flown) ** 1.2 * (1 - 0.45 * ramp(since, 60, 260));
    material.set({
      ...{ uBefore: before, uAfter: after, uShare: now.share },
      ...{ uLow: now.low, uHigh: now.high, uLean: now.lean, uFrom: now.from, uTo: now.to },
      ...{ uFirst: film.frames[0].time, uFlown: [...now.flown], uThick: thick },
      uHot: BRIGHT(since),
      uGlow: 0.95 * (1 - ramp(since, 70, 220)),
      uWarm: 0.55 * ramp(since, 30, 110) * (1 - ramp(since, 700, 1500)) + (slowed ? 0.8 : 0),
      uStreaks: ramp(since, 60, 200),
      uRolled: 1.5 * Math.log(1 + Math.max(0, since)),
      // The thin veil at the end is smooth, and covers most of the picture.
      uSteps: Math.round(STEPS * (1 - 0.4 * ramp(since, 40, 160)) * detailNow().steps),
    });
  }

  private light(
    now: FireballNow | null,
    since: number,
    back: Vec3,
    slowed: boolean,
    piece: Vec3,
  ): void {
    const { material } = this.object;
    const uniforms = material.uniforms as Record<string, IUniform>;
    const [lights, glows] = [uniforms.uLights.value, uniforms.uGlows.value] as Vector3[][];
    const under = UNDER(since);
    // How deep the piece has got, or its remains.
    const deep = Math.min(55, Math.max(8, SPEED * since * back[2]));
    lights[0].set((-deep * back[0]) / back[2], 0, -deep);
    glows[0].set(1.35 * under, 0.55 * under, 0.16 * under);
    const lit = LIT(since) * (slowed ? 0.8 : 1);
    for (let i = 1; i < SITE_LIGHTS; i++) {
      const { at, kelvin, share } = now!.lights[i];
      const falling = since < 0;
      if (falling) lights[i].set(...piece);
      else lights[i].set(...at);
      const strong = falling
        ? i === 1
          ? lit
          : 0
        : (lit * share) / Math.max(0.2, 1 - now!.lights[0].share);
      glows[i].set(
        ...scale(
          [0, 0, 0],
          drawnStarColor(falling ? 6600 : Math.min(7000, Math.max(1100, kelvin))),
          strong,
        ),
      );
    }
    const [reach, strength] = now!.wave;
    const passes = since < 0.3 ? 0 : 1 - ramp(since, 100, 260);
    material.set({
      uReach:
        22 +
        2.3 * Math.max(0, since) +
        34 * ramp(since, -0.3, 0.1) * Math.exp(-Math.max(0, since) / 0.9),
      uWave: [
        reach + 0.454 * Math.max(0, since - 148),
        Math.min(1, 0.45 * strength + 0.2) * passes,
        since < 0 ? 0 : 5 + 9 * (1 - Math.exp(-since / 6)),
      ],
    });
  }

  /** Two frames stay on the graphics card. The later one becomes the earlier one. */
  private cellsOf(film: FireballFilm, frame: number, wanted: readonly number[]): Data3DTexture {
    const found = this.cells.find((one) => one.frame === frame);
    if (found) return found.texture;
    let free = this.cells.find((one) => !wanted.includes(one.frame));
    if (this.cells.length < 2) {
      free = { frame, texture: cellTexture(film.cells) };
      this.cells.push(free);
    }
    free!.frame = frame;
    film.cellsOf(frame, free!.texture.image.data as Uint8Array);
    free!.texture.needsUpdate = true;
    return free!.texture;
  }
}
