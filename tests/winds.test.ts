import { describe, expect, it } from 'vitest';
import { DEG } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { fitOnSky, tabulate } from '@/core/math/sky.ts';
import { dot, length, normalize, type Vec3 } from '@/core/math/vec3.ts';
import {
  bendFlow,
  bowWaveAt,
  crossings,
  edgeAt,
  HELIOSPHERE_AXES,
  HELIOSPHERE_NOSE,
  regionOf,
  RIPPLE_AU,
  sizeOf,
  usualEdges,
} from '@/core/physics/heliosphere.ts';
import {
  BOW_SHOCK_NOSE,
  bowShockAt,
  EARTH_RADIUS_KM,
  magnetopause,
  MAGNETOPAUSE_NOSE,
  magnetopauseAt,
  QUIET_WIND,
  shieldAt,
  wavesUntil,
  WAVES,
  windwardOf,
} from '@/core/physics/magnetosphere.ts';
import {
  HOURLY,
  pressureIsMeasured,
  windAtEarth,
  yearlyPressure,
} from '@/core/physics/solarWind.ts';
import { flowAround, meetingSurface, traceWind } from '@/core/physics/windFlow.ts';
import { flattening, longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';

const { 'termination-shock': terminationShockAt, heliopause: heliopauseAt } = usualEdges;
/** Steps of a quarter of a year through a span of years. */
const quarters = (from: number, to: number): number[] =>
  Array.from({ length: (to - from) * 4 }, (_, i) => calendarToTdb(from, 1, 1) + i * 91.3125);

describe('the heliosphere', () => {
  const ecliptic = (longitude: number, latitude: number): Vec3 =>
    applyTranspose([0, 0, 0], HELIOSPHERE_AXES, direction(longitude, latitude));
  const everywhere: Vec3[] = [];
  for (let longitude = 0; longitude < 360; longitude += 6) {
    for (let latitude = -87; latitude < 90; latitude += 6) {
      everywhere.push(direction(longitude, latitude));
    }
  }

  it.each(crossings)('has its $edge where $probe crossed it', ({ edge, toward, au, tdb }) => {
    expect(Math.abs(edgeAt(edge, tdb)(ecliptic(...toward)) - au)).toBeLessThan(0.3);
  });

  it('swells and shrinks as much as with the measured wind in a published model', () => {
    // Onubogu et al. 2026, from 2011 to 2023: 6.4 to 7.8 au for the shock at 75 au, and 6.4 to 9.3 au
    // for the heliopause at 113 au. The shock was furthest late in 2016 and closest in 2021.
    const days = quarters(2011, 2024);
    const swing = (edge: 'termination-shock' | 'heliopause') => {
      const sizes = days.map((tdb) => sizeOf(edge, tdb));
      return Math.max(...sizes) - Math.min(...sizes);
    };
    expect(Math.abs(swing('termination-shock') * 75 - 7.1)).toBeLessThan(0.7);
    expect(Math.abs(swing('heliopause') * 113 - 7.9)).toBeLessThan(1.5);
    const shock = days.map((tdb) => sizeOf('termination-shock', tdb));
    const yearOf = (size: number) => 2011 + shock.indexOf(size) / 4;
    expect(Math.abs(yearOf(Math.max(...shock)) - 2016.8)).toBeLessThan(0.5);
    expect(Math.abs(yearOf(Math.min(...shock.slice(24))) - 2021.2)).toBeLessThan(0.7);
  });

  it('ripples at the published pace, and never lets its edges touch', () => {
    const toward = everywhere.filter(([x], i) => x > 0 && i % 7 === 0);
    let [sum, count] = [0, 0];
    for (const tdb of quarters(1990, 2060)) {
      const shock = edgeAt('termination-shock', tdb);
      const later = edgeAt('termination-shock', tdb + 36.525);
      const heliopause = edgeAt('heliopause', tdb);
      for (const way of toward) {
        sum += Math.abs(later(way) - shock(way)) * 10;
        count++;
        expect(heliopause(way) - shock(way)).toBeGreaterThan(10);
      }
    }
    // Averages for three directions: 2.2, 3.6 and 6.1 au per year.
    expect(sum / count).toBeGreaterThan(3);
    expect(sum / count).toBeLessThan(5);
  });

  it('is lopsided the way that IBEX found', () => {
    // Reisenfeld et al. 2021 and Zirnstein et al. 2022: distance and one standard deviation.
    const measured: [Vec3, number, number][] = [
      [[1, 0, 0], 105, 15],
      [ecliptic(242, -10), 115, 5],
      [[0, 0, 1], 175, 15],
      [ecliptic(0, -87), 135, 6],
      [[0, 1, 0], 170, 15],
      [[0, -1, 0], 170, 15],
    ];
    for (const [toward, au, error] of measured) {
      expect(Math.abs(heliopauseAt(toward) - au)).toBeLessThan(error);
    }
    expect(heliopauseAt([0, 0, 1])).toBeGreaterThan(heliopauseAt([0, 0, -1]) + 25);
  });

  it('has a termination shock with the Sun off its centre', () => {
    // McComas et al. 2019: between 74 and 161 au away, closest on the south side of the nose.
    const distances = everywhere.map(terminationShockAt);
    expect(Math.abs(Math.min(...distances) - 74)).toBeLessThan(2 * RIPPLE_AU['termination-shock']);
    expect(Math.abs(Math.max(...distances) - 161)).toBeLessThan(2 * RIPPLE_AU['termination-shock']);
    const closest = everywhere[distances.indexOf(Math.min(...distances))];
    expect(closest[0]).toBeGreaterThan(0.5);
    expect(closest[2]).toBeLessThan(0);
  });

  it('keeps its edges apart and in order', () => {
    for (const toward of everywhere) {
      expect(heliopauseAt(toward) - terminationShockAt(toward)).toBeGreaterThan(10);
      expect(bowWaveAt(toward)).toBeGreaterThan(heliopauseAt(toward) + 60);
    }
  });

  it('leads the wind around the edge without letting it through', () => {
    for (const toward of everywhere) {
      const edge = heliopauseAt(toward);
      let last = 0;
      for (let au = 5; au < 600; au += 5) {
        const moved = bendFlow(toward, au);
        expect(moved).toBeGreaterThan(last);
        last = moved;
      }
      expect(bendFlow(toward, 1e6) / 1e6).toBeCloseTo(1, 3);
      // The surface of the plain flow lands on the measured one.
      const plain = 112.1 / Math.sqrt((1 + toward[0]) / 2);
      expect(bendFlow(toward, plain)).toBeCloseTo(edge, 6);
    }
  });

  it('points at the constellation Ophiuchus, where the gas between the stars comes from', () => {
    expect(length(HELIOSPHERE_NOSE)).toBeCloseTo(1, 12);
    expect(HELIOSPHERE_NOSE[2]).toBeCloseTo(Math.sin(5.16 * DEG), 12);
  });

  it('knows where a probe is', () => {
    expect(regionOf('new-horizons', 0, 66)).toBe('solar-wind');
    expect(regionOf('voyager-1', 0, 90)).toBe('solar-wind');
    expect(regionOf('voyager-1', 3000, 110)).toBe('heliosheath');
    expect(regionOf('voyager-1', 9000, 170)).toBe('interstellar');
  });
});

describe('a fit on the sky', () => {
  const samples = [
    { toward: [1, 0, 0] as Vec3, value: 0.3, error: 0.001 },
    { toward: [0, 1, 0] as Vec3, value: -0.2, error: 0.001 },
  ];
  const fit = fitOnSky(samples, { spread: 0.2, reach: 0.5 });

  it('agrees with the measurements and forgets them far away', () => {
    for (const { toward, value } of samples) expect(fit(toward)).toBeCloseTo(value, 3);
    expect(Math.abs(fit([-1, 0, 0]))).toBeLessThan(0.02);
  });

  it('gives the same from a table, also at the poles and across the seam', () => {
    const table = tabulate(fit);
    for (const [x, y, z] of [
      [1, 0.001, 0],
      [0, 1, 0.0001],
      [0, 1, -0.0001],
      [-0.3, 0.8, -0.5],
      [-1, 0, 0],
    ]) {
      const toward = normalize([0, 0, 0], [x, y, z]);
      expect(table(toward)).toBeCloseTo(fit(toward), 3);
    }
  });
});

describe('flow around an obstacle', () => {
  const nose = 10;
  const field = flowAround(nose, 1);

  it('stops at the front and is undisturbed far away', () => {
    expect(field(nose, 0)[0]).toBeCloseTo(0, 12);
    const [x, rho] = field(3000, 4000);
    expect(x).toBeCloseTo(-1, 4);
    expect(rho).toBeCloseTo(0, 4);
  });

  it('never crosses the surface where the winds meet', () => {
    const check = (start: [number, number], outside: boolean) => {
      const { points, length: steps } = traceWind(field, start, 0.05, -60, 8000);
      expect(points[steps * 2 - 2]).toBeLessThan(-59);
      for (let i = 0; i < steps; i++) {
        const [x, rho] = [points[i * 2], points[i * 2 + 1]];
        const surface = meetingSurface(nose, Math.atan2(rho, x));
        if (outside) expect(Math.hypot(x, rho)).toBeGreaterThan(surface);
        else expect(Math.hypot(x, rho)).toBeLessThan(surface);
      }
    };
    check([40, 0.5], true);
    check([40, 20], true);
    check([5 * Math.cos(0.1), 5 * Math.sin(0.1)], false);
    check([-3, 4], false);
  });
});

describe('the magnetic shield of the Earth', () => {
  it('ends about ten Earth radii towards the Sun on an ordinary day', () => {
    // Values of the published formula for 2 nPa and no north-south field.
    expect(MAGNETOPAUSE_NOSE).toBeCloseTo(10.25, 2);
    expect(magnetopauseAt(0)).toBeCloseTo(MAGNETOPAUSE_NOSE, 12);
    expect(magnetopauseAt(90 * DEG)).toBeCloseTo(15.43, 1);
  });

  it('shrinks under a storm', () => {
    const storm = magnetopause({ ...QUIET_WIND, pressure: 20, fieldNorth: -15 });
    expect(storm.nose).toBeLessThan(7);
  });

  it('has a bow shock about 85,000 km out that stays outside', () => {
    expect(BOW_SHOCK_NOSE * EARTH_RADIUS_KM).toBeGreaterThan(80_000);
    expect(BOW_SHOCK_NOSE * EARTH_RADIUS_KM).toBeLessThan(95_000);
    expect(bowShockAt(BOW_SHOCK_NOSE)).toBe(0);
    for (let angle = 5; angle < 140; angle += 5) {
      const r = magnetopauseAt(angle * DEG);
      expect(bowShockAt(r * Math.cos(angle * DEG))).toBeGreaterThan(r * Math.sin(angle * DEG));
    }
  });

  it('answers to every gust of the measured wind', () => {
    const hours = Array.from({ length: 27 * 24 }, (_, i) => shieldAt(HOURLY.start + i / 24));
    const noses = hours.map(({ nose }) => nose);
    // The tightest hour, 4.67 nPa with the field 9.6 nT to the south on 31 October 2026, and the
    // calmest one, 0.74 nPa.
    expect(Math.min(...noses)).toBeCloseTo(7.82, 1);
    expect(Math.max(...noses)).toBeGreaterThan(11.4);
    expect(Math.max(...noses)).toBeLessThan(12.2);
    for (const { nose, size } of hours) expect(size).toBeCloseTo(nose / MAGNETOPAUSE_NOSE, 12);
  });

  it('is as large as published for years of strong and weak wind', () => {
    // Samsonov et al. 2019, JGR 124: 9.59 Earth radii in 1991 and 11.04 in 2009, with this formula.
    const average = (year: number) => {
      const days = Array.from({ length: 27 * 24 }, (_, i) => calendarToTdb(year, 6, 18) + i / 24);
      return days.reduce((sum, tdb) => sum + shieldAt(tdb).nose, 0) / days.length;
    };
    expect(Math.abs(average(1991) - 9.59)).toBeLessThan(0.3);
    expect(Math.abs(average(2009) - 11.04)).toBeLessThan(0.3);
  });

  it('turns with the wind like a windsock', () => {
    const still = windwardOf([1, 0, 0], [0, 1e-6, 0]);
    expect(dot(still, [-1, 0, 0])).toBeCloseTo(1, 9);
    // Blowing 8 degrees to the side the Earth comes from, it arrives from the side it goes to.
    const aside = windwardOf([1, 0, 0], [0, 1e-6, 0], { longitude: 8 * DEG, latitude: 0 });
    expect(aside[1]).toBeCloseTo(Math.sin(8 * DEG), 6);
    const north = windwardOf([1, 0, 0], [0, 1e-6, 0], { longitude: 0, latitude: 5 * DEG });
    expect(north[2]).toBeCloseTo(-Math.sin(5 * DEG), 6);
  });

  it('has waves as long as the ones that satellites met', () => {
    const { run, length: measured } = WAVES.measured;
    const long = 0.01 / (wavesUntil(run + 0.01) - wavesUntil(run));
    expect(long).toBeCloseTo(measured, 1);
    // 200 km/s down the tail (Hasegawa 2012).
    expect((long * EARTH_RADIUS_KM) / WAVES.periodSeconds).toBeCloseTo(200, -1);
    expect(wavesUntil(5)).toBe(0);
  });

  it('is tilted by the motion of the Earth, by about four degrees', () => {
    const windward = windwardOf([1, 0, 0], [0, 29.8, 0]);
    expect(length(windward)).toBeCloseTo(1, 12);
    expect(Math.acos(dot(windward, [-1, 0, 0])) / DEG).toBeCloseTo(4.26, 1);
    // The Earth meets the wind from ahead, so it seems to come from there.
    expect(windward[1]).toBeGreaterThan(0);
  });
});

describe('the record of the solar wind', () => {
  it('gives the hours and years as they were measured', () => {
    // 30 October 2026, 11:00: 7.02 nPa, 0.1 nT to the south, 6.3 degrees aside and 1.6 to the south.
    const gust = windAtEarth(calendarToTdb(2026, 10, 30) + 11 / 24);
    expect(gust.pressure).toBeCloseTo(7.02, 1);
    expect(gust.fieldNorth).toBeCloseTo(-0.1, 2);
    expect(gust.longitude / DEG).toBeCloseTo(-6.3, 2);
    expect(gust.latitude / DEG).toBeCloseTo(-1.6, 2);
    expect(yearlyPressure(calendarToTdb(2009, 7, 2))).toBeCloseTo(1.31, 2);
    expect(yearlyPressure(calendarToTdb(1991, 7, 2))).toBeCloseTo(3.69, 2);
  });

  it('goes on without jumps outside the record, and says so', () => {
    for (const year of [1800, 1964, 2027, 2199]) {
      const start = calendarToTdb(year, 1, 1);
      for (let hour = 0; hour < 700; hour++) {
        const [a, b] = [0, 0.01].map((part) => windAtEarth(start + (hour + part) / 24));
        expect(a.pressure).toBeGreaterThan(0.5);
        expect(Math.abs(b.pressure - a.pressure)).toBeLessThan(0.15);
      }
    }
    expect(pressureIsMeasured(calendarToTdb(1963, 6, 1))).toBe(false);
    expect(pressureIsMeasured(calendarToTdb(1975, 6, 1))).toBe(true);
    expect(pressureIsMeasured(calendarToTdb(2030, 6, 1))).toBe(false);
  });
});

describe('shapes', () => {
  const radiusOf = (id: string) => bodyById(id)!.radius;

  it('are nearly round for the Earth and clearly not for Saturn', () => {
    expect(flattening(radiusOf('earth'))).toBeCloseTo(1 / 298.25, 5);
    expect(flattening(radiusOf('saturn'))).toBeCloseTo(0.098, 3);
    expect(flattening(radiusOf('venus'))).toBe(0);
  });

  it('keep all three axes of small bodies', () => {
    expect(semiAxes(radiusOf('haumea'))).toEqual([1161, 852, 513]);
    expect(semiAxes(radiusOf('mars'))).toEqual([3396.19, 3396.19, 3376.2]);
    expect(longestRadius(radiusOf('eros'))).toBe(17.2);
  });
});
