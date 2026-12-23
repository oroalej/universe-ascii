import { type BufferGeometry, Euler, Matrix4, Vector3 } from 'three';
import { chanceAt } from '@/core/math/noise.ts';
import { addScaled, cross, dot, normalize } from '@/core/math/vec3.ts';
import type { Block, CometSite } from '@/core/missions/cometSites.ts';
import { rocks } from '@/core/missions/tranquility.ts';
import { crumpled, faceted, paint, solid, type Triple } from '@/scene/parts/craft.ts';

const SHAPES = 14;
/** How deep a rock on the Moon lies in the dust, as a share of its height. */
const SUNK = 0.22;
/** Length from which there is more to see of a rock than its flat sides, m. */
const ROUGH = 1.2;

/** A lump with flat sides, about 1 wide, long and high. */
function lump(key: number): BufferGeometry {
  const corners = Array.from({ length: 13 }, (_, i): Triple => {
    const [a, b, c] = [0, 1, 2].map((which) => chanceAt(i, 40 + key, which));
    const height = 2 * ((i + 0.5) / 13) - 1;
    const turn = i * 2.4 + 0.9 * a;
    const flat = Math.sqrt(1 - height * height);
    const far = 0.34 + 0.2 * b;
    return [
      far * flat * Math.cos(turn),
      far * flat * Math.sin(turn) * (0.8 + 0.3 * c),
      far * height,
    ];
  });
  return solid(corners, [1, 1, 1]);
}

let lumps: readonly BufferGeometry[] = [];

/** Blocks on level ground, whose directions are those of `ground`: along it, to the left of that, and up. */
function rubble(
  blocks: readonly Block[],
  ground: Matrix4,
  key: number,
  color: (chance: number) => Triple,
  spin = Math.PI,
): BufferGeometry[] {
  if (lumps.length === 0) lumps = Array.from({ length: SHAPES }, (_, i) => lump(i));
  const [turn, size] = [new Matrix4(), new Vector3()];
  return blocks.map(({ at, size: [long, wide, high] }, i) => {
    const [a, b, c] = [0, 1, 2].map((which) => chanceAt(i, key, which));
    turn.makeRotationFromEuler(
      new Euler(0.35 * (b - 0.5), 0.35 * (c - 0.5), 2 * spin * (a - 0.5), 'ZYX'),
    );
    turn.scale(size.set(long, wide, high)).setPosition(...(at as Triple));
    const rock = lumps[i % SHAPES].clone().applyMatrix4(turn).applyMatrix4(ground);
    const plain = paint(faceted(rock), color(b), [0, 0, 0]);
    // Large ones are rough and broken themselves.
    return long > ROUGH ? crumpled(plain, 0.24 * long, 0.6, 0.3) : plain;
  });
}

/** The boulders and rocks around Eagle, in m from its middle on the ground. Its x is up, y north and z west. */
export function moonRocks(): BufferGeometry[] {
  const ground = new Matrix4().makeBasis(
    new Vector3(0, 1, 0),
    new Vector3(0, 0, 1),
    new Vector3(1, 0, 0),
  );
  const blocks = rocks.map(({ place: [east, north], size, high }, i): Block => {
    const up = size * high;
    return {
      at: [north, -east, up * (0.5 - SUNK)],
      size: [size, size * (0.65 + 0.3 * chanceAt(i, 51)), up],
    };
  });
  return rubble(blocks, ground, 50, (chance) => {
    const grey = 0.62 + 0.2 * chance;
    return [grey, grey * 0.965, grey * 0.92];
  });
}

/** Rocks on 67P, in m from the place of a craft there, on the axes of the comet. */
export function cometRocks(
  { normal, sun, below }: CometSite,
  blocks: readonly Block[],
): BufferGeometry[] {
  const ahead = addScaled([0, 0, 0], sun, normal, -dot(sun, normal));
  normalize(ahead, ahead);
  const left = cross([0, 0, 0], normal, ahead);
  const ground = new Matrix4()
    .makeBasis(new Vector3(...ahead), new Vector3(...left), new Vector3(...normal))
    .setPosition(...(normal.map((value) => -value * below) as unknown as Triple));
  // Blocks of a cliff keep their broken sides in line.
  return rubble(
    blocks,
    ground,
    70,
    (chance) => {
      const grey = 0.36 + 0.2 * chance;
      return [grey * 1.02, grey, grey * 0.95];
    },
    0.5,
  );
}
