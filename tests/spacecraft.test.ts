import { json2satrec, sgp4 } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { BodyViews, type ViewSettings } from '@/app/BodyViews.ts';
import { bodies, bodyById, isSatellite, moonsOf } from '@/core/bodies/index.ts';
import { AU_KM, J2000_JD } from '@/core/constants.ts';
import elements from '@/core/ephemeris/spacecraft/elements.json';
import { measuredAt, spacecraftSources } from '@/core/ephemeris/spacecraft/index.ts';
import { ResonanceSteps } from '@/core/ephemeris/spacecraft/ResonanceSteps.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance, length, type Vec3 } from '@/core/math/vec3.ts';
import { heightAbove, subPoint } from '@/core/orientation/index.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import { calendarToTdb, utcMsToTdb } from '@/core/time/index.ts';
import samples from '../tools/spacecraft/horizons-samples.json';
import fixture from './fixtures/horizons-spacecraft.json';

const spacecraft = bodies.filter(isSatellite);
const EARTH = bodyById('earth')!;

function positionOf(id: string, tdb: number): Vec3 | null {
  const state = createState();
  return spacecraftSources[id].stateAt(tdb, state) ? state.position : null;
}

describe('satellite orbits against JPL Horizons', () => {
  it('cover every satellite', () => {
    const ids = spacecraft.map((body) => body.id).sort();
    expect(Object.keys(elements).sort()).toEqual(ids);
    expect(Object.keys(samples.spacecraft).sort()).toEqual(ids);
    for (const { id, naifId } of spacecraft) {
      expect(samples.spacecraft[id as keyof typeof samples.spacecraft].horizons, id).toBe(naifId);
    }
  });

  /** Largest accepted error on the two days that the orbits were fitted to, km. */
  const FIT_KM: Record<string, number> = {
    chandra: 35,
    'goes-19': 1.5,
    sdo: 1.5,
    nustar: 0.5,
    integral: 0.6,
  };

  it.each(Object.entries(samples.spacecraft))('%s, where it was measured', (id, { rows }) => {
    const state = createState();
    for (const [jd, ...numbers] of rows) {
      expect(spacecraftSources[id].stateAt(jd - J2000_JD, state)).toBe(true);
      const error = distance(state.position, numbers.slice(0, 3) as Vec3);
      expect(error).toBeLessThan(FIT_KM[id] ?? 0.1);
      const speedError = distance(state.velocity, numbers.slice(3) as Vec3);
      expect(speedError / length(state.velocity)).toBeLessThan(1e-3);
    }
  });

  /**
   * Largest accepted error, km, by days from the measurement; seen values rounded up. The days
   * ahead only show that JPL predicts the same. Those before show how real orbits differ.
   */
  const AWAY_KM: Record<string, Record<number, number>> = {
    iss: { [-14]: 170, [-7]: 17, 7: 0.1 },
    tiangong: { [-7]: 170, 7: 1.5 },
    hubble: { [-7]: 13, 7: 0.1 },
    'navstar-67': { [-7]: 1, 7: 0.1 },
    'himawari-9': { [-7]: 55, 7: 0.5 },
    integral: { [-6]: 150, 7: 1 },
  };

  it.each(Object.entries(fixture.spacecraft))('%s, one and two weeks away', (id, { states }) => {
    for (const { jdTdb, position } of states) {
      const tdb = jdTdb - J2000_JD;
      const days = Math.round(tdb - measuredAt(id));
      const error = distance(positionOf(id, tdb)!, position as Vec3);
      expect(error, `${days} days`).toBeLessThan(AWAY_KM[id][days]);
    }
  });
});

