import { describe, expect, it } from 'vitest';
import { plasmaAt, pulsarGlow } from '@/core/stars/plasma.ts';
import { lives } from '@/core/stars/lives.ts';
import { heaviestLife, heavyLife, redDwarfLife } from '@/core/stars/otherLives.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { BARE, DWARF, sunLife, TIP, TODAY } from '@/core/stars/sunLife.ts';
import published from './fixtures/star-lives.json';

const { highEnergyLight, atHundredMillionYears, corona, windOf15, giantsBelow } = published.plasma;
const startOf = (life: StarLife, id: string) => life.stages.find((one) => one.id === id)!.start;

describe('plasma of the Sun', () => {
  it('calms down with age as in the published law', () => {
    expect(plasmaAt(sunLife, TODAY).activity).toBe(1);
    for (const { yearsAgo, times } of highEnergyLight) {
      expect(plasmaAt(sunLife, TODAY - yearsAgo).activity / times).toBeGreaterThan(0.8);
      expect(plasmaAt(sunLife, TODAY - yearsAgo).activity / times).toBeLessThan(1.2);
    }
    const young = plasmaAt(sunLife, 50e6).activity;
    expect(Math.abs(young / atHundredMillionYears - 1)).toBeLessThan(0.15);
    // The law starts there, and does not run off to infinity before.
    expect(plasmaAt(sunLife, sunLife.firstAge).activity).toBeCloseTo(young, 5);
  });

  it('has a corona until it is about as wide as in the published model', () => {
    const wide = (radius: number) =>
      sunLife.whole.find((state) => state.age > TODAY && state.radius > radius)!.age;
    expect(plasmaAt(sunLife, wide(corona.with * 0.9)).corona).toBeGreaterThan(0.9);
    const giant = plasmaAt(sunLife, wide(corona.without));
    expect(giant).toMatchObject({ corona: 0, slow: 1, activity: 0 });
    expect(giant.speed![1]).toBeLessThanOrEqual(giantsBelow);
    expect(plasmaAt(sunLife, TIP)).toMatchObject({ corona: 0, slow: 1 });
  });

  it('gets a fast wind from the bare core, and none as a white dwarf', () => {
    const speeds = Array.from({ length: 200 }, (_, i) => {
      const { fast, speed } = plasmaAt(sunLife, BARE + (i / 200) * (DWARF - BARE));
      return fast === 1 ? speed![0] : 0;
    });
    expect(Math.max(...speeds)).toBeGreaterThan(2000);
    expect(plasmaAt(sunLife, sunLife.lastAge)).toMatchObject({ corona: 0, slow: 0, fast: 0 });
  });
});

describe('plasma of other stars', () => {
  it('leaves hot stars as fast as published', () => {
    const { fast, corona: held, speed } = plasmaAt(heavyLife, 0);
    expect([fast, held]).toEqual([1, 0]);
    expect(Math.abs(speed![0] / windOf15 - 1)).toBeLessThan(0.1);
    expect(plasmaAt(heaviestLife, startOf(heaviestLife, 'bare-core') + 1e5).speed).toEqual([
      1800, 1800,
    ]);
  });

  it('is slow on supergiants', () => {
    const { slow, corona: held, speed } = plasmaAt(heavyLife, 13e6);
    expect([slow, held, speed]).toEqual([1, 0, [25, 25]]);
  });

  it('keeps red dwarfs stormy for billions of years, but not for trillions', () => {
    const { activity, corona: held } = plasmaAt(redDwarfLife, 4e9);
    expect(held).toBe(1);
    expect(activity).toBeGreaterThan(100);
    expect(plasmaAt(redDwarfLife, 1e12).activity).toBeLessThan(1);
    expect(plasmaAt(redDwarfLife, redDwarfLife.lastAge).corona).toBe(0);
  });

  it('is gone around a black hole, and glows around a young pulsar', () => {
    expect(plasmaAt(heaviestLife, heaviestLife.lastAge)).toMatchObject({ slow: 0, fast: 0 });
    expect(pulsarGlow(heavyLife, heavyLife.collapse! + 1000)).toBe(1);
    expect(pulsarGlow(heavyLife, heavyLife.lastAge)).toBe(0);
    expect(pulsarGlow(heaviestLife, heaviestLife.lastAge)).toBe(0);
  });

  it.each(lives)('has sound numbers for every moment: $title', (life) => {
    for (let s = 0; s <= life.seconds; s += 0.05) {
      const { corona: held, slow, fast, activity, speed } = plasmaAt(life, life.ageAt(s));
      for (const share of [held, slow, fast]) {
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(1);
      }
      expect(held + slow + fast).toBeLessThanOrEqual(1.000001);
      expect([activity, ...(speed ?? [])].every(Number.isFinite)).toBe(true);
    }
  });
});
