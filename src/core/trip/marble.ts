import { bodyById } from '@/core/bodies/index.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { DISTANCE as MOON_AWAY } from '@/core/moon/drift.ts';
import { figures } from '@/core/reach/words.ts';
import { isFar } from '@/core/trip/goals.ts';
import type { Machine } from '@/core/trip/machines.ts';
import { kmOf } from '@/core/trip/telling.ts';
import { kmText } from '@/core/trip/units.ts';
import type { Way } from '@/core/trip/way.ts';

/** A trip on the scale of a marble: the Earth is one centimetre wide. */

const widthOf = (id: string): number => 2 * bodyById(id)!.radius.mean;
/** Metres in the model for each km. */
const SCALE = 0.01 / widthOf('earth');

/** "2.7 mm", "32 cm", "1.09 m", "117 m", "3.4 km" */
export function modelText(km: number): string {
  const metres = km * SCALE;
  if (metres < 0.00995) return `${figures(metres * 1000, 2)} mm`;
  if (metres < 0.995) return `${figures(metres * 100, 2)} cm`;
  return metres < 999.5 ? `${figures(metres, 3)} m` : kmText(metres / 1000);
}

type Row = readonly [name: string, place: string];
/** The marble, the Moon and the goal, with how wide they are and how far away. */
export function marblesTo(way: Way): Row[] {
  const { id, name } = way.goal;
  const rows: Row[] = [
    ['The Earth', `${modelText(widthOf('earth'))} wide`],
    ['The Moon', `${modelText(widthOf('moon'))} wide, ${modelText(MOON_AWAY)} away`],
  ];
  if (id === 'moon') return rows;
  const far = modelText(kmOf(way));
  const away = way.coast ? `after ${far}` : `${far} away`;
  return [...rows, [name, isFar(id) ? away : `${modelText(widthOf(id))} wide, ${away}`]];
}

/** How far something gets on that scale in a time that suits it: "54 cm an hour". */
function modelSpeed(kms: number): string {
  const hour = kms * 3600;
  if (hour * SCALE > 800) return `${modelText(kms)} a second`;
  return hour * SCALE < 0.001 ? `${modelText(24 * hour)} a day` : `${modelText(hour)} an hour`;
}
export const marblePace = ({ speed }: Machine): string => modelSpeed(speed);
export const marbleLight = modelSpeed(SPEED_OF_LIGHT_KMS);
