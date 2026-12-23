import {
  AdditiveBlending,
  ClampToEdgeWrapping,
  Data3DTexture,
  DataTexture,
  FloatType,
  Group,
  LinearFilter,
  Matrix3,
  Mesh,
  NoBlending,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  type Texture,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { detailNow } from '@/app/detail.ts';
import {
  EARTH_WAY,
  HOST_AXES,
  type HostView,
  hostView,
  jetsAt,
  KILONOVA_AXES,
  type KilonovaView,
  kilonovaView,
} from '@/app/kilonova.ts';
import { AU_KM, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import { ARCSECOND_KM, EVENT } from '@/core/kilonova/event.ts';
import {
  FRAME_BYTES,
  FILM,
  GRID,
  LAST_PACE,
  meanOf,
  readFilm,
  starsAt,
  turnsAt,
} from '@/core/kilonova/film.ts';
import { afterglowAt, lightAt, surfaceSpeed, warmthAt } from '@/core/kilonova/light.ts';
import {
  BREAKOUT,
  DAY,
  FILM_END,
  FILM_START,
  flashAt,
  pairAt,
  shownAngle,
  startOf,
  waveAt,
} from '@/core/kilonova/story.ts';
import { ECLIPTIC_TO_ICRF } from '@/core/math/frames.ts';
import { type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { heatColor } from '@/core/math/starColor.ts';
import { length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { ramp } from '@/core/stories/stages.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { holeVertex } from '@/render/shaders/blackHole.ts';
import { cloudFragment, crashFragment, hostFragment } from '@/render/shaders/kilonova.ts';
import { MapLines } from '@/scene/MapLines.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { surfaceMap } from '@/scene/textures.ts';

/** G M / c^2 of the Sun, km: IAU 2015 Resolution B3. */
const SUN_LENGTH = 1.476625;
/** Samples of the waves from the middle to the edge of the net. */
const WAVES = 128;

/** What a picture that covers the screen needs, whatever it shows. */
const common = (axes: Mat3) => ({
  uToOrbit: new Matrix3().set(...transpose(axes)),
  uToEquatorial: new Matrix3().set(...multiply(ECLIPTIC_TO_ICRF, axes)),
  uSky: null as Texture | null,
  uSkyThere: 0,
  uRandom: randomVolume(),
  uStrength: 1,
  uTime: 0,
  uStride: 1,
  uEye: new Vector3(),
});
const picture = <U extends object>(fragmentShader: string, uniforms: U, order = 19) =>
  alwaysDrawn(
    new Mesh(
      new PlaneGeometry(2, 2),
      new SceneMaterial({
        ...{ vertexShader: holeVertex, fragmentShader, uniforms },
        ...{ blending: NoBlending, depthTest: false, depthWrite: false },
      }),
    ),
    order,
  );

const table = (width: number) =>
  new DataTexture(new Float32Array(width * 4), width, 1, RGBAFormat, FloatType);

/** One moment of the film. The angle goes all the way around. */
function moment(): Data3DTexture {
  const { long, away, high } = GRID;
  return Object.assign(new Data3DTexture(new Uint8Array(FRAME_BYTES), long, away, high), {
    ...{ format: RGFormat, type: UnsignedByteType, unpackAlignment: 1 },
    ...{ minFilter: LinearFilter, magFilter: LinearFilter },
    ...{ wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, wrapR: ClampToEdgeWrapping },
  });
}

const createCrash = () =>
  // On top of the cloud, for the moments that show both.
  picture(
    crashFragment,
    {
      ...common(KILONOVA_AXES),
      uStars: [new Vector3(), new Vector3()],
      uMasses: new Vector2(...EVENT.masses.map((mass) => mass * SUN_LENGTH)),
      uRadius: EVENT.radius,
      uStretch: 1,
      uCracks: 0,
      uRound: 1,
      uFilm: 0,
      uMixed: 0,
      uHole: 0,
      uBefore: moment(),
      uAfter: moment(),
      uMoments: new Vector2(),
      uShare: 0,
      uTurns: table(GRID.away),
      uMean: Object.assign(
        new DataTexture(new Uint8Array(GRID.away * GRID.high * 2), GRID.away, GRID.high, RGFormat),
        { minFilter: LinearFilter, magFilter: LinearFilter, unpackAlignment: 1 },
      ),
      uLaps: 0,
      uJet: new Vector2(),
      uWind: 0,
      uSlice: 2,
      uNet: new Vector4(),
      uWaves: table(WAVES),
    },
    20,
  );
const createCloud = () =>
  picture(cloudFragment, {
    ...common(KILONOVA_AXES),
    uGlow: new Vector3(),
    uBright: 1,
    uSurface: 0.3,
    uThick: 1,
    uJets: new Vector2(),
    uJetLight: new Vector3(),
    uWide: 0.05,
    uFlash: new Vector2(),
    uOutside: 1,
    uCut: new Vector3(1, 0, 1),
    uFiner: 1,
  });
const createHost = () =>
  picture(hostFragment, {
    ...common(HOST_AXES),
    uPlace: new Vector2(-EVENT.offset.east, EVENT.offset.north),
    uLight: new Vector4(),
    uPixel: 0.1,
  });

/** Circles around the middle that show how large everything is. Radii in km. */
export const KILONOVA_SCALES = [
  /** Mean distances: JPL, ssd.jpl.nasa.gov/sats/elem and /planets/approx_pos.html. */
  { id: 'kilonova-moon-orbit', radius: 384_400 },
  { id: 'kilonova-earth-orbit', radius: AU_KM },
  { id: 'kilonova-neptune-orbit', radius: 30.07 * AU_KM },
  { id: 'kilonova-light-month', radius: SPEED_OF_LIGHT_KMS * 30 * DAY },
  { id: 'kilonova-light-year', radius: LIGHT_YEAR_KM },
  /** Proxima Centauri: Gaia DR3. */
  { id: 'kilonova-nearest-star', radius: 4.2465 * LIGHT_YEAR_KM },
] as const;
/** A circle is shown while it is about as large as the view, in distances of the camera. */
export const scaleStrength = (radius: number, away: number): number => {
  const size = radius / away;
  return ramp(size, 0.07, 0.16) * (1 - ramp(size, 0.7, 1.25));
};

/** Size of the squares of the net, km. It changes with the view, by tens. */
export const netStep = (away: number): number => 10 ** Math.floor(Math.log10(away / 5));

/** The way to the Earth is a line of dashes that ends in a head: from 0 to 1 along the x axis. */
function createWay(): MapLines {
  const dashes = 9;
  const positions = Array.from({ length: dashes }, (_, i) => [
    ...[(i + 0.15) / dashes, 0, 0],
    ...[(i + 0.8) / dashes, 0, 0],
  ]).flat();
  for (const side of [-1, 1]) {
    positions.push(0.97, 0, 0, 0.9, 0.03 * side, 0, 0.97, 0, 0, 0.9, 0, 0.03 * side);
  }
  return new MapLines(positions, new Array<number>(positions.length / 3).fill(1), [0.5, 0.85, 0.6]);
}
/** That line as an x axis, on ecliptic axes. */
const EARTH_AXES: Mat3 = (() => {
  const [sin, , cos] = EARTH_WAY;
  return multiply(KILONOVA_AXES, [sin, 0, -cos, 0, 1, 0, cos, 0, sin]);
})();
/** Where that line starts and ends, in distances of the camera. */
export const EARTH_LINE = { from: 0, length: 0.36 } as const;
export const earthLineStrength = ({ seconds }: KilonovaView): number =>
  0.8 *
  Math.max(
    ramp(seconds, startOf('jet') + 6, startOf('jet') + 8) *
      (1 - ramp(seconds, startOf('blue') + 3, startOf('blue') + 5)),
    ramp(seconds, startOf('afterglow') + 5, startOf('afterglow') + 7),
  );

/** Lines this far away and further are drawn smaller and closer, or the graphics card would cut them off, km. */
const FARTHEST = 1e12;

/** GW170817: two neutron stars that collide, the cloud that they throw out, and the galaxy it happened in. */
export class Kilonova extends SceneLayer {
  private readonly crash = createCrash();
  private readonly cloud = createCloud();
  private readonly host = createHost();
  private readonly scales = KILONOVA_SCALES.map(() =>
    handPlaced(MapLines.circles([1], 220, [0.42, 0.62, 0.95]), 21),
  );
  private readonly way = handPlaced(createWay(), 21);
  readonly object = new Group().add(this.crash, this.cloud, this.host, ...this.scales, this.way);

  /** The film, once it is needed. */
  private film: Uint8Array | null = null;
  private asked = false;
  /** Which moments the graphics card has. */
  private readonly sent = [-1, -1];

  update({ elapsed }: FrameState): void {
    const { simulation, crash, cloud, host } = this;
    const view = kilonovaView(simulation);
    const far = hostView(simulation);
    this.object.visible = view !== null || far !== null;
    crash.visible = view !== null && view.near > 0;
    cloud.visible = view !== null && view.near < 1 && view.time > EVENT.collapse;
    // On the way out, one picture gives way to the other.
    crash.material.blending = cloud.visible ? AdditiveBlending : NoBlending;
    host.visible = far !== null && (view === null || far.strength > 0.5);
    if (host.visible) crash.visible = cloud.visible = false;
    const sky = surfaceMap('milky-way.webp');
    for (const { visible, material } of [crash, cloud, host]) {
      if (!visible) continue;
      material.set({ uTime: elapsed % 1000, uStride: 1 / detailNow().steps });
      if (sky) material.set({ uSky: sky.texture, uSkyThere: 1 });
    }
    if (view) {
      if (!this.asked) this.load();
      if (crash.visible) this.updateCrash(view);
      if (cloud.visible) this.updateCloud(view);
    }
    if (far && host.visible) this.updateHost(far);
    this.updateLines(view, host.visible);
  }

  private load(): void {
    this.asked = true;
    void fetchBinary(dataUrl('kilonova/crash.bin'))
      .then(readFilm)
      .then((film) => {
        this.film = film;
        const { image } = this.crash.material.uniforms.uMean.value;
        (image.data as Uint8Array).set(meanOf(film));
        this.crash.material.uniforms.uMean.value.needsUpdate = true;
      });
  }

  /** Sends both moments of the film around this one. Even ones go to one place, odd ones to the other. */
  private showFilm(ms: number): boolean {
    const { film, crash, sent } = this;
    if (!film) return false;
    const { uniforms } = crash.material;
    const { image } = uniforms.uTurns.value;
    const { index, share } = turnsAt(ms, image.data as Float32Array);
    uniforms.uTurns.value.needsUpdate = true;
    const places = [uniforms.uBefore.value, uniforms.uAfter.value];
    if (sent[0] !== index && sent[1] === index) {
      // What came after now comes before.
      places.reverse();
      sent.reverse();
    }
    [index, index + 1].forEach((wanted, i) => {
      if (sent[i] === wanted) return;
      const start = wanted * FRAME_BYTES;
      (places[i].image.data as Uint8Array).set(film.subarray(start, start + FRAME_BYTES));
      places[i].needsUpdate = true;
      sent[i] = wanted;
    });
    crash.material.set({
      ...{ uBefore: places[0], uAfter: places[1] },
      ...{ uMoments: [index % 97, (index + 1) % 97], uShare: share },
    });
    return true;
  }

  private updateCrash(view: KilonovaView): void {
    const { crash } = this;
    const { seconds, time, eye } = view;
    const { distance } = pairAt(time);
    const angle = shownAngle(seconds);
    const ms = time * 1000;
    const there = ms > FILM.start && this.showFilm(Math.min(FILM.end, ms));
    // The round stars give way to the film when they are about to touch.
    const film = there ? ramp(distance, 1.2 * TOUCH, 1.04 * TOUCH) : 0;
    const filmed = there && time > 0 ? 1 : film;
    const heavy = starsAt(Math.max(0, distance)).map((away) =>
      scale([0, 0, 0], [Math.cos(angle), Math.sin(angle), 0], away),
    );
    heavy.forEach((at, i) => crash.material.uniforms.uStars.value[i].set(...at));
    const after = seconds - startOf('remnant');
    const falls = seconds - startOf('jet');
    // Shown slower than it was: it took about as long as light needs to cross the star.
    const hole = ramp(falls, -0.9, 0.1);
    crash.material.set({
      uEye: eye,
      uStrength: view.strength * view.near,
      uStretch: 1 + 1.5 * (EVENT.radius / Math.max(distance, EVENT.radius)) ** 3,
      uCracks: ramp(distance, 90, 30) ** 2,
      uRound: 1 - filmed,
      uFilm: filmed,
      uMixed: ramp(after, 2.6, 4.8),
      uHole: hole ** 2,
      uLaps: TAU * Math.max(0, after) * Math.min(1, LAST_PACE / 1000),
      uJet: [SPEED_OF_LIGHT_KMS * Math.max(0, falls - 0.1) * 0.0045, ramp(falls, 0.1, 0.8)],
      uSlice: 2 - 1.62 * ramp(after, 4, 7),
      uWind: ramp(after, 2.6, 6) * (1 - 0.7 * ramp(falls, 0, 2)),
    });
    this.updateNet(view, angle);
  }

  /** Space around the stars, with the waves that left them before. */
  private updateNet({ seconds, time, eye }: KilonovaView, angle: number): void {
    const { material } = this.crash;
    const away = length(eye);
    const fades = 1 - ramp(seconds, startOf('remnant') + 0.5, startOf('remnant') + 4);
    const reach = 2.3 * away;
    material.set({
      uNet: [
        fades * (1 - ramp(away, 5000, 9000)),
        netStep(away),
        reach,
        0.045 * Math.min(away, 900),
      ],
    });
    if (fades <= 0) return;
    const waves = material.uniforms.uWaves.value;
    const rows = waves.image.data as Float32Array;
    const now = pairAt(time).angle;
    for (let i = 0; i < WAVES; i++) {
      const late = time - (reach * i) / (WAVES - 1) / SPEED_OF_LIGHT_KMS;
      rows[4 * i] = 2 * (angle - now + pairAt(late).angle);
      rows[4 * i + 1] = waveAt(late);
    }
    waves.needsUpdate = true;
  }

  private updateCloud(view: KilonovaView): void {
    const { cloud } = this;
    const { seconds, time, eye, reach } = view;
    const days = Math.max(time, 1) / DAY;
    const [near, far] = jetsAt(time).map((way) => way / Math.max(1e-3, time));
    const late = ramp(seconds, startOf('afterglow') + 1, startOf('afterglow') + 6);
    const jet = ramp(time, EVENT.collapse, EVENT.collapse + 0.05);
    const early = 1 - ramp(seconds, startOf('blue') + 2, startOf('blue') + 7);
    // A year is as bright as an hour on the screen, or one of both could not be seen.
    const bright = Math.min(1.2, (lightAt(Math.max(days, 0.02)) / lightAt(1)) ** 0.22);
    const glow = afterglowAt(days) / afterglowAt(150);
    const level = Math.hypot(eye[0], eye[1]);
    // Just behind the jets, until the cloud closes.
    const cut = 0.45 * view.whole ** 2 - (0.03 * length(eye)) / reach;
    cloud.material.set({
      uEye: scale([0, 0, 0], eye, 1 / reach),
      uStrength: view.strength * (1 - view.near),
      uGlow: heatColor(Math.min(40_000, warmthAt(days))),
      uBright: bright,
      uSurface: Math.max(0.05, surfaceSpeed(days)),
      uThick: ramp(time, 0.002, 0.05) * (1 - 0.72 * ramp(days, 8, 40)),
      uJets: jet > 0 ? [near, far] : [0, 0],
      uJetLight: [
        jet * (0.95 * early + 0.05 + 0.4 * late),
        jet * early * 1.1 + late * (0.16 + 1.15 * glow ** 0.5),
        jet * (0.34 * early * ramp(time, EVENT.collapse, BREAKOUT) + 0.14 * late),
      ],
      // As it slows down, it spreads out.
      uWide: 0.045 + 0.13 * ramp(days, 230, 3000),
      uFlash: [flashAt(time), Math.max(0, time - BREAKOUT) / Math.max(time, 1)],
      uOutside: view.cloud,
      uCut: [eye[0] / level, eye[1] / level, cut],
      uFiner: Math.max(1, (0.6 * reach) / length(eye)),
    });
  }

  private updateHost({ eye, strength }: HostView): void {
    const { moment: time } = this.simulation.kilonova;
    const days = time / DAY;
    const seen = time > 0 ? (lightAt(Math.max(days, 0.02)) / lightAt(0.5)) ** 0.6 : 0;
    this.host.material.set({
      uEye: scale([0, 0, 0], eye, 1 / ARCSECOND_KM),
      uStrength: strength,
      uLight: [
        ...heatColor(Math.min(20_000, warmthAt(Math.max(days, 0.02)))),
        1.5 * Math.min(1.25, seen) * ramp(time, 0, 60) * (1 - ramp(days, 14, 30)),
      ],
      uPixel: (0.0016 * length(eye)) / ARCSECOND_KM,
    });
  }

  private updateLines(view: KilonovaView | null, hidden: boolean): void {
    const { scales, way } = this;
    const shown = view !== null && !hidden && this.settings.toggles.orbits;
    const away = view ? length(view.offset) : 1;
    // Seen from here, a line half as large and half as far away looks the same.
    const closer = Math.min(1, FARTHEST / away);
    const at: Vec3 = view ? scale([0, 0, 0], view.offset, -closer) : [0, 0, 0];
    KILONOVA_SCALES.forEach(({ radius }, i) => {
      const strength = view && view.time > EVENT.collapse ? scaleStrength(radius, away) : 0;
      scales[i].visible = shown && strength > 0;
      if (!scales[i].visible) return;
      place(scales[i], KILONOVA_AXES, radius * closer, at);
      scales[i].material.set({ uStrength: 0.62 * strength });
    });
    const strength = view ? earthLineStrength(view) : 0;
    way.visible = view !== null && !hidden && strength > 0;
    if (!way.visible) return;
    place(way, EARTH_AXES, EARTH_LINE.length * away * closer, at);
    way.material.set({ uStrength: strength });
  }
}

/** Both stars touch when their middles are this far apart, km. */
const TOUCH = 2 * EVENT.radius;
export const isTouching = (time: number): boolean =>
  time > FILM_START && time < FILM_END && pairAt(time).distance < 1.1 * TOUCH;
