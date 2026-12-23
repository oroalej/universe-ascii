import {
  type BufferGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedBufferGeometry,
  LinearFilter,
  LineSegments,
  Mesh,
  type Object3D,
  RGBAFormat,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Simulation } from '@/app/Simulation.ts';
import { moonPlace, seenFrom, shownLap, SUN_WAY, type TideView } from '@/app/tides.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { AU_KM } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3, multiply, rotationZ } from '@/core/math/mat3.ts';
import { add, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { ramp } from '@/core/stories/stages.ts';
import type { TideRecord } from '@/core/tides/record.ts';
import {
  BROKEN,
  followOrbit,
  MARS,
  moonStory,
  type Orbit,
  orbitOf,
  PHOBOS,
  phobosAt,
  RING,
  ringAt,
} from '@/core/tides/tornMoon.ts';
import {
  airGlowFragment,
  airGlowVertex,
  fallingVertex,
  ringPieceFragment,
  ringPieceVertex,
  rubbleFragment,
  rubbleVertex,
} from '@/render/shaders/tides.ts';
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { MapLines } from '@/scene/MapLines.ts';
import { geometryOf, joinLines, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { annulus, RingDisc } from '@/scene/PlanetRings.ts';
import { sphereFor, unitSphere } from '@/scene/spheres.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { Grains, loadRecord, placesAt } from '@/scene/tideGrains.ts';

/** Mars is about 1.52 au from the Sun. */
const SUN_AWAY = 1.52 * AU_KM;
/** Hours in which Mars turns once. */
const MARS_DAY = 24.623;
/** Smallest radius of Phobos on the screen, in marks. */
const LEAST_MARKS = 1.5;
/** Days over which the whole moon gives way to its rubble, before it breaks. */
const CRUMBLES = [BROKEN.way[0][0], BROKEN.way[0][0] + 0.05] as const;
/** Days over which gravel comes loose, and how many pieces of it are drawn around each boulder. An example. */
const LOOSENS = [-0.12, 0.05] as const;
const GRAVEL = 7;
/** Days over which single boulders give way to a ring. */
const CLOSES = [12, 80] as const;
const BLENDS_IN = [80, 1500] as const;
/**
 * Brightness of the ground of Phobos next to that of Mars, compared with the view of Phobos alone. It throws back 7%
 * of the light, and Mars 17%: geometric albedos of the NASA fact sheets on Mars and its moons.
 */
const GROUND_LIGHT = 0.55;
/** Colour of the ground of Phobos. The ring gets it too, brighter, or it would not be seen. */
const DUST: Readonly<Vec3> = [0.62, 0.53, 0.46];
const RING_OPACITY = 0.7;
/** From this second of the story on, pieces of the ring drift inwards. */
const RAINS_FROM = moonStory.stageStarts[moonStory.stages.findIndex(({ id }) => id === 'ring')];

const createRubble = <More extends object>(defines: Record<string, number>, more: More) =>
  new SceneMaterial({
    defines,
    vertexShader: rubbleVertex,
    fragmentShader: rubbleFragment,
    uniforms: {
      uHeight: 1,
      uLeast: 1.7,
      uSunView: new Vector3(),
      uSunPosition: new Vector3(),
      uSunRadius: SUN_RADIUS_KM,
      uPlanet: new Vector4(0, 0, 0, MARS.radius),
      uStrength: 1,
      ...more,
    },
  });

/** Dense and thin bands from the inner edge to the outer one. How they would lie is not known: an example. */
class RingBands extends DataTexture {
  private static readonly SIZE = 512;
  private readonly dense: Float32Array;
  private drawn = -1;

  constructor() {
    const { SIZE } = RingBands;
    super(new Uint8Array(SIZE * 4), SIZE, 1, RGBAFormat);
    this.minFilter = this.magFilter = LinearFilter;
    this.dense = Float32Array.from({ length: SIZE }, (_, i) => {
      const at = i / (SIZE - 1);
      const wide = Math.sin(at * 23 + 2.2 * Math.sin(at * 9 + 0.6));
      const fine = Math.sin(at * 97 + 3 * Math.sin(at * 31)) + 0.7 * Math.sin(at * 223 + 1.3);
      const edge = ramp(at, 0, 0.05) * (1 - ramp(at, 0.8, 1) ** 1.5);
      return edge * Math.min(1, Math.max(0.05, 0.6 + 0.3 * wide + 0.14 * fine));
    });
  }

  /** @param left how much of the ring is left: its thin parts are the first to go */
  show(left: number): void {
    const kept = Math.round(left * 200) / 200;
    if (kept === this.drawn) return;
    this.drawn = kept;
    const data = this.image.data as Uint8Array;
    this.dense.forEach((dense, i) => {
      const alpha = Math.max(0, dense - 0.95 * (1 - kept) ** 1.7) * (0.45 + 0.55 * kept);
      const light = 0.95 + 0.45 * dense;
      data.set([...DUST.map((v) => Math.round(255 * Math.min(1, v * light))), 255 * alpha], 4 * i);
    });
    this.needsUpdate = true;
  }
}

/** Numbers from 0 to 1 that are the same on every visit. */
const chances = (count: number): Float32Array => {
  let state = 20_261_223;
  return Float32Array.from({ length: count }, () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) | 0;
    return (state >>> 0) / 2 ** 32;
  });
};

