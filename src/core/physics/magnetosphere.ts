import { SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { type Wind, windAtEarth, WIND_SPEED } from '@/core/physics/solarWind.ts';

/** Lengths here are in equatorial radii of the Earth. */
export const EARTH_RADIUS_KM = 6378.137;

/** An ordinary day at the Earth: pressure in nPa, north-south magnetic field in nT. */
export const QUIET_WIND = { speed: WIND_SPEED, pressure: 2, fieldNorth: 0, machNumber: 8 };

export interface Magnetopause {
  /** Distance towards where the wind comes from. */
  nose: number;
  /** How far it opens towards the tail. */
  flare: number;
}

/**
 * Edge of the Earth's magnetic field, where it holds off the solar wind. Shue et al. 1998, JGR 103,
 * 17691, fitted to crossings by satellites.
 */
export function magnetopause({
  pressure,
  fieldNorth,
}: Pick<Wind, 'pressure' | 'fieldNorth'>): Magnetopause {
  return {
    nose: (10.22 + 1.29 * Math.tanh(0.184 * (fieldNorth + 8.14))) * pressure ** (-1 / 6.6),
    flare: (0.58 - 0.007 * fieldNorth) * (1 + 0.024 * Math.log(pressure)),
  };
}

const quiet = magnetopause(QUIET_WIND);
export const MAGNETOPAUSE_NOSE = quiet.nose;
export const MAGNETOPAUSE_FLARE = quiet.flare;

/**
 * Distance of the edge in a direction, for the Earth on a quiet day unless told otherwise.
 * @param angle from the direction the wind comes from, radians
 */
export const magnetopauseAt = (angle: number, { nose, flare }: Magnetopause = quiet): number =>
  nose * (2 / (1 + Math.cos(angle))) ** flare;

/** Distance to the front of the bow shock: Farris & Russell 1994, JGR 99, 17681. */
export const BOW_SHOCK_NOSE = (() => {
  const gamma = 5 / 3;
  const m2 = QUIET_WIND.machNumber ** 2;
  return quiet.nose * (1 + (1.1 * ((gamma - 1) * m2 + 2)) / ((gamma + 1) * (m2 - 1)));
})();

/** Distance of the bow shock from the axis, at `x` towards the Sun. Same source. */
export function bowShockAt(x: number): number {
  const behind = x - BOW_SHOCK_NOSE;
  return Math.sqrt(Math.max(0, 0.04 * behind * behind - 45.3 * behind));
}

/** The shield at one moment. It answers to the wind within minutes, so it always fits it. */
export interface Shield extends Magnetopause {
  /** Size of both edges compared with a quiet day. */
  size: number;
  /** Height of the waves on the magnetopause, from the middle to a crest, where `WAVES` was measured. */
  waves: number;
}

/**
 * How well waves can grow, up to 1. They are there 35% of the time while the wind's field points north,
 * and 10% while it points south (Kavosi & Raeder 2015, Nature Communications 6, 7019).
 */
export const calmness = ({ fieldNorth }: Pick<Wind, 'fieldNorth'>): number =>
  0.29 + 0.71 * (0.5 + 0.5 * Math.tanh(fieldNorth / 1.5));

export function shieldAt(tdb: number): Shield {
  const wind = windAtEarth(tdb);
  const { nose, flare } = magnetopause(wind);
  return { nose, flare, size: nose / quiet.nose, waves: WAVES.height * calmness(wind) };
}

/** Waves on the edge of a magnetic field. Lengths in radii of the planet. */
export interface Waves {
  periodSeconds: number;
  /** From the middle to a crest, where they were measured. */
  height: number;
  /** Height on the morning side, compared with the evening side. */
  morning: number;
  /** Distances along the edge from the front, and the lengths of a wave there. */
  start: { run: number; length: number };
  measured: { run: number; length: number };
}

/**
 * Waves that the wind raises on the flanks as it blows past, like on water. Hasegawa 2012 (arXiv
 * 2409.05262) for the waves that the Cluster satellites met on 20 November 2001: one every 200 s,
 * 40,000 km long, with vortices about one Earth radius wide. On another day they were 3.4 Earth
 * radii long (Owen et al. 2004, Ann. Geophys. 22, 971). They get longer on the way down the tail
 * (Lin et al. 2014, JGR 119, 7485). How fast they grow there is an estimate, and so is where each
 * crest is.
 */
export const WAVES: Waves = {
  periodSeconds: 200,
  height: 0.5,
  morning: 1,
  start: { run: 14, length: 3.4 },
  measured: { run: 24, length: 40_000 / EARTH_RADIUS_KM },
};

/** Crests that have passed between the start of the waves and a place on the edge. */
export function wavesUntil(run: number, { start, measured }: Waves = WAVES): number {
  if (start.length === measured.length) return Math.max(0, run - start.run) / start.length;
  const growth = (measured.length - start.length) / (measured.run - start.run);
  return Math.log(1 + (growth * Math.max(0, run - start.run)) / start.length) / growth;
}

/** Height of the waves at a place, compared with where they were measured. */
export const waveGrowth = (run: number, { start, measured }: Waves = WAVES): number =>
  Math.min(2, Math.max(0, (run - start.run) / (measured.run - start.run)));

/** Phase of the waves at a time counted in days, radians. */
export const wavePhase = (days: number, { periodSeconds }: Waves = WAVES): number =>
  (TAU * days * SECONDS_PER_DAY) / periodSeconds;

/**
 * Unit vector towards where the solar wind seems to come from. The Earth runs across it at 30 km/s,
 * which tilts the wind by about four degrees, like rain on a moving car.
 * @param fromSun unit vector from the Sun to the planet
 * @param velocity of the planet around the Sun, km/s
 * @param swing the way the wind itself blows; the whole shield turns with it like a windsock, most
 * of the way within a quarter of an hour (Sergeev et al. 2008, Ann. Geophys. 26, 2395)
 */
export function windwardOf(
  fromSun: Readonly<Vec3>,
  velocity: Readonly<Vec3>,
  swing: Pick<Wind, 'longitude' | 'latitude'> = { longitude: 0, latitude: 0 },
): Vec3 {
  const { speed } = QUIET_WIND;
  const north = normalize([0, 0, 0], cross([0, 0, 0], fromSun, velocity));
  const behind = cross([0, 0, 0], fromSun, north);
  const [out, aside, up] = [
    Math.cos(swing.latitude) * Math.cos(swing.longitude),
    Math.cos(swing.latitude) * Math.sin(swing.longitude),
    Math.sin(swing.latitude),
  ];
  const windward = [0, 1, 2].map(
    (i) => velocity[i] - speed * (fromSun[i] * out + behind[i] * aside + north[i] * up),
  ) as Vec3;
  return normalize(windward, windward);
}
