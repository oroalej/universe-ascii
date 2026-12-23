/** Smooth random hills in three dimensions, always the same: value noise from 0 to 1. */
function hills(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let [u, v, w] = [x - i, y - j, z - k];
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  w *= w * (3 - 2 * w);
  const row = (b: number, c: number): number => {
    const start = chanceAt(i, b, c);
    return start + (chanceAt(i + 1, b, c) - start) * u;
  };
  const face = (c: number): number => {
    const start = row(j, c);
    return start + (row(j + 1, c) - start) * v;
  };
  const start = face(k);
  return start + (face(k + 1) - start) * w;
}

/** A number from 0 to 1 that looks random, and is always the same for the same whole numbers. */
export function chanceAt(i: number, j: number, k = 0): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Hills with smaller hills on them, 0 to 1 with a mean of one half. */
export const clouds = (x: number, y: number, z: number): number =>
  0.53 * hills(x, y, z) +
  0.27 * hills(2.03 * x + 17.1, 2.03 * y + 5.3, 2.03 * z) +
  0.13 * hills(4.1 * x, 4.1 * y + 31.7, 4.1 * z + 11.9) +
  0.07 * hills(8.3 * x + 3.7, 8.3 * y, 8.3 * z + 23.1);

/** Thin threads where the hills cross their middle height, 0 to 1. */
export function threads(x: number, y: number, z: number): number {
  const fold = (value: number): number => 1 - Math.abs(2 * value - 1);
  const large = fold(hills(x, y, z));
  const small = fold(hills(2.1 * x + 9.2, 2.1 * y + 1.7, 2.1 * z + 5.5));
  return large ** 5 * (0.45 + 0.55 * small) + 0.4 * small ** 6;
}

/** Small seeded generator (mulberry32), so that made-up details look the same on every visit. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random direction, the same number of times into every part of the sky. */
export function randomDirection(random: () => number): [number, number, number] {
  const height = 2 * random() - 1;
  const turn = 2 * Math.PI * random();
  const flat = Math.sqrt(1 - height * height);
  return [flat * Math.cos(turn), flat * Math.sin(turn), height];
}