const createRingPieces = (bands: Texture) =>
  new SceneMaterial({
    vertexShader: ringPieceVertex,
    fragmentShader: ringPieceFragment,
    uniforms: {
      uBands: bands,
      uEdges: new Vector2(1, 2),
      uInwards: 0,
      uHeight: 1,
      uStrength: 1,
      uColor: new Vector3(...DUST),
      uLap: 0,
      uLapAt: BROKEN.breaksAt,
      uSunPosition: new Vector3(),
      uSunRadius: SUN_RADIUS_KM,
      uPlanet: new Vector4(0, 0, 0, MARS.radius),
    },
  });

/** The radius of Mars, and up to where its air slows down what comes from the ring, km. */
const AIR = [MARS.radius, RING.air] as const;
const createFalling = () =>
  new GlowMaterial({
    vertexShader: fallingVertex,
    fragmentShader: ringPieceFragment,
    uniforms: {
      uAir: new Vector2(...AIR),
      uSeconds: 0,
      uStrength: 0,
      uLap: 0,
      uLapAt: BROKEN.breaksAt,
      uSun: new Vector3(...SUN_WAY),
    },
  });
const createAirGlow = () =>
  new GlowMaterial({
    vertexShader: airGlowVertex,
    fragmentShader: airGlowFragment,
    side: DoubleSide,
    uniforms: {
      uAir: new Vector2(...AIR),
      uSeconds: 0,
      uStrength: 0,
      uSun: new Vector3(...SUN_WAY),
    },
  });

const RING_PIECES = 36_000;
/** Streaks of falling rubble at a time, all around Mars, and the points of each. */
const STREAKS = { count: 2600, points: 9 } as const;

function streakGeometry(): BufferGeometry {
  const { count, points } = STREAKS;
  const luck = chances(count * 4);
  const seeds = new Float32Array(count * points * 4);
  const behind = new Float32Array(count * points);
  for (let i = 0; i < count * points; i++) {
    const streak = Math.floor(i / points);
    seeds.set(luck.subarray(4 * streak, 4 * streak + 4), 4 * i);
    behind[i] = (i % points) / (points - 1);
  }
  return geometryOf(
    // Three.js wants to know a place for each point. The shader works it out.
    {
      position: [new Float32Array(count * points * 3), 3],
      aSeed: [seeds, 4],
      aBehind: [behind, 1],
    },
    joinLines(count, points),
  );
}

/** Reads the colour of a map of the ground at a direction from the middle. */
function groundColors(map: Texture): (x: number, y: number, z: number) => Vec3 {
  const [width, height] = [256, 128];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(map.image as ImageBitmap, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return (x, y, z) => {
    const column = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 0.5) * width) % width;
    // Its first row is at the south pole.
    const row = Math.floor((0.5 + Math.asin(z / Math.hypot(x, y, z)) / Math.PI) * (height - 1));
    const at = 4 * (row * width + column);
    return [data[at] / 255, data[at + 1] / 255, data[at + 2] / 255];
  };
}

