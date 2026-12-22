import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Data3DTexture,
  DynamicDrawUsage,
  DataTexture,
  DataUtils,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  Line,
  LinearFilter,
  Matrix4,
  Mesh,
  Points,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { cosmosParts, magnification } from '@/app/cosmosParts.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION, galaxyParts, HEIGHT_FACTOR } from '@/app/galaxy.ts';
import { GALAXY_CENTER } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { TAU } from '@/core/constants.ts';
import { createMilkyWay, type MilkyWay } from '@/core/galaxy/milkyWay.ts';
import { TURNING } from '@/core/galaxy/rotation.ts';
import { type BarMap, drawBarMap, drawGalaxyMap, type GalaxyMap } from '@/core/galaxy/structure.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { distance, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import {
  discFragment,
  discVertex,
  dottedFragment,
  galaxyFragment,
  galaxyVertex,
  sunPathFragment,
  sunPathVertex,
} from '@/render/shaders/galaxy.ts';
import { createMark, keepSize } from '@/scene/createMark.ts';
import { SUN_PATH_MYR, sunPlaceAt, wholeSunPath } from '@/scene/galaxyMarks.ts';
import { useSettings } from '@/state/settings.ts';

/** Dots around the circle that the Sun's path is compared with. */
const DOTS = 96;
/** Cells of the map along each side. */
const MAP_SIZE = 448;
/** Time for working on the map in one frame: milliseconds, or a share of a slow frame. */
const BUDGET = { least: 10, share: 0.6 };
/** From further away the Milky Way is a dot among the other galaxies, km. */
const FARTHEST_KM = 2500 * KPC_KM;
const BACKDROP = 0.45;
const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

const halfFloats = (values: Float32Array): Uint16Array<ArrayBuffer> =>
  Uint16Array.from(values, (value) => DataUtils.toHalfFloat(value));

/** The arms, the bar and the stars, once their maps have been worked out. */
function createStars(map: GalaxyMap, bar: BarMap, milkyWay: MilkyWay) {
  const { positions, colors, sizes, light } = milkyWay;
  const mapTexture = new DataTexture(
    halfFloats(map.values),
    map.size,
    map.size,
    RGBAFormat,
    HalfFloatType,
  );
  const barTexture = new Data3DTexture(halfFloats(bar.values), ...bar.size);
  barTexture.format = RedFormat;
  barTexture.type = HalfFloatType;
  barTexture.unpackAlignment = 1;
  for (const texture of [mapTexture, barTexture]) {
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
  }
  const shared = {
    uMap: { value: mapTexture },
    uMapReach: { value: map.reach },
    uBar: { value: barTexture },
    uBarReach: { value: new Vector3(...bar.reach) },
    uEye: { value: new Vector3() },
    uArmsTurned: { value: new Vector2(1, 0) },
    uBarTurned: { value: new Vector2(1, 0) },
    uWarpTurned: { value: 0 },
  };
  const disc = new Mesh(
    new BoxGeometry(36, 36, 7),
    new ShaderMaterial({
      vertexShader: discVertex,
      fragmentShader: discFragment,
      side: BackSide,
      uniforms: { ...shared, uStrength: { value: 1 } },
      ...OVERLAY,
    }),
  );
  const geometry = new BufferGeometry();
  const places = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const lights = new BufferAttribute(light, 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', places);
  geometry.setAttribute('aLight', lights);
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1));
  const stars = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: galaxyVertex,
      fragmentShader: galaxyFragment,
      uniforms: { ...shared, uStrength: { value: 1 }, uLarger: { value: 1 } },
      ...OVERLAY,
    }),
  );
  keepSize(stars);
  let shown = 0;
  /** Turns everything to where it is at a time in millions of years from today. */
  const moveTo = (myr: number) => {
    if (myr === shown) return;
    shown = myr;
    milkyWay.moveTo(myr);
    places.needsUpdate = true;
    lights.needsUpdate = true;
    const [arms, turn] = [TURNING.arms * myr, TURNING.bar * myr];
    shared.uArmsTurned.value.set(Math.cos(arms), Math.sin(arms));
    shared.uBarTurned.value.set(Math.cos(turn), Math.sin(turn));
    shared.uWarpTurned.value = TURNING.warp * myr;
  };
  return { disc, stars, eye: shared.uEye.value, moveTo };
}

const line = (positions: number[], ages: number[]): BufferGeometry => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aAge', new Float32BufferAttribute(ages, 1));
  return geometry;
};

