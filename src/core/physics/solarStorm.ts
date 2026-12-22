import { AU_KM, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * What the Sun threw out from 8 to 15 May 2024, before and during the strongest storm at the Earth in
 * 20 years. Flares and clouds: Hayakawa et al. 2025, ApJ, doi 10.3847/1538-4357/ad9335, tables 1 and 2
 * (GOES, SOHO/LASCO). Shapes of its clouds in space: Soni et al. 2026, arXiv 2603.00335, table 1.
 */
export interface RecordedEruption {
  /**
   * Start and peak of the flare in X-rays, or start of the eruption, TDB at the Sun. Null where the
   * tables leave it out; at least one of them is known.
   */
  start: number | null;
  peak: number | null;
  /** GOES class; null for an eruption without a flare. */
  flare: string | null;
  /** Degrees north of the Sun's equator, and west of the middle of the disc as seen from the Earth. */
  north: number;
  west: number;
  cloud: RecordedCloud | null;
}

export interface RecordedCloud {
  /** When it came out from behind the disc in the middle of the LASCO C2 camera, TDB at the Sun. */
  seen: number;
  /** In the plane of the sky, km/s. A cloud that comes towards us is faster than that. */
  speed: number;
  /**
   * Width on the sky, degrees. 360 is a ring all around the Sun: it comes towards us or away. Null
   * where only the shape is known.
   */
  width: number | null;
  shape: MeasuredShape | null;
  /** Nothing slowed it down on its way. */
  unhindered: boolean;
}

/** Fit of a croissant to pictures from two directions. Angles in degrees. */
export interface MeasuredShape {
  north: number;
  west: number;
  /** Of its long side to the equator, counterclockwise. */
  tilt: number;
  /** Between the middle and the axis of a leg. */
  halfAngle: number;
  /** Radius of the tube compared with the distance from the Sun. */
  ratio: number;
}

/** The light of an eruption needs over eight minutes to the clocks on the Earth. */
const LIGHT_DAYS = AU_KM / SPEED_OF_LIGHT_KMS / SECONDS_PER_DAY;
const at = (day: number, time: string): number => {
  const [hour, minute] = time.split(':').map(Number);
  return calendarToTdb(2024, 5, day, hour, minute) - LIGHT_DAYS;
};

/** From the first to the last day on record, TDB. */
export const STORM = { start: calendarToTdb(2024, 5, 8), end: calendarToTdb(2024, 5, 16) };

type Row = [
  ...[day: number, start: string | null, peak: string | null, flare: string | null],
  ...[north: number, west: number],
  cloud?: [seen: string, speed: number, width: number | null, shape?: Shape],
];
type Shape = [north: number, west: number, tilt: number, halfAngle: number, ratio: number];

/**
 * The shock that began the storm reached the Earth on 10 May at 17:05 UTC. The cloud that brought it
 * had swept up three others and kept its speed: without any drag it arrives an hour late.
 */
const FIRST_TO_ARRIVE = '22:36';

const rows: readonly Row[] = [
  [8, '02:16', null, 'M3.4', -17, 4, ['02:24', 358, 169, [-20, 15, -33.8, 29, 0.32]]],
  [8, '04:37', '05:09', 'X1.0', -22, 11, ['05:36', 530, 360, [-20, 14, -42, 29, 0.32]]],
  [8, '11:26', null, 'M8.7', -20, 17, ['12:24', 677, 360, [-18, 5, -26.7, 40, 0.87]]],
  // A filament in the north. Its place and speed are from the second paper, its start is an estimate.
  [8, '17:30', null, null, 16, -41, ['19:24', 450, null, [11, -50, 87.9, 46, 0.18]]],
  [8, '21:08', '21:40', 'X1.0', -20, 17, ['22:36', 952, 360, [-13, 15, -30, 29, 0.4]]],
  [9, '08:45', '09:13', 'X2.2', -20, 25, ['09:24', 1280, 360, [-8, 18, -35, 26, 0.53]]],
  [9, '11:52', null, 'M3.1', -16, 40, ['12:24', 563, 53]],
  [9, '17:23', '17:44', 'X1.1', -14, 28, ['19:18', 1024, 360, [-8, 30, -5, 20, 0.56]]],
  [10, '06:27', '06:54', 'X3.9', -17, 34, ['07:12', 953, 360, [-11, 25.4, 58, 28, 0.62]]],
  [11, '01:10', '01:23', 'X5.8', -15, 45, ['01:36', 1614, 360, [-15.2, 33.8, 63, 38, 0.92]]],
  [11, null, '11:44', 'X1.5', -19, 60],
  [11, '14:46', null, 'M8.8', -15, 49, ['16:12', 846, 93]],
  [12, null, '16:26', 'X1.0', -20, 75],
  [13, '08:48', null, 'M6.6', -20, 81, ['09:12', 1690, 360]],
  [14, '01:23', null, 'M2.6', -17, 88, ['01:48', 331, 63]],
  [14, '02:03', '02:09', 'X1.7', -17, 88, ['02:24', 805, 172]],
  [14, '12:40', '12:55', 'X1.2', -17, 92, ['13:00', 749, 78]],
  [14, '16:46', '16:51', 'X8.7', -18, 96, ['17:00', 2010, 360]],
  [15, '08:13', '08:37', 'X3.5', -18, 98, ['08:36', 1648, 360]],
  // The table only says "west limb" for these two. They are where the Sun's turn had taken the spots.
  [15, '09:47', null, 'M3.6', -18, 99, ['10:48', 1024, 194]],
  [15, '20:30', null, 'C5.2', -18, 105, ['21:18', 1355, 360]],
];

export const recordedEruptions: readonly RecordedEruption[] = rows.map(
  ([day, start, peak, flare, north, west, cloud]) => ({
    start: start === null ? null : at(day, start),
    peak: peak === null ? null : at(day, peak),
    ...{ flare, north, west },
    cloud: cloud
      ? {
          ...{ seen: at(day, cloud[0]), speed: cloud[1], width: cloud[2] },
          unhindered: cloud[0] === FIRST_TO_ARRIVE,
          shape: cloud[3]
            ? {
                ...{ north: cloud[3][0], west: cloud[3][1], tilt: cloud[3][2] },
                ...{ halfAngle: cloud[3][3], ratio: cloud[3][4] },
              }
            : null,
        }
      : null,
  }),
);
