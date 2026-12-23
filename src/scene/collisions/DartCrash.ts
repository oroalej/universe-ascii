import {
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  Line,
  Matrix3,
  Mesh,
  PlaneGeometry,
  Points,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import {
  AHEAD,
  asteroids,
  CRAFT_AXES,
  craftAxes,
  SUN_THEN,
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
  craterAt,
  cubeIsNear,
  dustFlights,
  SUN_PULL,
  vapourAt,
} from '@/app/collisions/dartLook.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { AsteroidShape } from '@/core/collisions/asteroidShapes.ts';
import { CUBE_LEAVES, HERA, SEPARATION, UNROLLS } from '@/core/collisions/dart.ts';
import { didymosAxes, DIDYMOS_AXES, DIMORPHOS_AXES, orbitLine } from '@/core/collisions/didymos.ts';
import { endOf, placeOn, type Track } from '@/core/collisions/tracks.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import {
  apply,
  applyTranspose,
  identity,
  type Mat3,
  multiply,
  transpose,
} from '@/core/math/mat3.ts';
import { createRandom } from '@/core/math/noise.ts';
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
import { wayFragment, wayVertex } from '@/render/shaders/cometCrash.ts';
import {
  asteroidFragment,
  asteroidVertex,
  craftFragment,
  craftVertex,
  dustFragment,
  dustVertex,
  glintFragment,
  glintVertex,
  jetFragment,
} from '@/render/shaders/dartCrash.ts';
import { glareFragment } from '@/render/shaders/dartImpact.ts';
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
import { buildBoulders } from '@/scene/collisions/dartBoulders.ts';
import { coneAxes, DartImpact, seenFrom } from '@/scene/collisions/DartImpact.ts';
import { type Asteroids, CUT, impactSite, type ImpactSite } from '@/app/collisions/impactSite.ts';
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
      ...{ uBreaks: 0, uSiteAxes: new Matrix3(), uSiteAt: new Vector3(), uFlight: new Vector3() },
      uBlocks: [new Vector4(), new Vector4()],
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
      ...{ uSite: new Vector3(), uCut: 0 },
    },
  });
type Ground = Mesh<BufferGeometry, ReturnType<typeof createGround>>;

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

