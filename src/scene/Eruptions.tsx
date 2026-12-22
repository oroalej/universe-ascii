import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineSegments,
  type Material,
  type Matrix4,
  Mesh,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import {
  axesAt,
  cloudAxes,
  CLOUDS_END,
  cloudsAt,
  eruptionView,
  type FlyingCloud,
  solarAxes,
} from '@/app/eruptions.ts';
import type { BodyView } from '@/app/BodyViews.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { ramp } from '@/app/winds.ts';
import { TAU } from '@/core/constants.ts';
import { apply, type Mat3, multiply } from '@/core/math/mat3.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';
import {
  type CloudShape,
  cloudPoint,
  cloudRing,
  SOLAR_RADIUS_KM,
} from '@/core/physics/plasmaCloud.ts';
import {
  type ActiveRegion,
  activeRegions,
  type Eruption,
  eruptionsBetween,
  flareLight,
  flareLoops,
  type Prominence,
  prominencesAt,
} from '@/core/physics/solarEruptions.ts';
import {
  cloudFragment,
  cloudVertex,
  coreFragment,
  coreVertex,
  flareFragment,
  flareVertex,
  glareFragment,
  glareVertex,
  loopFragment,
  loopVertex,
  prominenceFragment,
  prominenceVertex,
} from '@/render/shaders/eruptions.ts';
import { useSettings } from '@/state/settings.ts';

const MOST = { prominences: 40, regions: 10, flares: 10, clouds: 24 };
/** Distance of the core compared with that of the front. */
const CORE = 0.86;
/** Loops over a flare are gone after this many days. */
const LOOPS_LAST = 0.6;

const uniformsOf = (names: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(names).map(([name, value]) => [name, { value }]));

const glowing = (vertexShader: string, fragmentShader: string, uniforms: Record<string, unknown>) =>
  new ShaderMaterial({
    ...{ vertexShader, fragmentShader, uniforms: uniformsOf(uniforms) },
    ...{ blending: AdditiveBlending, side: DoubleSide, transparent: true, depthWrite: false },
  });

function steady<T extends Object3D>(object: T): T {
  object.matrixAutoUpdate = false;
  object.frustumCulled = false;
  // After the glow of the corona, which is drawn third.
  object.renderOrder = 4;
  return object;
}

/** Puts an object at the Sun. `m` holds its axes on ecliptic axes, and `size` is one unit in km. */
function place(matrix: Matrix4, m: Readonly<Mat3>, size: number, [x, y, z]: Readonly<Vec3>): void {
  const [a, b, c, d, e, f, g, h, i] = m.map((value) => value * size);
  matrix.set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
}

