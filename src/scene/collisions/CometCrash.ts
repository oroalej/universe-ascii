import {
  BackSide,
  BufferAttribute,
  type BufferGeometry,
  CustomBlending,
  DataTexture,
  DataUtils,
  DoubleSide,
  Group,
  HalfFloatType,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Line,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  RedFormat,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import {
  alongTrack,
  breakUp,
  type CometTracks,
  cometTracks,
  groundAxes,
  jupiterAxes,
  middleOfComet,
} from '@/app/collisions/comet.ts';
import {
  fireballAt,
  FALLEN,
  GROUND,
  type Pearl,
  pearlsAt,
  wholeComet,
  plumeEdge,
  PULL,
  type Strike,
  strikeAt,
  thrownBack,
} from '@/app/collisions/cometLook.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import { dayBlur } from '@/app/weather.ts';
import { detailNow } from '@/app/detail.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { type BreakUp, grainsAt } from '@/core/collisions/breakup.ts';
import { BREAK_UP_ENDS, CLOSEST, fragments, JUPITER } from '@/core/collisions/comet.ts';
import { HOUR } from '@/core/collisions/story.ts';
import { endOf, startOf } from '@/core/collisions/tracks.ts';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { apply, applyTranspose, identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { add, addScaled, dot, length, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { jupiterDrift } from '@/core/weather/jupiterWinds.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import {
  burstOutFragment,
  crumbDustFragment,
  crumbDustVertex,
  crumbFragment,
  crumbVertex,
  MOST_STRIKES,
  pearlFragment,
  pearlVertex,
  plumeFragment,
  plumeVertex,
  scarFragment,
  scarVertex,
  sheetFragment,
  sheetVertex,
  wayFragment,
  wayVertex,
} from '@/render/shaders/cometCrash.ts';
import { flashVertex, trailFragment, trailVertex } from '@/render/shaders/earth.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { Grains } from '@/scene/tideGrains.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

/** Finer rocks and specks of dust around each grain of the pile. */
const FINER = 3;
const SPECKS = 5;
/** Radius of the cloud and length of the tail of a piece that falls, in marks. */
const SMALLEST = { cloud: 2.4, tail: 16 };
/** Hours after the closest pass in which the stream of rubble gives way to clouds of dust. */
const GIVES_WAY = [42, 130] as const;
/** After the end of the computed break-up, the stream goes on growing by this share an hour. */
const GROWS = 0.031;
/** Jupiter throws back about half of the sunlight: its geometric albedo is 0.52. */
const PLANETSHINE = 0.52;

const createRocks = (defines: Record<string, number>) =>
  new SceneMaterial({
    defines,
    vertexShader: crumbVertex,
    fragmentShader: crumbFragment,
    uniforms: {
      ...{ uSample: 1e-3, uSize: 1.25, uLoose: 0, uStrength: 1 },
      ...{ uSunView: new Vector3(), uPlanetView: new Vector3(), uPlanetshine: 0 },
    },
  });
const createSpecks = () =>
  new GlowMaterial({
    vertexShader: crumbDustVertex,
    fragmentShader: crumbDustFragment,
    uniforms: { uSpread: 1, uHeight: 1, uStrength: 0, uBlown: new Vector3() },
  });

const COVERING = {
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** Winds of Jupiter from the south pole to the north pole, radians per day. */
function driftTexture(): DataTexture {
  const size = 1024;
  const drift = Uint16Array.from({ length: size }, (_, i) =>
    DataUtils.toHalfFloat(jupiterDrift(((i + 0.5) / size - 0.5) * 180) * DEG),
  );
  const texture = new DataTexture(drift, size, 1, RedFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const plumeUniforms = () => ({
  ...{ uRandom: randomVolume(), uThrown: new Vector3(0, 0, 1), uFlown: 1, uPull: PULL },
});

const createPlume = () =>
  new GlowMaterial({
    vertexShader: plumeVertex,
    fragmentShader: plumeFragment,
    side: BackSide,
    depthTest: false,
    ...COVERING,
    uniforms: {
      ...plumeUniforms(),
      ...{ uMiddle: new Vector3(), uSite: new Vector3(), uGround: GROUND, uSunward: new Vector3() },
      ...{ uLocal: null as unknown as readonly number[], uEdge: 1, uThick: 1, uStrength: 0 },
      ...{ uGlow: new Vector3(), uHot: 1, uWarm: 0, uRolled: 0, uSteps: 40 },
    },
  });

/** The scars lie so far above the clouds, in radii, that the flat sides of the planet do not cut through. */
const ABOVE = 1.0007;
const createScars = () =>
  new GlowMaterial({
    vertexShader: scarVertex,
    fragmentShader: scarFragment,
    ...COVERING,
    uniforms: {
      ...plumeUniforms(),
      ...{ uRadii: new Vector3(), uSunward: new Vector3(), uSunBody: new Vector3(), uDayMean: 0 },
      ...{ uStrikes: Array.from({ length: MOST_STRIKES }, () => new Vector4()), uCount: 0 },
      ...{ uDrift: driftTexture(), uBelt: 0, uDays: 0, uClose: 0 },
      ...{ uFlash: new Vector4(), uFlashAt: new Vector2(), uLanding: 0 },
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
    fragmentShader: burstOutFragment,
    depthTest: false,
    uniforms: { uStrength: 0, uSeconds: 0 },
  });

const createPearls = () =>
  new GlowMaterial({
    vertexShader: pearlVertex,
    fragmentShader: pearlFragment,
    side: DoubleSide,
    uniforms: { uStrength: 1 },
  });
const createSheet = () =>
  new GlowMaterial({
    vertexShader: sheetVertex,
    fragmentShader: sheetFragment,
    side: DoubleSide,
    uniforms: { uStrength: 0 },
  });
const createWay = (color: Readonly<Vec3>) =>
  new GlowMaterial({
    vertexShader: wayVertex,
    fragmentShader: wayFragment,
    uniforms: { uNow: 0, uStrength: 0, uFades: 100, uColor: new Vector3(...color) },
  });

/** Grains of the pile, each with several smaller things around it. */
function aroundGrains(
  shape: BufferGeometry,
  grains: Float32Array,
  radii: Float32Array,
  each: number,
) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', shape.getAttribute('position'));
  const places = new InstancedBufferAttribute(grains, 4, false, each);
  geometry.setAttribute('aGrain', places);
  geometry.setAttribute('aRadius', new InstancedBufferAttribute(radii, 1, false, each));
  geometry.instanceCount = radii.length * each;
  return { geometry, places };
}

/** Steps along the sheet of dust and across it, up to three chains beyond its ends. */
const SHEET = { along: 40, across: 6 } as const;
function sheetGeometry() {
  const { along, across } = SHEET;
  const corners: number[] = [];
  for (let i = 0; i < along; i++) {
    for (let k = 0; k < across; k++) {
      const a = i * (across + 1) + k;
      corners.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
    }
  }
  return LiveGeometry.ofSize((along + 1) * (across + 1), { position: 3, aSpot: 2 }, corners);
}

/** Points along the way of the comet, which bends most close to Jupiter. */
const WAY_POINTS = 700;
function wayGeometry(place: (moment: number) => Vec3, from: number, to: number): BufferGeometry {
  // Even steps of an angle that runs fast near the middle of a pass.
  const reach = [CLOSEST.moment - from, to - CLOSEST.moment];
  const steps = Array.from({ length: WAY_POINTS }, (_, i) => {
    const share = (2 * i) / (WAY_POINTS - 1) - 1;
    const [side, long] = share < 0 ? [-1, reach[0]] : [1, reach[1]];
    return (
      CLOSEST.moment +
      side * Math.min(long, 0.05 * Math.expm1(Math.abs(share) * Math.log1p(long / 0.05)))
    );
  });
  return geometryOf({
    position: [steps.flatMap(place), 3],
    aTime: [steps, 1],
  });
}

const WARM: Readonly<Vec3> = [1, 0.86, 0.66];

/** Comet Shoemaker-Levy 9: Jupiter tears it apart in 1992, and its pieces hit the planet in 1994. */
export class CometCrash extends SceneLayer {
  private readonly rocks = createRocks({});
  private readonly gravel = createRocks({ FINE: 1 });
  private readonly specks = createSpecks();
  private stream: { group: Group; grains: Float32Array; send: () => void; at: number } | null =
    null;
  private readonly pearls = handPlaced(
    new Mesh(
      (() => {
        const geometry = new InstancedBufferGeometry();
        const plane = new PlaneGeometry(2, 2);
        geometry.setIndex(plane.getIndex());
        geometry.setAttribute('position', plane.getAttribute('position'));
        for (const name of ['aHead', 'aTail', 'aCloud']) {
          const size = name === 'aCloud' ? 1 : 4;
          const values = new Float32Array(fragments.length * size);
          geometry.setAttribute(name, new InstancedBufferAttribute(values, size));
        }
        return geometry;
      })(),
      createPearls(),
    ),
    2,
  );
  private readonly sheet = handPlaced(new Mesh(sheetGeometry(), createSheet()), 1);
  private way: Line<BufferGeometry, ReturnType<typeof createWay>> | null = null;
  private readonly trail = handPlaced(new Mesh(new PlaneGeometry(1, 2, 48, 8), createTrail()), 4);
  private readonly flash = handPlaced(new Mesh(new PlaneGeometry(2, 2), createFlash()), 6);
  private readonly plume = handPlaced(new Mesh(new SphereGeometry(1, 24, 16), createPlume()), 5);
  /** From 14 to 76 degrees south, where the scars are. */
  private readonly scars = handPlaced(
    new Mesh(
      new SphereGeometry(1, 240, 60, 0, 2 * Math.PI, 104 * DEG, 62 * DEG).rotateX(Math.PI / 2),
      createScars(),
    ),
    3,
  );
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(this.sheet, this.pearls, this.scars, this.trail, this.plume, this.flash);
  }

  update({ camera, elapsed }: FrameState): void {
    const view = this.simulation.collisionView;
    this.object.visible = view?.story.id === 'comet';
    // Asks for the data only once the story is open.
    const tracks = this.object.visible && cometTracks();
    if (!view || !tracks) return;
    const jupiter = view.body('jupiter');
    const middle = view.seen(jupiter);
    const toSun = sub([0, 0, 0], view.body('sun'), jupiter);
    const sunward = normalize([0, 0, 0], toSun);
    const sample = (2 * view.markAngle) / 3;
    this.updateStream(view, tracks, sunward, camera.matrixWorldInverse, sample);
    this.updatePearls(view, tracks, middle);
    this.updateWay(view, tracks, middle);
    const strike = strikeAt(view.moment, view.seconds);
    const axes = jupiterAxes(view.tdb);
    this.updateScars(view, strike, axes, middle, sunward);
    this.updatePlume(view, strike, axes, sunward);
    this.updateFlash(view, strike, axes, elapsed);
  }

  /** The pile of rubble in the hours around the closest pass. */
  private updateStream(
    { moment, seen, body }: CollisionView,
    tracks: CometTracks,
    sunward: Vec3,
    toView: FrameState['camera']['matrixWorldInverse'],
    sample: number,
  ): void {
    const hours = (moment - CLOSEST.moment) / HOUR;
    const record = Math.abs(hours) < GIVES_WAY[1] && breakUp();
    const from = middleOfComet(tracks, moment);
    const at = seen(add([0, 0, 0], body('jupiter'), from));
    const away = length(at);
    const left = 1 - ramp(hours, ...GIVES_WAY);
    const visible = record && left > 0 && hours > -40 && away < 2e4;
    if (this.stream) this.stream.group.visible = Boolean(visible);
    if (!record || !visible) return;
    this.stream ??= this.buildStream(record);
    const { stream, rocks, gravel, specks } = this;
    if (stream.at !== hours) {
      stream.at = hours;
      grainsAt(record, hours, stream.grains);
      stream.send();
    }
    const grown = 1 + GROWS * Math.max(0, hours - BREAK_UP_ENDS);
    place(stream.group, CLOSEST.axes, grown, at);
    const near = length(from);
    // How much of the lit half of Jupiter the comet sees, and how large the planet is in its sky.
    const lit = 0.5 + 0.5 * (dot(from, sunward) / near);
    const planetshine = PLANETSHINE * (JUPITER.radius.mean / near) ** 2 * lit * 2;
    const uSunView = new Vector3(...sunward).transformDirection(toView);
    const uPlanetView = new Vector3(...from).negate().transformDirection(toView);
    const uLoose = 0.04 + 0.09 * ramp(hours, 0.5, 12);
    for (const material of [rocks, gravel]) {
      material.set({ uSample: sample, uSunView, uPlanetView, uPlanetshine: planetshine, uLoose });
    }
    const uSpread = 0.1 + 0.05 * Math.max(0, hours + 1) + 0.25 * ramp(hours, 6, 44) * 8;
    const uBlown = applyTranspose(
      [0, 0, 0],
      CLOSEST.axes,
      scale([0, 0, 0], sunward, -2.2 * uSpread),
    );
    specks.set({ uSpread, uBlown });
    specks.uniforms.uStrength.value = 0.1 * ramp(hours, -1.2, 1.5) * left;
    for (const material of [rocks, gravel]) material.set({ uStrength: Math.sqrt(left) });
  }

  private buildStream({ count, radii }: BreakUp) {
    const grains = new Float32Array(4 * count);
    const parts = [
      { ...aroundGrains(new IcosahedronGeometry(1, 1), grains, radii, 1), material: this.rocks },
      {
        ...aroundGrains(new IcosahedronGeometry(1, 0), grains, radii, FINER),
        material: this.gravel,
      },
    ];
    const group = new Group();
    group.matrixAutoUpdate = false;
    const meshes = parts.map(({ geometry, material }) => handPlaced(new Mesh(geometry, material)));
    for (const mesh of meshes) group.add(mesh);
    const dust = new InstancedBufferGeometry();
    dust.setAttribute('position', new BufferAttribute(new Float32Array(3 * SPECKS), 3));
    const around = new InstancedBufferAttribute(grains, 4);
    dust.setAttribute('aGrain', around);
    dust.instanceCount = count;
    group.add(handPlaced(new Grains(dust, this.specks), 1));
    this.object.add(group);
    const places = [...parts.map((part) => part.places), around];
    const send = () => {
      for (const one of places) one.needsUpdate = true;
    };
    return { group, grains, send, at: Number.NaN };
  }

  /** The pieces, each with its cloud of dust and its tail, and the sheet of dust between them. */
  private updatePearls(view: CollisionView, tracks: CometTracks, middle: Vec3): void {
    const { pearls, sheet } = this;
    const hours = (view.moment - CLOSEST.moment) / HOUR;
    const strong = ramp(hours, ...GIVES_WAY);
    const away = length(
      view.seen(add([0, 0, 0], view.body('jupiter'), middleOfComet(tracks, view.moment))),
    );
    const all =
      strong > 0 ? pearlsAt(tracks, view) : wholeComet(tracks, view, away * view.markAngle);
    pearls.visible = all.length > 0;
    sheet.visible = all.length > 1;
    if (!pearls.visible) return;
    const [heads, tails, clouds] = ['aHead', 'aTail', 'aCloud'].map(
      (name) => pearls.geometry.getAttribute(name) as BufferAttribute,
    );
    const jupiter = view.body('jupiter');
    all.forEach(({ at, tail, light, cloud, piece, drawn }, i) => {
      heads.setXYZW(i, ...add([0, 0, 0], at, middle), light);
      // One that falls stays large enough to follow, also from afar.
      const mark = view.markAngle * drawn * length(view.seen(add([0, 0, 0], jupiter, at)));
      const longer = Math.max(1, (SMALLEST.tail * mark) / length(tail));
      tails.setXYZW(
        i,
        ...scale([0, 0, 0], tail, longer),
        fragments.indexOf(piece) / fragments.length,
      );
      clouds.setX(i, Math.max(cloud, SMALLEST.cloud * mark));
    });
    for (const attribute of [heads, tails, clouds]) attribute.needsUpdate = true;
    pearls.geometry.instanceCount = all.length;
    pearls.material.set({ uStrength: strong || 1 });
    if (sheet.visible) this.updateSheet(all, middle, strong, view);
  }

  private updateSheet(
    all: readonly Pearl[],
    middle: Vec3,
    strong: number,
    { moment }: CollisionView,
  ): void {
    const { sheet } = this;
    const { along, across } = SHEET;
    const line = all.map(({ at }) => at);
    const [first, last] = [line[0], line[line.length - 1]];
    const chain = length(sub([0, 0, 0], last, first));
    const { position, aSpot } = sheet.geometry.attributes;
    const { tail } = all[all.length >> 1];
    // Before a piece hits, the chain bends too much for a sheet.
    const straight = 1 - ramp(moment, -60, -20);
    sheet.visible = straight > 0;
    sheet.material.set({ uStrength: 0.5 * strong * straight });
    if (!sheet.visible) return;
    for (let i = 0; i <= along; i++) {
      const share = -1 + (3.2 * i) / along;
      const inside = Math.min(1, Math.max(0, share)) * (line.length - 1);
      const k = Math.min(line.length - 2, Math.floor(inside));
      const spot = addScaled([0, 0, 0], line[k], sub([0, 0, 0], line[k + 1], line[k]), inside - k);
      const beyond = share < 0 ? share : Math.max(0, share - 1);
      const [a, b] =
        share < 0 ? [line[0], line[1]] : [line[line.length - 2], line[line.length - 1]];
      const way = normalize([0, 0, 0], sub([0, 0, 0], b, a));
      addScaled(spot, spot, way, beyond * chain);
      for (let j = 0; j <= across; j++) {
        const out = -0.07 + (1.07 * j) / across;
        const at = addScaled([0, 0, 0], spot, tail, out);
        const vertex = i * (across + 1) + j;
        position.setXYZ(vertex, ...add(at, at, middle));
        aSpot.setXY(vertex, share, out);
      }
    }
    sheet.geometry.send();
  }

  /** The way of the comet around Jupiter: piece G after the break-up. */
  private updateWay(
    { moment, seen, body }: CollisionView,
    tracks: CometTracks,
    middle: Vec3,
  ): void {
    const { whole, pieces } = tracks;
    if (!this.way) {
      const piece = pieces[fragments.findIndex(({ id }) => id === 'G')];
      const at = (when: number) => alongTrack(when < CLOSEST.moment + 0.02 ? whole : piece, when);
      const geometry = wayGeometry(at, startOf(whole), endOf(piece));
      this.way = handPlaced(new Line(geometry, createWay(WARM)), 1);
      this.object.add(this.way);
    }
    const { way } = this;
    const comet = length(seen(add([0, 0, 0], body('jupiter'), middleOfComet(tracks, moment))));
    // Close up, single numbers of the graphics card are too coarse for it.
    const strength =
      this.settings.toggles.orbits && moment < 0.02
        ? 0.75 * ramp(Math.log10(comet), 5.2, 6.4) * (1 - ramp(moment, -2.3, -1.8))
        : 0;
    way.visible = strength > 0;
    if (!way.visible) return;
    place(way, identity(), 1, middle);
    const since = Math.abs(moment - CLOSEST.moment);
    way.material.set({ uNow: moment, uStrength: strength, uFades: 6 + 0.45 * since });
  }

  private updateScars(
    view: CollisionView,
    strike: Strike | null,
    axes: Mat3,
    middle: Vec3,
    sunward: Vec3,
  ): void {
    const { scars, simulation } = this;
    const { moment } = view;
    const marked = fragments.filter(({ hit, mark }) => mark > 0 && moment > hit);
    const last = fragments[fragments.length - 1].hit;
    const uClose = 1 - ramp(simulation.rig.distance, 4e3, 5e4);
    scars.visible = marked.length > 0 || strike !== null || (uClose > 0 && moment > -3);
    if (!scars.visible) return;
    const radii = semiAxes(JUPITER.radius);
    place(scars, axes, scale([0, 0, 0], radii, ABOVE), middle);
    const { uniforms } = scars.material;
    marked.forEach(({ lon, lat, hit, mark }, i) =>
      uniforms.uStrikes.value[i].set(lon * DEG, lat * DEG, (moment - hit) * SECONDS_PER_DAY, mark),
    );
    const sunBody = applyTranspose([0, 0, 0], axes, sunward);
    const uDays = moment - last;
    scars.material.set({
      ...{ uRadii: [...radii], uSunward: sunward, uSunBody: sunBody, uCount: marked.length },
      ...{ uDays, uBelt: ramp(uDays, 12, 55) * (1 - ramp(uDays, 150, 345)) },
      uDayMean: dayBlur(simulation, 'jupiter'),
      uClose,
    });
    this.lightClouds(strike);
  }

  /** The light of an explosion on the clouds, and the glow where the plume lands. */
  private lightClouds(strike: Strike | null): void {
    const { material } = this.scars;
    if (!strike || strike.since < 0) return material.set({ uFlash: [0, 0, 0, 0], uLanding: 0 });
    const { piece, since, slowed } = strike;
    const { kelvin, km } = fireballAt(since);
    const color = drawnStarColor(kelvin);
    const strength = 1.9 * (kelvin / 6000) ** 1.5 * (1 - ramp(since, 60, 200));
    const flash = scale([0, 0, 0], color, slowed ? 2.2 * Math.exp(-since / 90) : strength);
    const landing = ramp(since, 300, 520) * (1 - ramp(since, 800, 1300));
    material.set({
      uFlash: [...flash, slowed ? 2600 : 70 + 2.6 * km + 6 * since],
      uFlashAt: [piece.lon * DEG, piece.lat * DEG],
      uLanding: (slowed ? 2.2 : 0.62) * landing,
      ...{ uFlown: Math.max(1, since), uThrown: thrownBack(piece) },
    });
  }

  private updatePlume(
    { seen, body }: CollisionView,
    strike: Strike | null,
    axes: Mat3,
    sunward: Vec3,
  ): void {
    const { plume } = this;
    plume.visible = strike !== null && strike.since > 0.4 && strike.since < FALLEN;
    if (!strike || !plume.visible) return;
    const { piece, since, site, slowed } = strike;
    const local = multiply(axes, groundAxes(piece));
    const ground = apply([0, 0, 0], axes, site);
    const at = seen(add([0, 0, 0], body('jupiter'), ground));
    const up: Vec3 = [local[2], local[5], local[8]];
    const edge = plumeEdge(since);
    place(plume, identity(), 1.05 * edge, at);
    const { kelvin, km } = fireballAt(since);
    const hot = 3.2 * (kelvin / 5000) ** 1.4 * (1 - ramp(since, 70, 260));
    const settles = 1 - ramp(since, 900, FALLEN);
    const { uniforms } = plume.material;
    // Row by row here, column by column on the graphics card.
    uniforms.uLocal.value = [0, 3, 6, 1, 4, 7, 2, 5, 8].map((i) => local[i]);
    plume.material.set({
      ...{ uSite: at, uMiddle: addScaled([0, 0, 0], at, up, -GROUND), uSunward: sunward },
      ...{ uThrown: thrownBack(piece), uFlown: since + 0.5, uEdge: edge },
      // It thins out while it grows.
      uThick: (slowed ? 9 : 5.5) / edge / (1 + since / 420),
      uGlow: scale([0, 0, 0], drawnStarColor(kelvin), hot),
      uHot: 5 + 1.4 * km + 0.34 * edge,
      uWarm: 0.55 * ramp(since, 20, 90) * (1 - ramp(since, 500, 1200)) + (slowed ? 0.8 : 0),
      uRolled: 0.8 * Math.log(1 + since),
      uStrength: ramp(since, 0.4, 3) * settles,
      uSteps: Math.round(46 * detailNow().steps),
    });
  }

  /** A piece on its last seconds through the air, and the light of its end. */
  private updateFlash(
    { seen, body }: CollisionView,
    strike: Strike | null,
    axes: Mat3,
    elapsed: number,
  ): void {
    const { flash, trail } = this;
    trail.visible = strike !== null && strike.since > -14 && strike.since < 40;
    flash.visible = strike !== null && strike.since > -0.6 && strike.since < 45;
    if (!strike) return;
    const { piece, since, site, slowed } = strike;
    const local = multiply(axes, groundAxes(piece));
    const ground = add([0, 0, 0], body('jupiter'), apply([0, 0, 0], axes, site));
    const back = apply([0, 0, 0], local, piece.from);
    const away = length(seen(ground));
    if (trail.visible) {
      const high = Math.max(0, -since) * 60.4;
      const long = slowed ? 9000 : 190 + 28 * Math.max(0, since + 10);
      const wide = (slowed ? 0.006 : 0.0042) * away * (1 + 0.08 * Math.max(0, since));
      trail.material.set({
        uHead: seen(addScaled([0, 0, 0], ground, back, high)),
        uTail: seen(addScaled([0, 0, 0], ground, back, high + long)),
        ...{ uWide: [wide, 0.7 * wide], uSeconds: elapsed, uThrough: 0.8, uLong: long / wide },
        uGone: ramp(since, -1, slowed ? 40 : 26),
      });
    }
    // From behind the edge of Jupiter nothing of it can be seen.
    const up = normalize([0, 0, 0], apply([0, 0, 0], axes, site));
    const seenAt = seen(ground);
    flash.visible &&= dot(up, seenAt) < 0.02 * away;
    if (!flash.visible) return;
    const strength = since < 0 ? ramp(since, -0.6, 0) : Math.exp(-since / (slowed ? 14 : 5.5));
    place(
      flash,
      identity(),
      (slowed ? 0.09 : 0.32) * away,
      seen(addScaled([0, 0, 0], ground, back, 4)),
    );
    flash.material.set({ uStrength: (slowed ? 1.15 : 1.5) * strength, uSeconds: elapsed });
  }
}