function groundGeometry({ points, corners }: AsteroidShape): BufferGeometry {
  const geometry = geometryOf({ position: [points, 3] });
  geometry.setIndex(new Uint16BufferAttribute(corners, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** NASA's DART hits the small asteroid Dimorphos, and Hera visits it four years later. */
export class DartCrash extends SceneLayer {
  private readonly craft = createCraft();
  private readonly dart = this.buildDart();
  private readonly cube = this.buildCube();
  private readonly hera = this.buildHera();
  private readonly jets = this.buildJets();
  /** What takes long to make: one part in each frame, so that nothing stands still. */
  private making: ReturnType<DartCrash['makeParts']> | null = null;
  private parts: Parts | null = null;
  private readonly flash = handPlaced(
    new Mesh(
      new PlaneGeometry(2, 2),
      new GlowMaterial({
        vertexShader: flashVertex,
        fragmentShader: glareFragment,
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

  private buildDust() {
    const count = 60_000;
    const { flights, grains } = dustFlights(count, createRandom(1994));
    const geometry = geometryOf({
      position: [new Float32Array(3 * count), 3],
      aFlight: [flights, 4],
      aGrain: [grains, 2],
    });
    const dust = handPlaced(new Points(geometry, createDust()), 2);
    this.object.add(dust);
    return dust;
  }

  update({ camera, elapsed }: FrameState): void {
    const view = this.simulation.collisionView;
    this.object.visible = view?.story.id === 'dart';
    // Asks for the data only once the story is open.
    const tracks = this.object.visible && dartTracks();
    const known = this.object.visible && asteroids();
    if (!view || !tracks || !known) return;
    this.making ??= this.makeParts(known);
    this.parts ??= this.making.next().value ?? null;
    if (!this.parts) return;
    const pair = didymosPlace(tracks, view);
    const at = (from: Readonly<Vec3>): Vec3 => view.seen(add([0, 0, 0], pair, from));
    const now: Now = {
      ...{ view, pair, at, elapsed, parts: this.parts },
      since: view.moment * SECONDS_PER_DAY,
      sample: (2 * view.markAngle) / 3,
      sunward: normalize([0, 0, 0], sub([0, 0, 0], view.body('sun'), pair)),
      toView: camera.matrixWorldInverse,
      glints: [],
    };
    this.updateWays(now, tracks);
    this.updateAsteroids(now, known);
    this.updateCraft(now, tracks);
    this.updateDebris(now);
    this.updateOrbits(now);
    this.updateGlints(now);
  }

  private *makeParts(known: Asteroids): Generator<undefined, Parts, undefined> {
    const dust = this.buildDust();
    yield;
    const grounds = this.buildGrounds(known);
    yield;
    const impact = this.buildImpact(known, grounds.moon.material);
    yield;
    const boulders = this.addBoulders(known, impact.site, grounds.moon.material);
    return { dust, grounds, impact, boulders };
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

    // By then the last part of it has reached the ground.
    const flies = since < 0.0006;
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
      this.breakUp(now);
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

    if (!flies) craft.set({ uBreaks: 0 });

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

  /** What has reached the ground or a boulder is gone. */
  private breakUp(now: Now): void {
    const { craft } = this;
    const { site, drawn } = now.parts.impact;
    const uBreaks = now.since > -0.004 ? 1 : 0;
    craft.set({ uBreaks });
    if (!uBreaks) return;
    const axes = multiply(moonAxes(Math.min(now.view.moment, 0)), site.axes);
    craft.uniforms.uSiteAxes.value.set(...axes);
    craft.set({
      ...{ uSiteAt: this.siteSeen(now), uFlight: applyTranspose([0, 0, 0], axes, AHEAD) },
      uBlocks: drawn.blocks,
    });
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
    const { view, at, since, sample, sunward, toView, parts } = now;
    const { moment, tdb } = view;
    const { didymos, moon, without } = parts.grounds;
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
    // The flash is so bright that a camera would let less light in.
    const uPresence = 1 - 0.55 * ramp(since, 0, 0.0003) * (1 - ramp(since, 0.003, 0.02));
    didymos.material.set({ uPresence });
    const isNear = parts.impact.drawn.isNear(this.siteSeen(now), since);
    moon.material.set({
      ...{ uCrater: crater, uFlash: flash, uFlashAt: flashAt, uFresh: crater },
      ...{ uCut: isNear ? CUT : 0, uPresence },
    });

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

    const { boulders } = parts;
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
      ...{ uSince: since < 1500 ? since : -1, uPresence },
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

  /** Everything that happens at the place of the impact. Its axes stay those of the moment when DART arrives. */
  private buildImpact(known: Asteroids, ground: Ground['material']) {
    const site = impactSite(known);
    const axes = multiply(moonAxes(0), site.axes);
    const drawn = new DartImpact(site, ground, {
      craft: seenFrom(axes, CRAFT_AXES),
      cone: seenFrom(axes, coneAxes(moonAxes(0))),
      sun: applyTranspose([0, 0, 0], CRAFT_AXES, SUN_THEN),
    });
    ground.set({ uSite: site.at });
    this.object.add(drawn.object);
    return { site, drawn };
  }

  private addBoulders(known: Asteroids, site: ImpactSite, ground: Ground['material']) {
    const cone = seenFrom(multiply(moonAxes(0), site.axes), coneAxes(moonAxes(0)));
    const boulders = buildBoulders(known, site, cone, ground);
    // The solar arrays burn a strip across the boulders that they hit.
    const strip: Vec3 = [CRAFT_AXES[0], CRAFT_AXES[3], CRAFT_AXES[6]];
    boulders.material.set({
      ...this.craterOf(known.site),
      uStrip: applyTranspose([0, 0, 0], moonAxes(0), strip),
      uFront: applyTranspose([0, 0, 0], moonAxes(0), scale([0, 0, 0], AHEAD, -1)),
    });
    this.object.add(boulders);
    return boulders;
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

  private flashOf(since: number): Vec3 {
    if (since < 0 || since > 1) return [0, 0, 0];
    const { kelvin, strength } = vapourAt(since);
    return scale([0, 0, 0], drawnStarColor(kelvin), 2.2 * strength + 7 * Math.exp(-since / 0.0025));
  }

  /** From the camera to the place of the impact, km. */
  private siteSeen({ view, at, parts }: Now): Vec3 {
    const { at: spot } = parts.impact.site;
    const turned = apply([0, 0, 0], moonAxes(Math.min(view.moment, 0)), spot);
    return at(addScaled([0, 0, 0], toMoon(view.moment), turned, KM_PER_METRE));
  }

  private updateDebris(now: Now): void {
    const { view, since, sunward, elapsed, sample, toView, at } = now;
    const { flash } = this;
    const { dust, impact } = now.parts;
    const hours = since / 3600;
    const seen = this.siteSeen(now);
    const away = length(seen);
    const moon = moonAxes(Math.min(view.moment, 0));

    const axes = multiply(moon, impact.site.axes);
    const strength =
      (1 - 0.35 * ramp(Math.log10(since + 1e-6), -1.8, -0.7)) *
      ramp(since, 0, 0.0025) *
      (1 - ramp(Math.log10(Math.max(0, hours) + 0.01), -0.6, 1.15));
    impact.drawn.show(
      { seen, axes, sunward, since, sample, toView },
      moonAxes(view.moment),
      at(toMoon(view.moment)),
      strength,
    );
    flash.visible = since > 0 && since < 0.02;
    if (flash.visible) {
      place(flash, identity(), 0.7 * away, seen);
      flash.material.set({
        uStrength: 2 * ramp(since, 0, 0.0001) * Math.exp(-since / 0.003),
        uSeconds: elapsed,
      });
    }

    const cone = coneAxes(moon);
    dust.visible = since > 60 && since < 60 * SECONDS_PER_DAY;
    if (dust.visible) {
      place(dust, cone, KM_PER_METRE, seen);
      const { moment } = view;
      dust.material.set({
        uSince: since,
        uAway: applyTranspose([0, 0, 0], cone, scale([0, 0, 0], sunward, -1)),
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

const ORBIT_POINTS = 361;
const GLINTS = 340;
/** The orbit of Dimorphos on ecliptic axes. */
const ORBIT = multiply(ICRF_TO_ECLIPTIC, didymosAxes(0));

interface Parts {
  dust: ReturnType<DartCrash['buildDust']>;
  grounds: { didymos: Ground; moon: Ground; without: Ground };
  impact: { site: ImpactSite; drawn: DartImpact };
  boulders: ReturnType<typeof buildBoulders>;
}

interface Now {
  view: CollisionView;
  parts: Parts;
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
