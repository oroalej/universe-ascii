import {
  BufferGeometry,
  ConeGeometry,
  CustomBlending,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Line,
  Matrix3,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
} from 'three';
import {
  asteroids,
  craftAxes,
  cubeAxes,
  dartTracks,
  didymosPlace,
  moonAxes,
  toCube,
  toDart,
  heraPlace,
  toMoon,
} from '@/app/collisions/dart.ts';
import {
  CONE,
  craterAt,
  cubeIsNear,
  dustFlights,
  frontSpeed,
  ringAt,
  SUN_PULL,
  vapourAt,
} from '@/app/collisions/dartLook.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { AsteroidShape } from '@/core/collisions/asteroidShapes.ts';
import { CUBE_LEAVES, HERA, SEPARATION, UNROLLS } from '@/core/collisions/dart.ts';
import {
  ATABAQUE,
  BODHRAN,
  didymosAxes,
  DIDYMOS_AXES,
  DIMORPHOS_AXES,
  directionTo,
  orbitLine,
} from '@/core/collisions/didymos.ts';
import { endOf, placeOn, type Track } from '@/core/collisions/tracks.ts';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import {
  apply,
  applyTranspose,
  identity,
  type Mat3,
  multiply,
  transpose,
} from '@/core/math/mat3.ts';
import { randomDirection, createRandom } from '@/core/math/noise.ts';
import {
  add,
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { burstOutFragment, wayFragment, wayVertex } from '@/render/shaders/cometCrash.ts';
import {
  asteroidFragment,
  asteroidVertex,
  boulderFragment,
  boulderVertex,
  coneFragment,
  coneVertex,
  craftFragment,
  craftVertex,
  dustFragment,
  dustVertex,
  glintFragment,
  glintVertex,
  jetFragment,
} from '@/render/shaders/dartCrash.ts';
import { flashVertex } from '@/render/shaders/earth.ts';
import {
  cubeCase,
  cubeHull,
  cubeWings,
  DART_HALF,
  dartHull,
  heraHull,
  heraWings,
  ROSA,
  rosaArm,
  rosaBlanket,
  rosaRoll,
} from '@/scene/collisions/craftModels.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

const KM_PER_METRE = 1e-3;
const ecliptic = (v: Readonly<Vec3>): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, v);

const createCraft = () =>
  new SceneMaterial({
    vertexShader: craftVertex,
    fragmentShader: craftFragment,
    vertexColors: true,
    side: DoubleSide,
    uniforms: {
      ...{ uSun: new Vector3(), uBackLight: new Vector3(), uBackFrom: new Vector3(0, 0, 1) },
      ...{ uCell: new Vector2(0.29, 0.22), uOpen: 1, uPresence: 1 },
    },
  });

const createGround = (defines: Record<string, number>, uStony: Vector2, uLargest: number) =>
  new SceneMaterial({
    defines,
    vertexShader: asteroidVertex,
    fragmentShader: asteroidFragment,
    uniforms: {
      ...{ uSunHere: new Vector3(), uToHere: new Matrix3(), uSample: 1e-3, uStony, uLargest },
      ...{ uOtherAt: new Vector3(1, 0, 0), uOther: new Matrix3(), uFresh: 0, uBackLight: 0 },
      ...{ uCraterWay: new Vector3(), uLumpWay: new Vector3(), uCrater: 0 },
      ...{ uFlash: new Vector3(), uFlashAt: new Vector3(), uPresence: 1 },
    },
  });
type Ground = Mesh<BufferGeometry, ReturnType<typeof createGround>>;

const createBoulders = () =>
  new SceneMaterial({
    vertexShader: boulderVertex,
    fragmentShader: boulderFragment,
    uniforms: {
      ...{ uSample: 1e-3, uSince: 0, uSunView: new Vector3(), uPresence: 1 },
      ...{ uCraterWay: new Vector3(), uLumpWay: new Vector3(), uCrater: 0 },
      ...{ uFlash: new Vector3(), uFlashView: new Vector3() },
    },
  });

const createCone = (uSeed: number) =>
  new GlowMaterial({
    vertexShader: coneVertex,
    fragmentShader: coneFragment,
    side: DoubleSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uReach: new Vector2(1, 10), uHalf: new Vector2(...CONE.half), uRagged: 0.2, uSeed },
      ...{ uBase: 1, uSince: 1, uStrength: 0, uThins: 0.7, uColor: new Vector3(1, 0.9, 0.78) },
      ...{ uGlow: new Vector3(), uSunAside: new Vector2() },
    },
  });

const createDust = () =>
  new GlowMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    uniforms: { uSince: 0, uAway: new Vector3(), uPull: SUN_PULL, uStrength: 0 },
  });

const createWay = (color: Readonly<Vec3>) =>
  new GlowMaterial({
    vertexShader: wayVertex,
    fragmentShader: wayFragment,
    uniforms: { uNow: 0, uStrength: 0, uFades: 100, uColor: new Vector3(...color) },
  });
