import { calendarToTdb } from '@/core/time/index.ts';

export interface DarkPlume {
  id: string;
  name: string;
  /** Degrees; longitude east. */
  lat: number;
  lon: number;
}

/**
 * The two geysers on Triton that are certain: Kirk et al. 1995, in Hofgartner et al. 2022, Icarus 375,
 * 114835, arXiv 2112.04627.
 */
export const darkPlumes: readonly DarkPlume[] = [
  { id: 'mahilani', name: 'Mahilani', lat: -49, lon: 2 },
  { id: 'hili', name: 'Hili', lat: -57, lon: 28 },
];

/**
 * They rise straight up as columns of tens of metres to a kilometre in radius, and at this height the
 * wind takes them along: Soderblom et al. 1990, Science 250, 410. One cloud grew from 90 to over 150 km
 * in 90 minutes, which makes a wind of 15 m/s to the west: Zhang 2024, arXiv 2410.04595.
 */
export const COLUMN_KM = { height: 8, radius: 1 };
export const CLOUD_KM = 150;
export const WIND_KMS = 0.015;

/** Voyager 2 flew past, the only visit so far. */
export const VOYAGER_2 = calendarToTdb(1989, 8, 25, 4);
/** An eruption lasts a year or more: Soderblom et al. 1990. */
const LASTS_DAYS = 365;

export type TritonState = 'seen' | 'possible' | 'unlikely';

/**
 * What is known about the geysers on a date. Sunlight that warms the ice from below may drive them, and
 * then they need the summer of the south, when the Sun stands south of the equator.
 * @param sunLatitude where the Sun is overhead, degrees
 */
export function tritonState(tdb: number, sunLatitude: number): TritonState {
  if (Math.abs(tdb - VOYAGER_2) < LASTS_DAYS) return 'seen';
  return sunLatitude < -5 ? 'possible' : 'unlikely';
}
