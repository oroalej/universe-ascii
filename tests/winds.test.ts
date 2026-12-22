import { describe, expect, it } from 'vitest';
import { DEG } from '@/core/constants.ts';
import { dot, length } from '@/core/math/vec3.ts';
import {
  crossings,
  HELIOPAUSE_NOSE_AU,
  HELIOSPHERE_NOSE,
  heliopauseAt,
  regionOf,
  TERMINATION_SHOCK_AU,
} from '@/core/physics/heliosphere.ts';
import {
  BOW_SHOCK_NOSE,
  bowShockAt,
  EARTH_RADIUS_KM,
  magnetopause,
  MAGNETOPAUSE_NOSE,
  magnetopauseAt,
  QUIET_WIND,
  windwardOf,
} from '@/core/physics/magnetosphere.ts';
import { flowAround, meetingSurface, traceWind } from '@/core/physics/windFlow.ts';
import { flattening, longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { bodyById } from '@/core/bodies/index.ts';

describe('the heliosphere', () => {
  it('has a boundary that fits both Voyagers to 6 percent', () => {
    // Directions of the crossings, as angles from the nose.
    for (const [probe, angle] of [
      ['voyager-1', 29.9],
      ['voyager-2', 52.6],
    ] as const) {
      const { au } = crossings.find((c) => c.probe === probe && c.edge === 'heliopause')!;
      expect(Math.abs(heliopauseAt(angle * DEG) / au - 1)).toBeLessThan(0.06);
    }
    expect(heliopauseAt(0)).toBe(HELIOPAUSE_NOSE_AU);
    const shocks = crossings.filter((c) => c.edge === 'termination-shock').map((c) => c.au);
    expect((shocks[0] + shocks[1]) / 2).toBeCloseTo(TERMINATION_SHOCK_AU, 0);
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

  it('is tilted by the motion of the Earth, by about four degrees', () => {
    const windward = windwardOf([1, 0, 0], [0, 29.8, 0]);
    expect(length(windward)).toBeCloseTo(1, 12);
    expect(Math.acos(dot(windward, [-1, 0, 0])) / DEG).toBeCloseTo(4.26, 1);
    // The Earth meets the wind from ahead, so it seems to come from there.
    expect(windward[1]).toBeGreaterThan(0);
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