/** The Sun, its path, and a circle to compare it with. */
function createPath() {
  const path = new Line(
    line(
      wholeSunPath.flatMap((point) => point.position),
      wholeSunPath.map((point) => -point.myr),
    ),
    new ShaderMaterial({
      vertexShader: sunPathVertex,
      fragmentShader: sunPathFragment,
      uniforms: {
        uSpan: { value: SUN_PATH_MYR },
        uNow: { value: 0 },
        uHeight: { value: 1 },
        uStrength: { value: 1.7 },
      },
      ...OVERLAY,
    }),
  );
  const around = Array.from({ length: 721 }, (_, i) => i / 720);
  const circle = new Line(
    line(
      around.flatMap((share) => [
        SUN_GALACTIC_RADIUS_KPC * Math.cos(TAU * share),
        SUN_GALACTIC_RADIUS_KPC * Math.sin(TAU * share),
        0,
      ]),
      around.map((share) => share * DOTS),
    ),
    new ShaderMaterial({
      vertexShader: sunPathVertex,
      fragmentShader: dottedFragment,
      uniforms: { uHeight: { value: 1 }, uNow: { value: 0 }, uStrength: { value: 1.9 } },
      ...OVERLAY,
    }),
  );
  return { path, circle, sun: createMark([0, 0, 0], [2.4, 2.0, 0.6], 26) };
}

/** Everything in the view. The arms and the bar join in when `prepare` has worked them out. */
function createGalaxy() {
  const group = new Group();
  group.matrixAutoUpdate = false;
  const add = (object: Mesh | Points | Line, order: number) => {
    object.frustumCulled = false;
    object.renderOrder = 10 + order;
    group.add(object);
  };
  const path = createPath();
  [path.circle, path.path, path.sun].forEach((object, i) => add(object, 3 + i));

  const [bars, maps] = [drawBarMap(), drawGalaxyMap(MAP_SIZE)];
  let bar: BarMap | null = null;
  let map: GalaxyMap | null = null;
  let drawn: ReturnType<typeof createStars> | null = null;
  /** Works for a part of a frame, so that the camera keeps moving meanwhile. */
  const prepare = (frameMs: number) => {
    const end = performance.now() + Math.max(BUDGET.least, BUDGET.share * frameMs);
    while (!drawn && performance.now() < end) {
      if (!bar) bar = bars.next().value ?? null;
      else if (!map) map = maps.next().value ?? null;
      else {
        drawn = createStars(map, bar, createMilkyWay(map, bar));
        add(drawn.disc, 1);
        add(drawn.stars, 2);
      }
    }
    return drawn;
  };
  return { group, ...path, prepare };
}

/** The Milky Way from outside, with the path the Sun has taken around it. */
export function GalaxyView() {
  const simulation = useSimulation();
  const { group, path, circle, sun, prepare } = useMemo(() => createGalaxy(), []);
  const turn = useMemo(() => {
    const [a, b, c, d, e, f, g, h, i] = GALACTIC_TO_ECLIPTIC;
    return new Matrix4().set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1);
  }, []);

  useFrame((_, delta) => {
    const { galaxy, trueLength } = useSettings.getState();
    const parts = galaxyParts(simulation);
    const { milkyWay, stars, nebulae } = cosmosParts(simulation);
    const { rig, cosmos } = simulation;
    const visiting = cosmos.place(rig.focusId);
    const drawn = galaxy || visiting ? prepare(delta * 1000) : null;
    group.visible = parts.sky < 1 && distance(rig.position, GALAXY_POSITION) < FARTHEST_KM;
    if (!group.visible) return;
    // The scene works in km around the camera; here one unit is a kiloparsec, which looks the same.
    // From closer by, everything looks larger.
    const unit = KPC_KM * magnification(simulation);
    const eye = sub([0, 0, 0], rig.position, GALAXY_POSITION).map((km) => km / unit) as Vec3;
    group.matrix.copy(turn).setPosition(-eye[0], -eye[1], -eye[2]);
    group.matrixWorldNeedsUpdate = true;
    const height = trueLength ? 1 : HEIGHT_FACTOR;
    // Seen from the Sun or a nebula, everything stands where it is today.
    const myr = rig.focusId === GALAXY_CENTER ? simulation.galaxyTime.years / 1e6 : 0;
    path.material.uniforms.uNow.value = myr;
    path.material.uniforms.uHeight.value = height;
    const [x, y, z] = sunPlaceAt(myr);
    sun.position.set(x, y, z * height);
    for (const object of [path, circle, sun]) {
      object.visible = parts.disc > 0.5 && milkyWay > 0.5 && nebulae < 0.5 && !visiting;
    }
    if (!drawn) return;
    if (parts.disc > 0) drawn.moveTo(myr);
    // The glow of the whole Galaxy would drown the nebulae in front of it.
    const behind = visiting && milkyWay > 0 ? 1 : nebulae;
    const strength = parts.disc * (1 + (BACKDROP - 1) * behind);
    drawn.disc.visible = strength > 0;
    drawn.disc.material.uniforms.uStrength.value = strength;
    drawn.stars.visible = strength * stars > 0;
    drawn.stars.material.uniforms.uStrength.value = strength * stars;
    drawn.eye.set(...applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, eye));
  });

  return <primitive object={group} />;
}
