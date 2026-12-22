import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Data3DTexture,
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
  Vector3,
} from 'three';
import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION, galaxyParts, HEIGHT_FACTOR } from '@/app/galaxy.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { TAU } from '@/core/constants.ts';
import { createMilkyWay, type MilkyWayPoints } from '@/core/galaxy/milkyWay.ts';
import { type BarMap, drawBarMap, drawGalaxyMap, type GalaxyMap } from '@/core/galaxy/structure.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { sub, type Vec3 } from '@/core/math/vec3.ts';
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
import { SUN_PATH_MYR, sunPath } from '@/scene/galaxyMarks.ts';
import { useSettings } from '@/state/settings.ts';

/** Dashes on the Sun's path, millions of years per second. */
const FLOW = 12;
/** Dots around the circle that the Sun's path is compared with. */
const DOTS = 96;
/** Cells of the map along each side. */
const MAP_SIZE = 448;
/** Time for working on the map in one frame: milliseconds, or a share of a slow frame. */
const BUDGET = { least: 10, share: 0.6 };
const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

const halfFloats = (values: Float32Array): Uint16Array<ArrayBuffer> =>
  Uint16Array.from(values, (value) => DataUtils.toHalfFloat(value));

/** The arms, the bar and the stars, once their maps have been worked out. */
function createStars(map: GalaxyMap, bar: BarMap, { positions, colors, sizes }: MilkyWayPoints) {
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
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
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
  return { disc, stars, eye: shared.uEye.value };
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
      sunPath.flatMap((point) => point.position),
      sunPath.map((point) => -point.myr),
    ),
    new ShaderMaterial({
      vertexShader: sunPathVertex,
      fragmentShader: sunPathFragment,
      uniforms: {
        uSpan: { value: SUN_PATH_MYR },
        uPhase: { value: 0 },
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
      uniforms: { uHeight: { value: 1 }, uStrength: { value: 1.9 } },
      ...OVERLAY,
    }),
  );
  return { path, circle, sun: createMark([-SUN_GALACTIC_RADIUS_KPC, 0, 0], [2.4, 2.0, 0.6], 26) };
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

  useFrame(({ clock }, delta) => {
    const { galaxy, trueLength } = useSettings.getState();
    const parts = galaxyParts(simulation);
    const drawn = galaxy ? prepare(delta * 1000) : null;
    group.visible = parts.sky < 1;
    if (!group.visible) return;
    // The scene works in km around the camera; here one unit is a kiloparsec, which looks the same.
    const eye = sub([0, 0, 0], simulation.rig.position, GALAXY_POSITION).map(
      (km) => km / KPC_KM,
    ) as Vec3;
    group.matrix.copy(turn).setPosition(-eye[0], -eye[1], -eye[2]);
    group.matrixWorldNeedsUpdate = true;
    const height = trueLength ? 1 : HEIGHT_FACTOR;
    path.material.uniforms.uPhase.value = (clock.elapsedTime * FLOW) % 40;
    path.material.uniforms.uHeight.value = height;
    sun.position.z = sunPath[0].position[2] * height;
    for (const object of [path, circle, sun]) object.visible = parts.disc > 0.5;
    if (!drawn) return;
    for (const object of [drawn.disc, drawn.stars]) {
      object.visible = parts.disc > 0;
      object.material.uniforms.uStrength.value = parts.disc;
    }
    drawn.eye.set(...applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, eye));
  });

  return <primitive object={group} />;
}