/** Phobos and Mars: the moon sinks, breaks up into boulders, and becomes a ring. */
export class TornMoon extends SceneLayer {
  private readonly mars = bodyById('mars')!;
  private readonly phobos = bodyById('phobos')!;
  private readonly record = loadRecord('moon');
  private orbits: Orbit[] | null = null;
  private readonly ground = handPlaced(
    new Mesh<BufferGeometry, BodyMaterial>(unitSphere, new BodyMaterial(this.mars.appearance)),
  );
  private readonly moon = handPlaced(
    new Mesh<BufferGeometry, BodyMaterial>(unitSphere, new BodyMaterial(this.phobos.appearance)),
  );
  private readonly rubble = new Grains(
    LiveGeometry.ofSize(1, { position: 3, aColor: 3, aRadius: 1 }),
    createRubble({}, {}),
  );
  /** Gravel and dust around the boulders. */
  private readonly gravel = new Grains(
    new InstancedBufferGeometry(),
    createRubble({ FINE: 1 }, { uSpread: new Vector3() }),
  );
  private readonly bands = new RingBands();
  private readonly pieces = new Grains(
    geometryOf({
      position: [new Float32Array(RING_PIECES * 3), 3],
      aSeed: [chances(RING_PIECES * 4), 4],
    }),
    createRingPieces(this.bands),
  );
  private readonly ring = new RingDisc({
    ...{ innerRadius: 1, outerRadius: 2 },
    ...{ color: [...DUST], opacity: RING_OPACITY },
  });
  /** Its orbit, and where it breaks. */
  private readonly orbit = MapLines.circles([1], 256, [0.8, 0.72, 0.6]);
  private readonly limit = MapLines.circles([1], 256, [1, 0.35, 0.2]);
  /** What falls from the ring through the air. */
  private readonly falling = handPlaced(new LineSegments(streakGeometry(), createFalling()), 4);
  private readonly airGlow = handPlaced(new Mesh(annulus, createAirGlow()), 3);
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    this.ring.material.set({ uRingMap: this.bands, uHasRingMap: true });
    for (const lines of [this.orbit, this.limit]) {
      handPlaced(lines, 4);
      lines.material.depthTest = true;
    }
    for (const grains of [this.rubble, this.gravel, this.pieces]) {
      this.object.add(handPlaced<Object3D>(grains));
    }
    this.object.add(this.ground, this.moon, this.ring);
    this.object.add(this.orbit, this.limit, this.airGlow, this.falling);
  }

  update({ camera }: FrameState): void {
    const { simulation, object } = this;
    const view = simulation.tideView;
    object.visible = view?.story.id === 'moon';
    if (!view || !object.visible) return;
    const record = this.record();
    const toSun = apply([0, 0, 0], view.axes, scale([0, 0, 0], SUN_WAY, SUN_AWAY));
    this.updateRing(view, toSun);
    this.updateMars(view, toSun);
    this.updateMoon(view, toSun, record !== null);
    if (record) this.updateRubble(view, toSun, record);
    // On the axes of the camera.
    const way = new Vector3(...toSun).normalize().transformDirection(camera.matrixWorldInverse);
    this.rubble.material.set({ uSunView: way });
    this.gravel.material.set({ uSunView: way });
    this.updateRain(view);
    this.updateLines(view);
  }

  private updateMars(view: TideView, toSun: Vec3): void {
    const { ground, mars, settings } = this;
    // It turns as many times slower than in reality as Phobos goes around.
    const turned = (shownLap(view.seconds) * 7.65) / MARS_DAY;
    const axes = multiply(view.axes, rotationZ(turned));
    const samples = this.samples(MARS.radius, view.middle, view);
    ground.geometry = sphereFor(samples);
    place(ground, axes, semiAxes(mars.radius), view.middle);
    this.light(ground.material, axes, semiAxes(mars.radius), toSun);
    ground.material.showSurface(mars.appearance.texture, samples, !settings.toggles.strongColors);
    ground.material.show('relief', mars.appearance.reliefTexture);
  }

  private updateMoon(view: TideView, toSun: Vec3, computed: boolean): void {
    const { moon, phobos, settings } = this;
    const { moment, seconds, axes, middle } = view;
    const crumbled = computed ? ramp(moment, ...CRUMBLES) : ramp(moment, 0, 0.1);
    moon.visible = crumbled < 1;
    if (!moon.visible) return;
    const spot = moonPlace(seconds);
    const at = seenFrom(view, spot);
    // Its prime meridian faces Mars.
    const facing = multiply(axes, rotationZ(Math.atan2(spot[1], spot[0]) + Math.PI));
    const [longest] = PHOBOS.axes;
    const enlarged = Math.max(1, (LEAST_MARKS * view.markAngle * length(at)) / longest);
    const size = scale([0, 0, 0], PHOBOS.axes, enlarged * (0.985 - 0.2 * crumbled));
    const samples = this.samples(longest * enlarged, at, view);
    moon.geometry = sphereFor(samples);
    place(moon, facing, size, at);
    this.light(moon.material, facing, size, toSun);
    const { uOccluders } = moon.material.uniforms;
    uOccluders.value[0].set(...add([0, 0, 0], middle, scale([0, 0, 0], at, -1)), MARS.radius);
    moon.material.set({ uShadowScale: 1 / enlarged });
    moon.material.showSurface(phobos.appearance.texture, samples, !settings.toggles.strongColors);
    const map = surfaceMap(phobos.appearance.texture!);
    if (map) moon.material.set({ uMapGain: map.gain * GROUND_LIGHT });
  }

  /** Radius of something on the screen, in samples of the picture. */
  private samples(radius: number, at: Vec3, { markAngle }: TideView): number {
    const marks = radius / (markAngle * length(at));
    return Math.max(1, marks) * this.simulation.views.samplesPerMark;
  }

  private light(material: BodyMaterial, axes: Mat3, size: Readonly<Vec3>, toSun: Vec3): void {
    material.set({
      uSunPosition: toSun,
      uSunBody: scale([0, 0, 0], applyTranspose([0, 0, 0], axes, toSun), 1 / SUN_AWAY),
      uSunRadius: SUN_RADIUS_KM,
      uRadii: size,
    });
  }

  private updateRubble(view: TideView, toSun: Vec3, record: TideRecord): void {
    const { rubble, gravel } = this;
    const { moment, seconds, axes, middle } = view;
    const strength = 1 - ramp(moment, ...BLENDS_IN);
    const there =
      moment > CRUMBLES[0] && strength > 0 && (this.orbits !== null || this.receive(record));
    rubble.visible = there;
    const loose = ramp(moment, ...LOOSENS);
    gravel.visible = there && loose > 0;
    if (!there) return;
    const places = rubble.geometry.attributes.position.array as Float32Array;
    const lap = shownLap(seconds);
    const { breaksAt, endDays, base, turnPerDay } = BROKEN;
    if (moment <= endDays) {
      placesAt(record, moment, places);
      for (let i = 0; i < places.length; i += 3) {
        const angle = places[i] / breaksAt + lap;
        const away = places[i + 1] + breaksAt;
        places[i] = away * Math.cos(angle);
        places[i + 1] = away * Math.sin(angle);
      }
    } else {
      this.orbits!.forEach((orbit, i) => {
        const [ahead, away, height] = followOrbit(orbit, moment - endDays);
        const angle = ahead - base - turnPerDay * moment + lap;
        places[3 * i] = away * Math.cos(angle);
        places[3 * i + 1] = away * Math.sin(angle);
        places[3 * i + 2] = height;
      });
    }
    rubble.geometry.attributes.position.needsUpdate = true;
    place(rubble, axes, 1, middle);
    rubble.material.set({ uSunPosition: toSun, uStrength: strength });
    if (!gravel.visible) return;
    place(gravel, axes, 1, middle);
    const since = Math.max(0, moment - LOOSENS[0]);
    gravel.material.set({
      uSunPosition: toSun,
      uStrength: strength * loose,
      uSpread: [
        1.2 + 9 * Math.min(1, since),
        2 + 110 * Math.min(1.5, since),
        Math.min(6, 1 + 5 * since),
      ],
    });
  }

  /** Colours the boulders like the ground that they come from. False until the map of that is there. */
  private receive(record: TideRecord): boolean {
    const map = surfaceMap(this.phobos.appearance.texture!);
    if (!map) return false;
    const { count, ending, rest, moments } = record;
    const radii = new Float32Array(rest, 0, count);
    const colorAt = groundColors(map.texture);
    const [{ places: first, step }] = moments;
    const [, ahead, away] = BROKEN.way[0];
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const along = first[3 * i] * step - ahead * BROKEN.breaksAt;
      const out = first[3 * i + 1] * step + BROKEN.breaksAt - away;
      // Its x axis points to Mars.
      const color = colorAt(-out, -along, first[3 * i + 2] * step);
      const [a, b, c] = PHOBOS.axes;
      const deep = Math.hypot(out / a, along / b, (first[3 * i + 2] * step) / c);
      const uneven = 0.65 + 0.7 * ((i * 0.618034) % 1);
      color.forEach((value, k) => {
        const fresh = DUST[k] * 0.62;
        const own = value * map.gain * GROUND_LIGHT * 1.15;
        colors[3 * i + k] = (fresh + (own - fresh) * ramp(deep, 0.55, 0.85)) * uneven;
      });
    }
    this.rubble.geometry = new LiveGeometry({
      position: [new Float32Array(count * 3), 3],
      aColor: [colors, 3],
      aRadius: [radii, 1],
    });
    const gravel = new InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(this.rubble.geometry.attributes)) {
      gravel.setAttribute(name, attribute);
    }
    gravel.instanceCount = GRAVEL;
    this.gravel.geometry = gravel;
    this.orbits = Array.from({ length: count }, (_, i) => {
      const [x, y, z, u, v, w] = ending.subarray(6 * i, 6 * i + 6);
      return orbitOf([x, y, z], [u, v, w]);
    });
    return true;
  }

  private updateRing({ axes, middle, moment, seconds }: TideView, toSun: Vec3): void {
    const { ring, ground, bands, pieces } = this;
    const { inner, outer, left } = ringAt(moment);
    const closed = ramp(moment, ...CLOSES);
    const presence = left > 0 ? closed : 0;
    ring.visible = pieces.visible = presence > 0;
    ground.material.set({ uHasRingMap: ring.visible && presence > 0.35 });
    if (!ring.visible) return;
    bands.show(left);
    place(ring, axes, 1, middle);
    ring.material.set({
      uRingRadii: [inner, outer],
      uNormal: [axes[2], axes[5], axes[8]],
      uSunPosition: toSun,
      uSunRadius: SUN_RADIUS_KM,
      uPlanet: [0, 0, 0, MARS.radius],
      uPresence: presence,
    });
    place(pieces, axes, 1, middle);
    pieces.material.set({
      uEdges: [inner, outer],
      uInwards: 0.012 * Math.max(0, seconds - RAINS_FROM),
      uLap: shownLap(seconds),
      uStrength: presence,
      uSunPosition: toSun,
    });
    if (presence > 0.35) ground.material.shadeWith(bands, [inner, outer]);
  }

  private updateRain({ axes, middle, moment, seconds }: TideView): void {
    const { falling, airGlow } = this;
    const { left } = ringAt(moment);
    const strength =
      ramp(moment, 0.55 * RING.reachesAir, 1.1 * RING.reachesAir) * Math.min(1, 3 * left);
    falling.visible = airGlow.visible = strength > 0;
    if (!falling.visible) return;
    for (const object of [falling, airGlow]) place(object, axes, 1, middle);
    falling.material.set({ uSeconds: seconds, uLap: shownLap(seconds), uStrength: 2.2 * strength });
    airGlow.material.set({ uSeconds: seconds, uStrength: 0.6 * strength });
  }

  private updateLines({ axes, middle, moment }: TideView): void {
    const { orbit, limit } = this;
    const { orbits } = this.settings.toggles;
    const far = ramp(this.simulation.rig.distance, 2500, 9000);
    orbit.visible = orbits && moment < 0 && far > 0;
    place(orbit, axes, phobosAt(moment), middle);
    orbit.material.set({ uStrength: 0.5 * far });
    limit.visible = orbits && moment < 40 && far > 0;
    place(limit, axes, BROKEN.breaksAt, middle);
    limit.material.set({ uStrength: 0.55 * far * (1 - ramp(moment, 5, 40)) });
  }
}
