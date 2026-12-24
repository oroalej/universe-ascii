import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { formatUtc, MONTHS } from '@/core/time/index.ts';

/** Two figures are enough while everything runs. */
const two = (value: number): string => Number(value.toPrecision(2)).toLocaleString('en-US');

/** How far it is from the top to the bottom of the picture, at the distance of what is in the middle. */
export function pictureHeight(distance: number): string {
  const height = 2 * Math.tan((FIELD_OF_VIEW * DEG) / 2) * distance;
  const size =
    height > 1e6 * LIGHT_YEAR_KM
      ? `${two(height / LIGHT_YEAR_KM / 1e6)} million light-years`
      : height > 0.8 * LIGHT_YEAR_KM
        ? `${two(height / LIGHT_YEAR_KM)} light-years`
        : `${two(height / AU_KM)} Earth-Sun distances`;
  return `The picture is ${size} high`;
}

/** What time it is in the story: years before its end, or the date once the planets are in view. */
export function whenShown({ voyage }: Simulation): string {
  const { years } = voyage;
  if (years < -999_500) return `${Math.round(-years / 1e6)} million years ago`;
  if (years < -30) return `${two(-years)} years ago`;
  const [year, month, day] = formatUtc(voyage.tdb).slice(0, 10).split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
