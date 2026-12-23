import { BackSide, Group, Mesh, SphereGeometry } from 'three';
import { cosmosParts } from '@/app/cosmosParts.ts';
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
import { GlowingPoints } from '@/scene/GlowingPoints.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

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

const createOldestLight = () =>
  new Mesh(
    new SphereGeometry(OLDEST_LIGHT_MPC, 96, 64),
    new OverlayMaterial({
      vertexShader: oldestLightVertex,
      fragmentShader: oldestLightFragment,
      side: BackSide,
      uniforms: { uStrength: 1 },
    }),
  );

/** Superclusters, quasars, and the oldest light that there is to see. One unit is a megaparsec. */
export class CosmicWeb extends SceneLayer {
  private readonly superclusters = new GlowingPoints(superclusterStars(), 5);
  private readonly examples = new GlowingPoints(
    distantGalaxies(EXAMPLES.from, OLDEST_LIGHT_MPC, EXAMPLES.count),
    4,
  );
  private readonly quasars = new GlowingPoints(quasarStars(), 6);
  private readonly oldest = alwaysDrawn(createOldestLight(), 1);
  readonly object = new Group().add(this.superclusters, this.examples, this.quasars, this.oldest);

  update(): void {
    const { simulation, object, superclusters, examples, quasars, oldest } = this;
    const { web, edge } = cosmosParts(simulation);
    object.visible = web > 0;
    if (!object.visible) return;
    const [x, y, z] = simulation.rig.position.map((km) => -km / MPC_KM);
    object.position.set(x, y, z);
    // From the edge, all of them sit in a few characters.
    superclusters.material.set({ uStrength: web * 0.5 * (1 - 0.94 * edge) });
    quasars.material.set({ uStrength: web });
    for (const part of [examples, oldest]) {
      part.visible = edge > 0;
      part.material.uniforms.uStrength.value = edge;
    }
  }
}
