import { chanceAt } from '@/core/math/noise.ts';

/**
 * The land around Huygens on Titan: bright hills to the north, whose dark river beds branch up to four times, and a dark
 * plain in front of them, on which it stands. That is what its pictures show (Soderblom et al. 2007, "Topography and
 * geomorphology of the Huygens landing site on Titan"; ESA, "Revealing Titan's rugged surface"). Where each river runs
 * is a sketch.
 */

/** Width of the map, km, with Huygens in its middle, and its size in points. */
export const RIVER_MAP = { across: 22, size: 1024 } as const;

/** How far north of Huygens the hills begin, so many km to the east: waves with a height, a pace and a phase. */
const SHORE = 3.4;
const BAYS = [
  [0.9, 0.42, 1],
  [0.3, 1.13, 2.2],
  [0.1, 2.9, 0.4],
] as const;
export const shoreAt = (east: number): number =>
  BAYS.reduce((sum, [high, pace, phase]) => sum + high * Math.sin(east * pace + phase), SHORE);
/** The same for a shader. */
export const shoreGlsl = `(${SHORE.toFixed(1)} + ${BAYS.map(
  ([high, pace, phase]) =>
    `${high.toFixed(2)} * sin(east * ${pace.toFixed(2)} + ${phase.toFixed(1)})`,
).join(' + ')})`;

interface River {
  east: number;
  north: number;
  /** Direction in which it goes up into the hills, radians from north over east. */
  way: number;
  /** Half its width, km. */
  half: number;
  /** How long it still gets, km. */
  left: number;
  order: number;
}

/** How deep in a river bed each place of the map is, 0 to 255. Rows go north. */
export function drawRivers(): Uint8Array<ArrayBuffer> {
  const { across, size } = RIVER_MAP;
  const map = new Uint8Array(size * size);
  const perKm = size / across;
  const dig = (east: number, north: number, half: number): void => {
    const reach = Math.max(1.6, half * perKm * 1.5);
    const [x, y] = [(east + across / 2) * perKm, (north + across / 2) * perKm];
    const last = size - 1;
    for (let j = Math.max(0, Math.ceil(y - reach)); j <= Math.min(last, y + reach); j++) {
      for (let i = Math.max(0, Math.ceil(x - reach)); i <= Math.min(last, x + reach); i++) {
        const away = Math.hypot(i - x, j - y) / reach;
        const deep = 255 * Math.min(1, 1.6 * (1 - away));
        if (deep > map[j * size + i]) map[j * size + i] = deep;
      }
    }
  };
  const deepAt = (east: number, north: number): boolean => {
    const [x, y] = [east, north].map((value) => Math.round((value + across / 2) * perKm));
    return map[y * size + x] > 0;
  };
  const open: River[] = Array.from({ length: 9 }, (_, i) => {
    const east = -9.8 + 2.3 * i + 1.1 * chanceAt(i, 80);
    return {
      ...{ east, north: shoreAt(east) - 0.5, way: 0.5 * (chanceAt(i, 81) - 0.5) },
      ...{ half: 0.055 + 0.03 * chanceAt(i, 82), left: 5.5 + 3 * chanceAt(i, 83), order: 4 },
    };
  });
  const step = 0.02;
  for (let k = 0; k < open.length && k < 700; k++) {
    let { east, north, way, half, left } = open[k];
    const { order } = open[k];
    let next = 0.35 + 0.5 * chanceAt(k, 84);
    for (let i = 0; left > 0 && north < across / 2; i++) {
      // Rivers run into each other, and never cross.
      const ahead = half + 0.07;
      if (i > 9 && deepAt(east + Math.sin(way) * ahead, north + Math.cos(way) * ahead)) break;
      dig(east, north, half);
      way += 0.3 * (chanceAt(i >> 2, 85, k) - 0.5) - 0.012 * way;
      east += Math.sin(way) * step;
      north += Math.cos(way) * step;
      left -= step;
      half = Math.max(0.011, half - step * 0.006);
      next -= step;
      if (next > 0 || order === 1) continue;
      next = 0.22 + 0.5 * chanceAt(i, 86, k);
      const side = chanceAt(i, 87, k) < 0.5 ? -1 : 1;
      open.push({
        ...{ east, north, way: way + side * (0.65 + 0.45 * chanceAt(i, 88, k)) },
        ...{ half: half * 0.62, order: order - 1 },
        left: Math.min(left, (0.35 + 1.3 * chanceAt(i, 89, k)) * (order - 1) * 0.75),
      });
    }
  }
  return map;
}
