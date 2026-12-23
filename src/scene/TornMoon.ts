import {
  type BufferGeometry,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  RGBAFormat,
  type Texture,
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
  type Orbit,
  orbitOf,
  PHOBOS,
  phobosAt,
  RING,
  ringAt,
} from '@/core/tides/tornMoon.ts';
import { rubbleFragment, rubbleVertex } from '@/render/shaders/tides.ts';
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { MapLines } from '@/scene/MapLines.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { RingDisc } from '@/scene/PlanetRings.ts';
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
/** Days over which single boulders give way to a ring. */
const CLOSES = [12, 80] as const;
const BLENDS_IN = [80, 1500] as const;
/** Colour of the ground of Phobos. The ring gets it too, brighter, or it would not be seen. */
const DUST: Readonly<Vec3> = [0.62, 0.53, 0.46];
const RING_OPACITY = 0.62;

const createRubble = () =>
  new SceneMaterial({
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
    },
  });

/** Dense and thin bands from the inner edge to the outer one. How they would lie is not known: an example. */
function ringBands(): Texture {
  const size = 256;
  const data = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const at = i / (size - 1);
    const waves =
      0.5 * Math.sin(at * 41 + 2 * Math.sin(at * 13)) +
      0.3 * Math.sin(at * 97 + 1.3) +
      0.2 * Math.sin(at * 211);
    const edge = ramp(at, 0, 0.08) * (1 - ramp(at, 0.86, 1));
    const dense = edge * (0.72 + 0.28 * waves);
    data.set([...DUST.map((v) => Math.round(255 * Math.min(1, v * 1.25))), 255 * dense], 4 * i);
  }
  const map = new DataTexture(data, size, 1, RGBAFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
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
    createRubble(),
  );
  private readonly bands = ringBands();
  private readonly ring = new RingDisc({
    ...{ innerRadius: 1, outerRadius: 2 },
    ...{ color: [...DUST], opacity: RING_OPACITY },
  });
  /** Its orbit, and where it breaks. */
  private readonly orbit = MapLines.circles([1], 256, [0.8, 0.72, 0.6]);
  private readonly limit = MapLines.circles([1], 256, [1, 0.35, 0.2]);
  /** Where the ring falls into the air. */
  private readonly rain = MapLines.circles([1.004, 1.01, 1.018, 1.028], 256, [1, 0.55, 0.22]);
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    this.ring.material.set({ uRingMap: this.bands, uHasRingMap: true });
    for (const lines of [this.orbit, this.limit, this.rain]) {
      handPlaced(lines, 4);
      lines.material.depthTest = true;
    }
    handPlaced(this.rubble);
    this.object.add(this.ground, this.moon, this.rubble, this.ring);
    this.object.add(this.orbit, this.limit, this.rain);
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
    const { rubble } = this;
    const { moment, seconds, axes, middle } = view;
    const strength = 1 - ramp(moment, ...BLENDS_IN);
    rubble.visible = moment > CRUMBLES[0] && strength > 0;
    if (!rubble.visible) return;
    if (!this.orbits && !this.receive(record)) {
      rubble.visible = false;
      return;
    }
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
      const uneven = 0.82 + 0.36 * ((i * 0.618034) % 1);
      color.forEach((value, k) => {
        const fresh = DUST[k] * 0.8;
        const own = value * map.gain * 1.15;
        colors[3 * i + k] = (fresh + (own - fresh) * ramp(deep, 0.55, 0.85)) * uneven;
      });
    }
    this.rubble.geometry = new LiveGeometry({
      position: [new Float32Array(count * 3), 3],
      aColor: [colors, 3],
      aRadius: [radii, 1],
    });
    this.orbits = Array.from({ length: count }, (_, i) => {
      const [x, y, z, u, v, w] = ending.subarray(6 * i, 6 * i + 6);
      return orbitOf([x, y, z], [u, v, w]);
    });
    return true;
  }

  private updateRing({ axes, middle, moment }: TideView, toSun: Vec3): void {
    const { ring, ground, bands } = this;
    const { inner, outer, left } = ringAt(moment);
    const presence = ramp(moment, ...CLOSES) * left;
    ring.visible = presence > 0;
    ground.material.set({ uHasRingMap: ring.visible && presence > 0.35 });
    if (!ring.visible) return;
    place(ring, axes, 1, middle);
    ring.material.set({
      uRingRadii: [inner, outer],
      uNormal: [axes[2], axes[5], axes[8]],
      uSunPosition: toSun,
      uSunRadius: SUN_RADIUS_KM,
      uPlanet: [0, 0, 0, MARS.radius],
      uPresence: presence,
    });
    if (presence > 0.35) ground.material.shadeWith(bands, [inner, outer]);
  }

  private updateLines({ axes, middle, moment }: TideView): void {
    const { orbit, limit, rain } = this;
    const { orbits } = this.settings.toggles;
    const far = ramp(this.simulation.rig.distance, 2500, 9000);
    orbit.visible = orbits && moment < 0 && far > 0;
    place(orbit, axes, phobosAt(moment), middle);
    orbit.material.set({ uStrength: 0.5 * far });
    limit.visible = orbits && moment < 40 && far > 0;
    place(limit, axes, BROKEN.breaksAt, middle);
    limit.material.set({ uStrength: 0.55 * far * (1 - ramp(moment, 5, 40)) });
    const { left } = ringAt(moment);
    rain.visible = moment > 0.6 * RING.reachesAir && left > 0;
    place(rain, axes, MARS.radius, middle);
    rain.material.set({
      uStrength: 0.7 * left * ramp(moment, 0.6 * RING.reachesAir, RING.reachesAir),
    });
  }
}