type Way = Line<BufferGeometry, ReturnType<typeof createWay>>;

/** Layers of the cone, and steps around it and outwards. */
const CONE_PARTS = { layers: 3, around: 220, out: 70 } as const;
function coneGeometry(): BufferGeometry {
  const { layers, around, out } = CONE_PARTS;
  const spots: number[] = [];
  const corners: number[] = [];
  for (let layer = 0; layer < layers; layer++) {
    for (let i = 0; i <= around; i++) {
      for (let k = 0; k <= out; k++) {
        const a = spots.length / 3;
        spots.push(i / around, k / out, layer);
        if (i < around && k < out)
          corners.push(a, a + out + 1, a + 1, a + 1, a + out + 1, a + out + 2);
      }
    }
  }
  const { length: many } = spots;
  return geometryOf({ position: [new Float32Array(many), 3], aSpot: [spots, 3] }, corners);
}

function groundGeometry({ points, corners }: AsteroidShape): BufferGeometry {
  const geometry = geometryOf({ position: [points, 3] });
  geometry.setIndex(new Uint16BufferAttribute(corners, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Boulders on Dimorphos: how many lie anywhere, close to the place of the impact, and how many fly away. Pajola et al. 2024
 * counted 203,000 of a metre or more on a square kilometre, and 6300 of five metres or more. The largest ones belong to the
 * shape.
 */
const ROCKS = { anywhere: 5200, near: 3000, thrown: 700 } as const;

/** Places on the ground, evenly over its area. Within `reach` metres of a place, if there is one. */
function placesOn(
  { points, corners }: AsteroidShape,
  random: () => number,
  around?: { at: Readonly<Vec3>; reach: number },
): () => { at: Vec3; up: Vec3 } {
  const point = (i: number): Vec3 => [points[3 * i], points[3 * i + 1], points[3 * i + 2]];
  const parts: { corner: Vec3; ab: Vec3; ac: Vec3; normal: Vec3; until: number }[] = [];
  let area = 0;
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]].map(point);
    if (around && length(sub([0, 0, 0], a, around.at)) > around.reach) continue;
    const [ab, ac] = [sub([0, 0, 0], b, a), sub([0, 0, 0], c, a)];
    const normal = cross([0, 0, 0], ab, ac);
    area += length(normal);
    parts.push({ corner: a, ab, ac, normal: normalize(normal, normal), until: area });
  }
  return () => {
    const wanted = random() * area;
    let [low, high] = [0, parts.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (parts[middle].until < wanted) low = middle + 1;
      else high = middle;
    }
    const { corner, ab, ac, normal } = parts[low];
    let [u, v] = [random(), random()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const at = addScaled([0, 0, 0], addScaled([0, 0, 0], corner, ab, u), ac, v);
    return { at, up: normal };
  };
}

/** The boulders that LICIACube saw flying (Farnham et al. 2025): share, m/s, azimuth from the north, and height. */
const SWARMS = [
  { share: 0.7, speed: [30, 52], azimuth: [150, 200], high: [4, 25], wide: [0.8, 7.2] },
  { share: 0.15, speed: [10, 20], azimuth: [30, 60], high: [25, 50], wide: [0.8, 5] },
] as const;

/** NASA's DART hits the small asteroid Dimorphos, and Hera visits it four years later. */
export class DartCrash extends SceneLayer {
  private readonly craft = createCraft();
  private readonly dart = this.buildDart();
  private readonly cube = this.buildCube();
  private readonly hera = this.buildHera();
  private readonly jets = this.buildJets();
  private grounds: { didymos: Ground; moon: Ground; without: Ground } | null = null;
  private boulders: ReturnType<DartCrash['buildBoulders']> | null = null;
  private debris: ReturnType<DartCrash['buildDebris']> | null = null;
  private readonly flash = handPlaced(
    new Mesh(
      new PlaneGeometry(2, 2),
      new GlowMaterial({
        vertexShader: flashVertex,
        fragmentShader: burstOutFragment,
        depthTest: false,
        uniforms: { uStrength: 0, uSeconds: 0 },
      }),
    ),
    6,
  );
  private readonly glints = alwaysDrawn(
    new Points(
      LiveGeometry.ofSize(GLINTS, { position: 3, aGlint: 4 }),
      new GlowMaterial({ vertexShader: glintVertex, fragmentShader: glintFragment }),
    ),
    2,
  );
  private ways: { didymos: Way; dart: Way; hera: Way } | null = null;
  private readonly orbits = {
    before: this.buildOrbit([1, 0.72, 0.42]),
    after: this.buildOrbit([0.55, 0.85, 1]),
  };
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(
      ...[this.dart.group, this.cube.group, this.hera.group, this.jets],
      ...[this.flash, this.glints, this.orbits.before, this.orbits.after],
    );
  }

  private part(geometry: BufferGeometry) {
    return alwaysDrawn(new Mesh(geometry, this.craft));
  }

  private buildDart() {
    const group = handPlaced(new Group());
    const held = this.part(cubeCase());
    group.add(this.part(dartHull()), held);
    const wings = ([1, -1] as const).map((side) => {
      // Its own y points outwards. Around it, the array turns towards the Sun.
      const outer = new Group();
      outer.position.y = side * (DART_HALF + 0.24 + ROSA.arm);
      if (side < 0) outer.rotation.z = Math.PI;
      const turning = new Group();
      const blanket = this.part(rosaBlanket());
      const roll = this.part(rosaRoll());
      turning.add(this.part(rosaArm()), blanket, roll);
      outer.add(turning);
      group.add(outer);
      return { side, turning, blanket, roll };
    });
    return { group, wings };
  }

  private buildCube() {
    const group = handPlaced(new Group());
    const wings = this.part(cubeWings());
    group.add(this.part(cubeHull()), wings);
    return { group, wings };
  }

  private buildHera() {
    const group = handPlaced(new Group());
    const wings = this.part(heraWings());
    group.add(this.part(heraHull()), wings);
    return { group, wings };
  }

  /** Two of the twelve small engines at a time correct the course. */
  private buildJets() {
    const cone = new ConeGeometry(0.16, 1, 14, 1, true).translate(0, -0.5, 0);
    const material = new GlowMaterial({
      vertexShader: craftVertex,
      fragmentShader: jetFragment,
      side: DoubleSide,
      vertexColors: true,
      uniforms: { uStrength: 0 },
    });
    const { count } = cone.getAttribute('position');
    const geometry = geometryOf({
      position: [cone.getAttribute('position').array as Float32Array, 3],
      normal: [cone.getAttribute('normal').array as Float32Array, 3],
      color: [new Float32Array(3 * count), 3],
      aCover: [new Float32Array(count), 1],
    });
    geometry.setIndex(cone.getIndex());
    const group = handPlaced(new Group());
    for (const z of [-0.6, 0.55]) {
      const jet = alwaysDrawn(new Mesh(geometry, material), 5);
      jet.position.set(0.72, 0.285, z);
      jet.rotation.z = Math.PI / 2;
      group.add(jet);
    }
    return Object.assign(group, { material });
  }

  private buildOrbit(color: Readonly<Vec3>): Way {
    const points = ORBIT_POINTS;
    const geometry = LiveGeometry.ofSize(points, { position: 3, aTime: 1 });
    return handPlaced(new Line(geometry, createWay(color)), 1) as Way;
  }

  private buildDebris() {
    const cone = handPlaced(new Mesh(coneGeometry(), createCone(3)), 3);
    const vapour = handPlaced(new Mesh(cone.geometry, createCone(47)), 4);
    const debris = { cone, vapour, dust: this.buildDust() };
    this.object.add(...Object.values(debris));
    return debris;
  }

  private buildDust() {
    const count = 60_000;
    const { flights, grains } = dustFlights(count, createRandom(1994));
    const geometry = geometryOf({
      position: [new Float32Array(3 * count), 3],
      aFlight: [flights, 4],
      aGrain: [grains, 2],
    });
    return handPlaced(new Points(geometry, createDust()), 2);
  }

  update({ camera, elapsed }: FrameState): void {
    const view = this.simulation.collisionView;
    this.object.visible = view?.story.id === 'dart';
    if (this.object.visible) this.debris ??= this.buildDebris();
    // Asks for the data only once the story is open.
    const tracks = this.object.visible && dartTracks();
    const known = this.object.visible && asteroids();
    if (!view || !tracks || !known) return;
    const pair = didymosPlace(tracks, view);
    const at = (from: Readonly<Vec3>): Vec3 => view.seen(add([0, 0, 0], pair, from));
    const now: Now = {
      ...{ view, pair, at, elapsed },
      since: view.moment * SECONDS_PER_DAY,
      sample: (2 * view.markAngle) / 3,
      sunward: normalize([0, 0, 0], sub([0, 0, 0], view.body('sun'), pair)),
      toView: camera.matrixWorldInverse,
      glints: [],
    };
    this.updateWays(now, tracks);
    this.updateCraft(now, tracks);
    this.updateAsteroids(now, known);
    this.updateDebris(now, known);
    this.updateOrbits(now);
    this.updateGlints(now);
  }

  private updateWays({ view }: Now, tracks: NonNullable<ReturnType<typeof dartTracks>>) {
    if (!this.ways) {
      const { didymos, dart, hera } = tracks;
      const line = (track: Track, from: number, to: number, color: Vec3, seenFrom?: Track): Way => {
        const steps = Array.from({ length: 600 }, (_, i) => from + ((to - from) * i) / 599);
        const spots = steps.flatMap((when) => {
          const spot = placeOn(track, when, [0, 0, 0]);
          if (seenFrom) add(spot, spot, placeOn(seenFrom, when, [0, 0, 0]));
          return ecliptic(spot);
        });
        const geometry = geometryOf({ position: [spots, 3], aTime: [steps, 1] });
        return handPlaced(new Line(geometry, createWay(color)), 1);
      };
      this.ways = {
        didymos: line(didymos, SEPARATION, SEPARATION + 772, [1, 0.62, 0.34]),
        dart: line(dart, SEPARATION, 0, [0.55, 0.85, 1], didymos),
        hera: line(hera, HERA.leaves, endOf(hera), [0.6, 1, 0.7]),
      };
      this.object.add(...Object.values(this.ways));
    }
    const { ways, simulation } = this;
    const { moment } = view;
    const wide = this.settings.toggles.orbits
      ? ramp(Math.log10(simulation.rig.distance), 6.7, 7.8)
      : 0;
    const middle = view.seen(view.body('sun'));
    const show = (way: Way, shown: boolean, uFades: number, uNow = moment) => {
      way.visible = shown && wide > 0;
      if (!way.visible) return;
      place(way, identity(), 1, middle);
      way.material.set({ uNow, uStrength: 0.8 * wide, uFades });
    };
    const turned = SEPARATION + ((((moment - SEPARATION) % 770.175) + 770.175) % 770.175);
    show(ways.didymos, true, 260, turned);
    show(ways.dart, moment < 60, 400);
    show(ways.hera, moment > 300, 900);
  }

  private updateCraft(now: Now, tracks: NonNullable<ReturnType<typeof dartTracks>>): void {
    const { view, at, since, sample, pair, glints } = now;
    const { moment } = view;
    const { craft, dart, cube, hera, jets } = this;
    const shownFrom = (seen: Vec3, metres: number) =>
      (metres * KM_PER_METRE) / (length(seen) * sample);

    const flies = since < 0.0022;
    const dartAt = flies ? at(toDart(tracks, moment)) : null;
    const big = dartAt ? shownFrom(dartAt, 5) : 0;
    dart.group.visible = big > 1.5;
    if (dartAt && big < 6) glints.push({ at: dartAt, light: 0.95 * (1 - ramp(big, 2, 6)) });

    // LICIACube travels in DART until it is released.
    const cubeOut =
      moment > CUBE_LEAVES - 1.5 && (moment < CUBE_LEAVES + 0.02 || cubeIsNear(since));
    const cubeAt = cubeOut ? at(toCube(tracks, moment)) : null;
    cube.group.visible = cubeAt !== null && shownFrom(cubeAt, 0.3) > 1.5;
    if (cubeAt && since > -400 && !cube.group.visible) glints.push({ at: cubeAt, light: 0.7 });

    const trip = heraPlace(tracks, view);
    const heraAt = trip && view.seen(trip);
    hera.group.visible = heraAt !== null && shownFrom(heraAt, 5) > 1.5;
    if (heraAt && !hera.group.visible) glints.push({ at: heraAt, light: 0.9 });
    glints.push({
      at: at([0, 0, 0]),
      light: 0.9 * (1 - ramp(shownFrom(at([0, 0, 0]), 730), 1, 4)),
    });

    if (dart.group.visible && dartAt) {
      const craftAt = add([0, 0, 0], pair, toDart(tracks, moment));
      const toSun = normalize([0, 0, 0], sub([0, 0, 0], view.body('sun'), craftAt));
      const axes = craftAxes(toSun);
      place(dart.group, axes, KM_PER_METRE, dartAt);
      this.unroll(moment, applyTranspose([0, 0, 0], axes, toSun));
      const toEarth = sub([0, 0, 0], view.body('earth'), craftAt);
      const near = (6371 / length(toEarth)) ** 2;
      const earthlit =
        0.5 + 0.5 * dot(normalize([0, 0, 0], sub([0, 0, 0], craftAt, view.body('earth'))), toSun);
      craft.set({
        uSun: toSun,
        uBackFrom: normalize([0, 0, 0], toEarth),
        uBackLight: scale([0, 0, 0], [0.5, 0.62, 0.85], 5 * near * earthlit),
      });
      // Corrections of the course: short pulses in the last hours, while the computer steers.
      const pulse =
        Math.max(0, Math.sin(4.1 * view.seconds)) * Math.max(0, Math.sin(1.7 * view.seconds + 1));
      const steers = ramp(moment, -0.171, -0.168) * (1 - ramp(since, -150, -140));
      jets.visible = steers > 0 && pulse > 0.3;
      if (jets.visible) {
        place(jets, axes, KM_PER_METRE, dartAt);
        jets.material.set({ uStrength: 0.55 * steers * pulse });
      }
    } else jets.visible = false;

    if (cube.group.visible && cubeAt) {
      const axes = craftAxes(now.sunward);
      if (since < -400) {
        // Its long side lies across DART while it sits in its case.
        place(cube.group, axes, KM_PER_METRE, cubeAt);
        cube.wings.visible = moment > CUBE_LEAVES + 2 / SECONDS_PER_DAY;
      } else {
        // Its cameras keep looking at the asteroids.
        const [outX, , upX, outY, , upY, outZ, , upZ] = cubeAxes(tracks, moment);
        const z: Vec3 = [-outX, -outY, -outZ];
        const up: Vec3 = [upX, upY, upZ];
        // Its wings reach out almost along its way, and turn to the Sun.
        const y = cross([0, 0, 0], z, up);
        normalize(y, addScaled(y, y, up, 0.42));
        const x = cross([0, 0, 0], y, z);
        place(
          cube.group,
          [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
          KM_PER_METRE,
          cubeAt,
        );
        cube.wings.visible = true;
        cube.wings.rotation.y = Math.atan2(dot(now.sunward, x), dot(now.sunward, z));
        craft.set({ uSun: now.sunward, uBackLight: [0.05, 0.045, 0.04], uBackFrom: z });
      }
    }
    if (hera.group.visible && heraAt) {
      const z = normalize([0, 0, 0], sub([0, 0, 0], heraAt, at([0, 0, 0])));
      const y = normalize([0, 0, 0], cross([0, 0, 0], z, now.sunward));
      const x = cross([0, 0, 0], y, z);
      place(
        hera.group,
        [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
        KM_PER_METRE,
        heraAt,
      );
      hera.wings.rotation.y = Math.atan2(dot(now.sunward, x), dot(now.sunward, z));
      craft.set({ uSun: now.sunward, uBackLight: [0, 0, 0], uOpen: 1 });
    }
  }

  /** Turns the solar arrays to the Sun, and rolls them out two hours after the launch. */
  private unroll(moment: number, sun: Vec3): void {
    const share = ramp(moment, ...UNROLLS);
    const open = Math.max(0.012, share * share * (3 - 2 * share));
    this.craft.set({ uOpen: open });
    const { long } = ROSA;
    for (const { side, turning, blanket, roll } of this.dart.wings) {
      turning.rotation.y = Math.atan2(side * sun[0], sun[2]);
      blanket.scale.y = open;
      // The roll gets thinner as it gives the blanket away.
      const thick = 0.34 - 0.24 * open;
      roll.position.y = long * open + thick / 2;
      roll.scale.set(1, thick, thick);
    }
  }

  private updateAsteroids(now: Now, known: NonNullable<ReturnType<typeof asteroids>>): void {
    const { view, at, since, sample, sunward, toView } = now;
    const { moment, tdb } = view;
    this.grounds ??= this.buildGrounds(known);
    const { didymos, moon, without } = this.grounds;
    this.boulders ??= this.buildBoulders(known, moon.material);
    const axes = { didymos: multiply(ICRF_TO_ECLIPTIC, didymosAxes(tdb)), moon: moonAxes(moment) };
    const moonFrom = toMoon(moment);
    const places = { didymos: at([0, 0, 0]), moon: at(moonFrom) };
    const near = length(places.didymos);
    const shown = 730 * KM_PER_METRE > 0.7 * near * sample;
    const crater = craterAt(since);
    const flash = this.flashOf(since);
    const flashAt = addScaled(
      [0, 0, 0],
      known.site.at,
      known.site.up,
      1 + 300 * Math.max(0, since),
    );

    const draw = (
      ground: Ground,
      own: Mat3,
      seen: Vec3,
      toOther: Vec3,
      other: { axes: Mat3; size: Readonly<Vec3> },
    ) => {
      ground.visible = shown;
      if (!shown) return;
      place(ground, own, KM_PER_METRE, seen);
      const { uniforms } = ground.material;
      uniforms.uToHere.value.set(...transpose(own));
      const between = multiply(transpose(other.axes), own);
      const half = other.size.map((size) => size / 2);
      uniforms.uOther.value.set(
        ...(between.map((value, i) => value / half[Math.floor(i / 3)]) as Mat3),
      );
      ground.material.set({
        uSunHere: applyTranspose([0, 0, 0], own, sunward),
        uOtherAt: scale([0, 0, 0], applyTranspose([0, 0, 0], own, toOther), 1000),
        uSample: sample,
      });
    };
    draw(didymos, axes.didymos, places.didymos, moonFrom, {
      axes: axes.moon,
      size: DIMORPHOS_AXES,
    });
    draw(moon, axes.moon, places.moon, scale([0, 0, 0], moonFrom, -1), {
      ...{ axes: axes.didymos, size: DIDYMOS_AXES },
    });
    moon.material.set({ uCrater: crater, uFlash: flash, uFlashAt: flashAt, uFresh: crater });

    // Where it would be now if DART had missed.
    const lost = view.story.stageAt(view.seconds).id === 'orbit' && shown;
    without.visible = lost;
    if (lost) {
      const from = toMoon(moment, false);
      draw(without, axes.moon, at(from), scale([0, 0, 0], from, -1), {
        ...{ axes: axes.didymos, size: DIDYMOS_AXES },
      });
      const into = view.seconds - view.story.startOf('orbit');
      without.material.set({ uPresence: 0.45 * ramp(into, 2.5, 5) * (1 - ramp(into, 15.5, 17)) });
    }

    const { boulders } = this;
    boulders.visible = shown && length(places.moon) < 60;
    if (!boulders.visible) return;
    place(boulders, axes.moon, KM_PER_METRE, places.moon);
    const uSunView = new Vector3(...sunward).transformDirection(toView);
    const flashSeen = add(
      [0, 0, 0],
      places.moon,
      scale([0, 0, 0], apply([0, 0, 0], axes.moon, flashAt), KM_PER_METRE),
    );
    boulders.material.set({
      ...{ uSample: sample, uSunView, uCrater: crater, uFlash: flash },
      uSince: since < 1500 ? Math.max(0, since) : 0,
      uFlashView: new Vector3(...flashSeen).applyMatrix4(toView),
    });
  }

  private buildGrounds({ didymos, dimorphos, site }: NonNullable<ReturnType<typeof asteroids>>) {
    const shape = groundGeometry(dimorphos);
    const ground = (
      geometry: BufferGeometry,
      defines: Record<string, number>,
      stony: readonly [number, number],
      largest: number,
    ) => handPlaced(new Mesh(geometry, createGround(defines, new Vector2(...stony), largest)));
    const grounds = {
      // Its middle is smooth, and boulders lie towards the poles.
      didymos: ground(groundGeometry(didymos), {}, [0.55, 0.14], 42),
      moon: ground(shape, { CRATER: 1 }, [0.72, 0.72], 6),
      without: ground(shape, {}, [0.72, 0.72], 6),
    };
    grounds.moon.material.set(this.craterOf(site));
    this.object.add(...Object.values(grounds));
    return grounds;
  }

  /** The crater lies across the way to the middle, and the long lump in it points somewhere along the equator. */
  private craterOf({ at }: { at: Vec3 }) {
    const uCraterWay = normalize([0, 0, 0], at);
    const lean: Vec3 = [0.8, 0.2, 0.55];
    const uLumpWay = normalize(
      [0, 0, 0],
      addScaled([0, 0, 0], lean, uCraterWay, -dot(lean, uCraterWay)),
    );
    return { uCraterWay, uLumpWay };
  }

  private buildBoulders(
    { dimorphos, site }: NonNullable<ReturnType<typeof asteroids>>,
    ground: Ground['material'],
  ) {
    const random = createRandom(2022);
    const { anywhere, near, thrown } = ROCKS;
    const rocks: { at: Vec3; wide: number; speed: Vec3 }[] = [];
    const { at: hit, up } = site;
    const north = normalize([0, 0, 0], addScaled([0, 0, 0], [0, 0, 1], up, -up[2]));
    const east = cross([0, 0, 0], north, up);
    const along = (azimuth: number, high: number): Vec3 => {
      const flat = Math.cos(high * DEG);
      const way = scale([0, 0, 0], north, flat * Math.cos(azimuth * DEG));
      addScaled(way, way, east, flat * Math.sin(azimuth * DEG));
      return addScaled(way, way, up, Math.sin(high * DEG));
    };
    const between = ([a, b]: readonly [number, number]) => a + (b - a) * random();
    const put = (at: Vec3, wide: number, speed: Vec3 = [0, 0, 0]) =>
      void rocks.push({ at, wide, speed });
    /** Many small ones and few large ones. */
    const size = (least: number, most: number) => Math.min(most, least * random() ** (-1 / 2.4));
    // The two boulders that the solar arrays hit, on both sides of the box.
    for (const { lat, lon, wide } of [ATABAQUE, BODHRAN]) {
      const way = directionTo(lat, lon);
      const off = sub([0, 0, 0], scale([0, 0, 0], way, length(hit)), hit);
      const flat = addScaled([0, 0, 0], off, up, -dot(off, up));
      // They lie next to the box, not under it.
      const away = Math.max(length(flat), 0.9 + 0.3 * wide);
      const at = addScaled([0, 0, 0], hit, normalize(flat, flat), away);
      put(
        addScaled(at, at, up, 0.6),
        wide,
        along(lat < HIT_LAT ? 175 : 40, 14).map((v) => v * 38) as Vec3,
      );
    }
    const anyPlace = placesOn(dimorphos, random);
    for (let k = 0; k < anywhere; k++)
      put(anyPlace().at, Math.min(4.6, 1.6 * random() ** (-1 / 2.16)));
    const nearPlace = placesOn(dimorphos, random, { at: hit, reach: 34 });
    for (let k = 0; k < near; k++) {
      const { at } = nearPlace();
      const off = sub([0, 0, 0], at, hit);
      const far = length(off);
      const wide = Math.min(4, 0.34 * random() ** (-1 / 1.9), 0.3 + 0.35 * far);
      // What lies close to the box is thrown out, slower the farther away it was.
      const speed = far < 17 ? Math.min(320, 260 / (1 + (far / 1.6) ** 2.1)) : 0;
      const way = normalize(
        [0, 0, 0],
        addScaled([0, 0, 0], off, up, (0.7 + 0.5 * random()) * far + 0.2),
      );
      put(at, wide, scale([0, 0, 0], way, speed * (0.6 + 0.8 * random())));
    }
    for (let k = 0; k < thrown; k++) {
      const seen = k < 104;
      const lot = random();
      const swarm = seen
        ? lot < SWARMS[0].share
          ? SWARMS[0]
          : lot < 0.85
            ? SWARMS[1]
            : null
        : null;
      const spread = scale([0, 0, 0], randomDirection(random), 5 * random());
      const from = add([0, 0, 0], addScaled([0, 0, 0], hit, up, -5), spread);
      if (swarm) {
        const way = along(between(swarm.azimuth), between(swarm.high));
        const wide = Math.min(swarm.wide[1], swarm.wide[0] * random() ** (-1 / 1.6));
        put(from, wide, scale(way, way, between(swarm.speed)));
      } else {
        const way = along(360 * random(), 22 + 34 * random());
        put(from, size(0.2, 1.6), scale(way, way, 5 * 10 ** (1.5 * random())));
      }
    }
    // Sun and shadow are those of the ground.
    const material = createBoulders().borrow(ground);
    material.set(this.craterOf(site));
    const group = handPlaced(new Group());
    // Large ones get more corners.
    for (const large of [true, false]) {
      const some = rocks.filter(({ wide }) => wide > 3.8 === large);
      const list = (values: number[], size: number) =>
        new InstancedBufferAttribute(new Float32Array(values), size);
      const geometry = new InstancedBufferGeometry();
      const stone = new IcosahedronGeometry(1, large ? 3 : 1);
      geometry.setAttribute('position', stone.getAttribute('position'));
      geometry.setAttribute(
        'aRock',
        list(
          some.flatMap(({ at, wide }) => [...at, wide]),
          4,
        ),
      );
      geometry.setAttribute(
        'aLeaves',
        list(
          some.flatMap(({ speed }) => speed),
          3,
        ),
      );
      geometry.instanceCount = some.length;
      group.add(alwaysDrawn(new Mesh(geometry, material)));
    }
    this.object.add(group);
    return Object.assign(group, { material });
  }

  private flashOf(since: number): Vec3 {
    if (since < 0 || since > 1) return [0, 0, 0];
    const { kelvin, strength } = vapourAt(since);
    return scale([0, 0, 0], drawnStarColor(kelvin), 2.2 * strength);
  }

  private updateDebris(now: Now, { site }: NonNullable<ReturnType<typeof asteroids>>): void {
    if (!this.debris) return;
    const { view, at, since, sunward, elapsed } = now;
    const { flash } = this;
    const { cone, vapour, dust } = this.debris;
    const hours = since / 3600;
    const axes = moonAxes(Math.min(view.moment, 0));
    const ground = add(
      [0, 0, 0],
      toMoon(view.moment),
      scale([0, 0, 0], apply([0, 0, 0], axes, site.at), KM_PER_METRE),
    );
    const seen = at(ground);
    const away = length(seen);

    // Its wide side lies from north to south on Dimorphos.
    const north: Vec3 = [axes[2], axes[5], axes[8]];
    const z = CONE.axis;
    const x = normalize([0, 0, 0], addScaled([0, 0, 0], north, z, -dot(north, z)));
    const y = cross([0, 0, 0], z, x);
    const coneAxes: Mat3 = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
    const uSunAside = [dot(sunward, x), dot(sunward, y)];

    cone.visible = since > 0.0004 && hours < 16;
    if (cone.visible) {
      const front = Math.max(0.6, frontSpeed(since) * since);
      place(cone, coneAxes, KM_PER_METRE, seen);
      cone.material.set({
        ...{ uSince: since, uBase: ringAt(since), uSunAside },
        uReach: [Math.max(0.05, front / 900), front],
        uThins: 0.55 + 0.35 * ramp(since, 1, 60),
        uStrength:
          (1.4 - 0.85 * ramp(Math.log10(since), -1, 1.2)) *
          ramp(since, 0.0004, 0.01) *
          (1 - ramp(Math.log10(hours + 0.01), -0.6, 1.15)),
        uGlow: scale([0, 0, 0], this.flashOf(since), 0.5),
      });
    }
    const hot = vapourAt(since);
    vapour.visible = since > 0 && since < 1.5;
    if (vapour.visible) {
      const front = Math.max(0.5, 3600 * since * (1 + since / 0.6) ** -0.35);
      const cold = 1 - ramp(Math.log10(since + 1e-6), -2.2, -0.4);
      place(vapour, coneAxes, KM_PER_METRE, seen);
      vapour.material.set({
        ...{ uSince: since / 5, uBase: 0.4, uSunAside, uHalf: [1.22, 1.08], uRagged: 0.42 },
        uReach: [Math.max(0.03, front / 60), front],
        ...{ uThins: 0.45, uStrength: 0.75 * cold ** 1.5 },
        uColor: [0.3, 0.25, 0.18],
        uGlow: scale([0, 0, 0], drawnStarColor(hot.kelvin), 1.5 * hot.strength ** 0.7),
      });
    }
    flash.visible = since > 0 && since < 0.5;
    if (flash.visible) {
      place(flash, identity(), 0.3 * away, seen);
      flash.material.set({ uStrength: 1.3 * Math.exp(-since / 0.012), uSeconds: elapsed });
    }

    dust.visible = since > 60 && since < 60 * SECONDS_PER_DAY;
    if (dust.visible) {
      place(dust, coneAxes, KM_PER_METRE, seen);
      const { moment } = view;
      dust.material.set({
        uSince: since,
        uAway: applyTranspose([0, 0, 0], coneAxes, scale([0, 0, 0], sunward, -1)),
        // From close by, only a thin haze of it is left.
        uStrength:
          (0.17 - 0.09 * ramp(moment, 0.3, 3)) *
          ramp(since, 60, 900) *
          (1 - ramp(moment, 14, 32)) *
          (moment < 0.5 ? 1 : ramp(Math.log10(away), 2.4, 3.8)),
      });
    }
  }

  private updateOrbits({ view, at }: Now): void {
    const { before, after } = this.orbits;
    const { moment, seconds, story } = view;
    const { id } = story.stageAt(seconds);
    const into = seconds - story.startOf(id);
    const { orbits } = this.settings.toggles;
    const strength = {
      pair: 0.75 * ramp(into, 1.5, 4) * (1 - ramp(into, 13, 15)),
      orbit: 0.9 * ramp(into, 2, 5) * (1 - ramp(into, 15.5, 17)),
    }[id as string];
    before.visible = after.visible = Boolean(orbits && strength);
    if (!strength || !orbits) return;
    after.visible = id === 'orbit';
    const fill = (way: Way, hit: boolean) => {
      const { position, aTime } = way.geometry.attributes;
      orbitLine(ORBIT_POINTS, moment, hit).forEach((spot, i) => {
        position.setXYZ(i, ...ecliptic(spot));
        aTime.setX(i, i / ORBIT_POINTS);
      });
      (way.geometry as LiveGeometry<string>).send();
      place(way, identity(), 1, at([0, 0, 0]));
      way.material.set({ uNow: 1, uFades: 30, uStrength: strength * (hit ? 1 : 0.55) });
    };
    fill(before, false);
    if (after.visible) fill(after, true);
  }

  private updateGlints({ glints, view, at, sample }: Now): void {
    const { geometry } = this.glints;
    const { position, aGlint } = geometry.attributes;
    // Boulders that drift around the pair: Hera counted hundreds. Their places are an example.
    const drifting = ramp(view.moment, HERA.there - 40, HERA.there - 5);
    if (drifting > 0) {
      const random = createRandom(300);
      const middle = at([0, 0, 0]);
      for (let i = 0; i < GLINTS - 8; i++) {
        const far = 1.3 + 7.5 * random() ** 1.6;
        const turn = 2 * Math.PI * random() + (view.moment - HERA.there) * (12 / far ** 1.5);
        const spot: Vec3 = [
          far * Math.cos(turn),
          far * Math.sin(turn),
          0.8 * far * (random() - 0.5),
        ];
        const seen = add(spot, apply(spot, ORBIT, spot), middle);
        const big = (0.0025 * (0.4 + random())) / (length(seen) * sample);
        glints.push({
          at: seen,
          light: drifting * Math.min(0.5, 0.05 + 0.7 * big) * (1 - ramp(length(middle), 14, 26)),
        });
      }
    }
    glints.slice(0, GLINTS).forEach(({ at: spot, light }, i) => {
      position.setXYZ(i, ...spot);
      aGlint.setXYZW(i, 0, 0, 0, light);
    });
    geometry.send(Math.min(GLINTS, glints.length));
  }
}

const HIT_LAT = -8.84;
const ORBIT_POINTS = 361;
const GLINTS = 340;
/** The orbit of Dimorphos on ecliptic axes. */
const ORBIT = multiply(ICRF_TO_ECLIPTIC, didymosAxes(0));

interface Now {
  view: CollisionView;
  /** Didymos, km from the barycentre of the solar system. */
  pair: Vec3;
  /** From the camera to a place that is given from Didymos, km. */
  at: (from: Readonly<Vec3>) => Vec3;
  elapsed: number;
  /** Seconds since the impact. */
  since: number;
  /** Angle of one sample of the picture. */
  sample: number;
  sunward: Vec3;
  toView: FrameState['camera']['matrixWorldInverse'];
  glints: { at: Vec3; light: number }[];
}
