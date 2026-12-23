import { CUBE_PASSES } from '@/core/collisions/dart.ts';
import { DEG } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

/** What the impact of DART throws out, and when. Seconds count from the impact, lengths are in metres. */

/**
 * The cone of debris: an axis towards right ascension 141 and declination 20.2 degrees, and an opening of 133 by 95
 * degrees, wide from north to south on Dimorphos (Hirabayashi et al. 2025).
 */
export const CONE = {
  axis: apply([0, 0, 0], ICRF_TO_ECLIPTIC, [
    Math.cos(20.2 * DEG) * Math.cos(141 * DEG),
    Math.cos(20.2 * DEG) * Math.sin(141 * DEG),
    Math.sin(20.2 * DEG),
  ] as Vec3),
  half: [66.65 * DEG, 47.4 * DEG],
} as const;

/**
 * How fast the front of the bright part moves, m/s. The first debris left with up to 500 m/s, and what LICIACube saw as
 * streams after three minutes with 20 to 75 m/s (Dotto et al. 2024, Deshapriya et al. 2026).
 */
export const frontSpeed = (since: number): number => 500 * (1 + since / 8) ** -0.6;

/** Share of the crater that is there. */
export const craterAt = (since: number): number =>
  since <= 0 ? 0 : ramp(Math.log10(since), 1.3, 3.1) ** 1.4;

/** Temperature and strength of the glow of the vapour. Nobody measured it: a sketch. */
export const vapourAt = (since: number) => ({
  kelvin: 1900 + 7000 / (1 + since / 0.0035),
  strength: since < 0 ? 0 : 1 / (1 + since / 0.02),
});

/** The Sun pulls with 5.93 mm/s2 at the Earth. Dimorphos was 1.046 au away from it. */
export const SUN_PULL = 5.93e-3 / 1.046 ** 2;
/** Its light pushes a grain by this share of its pull, for each millionth of a metre of radius: Li et al. 2023, at 3500 kg/m3. */
const PUSH = 0.163;

/** Grains of dust in the hours and weeks after the impact: direction and speed, push of the sunlight, and a number. */
export function dustFlights(count: number, random: () => number) {
  const flights = new Float32Array(4 * count);
  const grains = new Float32Array(2 * count);
  /** Uneven waves around the cone. */
  const waves = (many: readonly number[]) => {
    const parts = many.map((k) => ({ k, high: 0.5 + random(), from: 2 * Math.PI * random() }));
    const all = parts.reduce((sum, { high }) => sum + high, 0);
    return (turn: number) =>
      parts.reduce((sum, { k, high, from }) => sum + high * Math.sin(k * turn + from), 0) / all;
  };
  const [bunches, edge, reach] = [
    [5, 8, 13, 19, 31],
    [2, 3, 7, 12, 23],
    [3, 5, 9, 17, 26],
  ].map(waves);
  for (let i = 0; i < count; i++) {
    // Equal light for every power of ten of the size, from a thousandth of a millimetre to three centimetres.
    const micrometres = 10 ** (4.5 * random());
    const slow = random() < 0.52;
    // Two kinds: the quick cone (Moreno et al. 2023), and slow dust that forms the tail (Kim & Jewitt 2023).
    const speed = slow
      ? (0.2 + 2.6 / Math.sqrt(micrometres)) * 10 ** (0.9 * (random() + random() + random() - 1.5))
      : (225 / Math.sqrt(micrometres)) * 10 ** (0.9 * random() - 0.75);
    const turn = 2 * Math.PI * random();
    // Streams of uneven width, length and height.
    const around = turn + 0.16 * bunches(turn);
    const half =
      (CONE.half[1] + (CONE.half[0] - CONE.half[1]) * Math.cos(around) ** 2) *
      (slow ? Math.sqrt(random()) * 1.25 : 0.8 + 0.4 * random() + 0.3 * edge(around));
    flights.set(
      [
        Math.cos(around) * Math.sin(half),
        Math.sin(around) * Math.sin(half),
        Math.cos(half),
        speed * 2 ** (1.4 * reach(around)),
      ],
      4 * i,
    );
    grains.set([PUSH / micrometres, random()], 2 * i);
  }
  return { flights, grains };
}

/** Whether LICIACube is near enough to be drawn. */
export const cubeIsNear = (since: number): boolean => Math.abs(since - CUBE_PASSES) < 400;
