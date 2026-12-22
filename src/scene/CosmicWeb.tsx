import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { BackSide, Group, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { MPC_KM, OLDEST_LIGHT_MPC } from '@/core/cosmos/cosmology.ts';
import {
  distantGalaxies,
  type ExampleStars,
  superclusterDots,
  together,
} from '@/core/cosmos/exampleStars.ts';
import { quasars, superclusterList } from '@/core/cosmos/landmarks.ts';
import { placeFrom } from '@/core/cosmos/sky.ts';
import { oldestLightFragment, oldestLightVertex } from '@/render/shaders/cosmos.ts';
import { createPoints } from '@/scene/createPoints.ts';
import { OVERLAY } from '@/scene/volumes.ts';

/** Where the listed galaxies thin out, and how many examples stand for all beyond, Mpc. */
const EXAMPLES = { from: 500, count: 16_000 };

const superclusterStars = (): ExampleStars =>
  together(
    superclusterList.map(({ ra, dec, distance, clusters }, i) =>
      superclusterDots(clusters, 14 + 9 * Math.sqrt(clusters), placeFrom(ra, dec, distance), i + 1),
    ),
  );

const quasarStars = (): ExampleStars => ({
  positions: new Float32Array(
    quasars.flatMap(({ ra, dec, distance }) => placeFrom(ra, dec, distance)),
  ),
  colors: new Float32Array(quasars.flatMap(() => [0.75, 1.15, 1.5])),
  sizes: new Float32Array(quasars.map(() => 1.8)),
});

/** One unit is a megaparsec. */
function createWeb() {
  const group = new Group();
  const parts = {
    superclusters: createPoints(superclusterStars()),
    examples: createPoints(distantGalaxies(EXAMPLES.from, OLDEST_LIGHT_MPC, EXAMPLES.count)),
    quasars: createPoints(quasarStars()),
    oldest: new Mesh(
      new SphereGeometry(OLDEST_LIGHT_MPC, 96, 64),
      new ShaderMaterial({
        vertexShader: oldestLightVertex,
        fragmentShader: oldestLightFragment,
        side: BackSide,
        uniforms: { uStrength: { value: 1 } },
        ...OVERLAY,
      }),
    ),
  };
  Object.values(parts).forEach((object, i) => {
    object.frustumCulled = false;
    object.renderOrder = [5, 4, 6, 1][i];
    group.add(object);
  });
  return { group, parts };
}

/** Superclusters, quasars, and the oldest light that there is to see. */
export function CosmicWeb() {
  const simulation = useSimulation();
  const { group, parts } = useMemo(() => createWeb(), []);

  useFrame(() => {
    const { web, edge } = cosmosParts(simulation);
    group.visible = web > 0;
    if (!group.visible) return;
    const [x, y, z] = simulation.rig.position.map((km) => -km / MPC_KM);
    group.position.set(x, y, z);
    // From the edge, all of them sit in a few characters.
    parts.superclusters.material.uniforms.uStrength.value = web * 0.5 * (1 - 0.94 * edge);
    parts.quasars.material.uniforms.uStrength.value = web;
    parts.examples.material.uniforms.uStrength.value = edge;
    parts.oldest.material.uniforms.uStrength.value = edge;
    parts.oldest.visible = edge > 0;
    parts.examples.visible = edge > 0;
  });

  return <primitive object={group} />;
}
