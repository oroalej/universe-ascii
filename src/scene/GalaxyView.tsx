import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  Matrix4,
  Points,
  ShaderMaterial,
} from 'three';
import { GALAXY_CENTER } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { createMilkyWay } from '@/core/galaxy/milkyWay.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import {
  galaxyFragment,
  galaxyVertex,
  sunPathFragment,
  sunPathVertex,
} from '@/render/shaders/galaxy.ts';
import { GALACTIC_TO_ECLIPTIC, sunPath, SUN_PATH_MYR } from '@/scene/galaxyMarks.ts';

/** Far outside the solar system and far inside the nearest stars: nothing to see in between. */
export const GALAXY_VIEW_KM = 1e13;
/** Dashes on the Sun's path, millions of years per second. */
const FLOW = 12;
const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

function createGalaxy() {
  const points = (
    positions: Float32Array | number[],
    colors: Float32Array | number[],
    size: number,
  ) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
    return new Points(
      geometry,
      new ShaderMaterial({
        vertexShader: galaxyVertex,
        fragmentShader: galaxyFragment,
        uniforms: { uPointSize: { value: size }, uStrength: { value: 0.75 } },
        ...OVERLAY,
      }),
    );
  };
  const { positions, colors } = createMilkyWay();
  const stars = points(positions, colors, 1);
  const sun = points(sunPath[0].position, [1.9, 1.5, 0.8], 5);

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      sunPath.flatMap((point) => point.position),
      3,
    ),
  );
  geometry.setAttribute(
    'aAge',
    new Float32BufferAttribute(
      sunPath.map((point) => -point.myr),
      1,
    ),
  );
  const path = new Line(
    geometry,
    new ShaderMaterial({
      vertexShader: sunPathVertex,
      fragmentShader: sunPathFragment,
      uniforms: {
        uSpan: { value: SUN_PATH_MYR },
        uPhase: { value: 0 },
        uStrength: { value: 1.6 },
      },
      ...OVERLAY,
    }),
  );
  const group = new Group();
  [stars, path, sun].forEach((object, i) => {
    object.frustumCulled = false;
    object.renderOrder = 10 + i;
    group.add(object);
  });
  group.matrixAutoUpdate = false;
  return { group, path };
}

/** The Milky Way from outside, with the path the Sun has taken around it. */
export function GalaxyView() {
  const simulation = useSimulation();
  const { group, path } = useMemo(() => createGalaxy(), []);
  const turn = useMemo(() => {
    const [a, b, c, d, e, f, g, h, i] = GALACTIC_TO_ECLIPTIC;
    return new Matrix4().set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1);
  }, []);

  useFrame(({ clock }) => {
    group.visible = simulation.rig.distance > GALAXY_VIEW_KM;
    if (!group.visible) return;
    // The scene works in km around the camera; here one unit is a kiloparsec, which looks the same.
    const center: Vec3 = [0, 0, 0];
    simulation.locate(GALAXY_CENTER, center);
    const [x, y, z] = simulation.rig.position;
    group.matrix
      .copy(turn)
      .setPosition((center[0] - x) / KPC_KM, (center[1] - y) / KPC_KM, (center[2] - z) / KPC_KM);
    group.matrixWorldNeedsUpdate = true;
    path.material.uniforms.uPhase.value = (clock.elapsedTime * FLOW) % 40;
  });

  return <primitive object={group} />;
}
