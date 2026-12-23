import { describe, expect, it } from 'vitest';
import { FARTHEST, shotDistance, swellingAt } from '@/app/life.ts';
import { lives } from '@/core/stars/lives.ts';
import {
  fireballStrength,
  heavyLife,
  heaviestLife,
  redDwarfLife,
} from '@/core/stars/otherLives.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { sunLife } from '@/core/stars/sunLife.ts';
import { momentIn } from '@/ui/lifeFacts.tsx';
import published from './fixtures/star-lives.json';

const DAY = 1 / 365.25;
const off = (value: number, expected: number) => Math.abs(value / expected - 1);
const stage = (life: StarLife, id: string) => life.stages.find((one) => one.id === id)!;
const kelvin = (eV: number) => eV * 11_604.5;

describe('red dwarf', () => {
  const { burnsForMoreThan, greatestLight, end } = published.laughlin1997;

  it('burns as long as in the published model, and never gets bright', () => {
    const { end: hottest } = stage(redDwarfLife, 'blue');
    expect(hottest).toBeGreaterThan(burnsForMoreThan);
    expect(hottest).toBeLessThan(1.05 * burnsForMoreThan);
    for (const { age, light, radius } of redDwarfLife.whole) {
      // While it still shrinks it is wide and bright.
      if (age < stage(redDwarfLife, 'small-birth').end) continue;
      expect(light).toBeLessThanOrEqual(greatestLight);
      expect(radius).toBeLessThan(0.2);
    }
  });

  it('ends as the last published model', () => {
    const last = redDwarfLife.stateAt(redDwarfLife.lastAge);
    expect(off(last.light, end.light)).toBeLessThan(0.01);
    expect(off(last.temperature, end.temperature)).toBeLessThan(0.01);
    expect(redDwarfLife.lastAge - stage(redDwarfLife, 'warmer').end).toBeCloseTo(end.afterCore, -6);
  });
});

describe('massive stars', () => {
  it.each([
    [heavyLife, published.massive['15'], 'blue-star', 'supergiant'],
    [heaviestLife, published.massive['40'], 'blue-giant', 'bare-core'],
  ] as const)('$title: burn as fast as in other models', (life, model, hydrogen, helium) => {
    const giant = stage(life, hydrogen).end;
    for (const years of model.hydrogen) expect(off(giant, years)).toBeLessThan(0.12);
    for (const years of model.helium) {
      expect(off(stage(life, helium).end - giant, years)).toBeLessThan(0.26);
    }
    const left = life.stateAt(life.collapse!).mass;
    expect(Math.min(...model.final.map((mass) => off(left, mass)))).toBeLessThan(0.17);
  });

  it('give as much light as in another model of 15 Suns', () => {
    const { hydrogen, collapse } = published.woosleyJanka2005;
    const middle = heavyLife.stateAt(stage(heavyLife, 'blue-star').end / 2);
    expect(off(middle.light, hydrogen)).toBeLessThan(0.06);
    expect(off(heavyLife.stateAt(heavyLife.collapse!).light, collapse)).toBeLessThan(0.03);
  });

  // The record comes from a model of the explosion; these rows from the spectra of the real one.
  it('explode like the supernova SN 1999em', () => {
    for (const { day, speed, temperature } of published.sn1999em.rows) {
      const state = heavyLife.stateAt(heavyLife.collapse! + day * DAY);
      expect(off(state.radius * SUN_RADIUS_KM, speed * day * 86_400)).toBeLessThan(0.25);
      expect(off(state.temperature, temperature)).toBeLessThan(0.2);
    }
  });

  it('go from star to ball of gas to neutron star', () => {
    const at = (days: number) => heavyLife.kindAt(heavyLife.collapse! + days * DAY);
    expect([1, 2, 140, 160].map(at)).toEqual(['star', 'fireball', 'fireball', 'neutron-star']);
    expect(fireballStrength(heavyLife.collapse! + 20 * DAY)).toBe(1);
    expect(fireballStrength(heavyLife.collapse! + 150 * DAY)).toBeCloseTo(0, 6);
    expect(heavyLife.gas(heavyLife.collapse! + 20 * DAY)).toBeNull();
    const [young, old] = [1000, 20_000].map((years) => heavyLife.gas(heavyLife.collapse! + years)!);
    expect(old.radius).toBeGreaterThan(young.radius);
  });

  it('leave a neutron star as warm as those in the sky', () => {
    const { upTo, b0656 } = published.crab;
    const warmth = (years: number) => heavyLife.stateAt(heavyLife.collapse! + years).temperature;
    expect(warmth(upTo.years)).toBeLessThan(kelvin(upTo.eV));
    expect(off(warmth(b0656.years), kelvin(b0656.eV))).toBeLessThan(0.35);
  });

  it('leave a black hole of the right size, without light', () => {
    const { mass, radius, light, temperature } = heaviestLife.stateAt(heaviestLife.lastAge);
    expect(off(radius * SUN_RADIUS_KM, published.hole.perSun * mass)).toBeLessThan(1e-3);
    expect([light, temperature]).toEqual([0, 0]);
    expect(heaviestLife.kindAt(heaviestLife.lastAge)).toBe('black-hole');
  });
});

