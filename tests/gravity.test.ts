import { describe, expect, it } from 'vitest';
import { MergerTime } from '@/app/MergerTime.ts';
import { SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import {
  FIRST,
  FIRST_WAVE,
  FIRST_WAVE_POSITION,
  holesAt,
  LAST,
  LENGTH_KM,
  MERGER,
  pairAt,
  PLANCK_POWER,
  powerAt,
  radiatedUntil,
  signalAt,
  soundOf,
  speedAt,
  TIME_SECONDS,
  TOTAL_MASS,
  TRAVEL_GYR,
  waveHertz,
} from '@/core/gravity/firstWave.ts';
import { distance, length } from '@/core/math/vec3.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';

const times = Array.from({ length: LAST - FIRST - 1 }, (_, i) => FIRST + 1 + i);

describe('the first gravitational wave', () => {
  it('carries the energy and the power that were measured', () => {
    // GWTC-1, table III: 3.1 +- 0.4 Suns and 3.6 +- 0.4 x 10^49 W.
    expect(Math.abs(radiatedUntil(LAST) - FIRST_WAVE.radiated)).toBeLessThan(0.1);
    const strongest = Math.max(...times.map(powerAt)) * PLANCK_POWER;
    expect(strongest / FIRST_WAVE.peakPower).toBeCloseTo(1, 1);
    expect(FIRST_WAVE.finalMass + FIRST_WAVE.radiated).toBeCloseTo(TOTAL_MASS, 1);
  });

  it('rises from 35 to 250 hertz within a fifth of a second', () => {
    // Abbott et al. 2016, Phys. Rev. Lett. 116, 061102.
    const start = times.find((time) => waveHertz(time) > 35)! * TIME_SECONDS;
    expect(start).toBeGreaterThan(-0.2);
    expect(start).toBeLessThan(-0.08);
    expect(waveHertz(0)).toBeGreaterThan(130);
    expect(waveHertz(0)).toBeLessThan(180);
    // Figure 2 there: from about 0.3 to 0.6 times the speed of light.
    expect(speedAt(-300)).toBeCloseTo(0.34, 1);
    expect(speedAt(MERGER)).toBeCloseTo(0.57, 1);
  });

  it('rings like a black hole of the measured mass and spin', () => {
    // Berti, Cardoso & Will 2006, Phys. Rev. D 73, 064030, table VIII, for l = m = 2.
    const slack = 1 - FIRST_WAVE.finalSpin;
    const seconds = ((TIME_SECONDS / TOTAL_MASS) * FIRST_WAVE.finalMass) as number;
    const hertz = (1.5251 - 1.1568 * slack ** 0.1292) / (TAU * seconds);
    const quality = 0.7 + 1.4187 * slack ** -0.499;
    const fading = quality / (Math.PI * hertz);
    expect(Math.abs(waveHertz(45) / hertz - 1)).toBeLessThan(0.02);
    const [early, late] = [30, 60].map((time) => pairAt(time).amplitude);
    const measured = (30 * TIME_SECONDS) / Math.log(early / late);
    expect(Math.abs(measured / fading - 1)).toBeLessThan(0.04);
  });

  it('brings the holes together without a jump', () => {
    let last = pairAt(FIRST);
    for (const time of times) {
      const now = pairAt(time);
      expect(now.distance).toBeLessThanOrEqual(last.distance);
      expect(last.distance - now.distance).toBeLessThan(0.5);
      expect(now.angle).toBeGreaterThanOrEqual(last.angle);
      expect(now.angle - last.angle).toBeLessThan(0.35);
      last = now;
    }
    // Beyond two radii of the final hole they are apart, and at the end they are one.
    expect(pairAt(-300).distance * LENGTH_KM).toBeGreaterThan(800);
    expect(last.distance).toBeLessThan(0.001);
  });

  it('keeps the middle of the mass in place', () => {
    for (const time of [FIRST, -100, 0]) {
      const [a, b] = holesAt(time);
      const middle = a.place.map((value, i) => value * a.mass + b.place[i] * b.mass);
      expect(Math.hypot(...middle)).toBeLessThan(1e-9);
      expect(distance(a.place, b.place)).toBeCloseTo(pairAt(time).distance, 9);
    }
    const [a, b] = holesAt(LAST);
    expect(Math.abs((a.mass + b.mass) * TOTAL_MASS - FIRST_WAVE.finalMass)).toBeLessThan(0.7);
  });

  it('comes from 1.2 billion light-years away', () => {
    expect(TRAVEL_GYR).toBeCloseTo(1.22, 2);
    // Space has grown on the way, so today it is a bit further.
    const today = length(FIRST_WAVE_POSITION) / LIGHT_YEAR_KM / 1e9;
    expect(today).toBeGreaterThan(TRAVEL_GYR);
    expect(today).toBeLessThan(1.35);
    expect((LENGTH_KM / SPEED_OF_LIGHT_KMS) * 1.09).toBeCloseTo(TIME_SECONDS, 12);
  });

  it('gives a signal and a sound within bounds', () => {
    expect(signalAt(0)).toBeCloseTo(1, 6);
    const sound = soundOf(8000, 400);
    expect(sound.length / 8000).toBeCloseTo((LAST - FIRST) * TIME_SECONDS, 2);
    expect(Math.max(...sound.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(Math.abs(sound[0]) + Math.abs(sound.at(-1)!)).toBeLessThan(0.01);
  });

  it('starts over at the end', () => {
    const time = new MergerTime(true);
    const start = time.seconds;
    time.advance(1);
    expect(time.seconds).toBe(start);
    time.active = true;
    time.advance(1);
    expect(time.seconds).toBeGreaterThan(start);
    time.set(1);
    time.advance(0.1);
    expect(time.seconds).toBe(start);
    time.reverse();
    time.advance(0.1);
    expect(time.seconds).toBeGreaterThan(0);
    time.now();
    expect([time.seconds, time.rate > 0]).toEqual([start, true]);
  });
});
