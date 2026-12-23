import { BufferGeometry, Float32BufferAttribute } from 'three';
import { chanceAt, clouds } from '@/core/math/noise.ts';
import { cross, dot, length, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type Asteroid, groundOf } from '@/core/missions/asteroids.ts';
import type { SpacecraftGeometry, Triple } from '@/scene/parts/craft.ts';

/** Points along each side of the six faces of a cube, which is then blown up to a ball. */
const POINTS = 84;
/** Slopes look steeper than they are, or a crater would hardly show in marks. */
const STEEPER = 1.7;
/** Lutetia is a little redder than grey (Coradini et al. 2011), and Šteins is one of the palest asteroids. */
const COLORS: Readonly<Record<Asteroid['id'], Triple>> = {
  steins: [0.86, 0.82, 0.76],
  lutetia: [0.68, 0.63, 0.57],
};
const FACES: readonly (readonly [Triple, Triple, Triple])[] = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, 1],
  ],
  [
    [0, 1, 0],
    [-1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ],
  [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
];

/** An asteroid in metres, on its own axes: x through its first meridian, z through its north pole. */
export function asteroidGeometry(asteroid: Asteroid): SpacecraftGeometry {
  const ground = groundOf(asteroid);
  const color = COLORS[asteroid.id];
  const [positions, normals, colors, faces]: number[][] = [[], [], [], []];
  const size = POINTS + 1;
  // One more point on each side, so that slopes at the edges of a face are right.
  const wide = size + 2;
  FACES.forEach(([out, across, up], face) => {
    const grid = Array.from({ length: wide * wide }, (_, k) => {
      const [a, b] = [(k % wide) - 1, Math.floor(k / wide) - 1].map((i) =>
        Math.tan(((i / POINTS) * 2 - 1) * (Math.PI / 4)),
      );
      const towards = out.map((value, i) => value + a * across[i] + b * up[i]) as Vec3;
      return ground(normalize(towards, towards));
    });
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const k = (row + 1) * wide + column + 1;
        const { at, sunk } = grid[k];
        const east = sub([0, 0, 0], grid[k + 1].at, grid[k - 1].at);
        const north = sub([0, 0, 0], grid[k + wide].at, grid[k - wide].at);
        const normal = cross([0, 0, 0], east, north);
        normalize(normal, normal);
        const level = scale([0, 0, 0], at, 1 / length(at));
        // The shape itself stays as it is, and only what is steeper than that is exaggerated.
        const tilt = dot(normal, level);
        const steep = normal.map(
          (value, i) => level[i] * tilt + (value - level[i] * tilt) * STEEPER,
        );
        normalize(steep as Vec3, steep as Vec3);
        const stain = 0.86 + 0.28 * clouds(at[0] * 0.09 + 3, at[1] * 0.09, at[2] * 0.09);
        const grain = 0.96 + 0.08 * chanceAt(row, column, face);
        const shade = stain * grain * (1 - 0.1 * Math.max(-1, Math.min(1, sunk)));
        positions.push(...at.map((value) => value * 1000));
        normals.push(...steep);
        colors.push(...color.map((value) => value * shade));
        if (row === POINTS || column === POINTS) continue;
        const i = face * size * size + row * size + column;
        faces.push(i, i + 1, i + size, i + 1, i + size + 1, i + size);
      }
    }
  });
  const hull = new BufferGeometry();
  hull.setAttribute('position', new Float32BufferAttribute(positions, 3));
  hull.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  hull.setAttribute('color', new Float32BufferAttribute(colors, 3));
  hull.setIndex(faces);
  return { hull, panels: null };
}