/** Three sheets behind each other, so that a curtain seen end-on has some depth. */
const curtain = (() => {
  const [columns, rows, sheets] = [28, 8, 3];
  const positions: number[] = [];
  const faces: number[] = [];
  for (let sheet = 0; sheet < sheets; sheet++) {
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const at = positions.length / 3;
        positions.push((2 * column) / columns - 1, row / rows, sheet - 1);
        if (row === 0 || column === 0) continue;
        const below = at - columns - 1;
        faces.push(at, at - 1, below, below, at - 1, below - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  return geometry;
})();

const createProminence = () =>
  steady(
    new Mesh(
      curtain,
      new ShaderMaterial({
        vertexShader: prominenceVertex,
        fragmentShader: prominenceFragment,
        uniforms: uniformsOf({
          ...{ uLength: 0, uHeight: 0, uLift: 0, uSeed: 0, uTime: 0, uStrength: 0 },
          ...{ uSun: new Vector3(), uRadius: 1 },
        }),
        // Bright next to the Sun, dark in front of it.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );

const patch = new PlaneGeometry(2, 2, 16, 16);
const row = (() => {
  const [loops, steps] = [9, 28];
  const positions: number[] = [];
  const pairs: number[] = [];
  for (const size of [1, 0.66, 0.36]) {
    for (let loop = 0; loop < loops; loop++) {
      for (let step = 0; step <= steps; step++) {
        if (step > 0) pairs.push(positions.length / 3 - 1, positions.length / 3);
        positions.push(step / steps, (2 * loop) / (loops - 1) - 1, size);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(pairs);
  return geometry;
})();

const createLoops = () =>
  steady(
    new LineSegments(
      row,
      glowing(loopVertex, loopFragment, { uHeight: 0, uSeed: 0, uLight: 0, uHeat: 0, uTime: 0 }),
    ),
  );

function createFlare() {
  const ground = new Mesh(
    patch,
    glowing(flareVertex, flareFragment, { uSize: 0, uLight: 0, uSpread: 0, uSeed: 0 }),
  );
  const loops = createLoops();
  const glare = new Mesh(
    patch,
    glowing(glareVertex, glareFragment, { uSize: 0, uLight: 0, uSeed: 0 }),
  );
  // It shines over the edge of the Sun, but not through it.
  glare.material.depthTest = false;
  const group = steady(new Group());
  group.add(steady(ground), loops, steady(glare));
  return { group, ground, loops, glare };
}

/** The skin of a cloud as a tube, with its front at a distance of 1. */
function skinOf(shape: CloudShape): BufferGeometry {
  const [rings, sides] = [72, 40];
  const positions: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const ring = cloudRing(shape, (2 * i) / rings - 1);
    for (let j = 0; j <= sides; j++) {
      const at = positions.length / 3;
      positions.push(...cloudPoint(ring, (TAU * j) / sides));
      if (i === 0 || j === 0) continue;
      const before = at - sides - 1;
      faces.push(at, at - 1, before, before, at - 1, before - 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** Turns of the threads around each other from one foot to the other. */
const TWIST = 1.6;

/** Tubes inside each other, which make up the core. */
function coreOf(shape: CloudShape): BufferGeometry {
  const [rings, sides] = [72, 24];
  const positions: number[] = [];
  const threads: number[] = [];
  const faces: number[] = [];
  for (const depth of [0.3, 0.58]) {
    for (let i = 0; i <= rings; i++) {
      const along = (2 * i) / rings - 1;
      const ring = cloudRing(shape, along);
      for (let j = 0; j <= sides; j++) {
        const at = positions.length / 3;
        const turn = (TAU * j) / sides;
        // The core trails behind the front, with a dark gap in between.
        positions.push(...cloudPoint(ring, turn, depth).map((value) => value * CORE));
        threads.push(along, turn + depth * 9);
        if (i === 0 || j === 0) continue;
        const before = at - sides - 1;
        faces.push(at, at - 1, before, before, at - 1, before - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aThread', new Float32BufferAttribute(threads, 2));
  geometry.setIndex(faces);
  return geometry;
}

function createCloud() {
  const uniforms = { uStrength: 0, uSeed: 0, uTime: 0 };
  const skin = new Mesh(new BufferGeometry(), glowing(cloudVertex, cloudFragment, uniforms));
  const core = new Mesh(
    new BufferGeometry(),
    glowing(coreVertex, coreFragment, { ...uniforms, uTwist: TWIST * Math.PI }),
  );
  const group = steady(new Group());
  group.add(steady(skin), steady(core));
  return { group, skin, core, id: '', axes: null as Mat3 | null };
}
type DrawnCloud = ReturnType<typeof createCloud>;

function setUniforms(material: Material, values: Record<string, number>): void {
  const { uniforms } = material as ShaderMaterial;
  for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
}

/** A number from 0 to 10 that stays with a name. */
const seedOf = (id: string): number =>
  ([...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) / 9973) * 10;

function moveCloud(
  drawn: DrawnCloud,
  { eruption, cloud, distance }: FlyingCloud,
  { strength, time, sun }: { strength: number; time: number; sun: BodyView },
): void {
  const { skin, core } = drawn;
  const seed = seedOf(eruption.id);
  if (drawn.id !== eruption.id) {
    drawn.id = eruption.id;
    drawn.axes = cloudAxes(cloud);
    skin.geometry.dispose();
    core.geometry.dispose();
    skin.geometry = skinOf(cloud);
    core.geometry = coreOf(cloud);
  }
  const radii = distance / SOLAR_RADIUS_KM;
  // It thins out on the way. In truth it does so much faster than it is drawn here.
  const thin = radii ** -0.28 * Math.min(1, (CLOUDS_END - distance) / (0.4 * CLOUDS_END));
  const appears = Math.min(1, (radii - 1) / 0.4);
  // One that has grown past the camera would only cover the others.
  const inView = 1 - ramp(distance / sun.cameraDistance, [0.5, 1.1]);
  const light = strength * thin * appears * inView;
  drawn.group.visible = light > 0.01;
  if (!drawn.group.visible) return;
  // From afar the threads inside cannot be told apart.
  core.visible = distance > 0.12 * sun.cameraDistance || radii < 10;
  // The plume is brightest while it is low.
  const glow = light * (0.45 + 0.55 * Math.exp(-(radii - 1) / 2.5));
  setUniforms(core.material, { uStrength: glow, uSeed: seed, uTime: time });
  setUniforms(skin.material, { uStrength: light * 0.75, uSeed: seed, uTime: time });
  for (const object of [skin, core]) {
    place(object.matrix, drawn.axes!, distance, sun.local);
    object.matrixWorldNeedsUpdate = true;
  }
}

/** What the Sun throws out: prominences, flares, and the clouds of plasma that fly away. */
export function Eruptions() {
  const simulation = useSimulation();
  const parts = useMemo(
    () => ({
      prominences: Array.from({ length: MOST.prominences }, createProminence),
      regions: Array.from({ length: MOST.regions }, createLoops),
      flares: Array.from({ length: MOST.flares }, createFlare),
      clouds: Array.from({ length: MOST.clouds }, createCloud),
    }),
    [],
  );
  const time = useMemo(() => ({ flow: 0 }), []);

  useFrame((_, delta) => {
    const { toggles, motion } = useSettings.getState();
    const { snapshot, clock } = simulation;
    const { tdb } = snapshot;
    const sun = simulation.views.get('sun');
    const view = eruptionView(simulation, toggles.solarWind && motion === null);
    if (clock.playing) time.flow += Math.min(delta, 0.1);
    const valid = sun !== undefined && !Number.isNaN(tdb);
    const surface = valid && (view.prominences > 0 || view.flares > 0);
    const axes = surface ? solarAxes(tdb) : null;

    const standing: Prominence[] = valid && view.prominences > 0 ? prominencesAt(tdb) : [];
    parts.prominences.forEach((mesh, index) => {
      const prominence = standing[index];
      mesh.visible = prominence !== undefined && axes !== null;
      if (!mesh.visible || !axes || !sun) return;
      const { place: site, tilt, length, height, light, lift, id } = prominence;
      place(mesh.matrix, multiply(axes, axesAt(site, tilt)), sun.drawRadius, sun.local);
      mesh.matrixWorldNeedsUpdate = true;
      setUniforms(mesh.material, {
        uLength: length / SOLAR_RADIUS_KM,
        uHeight: height / SOLAR_RADIUS_KM,
        uLift: lift / SOLAR_RADIUS_KM,
        uSeed: seedOf(id),
        uTime: time.flow,
        uStrength: light * view.prominences,
        uRadius: sun.drawRadius,
      });
      mesh.material.uniforms.uSun.value.set(...sun.local);
    });

    const regions: ActiveRegion[] = valid && view.prominences > 0 ? activeRegions(tdb) : [];
    parts.regions.forEach((loops, index) => {
      const region = regions[index];
      loops.visible = region !== undefined && axes !== null;
      if (!loops.visible || !axes || !sun) return;
      const seed = seedOf(region.id);
      const at = multiply(axes, axesAt(region.place, (seed - 5) * 0.12));
      place(loops.matrix, at, sun.drawRadius, sun.local);
      loops.matrixWorldNeedsUpdate = true;
      setUniforms(loops.material, {
        uHeight: region.height / SOLAR_RADIUS_KM,
        uHeat: 0.25,
        uLight: 0.5 * view.prominences,
        uSeed: seed,
        uTime: time.flow * 0.4,
      });
    });

    const burning: Eruption[] =
      valid && view.flares > 0
        ? eruptionsBetween(tdb - LOOPS_LAST, tdb).filter(({ flare }) => flare)
        : [];
    // The latest ones, should there be too many.
    burning.reverse();
    parts.flares.forEach(({ group, ground, loops, glare }, index) => {
      const { id, flare, place: site } = burning[index] ?? {};
      const arcade = flare && flareLoops(flare, tdb);
      group.visible = Boolean(arcade && axes);
      if (!flare || !site || !arcade || !axes || !sun) return;
      const seed = seedOf(id!);
      const at = multiply(axes, axesAt(site, (seed - 5) * 0.12));
      for (const object of [ground, loops, glare]) {
        place(object.matrix, at, sun.drawRadius, sun.local);
        object.matrixWorldNeedsUpdate = true;
      }
      // Each class shines ten times as strongly as the last. The eye would only see the strongest.
      const strength = Math.min(1.6, (flare.flux / 1e-4) ** 0.3);
      // Hidden once the Sun itself is in the way.
      const facing = dot(apply([0, 0, 0], at, [0, 1, 0]), sun.local) / -sun.cameraDistance;
      const over = Math.min(1, Math.max(0, (facing + 0.3) / 0.3));
      setUniforms(glare.material, {
        uSize: sun.drawRadius * (0.35 + 0.45 * strength),
        uLight: flareLight(flare, tdb) * (0.5 + 0.8 * strength) * over * view.flares,
        uSeed: seed,
      });
      setUniforms(ground.material, {
        uSize: 0.09 + 0.1 * strength,
        uLight: flareLight(flare, tdb) * (0.5 + strength) * view.flares,
        uSpread: 1 - Math.exp((flare.start - tdb) * 30),
        uSeed: seed,
      });
      setUniforms(loops.material, {
        uHeight: arcade.height / SOLAR_RADIUS_KM,
        uHeat: arcade.heat,
        uLight: arcade.light * (0.35 + 0.65 * Math.min(1, strength)) * view.flares,
        uSeed: seed,
        uTime: time.flow,
      });
    });

    const flying = valid && view.clouds > 0 ? cloudsAt(tdb).slice(0, MOST.clouds) : [];
    // A cloud keeps its place in the pool, because its shape is only worked out once.
    const waiting = new Map(flying.map((cloud) => [cloud.eruption.id, cloud]));
    const free: DrawnCloud[] = [];
    const draw = (drawn: DrawnCloud, cloud: FlyingCloud) => {
      moveCloud(drawn, cloud, { strength: view.clouds, time: time.flow, sun: sun! });
    };
    for (const drawn of parts.clouds) {
      const cloud = waiting.get(drawn.id);
      waiting.delete(drawn.id);
      if (cloud) draw(drawn, cloud);
      else free.push(drawn);
    }
    for (const drawn of free) drawn.group.visible = false;
    for (const cloud of waiting.values()) draw(free.pop()!, cloud);
  });

  return (
    <>
      {parts.prominences.map((mesh, index) => (
        <primitive key={`prominence-${index}`} object={mesh} />
      ))}
      {parts.regions.map((loops, index) => (
        <primitive key={`region-${index}`} object={loops} />
      ))}
      {parts.flares.map(({ group }, index) => (
        <primitive key={`flare-${index}`} object={group} />
      ))}
      {parts.clouds.map(({ group }, index) => (
        <primitive key={`cloud-${index}`} object={group} />
      ))}
    </>
  );
}
