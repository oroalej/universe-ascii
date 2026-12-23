import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { Machine } from '@/core/trip/machines.ts';
import { ROAD_KM } from '@/core/trip/story.ts';
import { FAR_KM, kmText } from '@/core/trip/telling.ts';

/** All of the trip on the scale of a marble: the Earth is one centimetre wide. */

const [earth, moon, sun, jupiter] = ['earth', 'moon', 'sun', 'jupiter'].map(
  (id) => 2 * bodyById(id)!.radius.mean,
);
/** Metres in the model for each km. */
const SCALE = 0.01 / earth;

const figures = (value: number, digits: number): string =>
  Number(value.toPrecision(digits)).toLocaleString('en-US');
/** "2.7 mm", "32 cm", "1.09 m", "117 m", "3.4 km" */
export function modelText(km: number): string {
  const metres = km * SCALE;
  if (metres < 0.00995) return `${figures(metres * 1000, 2)} mm`;
  if (metres < 0.995) return `${figures(metres * 100, 2)} cm`;
  return metres < 999.5 ? `${figures(metres, 3)} m` : kmText(metres / 1000);
}

/** Things at their distance from the marble, with their width where it matters. */
export const marbles: readonly (readonly [name: string, place: string])[] = [
  ['The Earth', `${modelText(earth)} wide`],
  ['The Moon', `${modelText(moon)} wide, ${modelText(ROAD_KM.moon)} away`],
  ['The Sun', `${modelText(sun)} wide, ${modelText(AU_KM)} away`],
  ['Mars', `${modelText(ROAD_KM.mars)} away`],
  ['Jupiter', `${modelText(jupiter)} wide, ${modelText(ROAD_KM.jupiter)} away`],
  ['Neptune', `${modelText(ROAD_KM.neptune)} away`],
  ['The edge', `${modelText(ROAD_KM.edge)} away`],
  ['The next star', `${modelText(FAR_KM.star)} away`],
];
/** How often the real Earth would fit between the marble and the next star. */
export const EARTHS_TO_STAR = (FAR_KM.star * SCALE) / 1000 / earth;

/** How far something gets on that scale in a time that suits it: "54 cm an hour". */
export function modelSpeed(kms: number): string {
  const hour = kms * 3600;
  if (hour * SCALE > 800) return `${modelText(kms)} a second`;
  return hour * SCALE < 0.001 ? `${modelText(24 * hour)} a day` : `${modelText(hour)} an hour`;
}
export const marblePace = ({ speed }: Machine): string => modelSpeed(speed);
export const marbleLight = modelSpeed(SPEED_OF_LIGHT_KMS);