describe('every life', () => {
  it.each(lives)('keeps the camera outside the star: $title', (life) => {
    const shares = Array.from({ length: Math.ceil(life.seconds * 10) }, (_, i) => {
      const { radius } = life.stateAt(life.ageAt(i / 10));
      return { s: i / 10, share: (radius * SUN_RADIUS_KM) / shotDistance(life, i / 10) };
    });
    // At a ninth of the view and less, it is still far from filling it.
    expect(shares.filter(({ share }) => share > 0.39)).toEqual([]);
  });

  it.each(lives)('lets the camera go as far as the story needs: $title', (life) => {
    const shots = Array.from({ length: Math.ceil(life.seconds) }, (_, s) => shotDistance(life, s));
    // With some room to zoom out by hand.
    expect(Math.max(...shots)).toBeLessThan(FARTHEST / 1.5);
  });

  it.each(lives)('has numbers for every moment: $title', (life) => {
    for (let s = 0; s <= life.seconds; s += 0.03) {
      for (const value of Object.values(life.stateAt(life.ageAt(s)))) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });

  it('tells ages as suits the star', () => {
    const collapse = heavyLife.collapse!;
    expect(momentIn(heavyLife, heavyLife.firstAge)).toBe('the beginning');
    expect(momentIn(heavyLife, 4.7e6)).toBe('5.00 million years old');
    expect(momentIn(sunLife, sunLife.firstAge)).toBe('100,000 years before the star is born');
    expect(momentIn(sunLife, -49e6)).toBe('1.00 million years after its birth');
    expect(momentIn(heavyLife, collapse - 18 * DAY)).toBe('18 days before the collapse');
    expect(momentIn(heavyLife, collapse + 1000)).toBe('1,000 years after the collapse');
    expect(momentIn(redDwarfLife, 3.05e12)).toBe('3.05 trillion years old');
  });
});

describe('a star that swells or shrinks', () => {
  /** Seconds in which the star changes its size, between two that lie in one stage or in neighbours. */
  const change = (life: StarLife, id: string, from: number, to: number) => {
    const start = life.stageStarts[life.stages.findIndex((stage) => stage.id === id)];
    const at = (seconds: number) => ({
      radius: life.stateAt(life.ageAt(start + seconds)).radius,
      camera: shotDistance(life, start + seconds),
    });
    const [before, after] = [at(from), at(to)];
    return { size: after.radius / before.radius, camera: after.camera / before.camera };
  };

  it.each([
    ['the Sun, first', sunLife, 'giant', 5, 8.5, 1.8],
    ['the Sun, up to its largest', sunLife, 'giant', 12, 26, 4],
    ['the Sun, after the flash', sunLife, 'helium', 0, 4, 0.2],
    ['the Sun, once more', sunLife, 'second-giant', 3, 8, 2.5],
    ['15 Suns', heavyLife, 'heavy-swelling', 4, 10, 7],
    ['40 Suns', heaviestLife, 'heaviest-swelling', 3.5, 9, 8],
    ['40 Suns, bare at last', heaviestLife, 'bare-core', 0, 2.5, 0.5],
  ] as const)('is watched by a camera that stands still: %s', (_, life, id, from, to, least) => {
    const { size, camera } = change(life, id, from, to);
    if (least > 1) expect(size).toBeGreaterThan(least);
    else expect(size).toBeLessThan(least);
    expect(Math.abs(camera - 1)).toBeLessThan(0.02);
  });

  it('is told apart from one at rest', () => {
    const during = (life: StarLife, id: string, seconds: number) =>
      swellingAt(
        life,
        life.stageStarts[life.stages.findIndex((stage) => stage.id === id)] + seconds,
      );
    expect(during(heavyLife, 'heavy-swelling', 5)).toBeGreaterThan(0.3);
    expect(during(sunLife, 'helium', 2)).toBeLessThan(-0.3);
    expect(Math.abs(during(heavyLife, 'supergiant', 5))).toBeLessThan(0.02);
    // A neutron star is not a shrunken ball of fire.
    expect(during(heavyLife, 'wreckage', 5)).toBe(0);
  });
});
