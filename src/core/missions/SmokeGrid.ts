import type { Vec3 } from '@/core/math/vec3.ts';

/** Cells upwards, to the east and to the north. */
export const SMOKE_CELLS = [24, 36, 84] as const;

/** Where the cells are: upwards, to the east and to the north, m. */
export interface SmokeBox {
  /** The lowest, most western and most southern corner, from the middle of the launch pad. */
  from: Readonly<Vec3>;
  to: Readonly<Vec3>;
  /** Sizes of a cell. */
  cell: Readonly<Vec3>;
}

export const smokeBox = (from: Readonly<Vec3>, cell: Readonly<Vec3>): SmokeBox => ({
  ...{ from, cell },
  to: SMOKE_CELLS.map((n, k) => from[k] + n * cell[k]) as Vec3,
});

/** The lowest, most western and most southern corner of the box around a launch pad, m from its middle. */
export const SMOKE_FROM: Readonly<Vec3> = [-14, -156, -336];
export const PAD_BOX = smokeBox(SMOKE_FROM, [8, 8, 8]);

const [UP, EAST, NORTH] = SMOKE_CELLS;
const COUNT = UP * EAST * NORTH;
/** From one cell to its neighbour in each direction. */
const STRIDES = [1, UP, UP * EAST] as const;
/** What is smaller than so many cells is spread over a whole one. */
const SMALLEST = 1.1;
/** The fastest that a cloud can move in the numbers of a cell, m/s. */
export const SMOKE_FASTEST = 90;
/** How much light 8 m of full cells take away, on the way from the Sun and from the sky. */
const SHADES = { sun: 0.8, sky: 0.45 };
/** Numbers added up in each cell: how dense it is, its share of dark smoke, its glow and how fast it moves. */
const SUMS = 6;

/** A ball of smoke or steam: places in m and speeds in m/s, upwards, to the east and to the north. */
export interface SmokePuff {
  place: Readonly<Vec3>;
  flow: Readonly<Vec3>;
  radius: number;
  /** From 0 to 1, like the two below. */
  density: number;
  /** Dark smoke against white steam. */
  smoke: number;
  heat: number;
}

const byteOf = (value: number): number => Math.max(0, Math.min(255, Math.round(255 * value)));

/**
 * The clouds at a launch pad as a box of cells, for a shader that looks through it. Many balls flow into one cloud
 * here, and each cell also knows how much light still gets there. Cells are only good for the large shapes: the
 * billows come from the shader.
 */
export class SmokeGrid {
  /** For each cell: how dense, how much sunlight and light of the sky gets there, and the share of dark smoke. */
  readonly cells = new Uint8Array(4 * COUNT);
  /** For each cell: how fast it moves upwards, to the east and to the north, and how much it glows. */
  readonly flow = new Uint8Array(4 * COUNT);
  private readonly sums = new Float32Array(SUMS * COUNT);
  private readonly dense = new Float32Array(COUNT);
  private readonly light = new Float32Array(COUNT);
  /** What is left of the light behind each cell. */
  private readonly through = new Float32Array(COUNT);
  private box = PAD_BOX;

  clear(box = PAD_BOX): void {
    this.sums.fill(0);
    this.box = box;
  }

  add({ place, flow, radius, density, smoke, heat }: SmokePuff): void {
    const { sums } = this;
    const { from, cell: size } = this.box;
    const at = place.map((value, k) => (value - from[k]) / size[k] - 0.5);
    const reach = size.map((one) => 1.3 * Math.max(radius / one, SMALLEST));
    let strength = 1.7 * density;
    for (const one of size) strength *= Math.min(1, radius / one / SMALLEST) ** (2 / 3);
    const low = at.map((value, k) => Math.max(1, Math.ceil(value - reach[k])));
    const high = at.map((value, k) => Math.min(SMOKE_CELLS[k] - 2, Math.floor(value + reach[k])));
    for (let n = low[2]; n <= high[2]; n++) {
      const north = ((n - at[2]) / reach[2]) ** 2;
      for (let e = low[1]; e <= high[1]; e++) {
        const level = north + ((e - at[1]) / reach[1]) ** 2;
        const row = n * STRIDES[2] + e * STRIDES[1];
        for (let u = low[0]; u <= high[0]; u++) {
          const inside = 1 - level - ((u - at[0]) / reach[0]) ** 2;
          if (inside <= 0) continue;
          const share = strength * inside * inside;
          const cell = SUMS * (row + u);
          sums[cell] += share;
          sums[cell + 1] += share * smoke;
          sums[cell + 2] += share * heat;
          sums[cell + 3] += share * flow[0];
          sums[cell + 4] += share * flow[1];
          sums[cell + 5] += share * flow[2];
        }
      }
    }
  }