describe('satellite orbits', () => {
  it('start at launch and end where predictions make no sense', () => {
    for (const { id, spacecraft: details } of spacecraft) {
      const launch = utcMsToTdb(Date.parse(details!.launched));
      expect(positionOf(id, launch - 1), id).toBeNull();
      expect(positionOf(id, calendarToTdb(2031, 1, 2)), id).toBeNull();
    }
    expect(positionOf('iss', calendarToTdb(2000, 11, 2))).not.toBeNull();
    expect(positionOf('iss', calendarToTdb(2030, 12, 31))).not.toBeNull();
  });

  it('keep their height for years, and pass smoothly to the drag-free part', () => {
    const start = measuredAt('iss');
    for (const days of [-9000, -3000, -300, 300, 1400]) {
      const height = length(positionOf('iss', start + days)!) - EARTH.radius.equatorial;
      expect(height, `${days} days`).toBeGreaterThan(380);
      expect(height, `${days} days`).toBeLessThan(460);
    }
    const second = 1 / 86_400;
    for (const days of [-10, 10]) {
      const before = positionOf('iss', start + days - second)!;
      const after = positionOf('iss', start + days + second)!;
      // It flies 7.7 km in each of the two seconds.
      expect(distance(before, after)).toBeLessThan(17);
    }
  });

  it('hold weather satellites over the longitudes their operators give', () => {
    const tdb = calendarToTdb(2026, 12, 22);
    for (const [id, longitude] of [
      ['himawari-9', 140.7],
      ['goes-18', -137],
      ['goes-19', -75.2],
    ] as const) {
      const point = subPoint(EARTH.rotation!, tdb, positionOf(id, tdb)!);
      expect(Math.abs(point.lon - longitude), id).toBeLessThan(0.3);
      expect(Math.abs(point.lat), id).toBeLessThan(0.2);
    }
  });

  it('are the same as those of SGP4 on its own, whatever was asked for before', () => {
    // Half a day is the length of its steps.
    const days = [-4000, 0.2, -12, 900.5, -0.5, -4000.3, 3, -3999.5, 0, 0.5, -200.1, 1300];
    const satellites = Object.entries(elements).map(([id, { epoch, ...own }]) => {
      const record = () =>
        json2satrec({
          ...{ OBJECT_NAME: '', OBJECT_ID: '', NORAD_CAT_ID: 0, EPOCH: epoch.replace('Z', '') },
          ...{ MEAN_MOTION: own.meanMotion, ECCENTRICITY: own.eccentricity },
          ...{ INCLINATION: own.inclination, RA_OF_ASC_NODE: own.ascendingNode },
          ...{ ARG_OF_PERICENTER: own.argumentOfPerigee, MEAN_ANOMALY: own.meanAnomaly },
          ...{ BSTAR: 0, MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0, EPHEMERIS_TYPE: 0 },
          ...{ CLASSIFICATION_TYPE: 'U', ELEMENT_SET_NO: 999, REV_AT_EPOCH: 0 },
        });
      return { id, alone: record(), helped: record() };
    });
    let once = 0;
    for (const { id, alone, helped } of satellites) {
      if (alone.irez === 1) once++;
      const steps = new ResonanceSteps(helped);
      for (const day of days) {
        const minutes = day * 1440;
        steps.resume(minutes);
        const [a, b] = [sgp4(alone, minutes), sgp4(helped, minutes)].map((it) => it?.position);
        const what = `${id} after ${day} days`;
        // Neither knows a place for an orbit that has become impossible.
        if (!a || !b) expect(a, what).toBe(b);
        else expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), what).toBeLessThan(1e-3);
      }
    }
    // Those over a fixed longitude.
    expect(once).toBe(7);
  });

  it('are left out of the moons', () => {
    expect(moonsOf('earth').map((body) => body.id)).toEqual(['moon']);
  });
});

describe('sunlight in orbit', () => {
  const sun: Vec3 = [AU_KM, 0, 0];
  const light = (point: Vec3) => sunlitFraction(point, sun, 695_700, [0, 0, 0], 6371);

  it('is blocked behind the Earth and nowhere else', () => {
    expect(light([6800, 0, 0])).toBe(1);
    expect(light([0, 6800, 0])).toBe(1);
    expect(light([-6800, 0, 0])).toBe(0);
    expect(light([-42_164, 0, 0])).toBe(0);
    expect(light([-42_164, 8000, 0])).toBe(1);
  });

  it('fades across the penumbra', () => {
    // Behind the edge of the Earth, half of the Sun's disc is in view.
    expect(light([-42_164, 6371, 0])).toBeCloseTo(0.5, 1);
    let last = 0;
    for (let y = 6100; y <= 6700; y += 20) {
      const now = light([-42_164, y, 0]);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(last).toBe(1);
  });

  it('turns into a ring where the Earth looks smaller than the Sun', () => {
    // 2 million km out, the Earth covers less than half of the disc.
    expect(light([-2e6, 0, 0])).toBeCloseTo(1 - (6371 / 2e6 / (695_700 / (AU_KM + 2e6))) ** 2, 3);
  });
});

it('measures height from the ellipsoid', () => {
  expect(heightAbove(0, 6778.1366, EARTH.radius)).toBeCloseTo(400, 6);
  expect(heightAbove(90, 6756.7519, EARTH.radius)).toBeCloseTo(400, 6);
});

describe('satellites on screen', () => {
  function look(settings: Partial<ViewSettings>, cameraKm = 20_000) {
    const views = new BodyViews();
    for (const view of views.list) view.available = true;
    views.get('iss')!.position = [6800, 0, 0];
    views.updateCamera([cameraKm, 0, 0], 1e-3, {
      ...{ satellites: true, focusId: 'earth', clockRate: 60 },
      ...settings,
    });
    const { presence, steady } = views.get('iss')!;
    return { presence, steady };
  }

  it('appear near the Earth', () => {
    expect(look({}).presence).toBe(1);
    expect(look({}, 1e6).presence).toBe(0);
  });

  it('can be switched off, except for the one in view', () => {
    expect(look({ satellites: false }).presence).toBe(0);
    expect(look({ satellites: false, focusId: 'iss' }).presence).toBe(1);
  });

  it('give way to their orbits when the clock runs too fast to follow them', () => {
    expect(look({ clockRate: 600 }).steady).toBe(1);
    expect(look({ clockRate: -86_400 }).steady).toBe(0);
  });
});
