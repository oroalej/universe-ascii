import { beforeAll, describe, expect, it } from 'vitest';
import { upcomingShowers } from '@/app/meteors.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ECLIPTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  angleFrom,
  arrivalVelocity,
  entrySpeed,
  fluxFromRate,
  hourlyRateAt,
  meetingAt,
  nextTimeAt,
  showers,
  solarLongitude,
  streamPointAt,
  streamTrack,
  worldwideRate,
} from '@/core/physics/meteors.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import radiants from './fixtures/meteor-radiants.json';
import { loadStore } from './loadStore.ts';

let store: EphemerisStore;
let system: SolarSystem;
beforeAll(async () => {
  store = await loadStore();
  system = new SolarSystem(store);
});

/** The Earth as seen from the Sun, on ecliptic axes. */
async function earthAt(tdb: number): Promise<{ position: Vec3; velocity: Vec3 }> {
  await store.loadPlanets(tdb);
  const [earth, sun] = [createState(), createState()];
  system.stateAt('earth', tdb, earth);
  system.stateAt('sun', tdb, sun);
  const from = (a: Vec3, b: Vec3) => apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], a, b));
  return {
    position: from(earth.position, sun.position),
    velocity: from(earth.velocity, sun.velocity),
  };
}

const named = (id: string) => showers.find((shower) => shower.id === id)!;

describe('the calendar of meteor showers', () => {
  it.each([1850, 1950, 2026, 2100])('follows the Earth of DE440 in %i', async (year) => {
    for (const month of [1, 5, 9]) {
      const tdb = calendarToTdb(year, month, 10);
      const { position } = await earthAt(tdb);
      const longitude = Math.atan2(-position[1], -position[0]) / DEG;
      expect(Math.abs(angleFrom(longitude, solarLongitude(tdb)))).toBeLessThan(0.02);
    }
  });

  // International Meteor Organization, 2027 Meteor Shower Calendar.
  it.each([
    ['quadrantids', '2027-01-04'],
    ['lyrids', '2027-04-23'],
    ['eta-aquariids', '2027-05-06'],
    ['alpha-capricornids', '2027-07-31'],
    ['perseids', '2027-08-13'],
    ['draconids', '2027-10-09'],
    ['orionids', '2027-10-22'],
    ['southern-taurids', '2027-11-06'],
    ['leonids', '2027-11-18'],
    ['geminids', '2027-12-14'],
    ['ursids', '2027-12-23'],
  ])('has the peak of the %s on %s', (id, date) => {
    const peak = nextTimeAt(named(id).peak, calendarToTdb(2027, 1, 1));
    expect(formatUtc(peak).slice(0, 10)).toBe(date);
  });

  it('has the peak of the Lyrids at the hour that the calendar gives', () => {
    const peak = nextTimeAt(named('lyrids').peak, calendarToTdb(2027, 1, 1));
    expect(Math.abs(peak - calendarToTdb(2027, 4, 23, 1, 40)) * 24).toBeLessThan(0.5);
  });

  it('lists every shower once, soonest first', () => {
    const now = calendarToTdb(2026, 12, 22);
    const list = upcomingShowers(now);
    expect(new Set(list.map(({ shower }) => shower.id)).size).toBe(showers.length);
    expect(list[0].shower.id).toBe('ursids');
    list.reduce((before, next) => {
      expect(next.tdb).toBeGreaterThanOrEqual(before);
      return next.tdb;
    }, now - 0.5);
    expect(list.at(-1)!.tdb).toBeLessThan(now + 366);
  });

  it.each(showers)('peaks once for the $name', (shower) => {
    const { peak, hourlyRate, active } = shower;
    expect(hourlyRateAt(shower, peak)).toBeCloseTo(hourlyRate);
    expect(hourlyRateAt(shower, peak - 2)).toBeLessThan(hourlyRate);
    expect(hourlyRateAt(shower, peak + 2)).toBeLessThan(hourlyRate);
    expect(hourlyRateAt(shower, active[0] - 1)).toBe(0);
    expect(hourlyRateAt(shower, active[1] + 1)).toBe(0);
  });
});

describe('streams of dust', () => {
  it.each(radiants.samples)('send the $id from the right place in the sky', async (sample) => {
    const shower = named(sample.id);
    const tdb = nextTimeAt(sample.longitude, calendarToTdb(2015, 1, 1));
    const { velocity } = await earthAt(tdb);
    const arrival = arrivalVelocity(shower, sample.longitude, velocity);
    const [x, y, z] = apply(
      [0, 0, 0],
      ECLIPTIC_TO_ICRF,
      scale([0, 0, 0], arrival, -1 / length(arrival)),
    );
    const dec = Math.asin(z) / DEG;
    const across = angleFrom(sample.ra, Math.atan2(y, x) / DEG) * Math.cos(dec * DEG);
    expect(Math.hypot(across, dec - sample.dec)).toBeLessThan(3.2);
    expect(Math.abs(length(arrival) - sample.speed)).toBeLessThan(1);
  });

  it.each(showers)('of the $name cross the path of the Earth', async (shower) => {
    const { anomaly, shift } = meetingAt(shower);
    const { position } = streamPointAt(shower, anomaly, shift);
    const earth = (await earthAt(nextTimeAt(shower.peak, calendarToTdb(2026, 1, 1)))).position;
    // Mean orbits: single grains stray by this much, and the Earth is far smaller.
    expect(length(sub([0, 0, 0], position, scale([0, 0, 0], earth, 1 / AU_KM)))).toBeLessThan(0.05);
  });

  it.each(showers)('of the $name obey Kepler', (shower) => {
    const track = streamTrack(shower, 5);
    const at = (i: number): Vec3 => [
      track.points[i * 3],
      track.points[i * 3 + 1],
      track.points[i * 3 + 2],
    ];
    const last = track.length - 1;
    expect(length(at(0))).toBeCloseTo(Math.min(5, length(at(0))), 3);
    expect(length(at(0))).toBeCloseTo(length(at(last)), 4);
    const { anomaly, shift } = meetingAt(shower);
    const meeting = streamPointAt(shower, anomaly, shift).position;
    const i = (track.meetingDays / track.days) * last;
    const [before, after] = [at(Math.floor(i)), at(Math.ceil(i))];
    const part = i % 1;
    const there = before.map((value, axis) => value * (1 - part) + after[axis] * part) as Vec3;
    expect(length(sub([0, 0, 0], there, meeting))).toBeLessThan(0.02);
  });
});

describe('meteors', () => {
  it('gain speed as they fall to the Earth', () => {
    // Geminids: 33.8 km/s far away, about 35 to 36 km/s in the air.
    expect(entrySpeed(33.8)).toBeCloseTo(35.6, 1);
  });

  it('are counted over an area with the formula of Koschack and Rendtel', () => {
    const r = 2.6;
    const flux = ((13.1 * r - 16.5) * (r - 1.3) ** 0.748 * 150) / 37_200;
    expect(fluxFromRate(150, r)).toBeCloseTo(flux, 10);
    const geminids = named('geminids');
    expect(worldwideRate(geminids, geminids.peak)).toBeGreaterThan(2500);
    expect(worldwideRate(geminids, geminids.peak)).toBeLessThan(3500);
  });
});
