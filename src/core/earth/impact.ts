import { directionTo } from '@/core/earth/places.ts';
import front from '@/core/earth/wave.json';
import { addScaled, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

/**
 * The asteroid that ended the age of the dinosaurs. Its size, speed and density are those of the first computation
 * that follows its wave around the whole Earth: Range et al. 2022, AGU Advances 3, e2021AV000627.
 */
export const IMPACTOR = {
  /** km */
  width: 14,
  /** km/s */
  speed: 12,
  /** Where the middle of the crater is today, degrees: Collins et al. 2020, Nature Communications 11, 1480. */
  crater: { longitude: -89.54, latitude: 21.29 },
  /** It came in from the northeast at 45 to 60 degrees above the ground: the same paper. Radians. */
  steepness: (60 * Math.PI) / 180,
  /** The way it came from, clockwise from north, radians. */
  from: (45 * Math.PI) / 180,
};

/** When it fell, years from today: the end of the Cretaceous on the chart of the ICS, 2024. */
export const IMPACT = -66e6;

const YEAR = 365.25 * 86_400;
export const HOUR = 3600;
export const DAY = 24 * HOUR;

/** The story of the first two days, in real seconds of the story and in seconds of that time. */
export const FIRST_DAYS = {
  /** From when on the asteroid is followed, and how long the story takes until it hits. */
  approach: 600,
  approachTakes: 14,
  /** Until then the wave goes around. */
  until: 48 * HOUR,
  takes: 51,
  /** Around the hit, time runs about as fast as it did. It gets faster with every second before that and after. */
  floor: { before: 3, after: 8 },
};
const { approach, approachTakes, until, takes, floor } = FIRST_DAYS;

/** Time that grows with each step, from nothing to a longest. */
const growing = (share: number, longest: number, first: number): number =>
  first * ((1 + longest / first) ** share - 1);
const shareOf = (time: number, longest: number, first: number): number =>
  Math.log1p(Math.min(time, longest) / first) / Math.log1p(longest / first);

/** Seconds since the impact, from seconds of the story since the asteroid came into view. */
export const sinceImpactAt = (place: number): number =>
  place < approachTakes
    ? -growing(1 - ramp(place, 0, approachTakes), approach, floor.before)
    : growing(ramp(place, approachTakes, takes), until, floor.after);

/** The other way round. */
export const placeAfterImpact = (seconds: number): number =>
  seconds < 0
    ? approachTakes * (1 - shareOf(-seconds, approach, floor.before))
    : approachTakes + shareOf(seconds, until, floor.after) * (takes - approachTakes);

export const inYears = (seconds: number): number => seconds / YEAR;
export const inSeconds = (years: number): number => years * YEAR;

/** Speed of the edge of the cloud of dust and beads that spread above the air, km/s. */
const FARTHEST = 20_015;

/**
 * How far from the crater the first dust has come, km along the ground. The cloud was more than 8,000 km wide after
 * one hour and closed around the Earth in 4 to 5 hours: Morgan et al. 2022, Nature Reviews Earth & Environment 3, 338.
 */
export function dustReach(seconds: number): number {
  if (seconds <= 0) return 0;
  const hours = seconds / HOUR;
  // Through both of these, and fast at first: 4,000 km from the middle after an hour, all around after 4.5.
  const reach = 4200 * hours ** 1.04;
  return Math.min(FARTHEST, Math.max(reach, Math.min(300, 5 * seconds)));
}

/**
 * Hours until the wave of the impact arrives, for every half degree, from the south pole on. Computed from the depth of
 * the sea of that time in tools/earth.
 */
export const WAVE_MAP = { file: 'earth/wave.bin', wide: 720, high: 360 };

/** Where the first crest is, as close as it gets to the middle of the view. Unit vector on the axes of the Earth. */
export function waveFrontAt(seconds: number): Vec3 {
  const hours = seconds / HOUR;
  const later = front.findIndex(([at]) => at > hours);
  const next = later < 0 ? front.length - 1 : Math.max(1, later);
  const [[from, ...start], [to, ...end]] = [front[next - 1], front[next]];
  const share = ramp(hours, from, to);
  const way = scale([0, 0, 0], directionTo(start[0], start[1]), 1 - share);
  return normalize(way, addScaled(way, way, directionTo(end[0], end[1]), share));
}

/** How far the cloud of fire and smoke over the crater has grown, km: at about 5 km/s, then slower. A sketch. */
export const burstReach = (seconds: number): number =>
  seconds <= 0 ? 0 : 40 + 1500 * (1 - Math.exp((-4.8 * seconds) / 1500));

/** Where the air begins to glow around it, km above the ground. */
const AIR_GLOWS = 110;

/** How far it still has to go, km, and how much of the way through the air it has behind it, 0 to 1. */
export function fallAt(seconds: number): { away: number; through: number } {
  const away = Math.max(0, -seconds) * IMPACTOR.speed;
  return { away, through: ramp(away * Math.sin(IMPACTOR.steepness), AIR_GLOWS, 0) };
}
/** Length of its glowing trail once it is down, km. */
export const TRAIL_KM = AIR_GLOWS / Math.sin(IMPACTOR.steepness);

/** What the sky and the ground look like at a moment, each from 0 to 1. */
export interface Aftermath {
  /** Glow of the fireball over the crater. */
  fireball: number;
  /** White light of the first seconds. */
  flash: number;
  /** Heat of the beads that fall back into the air all around. */
  glow: number;
  /** Dust, soot and sulphur that dim the Sun. */
  dark: number;
  /** Fires on the ground. */
  fires: number;
  /** The colder years: snow and sea ice reach further. */
  cold: number;
  /** Hot rock in the crater. */
  crater: number;
}

/** The same as `ramp`, for years that go by ever faster. */
const later = (years: number, from: number, to: number): number =>
  ramp(Math.log(Math.max(years, 1e-9)), Math.log(from), Math.log(to));

/** @param seconds since the impact */
export function aftermathAt(seconds: number): Aftermath {
  if (seconds < 0) {
    return { fireball: 0, flash: 0, glow: 0, dark: 0, fires: 0, cold: 0, crater: 0 };
  }
  const hours = seconds / HOUR;
  const years = inYears(seconds);
  return {
    fireball: ramp(seconds, 0, 2) * (1 - ramp(seconds, 300, 1500)),
    flash: ramp(seconds, 0, 0.4) * Math.exp(-seconds / 14),
    glow: ramp(hours, 0.1, 0.8) * (1 - ramp(hours, 7, 16)),
    dark: Math.max(0, 0.6 * ramp(hours, 0.5, 5) + 0.4 * ramp(hours, 5, 60) - later(years, 1.2, 9)),
    fires: ramp(hours, 1, 6) * (1 - ramp(years, 0.06, 0.35)),
    cold: ramp(years, 0.05, 1) * (1 - later(years, 10, 60)),
    crater: ramp(seconds, 2, 30) * (1 - ramp(years, 0.003, 3)),
  };
}
