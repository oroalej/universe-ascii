import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { applyTranspose, identity } from '@/core/math/mat3.ts';
import {
  addScaled,
  cross,
  distance,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { bodyToIcrf, planetographicLatitude, type SurfacePoint } from '@/core/orientation/index.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';

const earth = bodyById('earth')!;
const { equatorial: EQUATOR, polar: POLE } = earth.radius;
/**
 * NASA's predictions (Espenak & Meeus, "Five Millennium Canon of Solar Eclipses", 2006) use a Moon
 * 1 km smaller than its mean radius, because sunlight still shines through the deepest valleys at
 * its edge, and a Sun with a radius of 959.63 arcseconds at 1 au.
 */
const MOON_RADIUS = 0.272281 * EQUATOR;
const SUN_RADIUS = Math.sin((959.63 / 3600) * DEG) * AU_KM;
/** Stretches the Earth along its axis into a ball. */
const STRETCH = EQUATOR / POLE;

const MINUTE = 1 / 1440;
const SECOND = 1 / SECONDS_PER_DAY;

/**
 * The Moon's shadow at one instant. Axes turn with the Earth: x through Greenwich on the equator,
 * z through the north pole, km from the centre.
 */
export interface Shadow {
  tdb: number;
  sun: Vec3;
  /** Where the Moon was when the light that arrives now went past it. */
  moon: Vec3;
  /** Unit vector from the Sun through the Moon. */
  axis: Vec3;
  /**
   * Radius of each cone where it passes the Moon, and how much it changes per km further on.
   * The full shadow narrows to a point and then opens again with a negative radius, inside
   * which the Sun shows as a ring.
   */
  umbra: Cone;
  penumbra: Cone;
}
interface Cone {
  start: number;
  slope: number;
}

export type ShadowSource = (tdb: number) => Shadow | null;

/** The Moon's shadow from the positions of the ephemeris; null for dates that are not loaded. */
export function moonShadow(system: SolarSystem): ShadowSource {
  const [sun, moon, own] = [createState(), createState(), createState()];
  return (tdb) => {
    if (!system.stateAt('earth', tdb, own) || !system.stateAt('moon', tdb, moon)) return null;
    if (!system.stateAt('sun', tdb, sun)) return null;
    const toIcrf = bodyToIcrf(earth.rotation!, tdb, identity());
    // The Earth flies on for 1.3 seconds after the light went past the Moon, which moves the
    // shadow by 38 km. The Sun itself hardly moves while its light is on the way.
    const delay = distance(moon.position, own.position) / SPEED_OF_LIGHT_KMS;
    const passed = addScaled([0, 0, 0], moon.position, moon.velocity, -delay);
    const fixed = (at: Vec3): Vec3 =>
      applyTranspose([0, 0, 0], toIcrf, sub([0, 0, 0], at, own.position));
    const from = fixed(sun.position);
    const past = fixed(passed);
    const axis = sub([0, 0, 0], past, from);
    const gap = length(axis);
    scale(axis, axis, 1 / gap);
    const umbra = (SUN_RADIUS - MOON_RADIUS) / gap;
    const penumbra = (SUN_RADIUS + MOON_RADIUS) / gap;
    const cone = (sine: number, direction: number): Cone => {
      const cosine = Math.sqrt(1 - sine * sine);
      return { start: MOON_RADIUS / cosine, slope: (direction * sine) / cosine };
    };
    return {
      ...{ tdb, axis, sun: from, moon: past },
      ...{ umbra: cone(umbra, -1), penumbra: cone(penumbra, 1) },
    };
  };
}

const radiusAt = ({ start, slope }: Cone, along: number): number => start + slope * along;

/** Where a line first meets the ground. */
function ground(origin: Readonly<Vec3>, direction: Readonly<Vec3>): Vec3 | null {
  const o: Vec3 = [origin[0], origin[1], origin[2] * STRETCH];
  const d: Vec3 = [direction[0], direction[1], direction[2] * STRETCH];
  const a = dot(d, d);
  const b = dot(o, d) / a;
  // Measured from the closest point, which keeps the digits that a far origin would cost.
  const closest = addScaled([0, 0, 0], o, d, -b);
  const inside = (EQUATOR ** 2 - dot(closest, closest)) / a;
  if (inside < 0) return null;
  return addScaled([0, 0, 0], origin, direction, -b - Math.sqrt(inside));
}

/** The middle of the shadow on the ground, or null where it misses the Earth. */
export const shadowCenter = ({ moon, axis }: Shadow): Vec3 | null => ground(moon, axis);

/** How far a place is along the axis of the shadow behind the Moon, and how far off it, km. */
function placeIn({ moon, axis }: Shadow, place: Readonly<Vec3>): { along: number; off: number } {
  const from = sub([0, 0, 0], place, moon);
  const along = dot(from, axis);
  return { along, off: length(addScaled(from, from, axis, -along)) };
}

/** Km from a place to the edge of the full shadow, or of the zone of the ring; positive inside. */
function depth(shadow: Shadow, place: Readonly<Vec3>): number {
  const { along, off } = placeIn(shadow, place);
  return Math.abs(radiusAt(shadow.umbra, along)) - off;
}

/** Whether the Moon hides all of the Sun in the middle of the shadow, or leaves a ring. */
export const coversSun = (shadow: Shadow, place: Readonly<Vec3>): boolean =>
  radiusAt(shadow.umbra, placeIn(shadow, place).along) > 0;

/** Two directions across the shadow. The first is near the Earth's equator, the second north. */
function acrossOf({ axis }: Shadow): [Vec3, Vec3] {
  const east = normalize([0, 0, 0], cross([0, 0, 0], axis, [0, 0, -1]));
  return [east, cross([0, 0, 0], east, axis)];
}

/** Where the edge of a cone touches the ground, in one direction from its axis. */
function edgeToward(
  { moon, axis }: Shadow,
  { start, slope }: Cone,
  toward: Readonly<Vec3>,
): Vec3 | null {
  const origin = addScaled([0, 0, 0], moon, toward, start);
  return ground(origin, addScaled([0, 0, 0], axis, toward, slope));
}

const turned = ([east, north]: [Vec3, Vec3], angle: number): Vec3 =>
  addScaled([0, 0, 0], scale([0, 0, 0], east, Math.cos(angle)), north, Math.sin(angle));

/** Outline of the full shadow, or of the zone of the ring. Gaps are where it misses the Earth. */
export function shadowOutline(shadow: Shadow, points: number): (Vec3 | null)[] {
  const across = acrossOf(shadow);
  return Array.from({ length: points }, (_, i) =>
    edgeToward(shadow, shadow.umbra, turned(across, (i / points) * TAU)),
  );
}

/** Sides of the path for someone who travels with the shadow: usually north and south. */
type Side = 'left' | 'right';
const EDGE_STEPS = 32;

/**
 * The two places that the edge of the full shadow only grazes at this instant. Over time they draw
 * the limits of the path: there the depth in the shadow is zero and at its largest.
 */
function limitsAt(source: ShadowSource, tdb: number): Partial<Record<Side, Vec3>> {
  const [before, now, after] = [source(tdb - 5 * SECOND), source(tdb), source(tdb + 5 * SECOND)];
  if (!before || !now || !after) return {};
  const across = acrossOf(now);
  const edge = (angle: number) => edgeToward(now, now.umbra, turned(across, angle));
  const deepening = (place: Vec3) => depth(after, place) - depth(before, place);
  const limits: Partial<Record<Side, Vec3>> = {};
  const motion = sub([0, 0, 0], passage(after), passage(before));
  const right = cross([0, 0, 0], now.axis, motion);

  let last: { angle: number; value: number } | null = null;
  for (let i = 0; i <= EDGE_STEPS; i++) {
    const angle = (i / EDGE_STEPS) * TAU;
    const place = edge(angle);
    const value = place && deepening(place);
    if (last && value !== null && last.value * value <= 0) {
      let [low, high] = [last.angle, angle];
      let found = place!;
      for (let step = 0; step < 24; step++) {
        const middle = (low + high) / 2;
        const at = edge(middle);
        if (!at) break;
        found = at;
        if (deepening(at) * last.value > 0) low = middle;
        else high = middle;
      }
      const { along } = placeIn(now, found);
      const from = sub([0, 0, 0], found, addScaled([0, 0, 0], now.moon, now.axis, along));
      limits[dot(from, right) < 0 ? 'left' : 'right'] = found;
    }
    last = value === null ? null : { angle, value };
  }
  return limits;
}

export type EclipseType = 'total' | 'annular' | 'hybrid' | 'partial';

export interface SolarEclipse {
  type: EclipseType;
  /** When the axis of the shadow is closest to the centre of the Earth, TDB days. */
  greatest: number;
  /** That distance in radii of the equator, negative when it passes south of the centre. */
  gamma: number;
  /** Where the eclipse is greatest. */
  place: Vec3;
  /** Whether the middle of the shadow touches the Earth. */
  central: boolean;
}

/** Closest passage of the shadow's axis to the centre of the Earth. */
function passage({ moon, axis }: Shadow): Vec3 {
  return addScaled([0, 0, 0], moon, axis, -dot(moon, axis));
}

/** Mean new moons, Meeus, "Astronomical Algorithms" (1998), eq. 49.1: days since J2000. */
const FIRST_NEW_MOON = 5.09766;
const LUNATION = 29.530588861;
/** The real new moon is up to 14 hours from the mean one. */
const SEARCH = { hours: 18, step: 2 };

/** Number of the new moon closest to a date. */
export const lunationAt = (tdb: number): number => Math.round((tdb - FIRST_NEW_MOON) / LUNATION);
export const lunationDate = (lunation: number): number => FIRST_NEW_MOON + lunation * LUNATION;

/**
 * The solar eclipse at a new moon. Null when the shadow misses the Earth, undefined when the
 * positions for that date are not loaded.
 */
export function eclipseAtLunation(
  source: ShadowSource,
  lunation: number,
): SolarEclipse | null | undefined {
  const mean = lunationDate(lunation);
  const miss = (tdb: number): number => {
    const shadow = source(tdb);
    return shadow ? length(passage(shadow)) : Number.NaN;
  };
  let best = { tdb: mean, miss: Infinity };
  for (let hour = -SEARCH.hours; hour <= SEARCH.hours; hour += SEARCH.step) {
    const tdb = mean + hour / 24;
    const value = miss(tdb);
    if (Number.isNaN(value)) return undefined;
    if (value < best.miss) best = { tdb, miss: value };
  }
  // The Earth and all of its partial shadow span less than two radii.
  let [low, high] = [best.tdb - SEARCH.step / 24, best.tdb + SEARCH.step / 24];
  while (high - low > 0.1 * SECOND) {
    const third = (high - low) / 3;
    if (miss(low + third) < miss(high - third)) high -= third;
    else low += third;
  }
  const greatest = (low + high) / 2;
  const shadow = source(greatest);
  if (!shadow) return undefined;

  const closest = passage(shadow);
  const gamma = (Math.sign(closest[2]) * length(closest)) / EQUATOR;
  const inward = scale([0, 0, 0], normalize([0, 0, 0], closest), -1);
  if (!edgeToward(shadow, shadow.penumbra, inward)) return null;
  const center = shadowCenter(shadow);
  const place = center ?? nearestGround(closest);
  const base = { greatest, gamma, place, central: center !== null };

  const { along } = placeIn(shadow, place);
  const umbra = radiusAt(shadow.umbra, along);
  // The edge nearest to the Earth; past the tip of the cone it is on the other side of the axis.
  const facing = umbra > 0 ? inward : scale([0, 0, 0], inward, -1);
  if (!center && !edgeToward(shadow, shadow.umbra, facing)) return { ...base, type: 'partial' };
  if (umbra <= 0) return { ...base, type: 'annular' };
  return { ...base, type: center && turnsAnnular(source, greatest) ? 'hybrid' : 'total' };
}

/** The place on the ground closest to a point just off it. */
function nearestGround([x, y, z]: Readonly<Vec3>): Vec3 {
  const ball = normalize([0, 0, 0], [x, y, z * STRETCH]);
  return [ball[0] * EQUATOR, ball[1] * EQUATOR, ball[2] * POLE];
}

/** Whether the full shadow ends above the ground at sunrise or sunset, where the Moon is further. */
function turnsAnnular(source: ShadowSource, greatest: number): boolean {
  const touches = (tdb: number): boolean => {
    const shadow = source(tdb);
    return shadow !== null && shadowCenter(shadow) !== null;
  };
  return spanOf(touches, greatest).some((tdb) => {
    const shadow = source(tdb);
    const place = shadow && shadowCenter(shadow);
    return place && !coversSun(shadow, place);
  });
}

/** Half of the longest time the partial shadow needs to cross the Earth. */
export const HALF_CROSSING_DAYS = 3.3 / 24;
/** The same for the full shadow. */
const HALF_PATH = 150;

/** First and last moment around a date for which something holds; empty when it never does. */
function spanOf(holds: (tdb: number) => boolean, around: number): number[] {
  const step = 3;
  let first: number | null = null;
  let last = 0;
  for (let minute = -HALF_PATH; minute <= HALF_PATH; minute += step) {
    const tdb = around + minute * MINUTE;
    if (!holds(tdb)) continue;
    first ??= tdb;
    last = tdb;
  }
  // Something shorter than a step.
  if (first === null) {
    if (!holds(around)) return [];
    first = last = around;
  }
  const refine = (inside: number, outside: number): number => {
    while (Math.abs(outside - inside) > 0.02 * SECOND) {
      const middle = (inside + outside) / 2;
      if (holds(middle)) inside = middle;
      else outside = middle;
    }
    return inside;
  };
  return [refine(first, first - step * MINUTE), refine(last, last + step * MINUTE)];
}

export interface Track {
  /** Km on axes that turn with the Earth. */
  points: Vec3[];
  times: number[];
}

export interface EclipsePath {
  /** First and last touch of the full shadow, TDB days. */
  start: number;
  end: number;
  center: Track;
  left: Track;
  right: Track;
}

/** The strip of ground that the full shadow, or the zone of the ring, sweeps over. */
export function eclipsePath(
  source: ShadowSource,
  { greatest }: SolarEclipse,
  points = 121,
): EclipsePath | null {
  const track = (at: (tdb: number) => Vec3 | null | undefined): Track => {
    const span = spanOf((tdb) => Boolean(at(tdb)), greatest);
    if (span.length === 0) return { points: [], times: [] };
    const [first, last] = span;
    const result: Track = { points: [], times: [] };
    for (let i = 0; i < points; i++) {
      // The shadow races over the ground at sunrise and sunset, so points are closer in time there.
      const share = (1 - Math.cos((Math.PI * i) / (points - 1))) / 2;
      const tdb = first + (last - first) * share;
      const place = at(tdb);
      if (!place) continue;
      result.points.push(place);
      result.times.push(tdb);
    }
    return result;
  };
  const center = track((tdb) => {
    const shadow = source(tdb);
    return shadow && shadowCenter(shadow);
  });
  const left = track((tdb) => limitsAt(source, tdb).left);
  const right = track((tdb) => limitsAt(source, tdb).right);
  const times = [center, left, right].flatMap((line) => line.times);
  if (times.length === 0) return null;
  return { start: Math.min(...times), end: Math.max(...times), center, left, right };
}

/** What someone at the middle of the shadow sees. */
export interface CentralView {
  place: Vec3;
  /** Whether the Sun is covered entirely; otherwise a ring stays. */
  total: boolean;
  /** How long that lasts there, seconds. */
  seconds: number;
  /** Width of the path, km. */
  width: number | null;
  /** Speed of the shadow over the ground, km/s. */
  speed: number;
}

export function centralView(source: ShadowSource, tdb: number): CentralView | null {
  const shadow = source(tdb);
  const place = shadow && shadowCenter(shadow);
  if (!place) return null;
  const inside = (at: number): boolean => {
    const then = source(at);
    return then !== null && depth(then, place) > 0;
  };
  /** The longest ring lasts a bit over 12 minutes. */
  const contact = (direction: number): number => {
    let [near, far] = [0, 8 * MINUTE];
    while (far - near > 0.05 * SECOND) {
      const middle = (near + far) / 2;
      if (inside(tdb + direction * middle)) near = middle;
      else far = middle;
    }
    return near;
  };
  const seconds = (contact(-1) + contact(1)) * SECONDS_PER_DAY;

  const step = SECOND;
  const [before, after] = [source(tdb - step), source(tdb + step)];
  const from = (before && shadowCenter(before)) ?? place;
  const to = (after && shadowCenter(after)) ?? place;
  const moved = sub([0, 0, 0], to, from);
  const lasted = (Number(from !== place) + Number(to !== place)) * step * SECONDS_PER_DAY;
  const speed = lasted > 0 ? length(moved) / lasted : 0;

  const { left, right } = limitsAt(source, tdb);
  let width: number | null = null;
  if (left && right && speed > 0) {
    const span = sub([0, 0, 0], left, right);
    const forward = normalize([0, 0, 0], moved);
    width = length(addScaled([0, 0, 0], span, forward, -dot(span, forward)));
  }
  return { place, total: coversSun(shadow, place), seconds, width, speed };
}

/** Share of the Sun's disc that the Moon hides at a place, 0 to 1. */
export const hiddenShare = ({ sun, moon }: Shadow, place: Readonly<Vec3>): number =>
  1 - sunlitFraction(place, sun, SUN_RADIUS, moon, MOON_RADIUS);

/**
 * Size of the eclipse as in the tables: the share of the Sun's width that is hidden, or for the
 * middle of the shadow the size of the Moon compared with the Sun.
 */
export function magnitudeAt({ sun, moon }: Shadow, place: Readonly<Vec3>, central: boolean) {
  const toSun = sub([0, 0, 0], sun, place);
  const toMoon = sub([0, 0, 0], moon, place);
  const sunAngle = Math.asin(SUN_RADIUS / length(toSun));
  const moonAngle = Math.asin(MOON_RADIUS / length(toMoon));
  if (central) return moonAngle / sunAngle;
  const apart = sub([0, 0, 0], normalize([0, 0, 0], toSun), normalize([0, 0, 0], toMoon));
  return (sunAngle + moonAngle - 2 * Math.asin(length(apart) / 2)) / (2 * sunAngle);
}

/** Latitude and longitude as on a map. */
export function onMap([x, y, z]: Readonly<Vec3>): SurfacePoint {
  const lat = Math.atan2(z, Math.hypot(x, y)) / DEG;
  return { lat: planetographicLatitude(lat, earth.radius), lon: Math.atan2(y, x) / DEG };
}
