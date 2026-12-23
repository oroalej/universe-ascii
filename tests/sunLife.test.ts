import { describe, expect, it } from 'vitest';
import { LifeTime } from '@/app/LifeTime.ts';
import { shotDistance } from '@/app/life.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { AU_KM } from '@/core/constants.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { lives } from '@/core/stars/lives.ts';
import {
  BARE,
  DWARF,
  orbitGrowth,
  sunLife,
  sunlightOnEarth,
  swallowedAt,
  TIP,
  TODAY,
} from '@/core/stars/sunLife.ts';
import published from './fixtures/sun-life.json';

const {
  stateAt: sunAt,
  ageAt,
  secondsAt,
  sinceBirth,
  gas: gasShell,
  lastAge: LAST_AGE,
  seconds: STORY_SECONDS,
  whole: wholeLife,
} = sunLife;
const { schroderSmith2008: model, eridaniB } = published;
const off = (value: number, expected: number) => Math.abs(value / expected - 1);

describe('life of the Sun', () => {
  it('agrees with the published model of the Sun', () => {
    for (const row of model.rows) {
      const state = sunAt(row.age * 1e9);
      expect(off(state.light, row.light)).toBeLessThan(0.04);
      expect(off(state.radius, row.radius)).toBeLessThan(0.03);
      expect(off(state.temperature, row.temperature)).toBeLessThan(0.006);
      expect(state.mass).toBeCloseTo(row.mass, 3);
    }
    expect(sunAt(LAST_AGE).mass).toBeCloseTo(model.finalMass, 4);
  });

  it('is today exactly what the Sun is today', () => {
    const { light, radius, mass, temperature } = sunAt(TODAY);
    expect([light, radius, mass]).toEqual([1, 1, 1]);
    expect(temperature).toBeCloseTo(5772, 6);
  });

  // Neither number went into the record: its shape there comes from another set of tracks.
  it('reaches the Earth when and where the published model says', () => {
    const reach = (age: number) => (sunAt(age).radius * SUN_RADIUS_KM) / AU_KM;
    expect(TIP - swallowedAt('earth')).toBe(model.earthGoneBeforeTipMyr * 1e6);
    expect(reach(TIP) - reach(swallowedAt('earth'))).toBeCloseTo(model.stillToGrowAu, 1);
    // Mars stays outside, on its wider orbit.
    expect(reach(TIP)).toBeLessThan(1.38 * orbitGrowth(sunAt(TIP)));
  });

  it('ends as wide as a measured white dwarf, by the usual law of size and mass', () => {
    const { radius, mass } = sunAt(LAST_AGE);
    const expected = eridaniB.radius * (eridaniB.mass / mass) ** (1 / 3);
    expect(off(radius, expected)).toBeLessThan(0.03);
  });

  it('never jumps: every quantity changes step by step', () => {
    // Before that a cloud falls in, and only then there is a star.
    const born = sunLife.stageStarts[1];
    let last = sunAt(ageAt(born));
    for (let s = born + 0.02; s <= STORY_SECONDS; s += 0.02) {
      const next = sunAt(ageAt(s));
      expect(next.age).toBeGreaterThan(last.age);
      expect(next.mass).toBeLessThanOrEqual(next.age < 0 ? 1 : last.mass);
      expect(Math.abs(Math.log(next.radius / last.radius))).toBeLessThan(0.35);
      last = next;
    }
  });

  it('makes the Earth brighter, then swallows it', () => {
    expect(sunlightOnEarth(sunAt(TODAY + 1.1e9))).toBeCloseTo(1.1, 1);
    expect(sunlightOnEarth(sunAt(TIP))).toBeNull();
    expect(swallowedAt('mars')).toBe(Infinity);
  });

  it('counts the first years from birth', () => {
    expect(sinceBirth(wholeLife[0].age)).toBe(-100_000);
    expect(sinceBirth(-49e6)).toBe(1e6);
    expect(sinceBirth(TODAY)).toBe(TODAY);
  });

  it('shows the gas only while there is some to see', () => {
    expect(gasShell(TODAY)).toBeNull();
    expect(gasShell(DWARF + 1e6)).toBeNull();
    const early = gasShell(BARE + 3000)!;
    const late = gasShell(BARE + 20_000)!;
    expect(early.glow).toBe(0);
    expect(late.glow).toBe(1);
    expect(late.radius).toBeGreaterThan(early.radius);
  });
});

describe('the story', () => {
  it.each(lives)('finds every age again: $title', (life) => {
    for (let s = 0; s <= life.seconds; s += 0.7) {
      expect(life.secondsAt(life.ageAt(s))).toBeCloseTo(s, 2);
    }
  });

  it.each(lives)('starts each stage where the last one ends: $title', (life) => {
    life.stages.forEach((stage, i) => {
      expect(Math.abs(life.ageAt(life.stageStarts[i]) / (stage.start || 1) - 1)).toBeLessThan(
        stage.start ? 1e-9 : 2,
      );
      expect(life.stageAt(stage.start).id).toBe(stage.id);
      expect(stage.end).toBeGreaterThan(stage.start);
    });
    expect(life.stages[life.stages.length - 1].end).toBe(life.lastAge);
  });

  it('keeps the camera outside the Sun, close enough to see it grow', () => {
    const share = (s: number) =>
      (sunAt(ageAt(s)).radius * SUN_RADIUS_KM) / shotDistance(sunLife, s);
    for (let s = 0; s <= STORY_SECONDS; s += 0.1) expect(share(s)).toBeLessThan(0.4);
    expect(share(secondsAt(TIP))).toBeGreaterThan(1.4 * share(secondsAt(TODAY)));
  });

  it('stops at the end, and starts over from there', () => {
    const life = new LifeTime(true);
    expect(life.age).toBeCloseTo(TODAY, -3);
    life.advance(5);
    expect(life.age).toBeCloseTo(TODAY, -3);
    life.active = true;
    life.advance(STORY_SECONDS);
    expect(life.age).toBe(LAST_AGE);
    expect(life.playing).toBe(false);
    life.togglePlaying();
    expect(life.seconds).toBe(0);
    life.reverse();
    life.advance(1);
    expect(life.playing).toBe(false);
  });

  it('goes into a link and back', () => {
    const view = { focus: 'sun', site: null, distance: 7e8, yaw: 1, pitch: 0.4, motion: null };
    const life = { star: 'heavy', age: 13_637_701.589253 } as const;
    const link = formatView({ ...view, tdb: 0, trueLength: false, galaxy: false, life });
    expect(parseView(link)).toMatchObject({ life, distance: 7e8, focus: null });
    expect(parseView('#view=life').life).toEqual({ star: 'sun', age: TODAY });
    expect(parseView('#focus=sun').life).toBeNull();
  });
});
