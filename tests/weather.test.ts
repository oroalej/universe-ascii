import { beforeAll, describe, expect, it } from 'vitest';
import { groundAxes } from '@/app/landings.ts';
import { moments } from '@/app/moments.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { weatherById, weatherOf, weatherViews } from '@/app/weather.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem, SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import { direction } from '@/core/math/frames.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { distance, dot, sub } from '@/core/math/vec3.ts';
import { planetographicLatitude, subPoint, subsolarPoint } from '@/core/orientation/index.ts';
import { calendarToTdb, formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import {
  RED_SPOT_RECORD,
  redSpotPlace,
  redSpotSize,
  redSpotSystem2,
} from '@/core/weather/greatRedSpot.ts';
import { interpolate } from '@/core/weather/interpolate.ts';
import { jupiterDrift, jupiterWind } from '@/core/weather/jupiterWinds.ts';
import { centricLatitude, parametricLatitude } from '@/core/weather/latitude.ts';
import {
  globalStormAt,
  marsDustAt,
  MOST_DUST_CLOUDS,
  regionalStorms,
} from '@/core/weather/marsDust.ts';
import { marsSeasonStart, marsSolarLongitude, marsYear } from '@/core/weather/marsSeason.ts';
import { area2018, globalStormById, globalStorms } from '@/core/weather/marsStorms.ts';
import {
  hexagonCorner,
  hexagonDrift,
  POLAR_RINGS,
  polarHaze,
  polarTurns,
} from '@/core/weather/saturnHexagon.ts';
import published from './fixtures/weather.json';
import { loadStore } from './loadStore.ts';

const at = (iso: string): number => utcMsToTdb(Date.parse(iso));
/** Difference of two angles, -180 to 180 degrees. */
const apart = (a: number, b: number): number => ((((a - b + 180) % 360) + 360) % 360) - 180;

let store: EphemerisStore;
beforeAll(async () => {
  store = await loadStore();
});
async function snapshotAt(tdb: number): Promise<SystemSnapshot> {
  await store.loadPlanets(tdb);
  const snapshot = new SystemSnapshot(new SolarSystem(store));
  snapshot.update(tdb);
  return snapshot;
}

describe('the Great Red Spot', () => {
  it('is where observers put it, on both of Jupiter’s systems of longitude', () => {
    const { date, system2, system3 } = published.redSpotSystems;
    expect(Math.abs(apart(redSpotSystem2(at(date)), system2))).toBeLessThan(2);
    expect(Math.abs(apart(-redSpotPlace(at(date)).lon, system3))).toBeLessThan(2);
    // Sky & Telescope for 1 June 2026, and 1.75 degrees more each month.
    expect(redSpotSystem2(calendarToTdb(2026, 6, 1)) % 360).toBeCloseTo(91, 6);
    expect(redSpotSystem2(calendarToTdb(2026, 12, 1)) % 360).toBeCloseTo(101.5, 0);
  });

  it('crosses the middle of the disc at the published times', async () => {
    const jupiter = bodyById('jupiter')!;
    const { system2, times } = published.redSpotTransits;
    for (const time of times) {
      const tdb = at(time);
      const snapshot = await snapshotAt(tdb);
      const own = snapshot.get('jupiter')!.position;
      const earth = snapshot.get('earth')!.position;
      const left = tdb - distance(own, earth) / SPEED_OF_LIGHT_KMS / SECONDS_PER_DAY;
      const middle = subPoint(jupiter.rotation!, left, sub([0, 0, 0], earth, own)).lon;
      const spot = redSpotPlace(left).lon + redSpotSystem2(left) - system2;
      // Half a degree is less than a minute.
      expect(Math.abs(apart(spot, middle)), time).toBeLessThan(0.5);
    }
  });

  it('moves without jumps, also beyond the record', () => {
    for (const edge of [RED_SPOT_RECORD.start, RED_SPOT_RECORD.end]) {
      expect(Math.abs(redSpotSystem2(edge + 1) - redSpotSystem2(edge - 1))).toBeLessThan(1);
    }
    for (let year = 1800; year < 2200; year++) {
      const tdb = calendarToTdb(year, 1, 1);
      expect(Math.abs(redSpotSystem2(tdb + 30) - redSpotSystem2(tdb)), String(year)).toBeLessThan(
        9,
      );
      expect(Math.abs(redSpotPlace(tdb).lon)).toBeLessThanOrEqual(180);
    }
  });

  it('shrinks as measured, and stays at 22 degrees south', () => {
    expect(redSpotSize(calendarToTdb(1979, 3, 5)).length).toBeCloseTo(21.3, 0);
    expect(redSpotSize(calendarToTdb(2017, 1, 1)).length).toBeCloseTo(13.9, 1);
    expect(redSpotSize(calendarToTdb(2026, 12, 1)).length).toBeCloseTo(11.6, 5);
    const { lat } = redSpotPlace(0);
    expect(planetographicLatitude(lat, bodyById('jupiter')!.radius)).toBeCloseTo(-22.3, 6);
  });
});

describe('winds', () => {
  it('of Jupiter peak at the measured jets', () => {
    const { radius } = bodyById('jupiter')!;
    expect(jupiterWind(centricLatitude(23.9, radius))).toBeCloseTo(136.2, 6);
    expect(jupiterWind(centricLatitude(-19.7, radius))).toBeCloseTo(-62, 6);
    // System I, the clock of the equator, is 7.364 degrees a day faster than System III.
    expect(jupiterDrift(5)).toBeGreaterThan(6.5);
    expect(jupiterDrift(5)).toBeLessThan(8.5);
  });

  it('interpolates between knots and holds the ends', () => {
    const knots = [
      [0, 1],
      [2, 5],
    ] as const;
    expect([-1, 0, 1, 2, 3].map((x) => interpolate(knots, x))).toEqual([1, 1, 3, 5, 5]);
  });

  it('puts the latitude of a squeezed sphere between the other two', () => {
    const { radius } = bodyById('saturn')!;
    const centric = centricLatitude(78.1, radius);
    expect(centric).toBeCloseTo(75.5, 0);
    expect(parametricLatitude(centric, radius)).toBeGreaterThan(centric);
    expect(parametricLatitude(centric, radius)).toBeLessThan(78.1);
  });
});

describe('the hexagon of Saturn', () => {
  it('drifts as measured, and keeps its six corners', () => {
    expect(hexagonDrift(calendarToTdb(2011, 1, 1))).toBeCloseTo(0.0129, 6);
    const a = calendarToTdb(2014, 6, 25);
    // Fletcher et al. 2018: 8.5 ± 1.1 degrees west in 963 days.
    expect(apart(hexagonCorner(a + 963), hexagonCorner(a))).toBeCloseTo(9.5, 0);
    expect(hexagonCorner(calendarToTdb(2019, 7, 1))).toBeCloseTo(0, 9);
    for (let year = 1801; year < 2200; year += 7) {
      expect(Math.abs(hexagonCorner(calendarToTdb(year, 1, 1)))).toBeLessThanOrEqual(30);
    }
  });

  it('turns gold in the summer light and blue again in the winter', () => {
    expect(polarHaze(calendarToTdb(2012, 12, 10))).toBeLessThan(0.1);
    expect(polarHaze(calendarToTdb(2016, 9, 10))).toBeGreaterThan(0.9);
    expect(polarHaze(calendarToTdb(2035, 1, 1))).toBeLessThan(0.1);
  });

  it('has clouds that lap the pole in the time their wind needs', () => {
    const middle = POLAR_RINGS.length - 1;
    const turned = polarTurns(1.1)[middle] - polarTurns(1)[middle];
    // 136 m/s around a circle of 1,600 km radius takes about 21 hours.
    expect(((turned + 1) % 1) / 0.1).toBeCloseTo(24 / 21, 1);
  });
});

describe('the seasons of Mars', () => {
  it('agree with papers', () => {
    for (const { date, ls, year } of published.marsSeasons.days) {
      expect(Math.abs(marsSolarLongitude(at(date)) - ls), date).toBeLessThan(1);
      expect(marsYear(at(date))).toBe(year);
    }
    expect(marsSolarLongitude(marsSeasonStart(28, 262))).toBeCloseTo(262, 6);
    expect(marsYear(marsSeasonStart(28, 262))).toBe(28);
  });

  it('agree with where the Sun stands in the ephemeris', async () => {
    const mars = bodyById('mars')!;
    for (let i = 0; i < 12; i++) {
      const tdb = calendarToTdb(2024, 11, 20) + i * 57;
      const snapshot = await snapshotAt(tdb);
      const toSun = sub([0, 0, 0], snapshot.get('sun')!.position, snapshot.get('mars')!.position);
      const { lat } = subsolarPoint(mars.rotation!, tdb, toSun);
      const expected = Math.sin(25.19 * DEG) * Math.sin(marsSolarLongitude(tdb) * DEG);
      expect(lat).toBeCloseTo(Math.asin(expected) / DEG, 0);
    }
  });
});

/** Millions of km² of Mars under dust thick enough to see. */
function dustyArea(tdb: number): number {
  const { clouds, veil } = marsDustAt(tdb);
  const count = 4000;
  let dusty = 0;
  for (let i = 0; i < count; i++) {
    const lat = Math.asin(1 - (2 * (i + 0.5)) / count) / DEG;
    const p = direction((i * 137.508) % 360, lat);
    const under = clouds.some(
      ({ depth, radius, lon, lat: north }) =>
        depth > 0.3 && dot(p, direction(lon, north)) > Math.cos(radius * DEG),
    );
    if (under || veil > 1) dusty++;
  }
  return (dusty / count) * 144.8;
}

describe('dust storms on Mars', () => {
  it('grows in 2018 at the measured pace', () => {
    const { start } = globalStormById('mars-storm-2018')!;
    for (const day of [4, 6, 8, 9]) {
      const ratio = dustyArea(start + day) / area2018(day);
      expect(ratio, `day ${day}`).toBeGreaterThan(0.7);
      expect(ratio, `day ${day}`).toBeLessThan(1.4);
    }
    expect(dustyArea(start + 28)).toBeGreaterThan(140);
    expect(marsDustAt(start + 250)).toMatchObject({ clouds: [], global: null });
  });

  it('knows the storms on record and invents no global ones', () => {
    const dates = globalStorms.map(({ start }) => formatUtc(start).slice(0, 7));
    expect(dates).toEqual([
      ...['1956-08', '1971-09', '1973-10', '1977-02', '1977-06', '1982-10'],
      ...['2001-06', '2007-06', '2018-05'],
    ]);
    for (const storm of globalStorms) {
      expect(globalStormAt(storm.start + 10)).toBe(storm);
      expect(storm.sources.length).toBeLessThanOrEqual(MOST_DUST_CLOUDS);
    }
    for (const year of [2005, 2012, 2026, 2100]) {
      expect(globalStormAt(calendarToTdb(year, 1, 1))).toBeNull();
    }
  });

  it('has clear skies in northern spring and storms of the season later', () => {
    expect(marsDustAt(calendarToTdb(2026, 12, 22))).toEqual({
      ...{ clouds: [], veil: 0, global: null, regional: null },
    });
    const storms = regionalStorms(39);
    expect(storms.map(({ id }) => id)).toEqual(['A', 'B', 'C']);
    for (const { id, start } of storms) {
      const { clouds, regional } = marsDustAt(start + 8);
      expect(regional?.id).toBe(id);
      expect(clouds.length).toBeGreaterThan(0);
      expect(clouds.length).toBeLessThanOrEqual(MOST_DUST_CLOUDS);
      expect(marsSolarLongitude(start)).toBeGreaterThan(200);
    }
  });
});

describe('views of the weather', () => {
  it('are on planets, and links keep them', () => {
    expect(new Set(weatherViews.map(({ id }) => id)).size).toBe(weatherViews.length);
    // The card of Mars reads both lists side by side.
    expect(weatherOf('mars').map(({ id }) => id)).toEqual(globalStorms.map(({ id }) => id));
    for (const view of weatherViews) {
      expect(bodyById(view.body)?.kind).toBe('planet');
      expect(bodyById(view.id)).toBeUndefined();
      const link = formatView({
        ...{ tdb: 0, focus: view.body, site: null, weather: view.id, distance: 1e5 },
        ...{ yaw: 0, pitch: 0, motion: null, trueLength: false, galaxy: false },
      });
      expect(parseView(link)).toMatchObject({ focus: view.body, weather: view.id });
    }
    expect(parseView('#storm=nothing')).toMatchObject({ focus: null, weather: null });
    for (const { weather, focus } of moments.filter((moment) => moment.weather)) {
      expect(weatherById(weather!)?.body).toBe(focus);
    }
  });

  it('turn the camera to the spot itself', () => {
    const { axes } = weatherById('great-red-spot')!;
    for (const tdb of [0, 9000.4, -20_000.7]) {
      const ahead = apply([0, 0, 0], axes(tdb), [1, 0, 0]);
      const onAxes = applyTranspose([0, 0, 0], groundAxes(bodyById('jupiter')!, tdb), ahead);
      const lon = Math.atan2(onAxes[1], onAxes[0]) / DEG;
      expect(apart(lon, redSpotPlace(tdb).lon)).toBeCloseTo(0, 6);
    }
  });
});
