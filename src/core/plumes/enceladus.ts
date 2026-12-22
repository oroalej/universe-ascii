import { DEG } from '@/core/constants.ts';
import geyserTable from '@/core/plumes/geysers.json';
import { escapeSpeed, flightSeconds, type Pull } from '@/core/plumes/ballistics.ts';

export interface Geyser {
  /** As numbered by the authors. */
  id: number;
  /** The long crack, or "tiger stripe", that it comes from. */
  stripe: string;
  /** Degrees; longitude east. */
  lat: number;
  lon: number;
  /** Degrees from straight up, and the way it leans, clockwise from north. */
  zenith: number;
  azimuth: number;
}

/**
 * The table counts longitudes the way the maps of Voyager did. Today's, west of the middle, are 3.5
 * degrees larger (NASA/JPL PIA14937). With that shift the geysers sit right on the cracks of the map in
 * the app.
 */
const MAP_SHIFT = 3.5;

/**
 * All 100 geysers that Cassini's cameras located at the south pole: Porco et al. 2014, AJ 148, 45, as
 * adjusted by Helfenstein & Porco 2015, AJ 150, 96, tables 2 to 5. Two without a known direction are
 * taken to go straight up.
 */
export const geysers: readonly Geyser[] = (
  geyserTable as [number, string, number, number, number | null, number | null][]
).map(([id, stripe, lat, west, zenith, azimuth]) => {
  const lon = -(west + MAP_SHIFT);
  return {
    ...{ id, stripe, lat, lon: lon <= -180 ? lon + 360 : lon },
    ...{ zenith: zenith ?? 0, azimuth: azimuth ?? 0 },
  };
});

/**
 * How much comes out compared with the most, by the angle since Enceladus was closest to Saturn,
 * radians. Tides open the cracks widest on the far side of the orbit. There the plume is about four
 * times as bright, and most of the change happens within 90 degrees of it: Hedman et al. 2013, Nature
 * 500, 182, and arXiv 2305.13489. The curve through that is drawn by hand.
 */
export function geyserActivity(anomaly: number): number {
  const off = Math.acos(Math.min(1, Math.max(-1, -Math.cos(anomaly)))) / DEG;
  return 0.25 + 0.75 * Math.exp(-((off / 45) ** 2));
}

/**
 * Speeds of the grains of ice, as shares of the escape speed. Fewer leave at higher speeds, down to
 * none at the escape speed: arXiv 2305.13489, for 100 to 200 m/s. Slower ones are left out here,
 * because they stay close to the ground, and so are the few that get away.
 */
const SPEEDS = { from: 0.28, to: 0.92 };

/**
 * Speeds for a number of grains that are in flight at the same moment, slowest first. Fast ones stay up
 * for longer, so there are more of them than were thrown out.
 */
export function grainSpeeds(pull: Pull, count: number): number[] {
  const steps = 400;
  const escape = escapeSpeed(pull);
  const speeds: number[] = [];
  const sums: number[] = [];
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const share = SPEEDS.from + ((SPEEDS.to - SPEEDS.from) * (i + 0.5)) / steps;
    sum += (1 - share) * flightSeconds(pull, share * escape);
    speeds.push(share);
    sums.push(sum);
  }
  let at = 0;
  return Array.from({ length: count }, (_, i) => {
    while (sums[at] < (sum * (i + 0.5)) / count) at++;
    return speeds[at];
  });
}