  /** Works out the light in the clouds, and fills the numbers for the shader. */
  finish(sun: Readonly<Vec3>): void {
    const { sums, dense, light, cells, flow } = this;
    for (let i = 0; i < COUNT; i++) dense[i] = 1 - Math.exp(-sums[SUMS * i]);
    this.shine(sun, SHADES.sun, 0);
    for (let i = 0; i < COUNT; i++) cells[4 * i + 1] = 255 * light[i];
    this.shine([1, 0, 0], SHADES.sky, 0.8);
    for (let i = 0; i < COUNT; i++) {
      const [sum, at] = [sums[SUMS * i], SUMS * i];
      cells[4 * i] = 255 * dense[i];
      cells[4 * i + 2] = 255 * light[i];
      const share = sum > 1e-6 ? 1 / sum : 0;
      cells[4 * i + 3] = byteOf(sums[at + 1] * share);
      for (let k = 0; k < 3; k++) {
        flow[4 * i + k] = byteOf(0.5 + (0.5 * sums[at + 3 + k] * share) / SMOKE_FASTEST);
      }
      flow[4 * i + 3] = byteOf(sums[at + 2] * share);
    }
  }

  /**
   * Lets light fall through the box, layer by layer from the side where it comes from.
   * @param blur how much of it comes from around that direction, 0 to 1
   */
  private shine(from: Readonly<Vec3>, takes: number, blur: number): void {
    const { dense, light, through } = this;
    const { cell: size } = this.box;
    // Counted in cells.
    const way = from.map((value, k) => value / size[k]);
    const sizes = way.map(Math.abs);
    const main = sizes.indexOf(Math.max(...sizes));
    const [a, b] = [0, 1, 2].filter((axis) => axis !== main);
    const side = Math.sign(way[main]) || 1;
    const [leanA, leanB] = [way[a] / sizes[main], way[b] / sizes[main]];
    const [cellsA, cellsB, layers] = [SMOKE_CELLS[a], SMOKE_CELLS[b], SMOKE_CELLS[main]];
    const [strideA, strideB, stride] = [STRIDES[a], STRIDES[b], STRIDES[main]];
    const [wholeA, wholeB] = [Math.floor(leanA), Math.floor(leanB)];
    const [partA, partB] = [leanA - wholeA, leanB - wholeB];
    const passed = (Math.hypot(...from) / sizes[main] / 8) * takes;
    // Nothing takes light away outside the box.
    const read = (layer: number, i: number, j: number): number =>
      i < 0 || j < 0 || i >= cellsA || j >= cellsB
        ? 1
        : through[layer * stride + i * strideA + j * strideB];
    for (let step = 0; step < layers; step++) {
      const layer = side > 0 ? layers - 1 - step : step;
      const next = layer + side;
      for (let j = 0; j < cellsB; j++) {
        for (let i = 0; i < cellsA; i++) {
          let gets = 1;
          if (step > 0 && blur > 0) {
            const around =
              read(next, i - 1, j) +
              read(next, i + 1, j) +
              read(next, i, j - 1) +
              read(next, i, j + 1);
            gets = (1 - blur) * read(next, i, j) + (blur / 4) * around;
          } else if (step > 0) {
            const [x, y] = [i + wholeA, j + wholeB];
            gets =
              (read(next, x, y) * (1 - partA) + read(next, x + 1, y) * partA) * (1 - partB) +
              (read(next, x, y + 1) * (1 - partA) + read(next, x + 1, y + 1) * partA) * partB;
          }
          const cell = layer * stride + i * strideA + j * strideB;
          light[cell] = gets;
          through[cell] = gets * Math.exp(-passed * dense[cell]);
        }
      }
    }
  }
}
