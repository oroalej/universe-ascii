import { describe, expect, it } from 'vitest';
import { AU_KM } from '@/core/constants.ts';
import { bubble, CLOUD_FALLS, discEdges, heavyNursery, sunNursery } from '@/core/stars/birth.ts';
import { insideAt, deepInside, MOST_LAYERS } from '@/core/stars/inside.ts';
import { eventAt, lifeEvents, likenesses } from '@/core/stars/lifeEvents.ts';
import { lives } from '@/core/stars/lives.ts';
import { heaviestLife, heavyLife, redDwarfLife } from '@/core/stars/otherLives.ts';
import { habitableZone, sunLife, TIP, TODAY } from '@/core/stars/sunLife.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { nebulae } from '@/core/cosmos/nebulae.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import published from './fixtures/star-lives.json';

const { birth, layers, zone } = published;
const PARSEC_KM = 3.0857e13;

describe('birth', () => {
  it('lets a cloud fall in as fast as gravity does', () => {
    // sqrt(3 pi / 32 G rho), with 2.8 atomic masses for each molecule of hydrogen.
    const density = birth.moleculesPerCm3 * 2.8 * 1.6605e-24;
    const years = Math.sqrt((3 * Math.PI) / (32 * 6.674e-8 * density)) / 3.156e7;
    expect(Math.abs(CLOUD_FALLS / years - 1)).toBeLessThan(0.06);
  });

  it('gives the Sun half of its mass when its first phase ends', () => {
    const at = (years: number) => sunLife.stateAt(-50e6 + years);
    expect(at(birth.halfGrownYears).mass).toBeCloseTo(0.5, 2);
    expect(at(birth.outOfCloudYears).mass).toBeGreaterThan(0.95);
    expect(sunNursery(birth.outOfCloudYears + 1)!.cloud.strength).toBe(0);
    expect(sunLife.kindAt(-50e6 - 1)).toBe('cloud');
    expect(sunLife.kindAt(-50e6)).toBe('star');
  });

  it('clears the disc when the gas around the Sun was gone', () => {
    expect(sunNursery(0.78 * birth.gasGoneYears)!.disc.strength).toBeGreaterThan(0.9);
    expect(sunNursery(1.01 * birth.gasGoneYears)).toBeNull();
    expect(sunLife.nursery(TODAY)).toBeNull();
  });

  it('makes young red dwarfs as wide and bright as a measured pair', () => {
    const { years, radius, light } = birth.youngPair;
    const state = redDwarfLife.stateAt(years);
    expect(Math.abs(state.radius / radius - 1)).toBeLessThan(0.05);
    expect(Math.abs(state.light / light - 1)).toBeLessThan(0.05);
  });

  it('blows a bubble like RCW 120', () => {
    const { years, widthPc, speed } = birth.rcw120;
    expect((2 * bubble(years)!.radius) / PARSEC_KM).toBeCloseTo(widthPc, 5);
    const grows = (bubble(years + 100)!.radius - bubble(years)!.radius) / (100 * 3.156e7);
    // The measured shell is not quite as fast now as its size and age say.
    expect(grows / speed).toBeGreaterThan(0.5);
    expect(grows / speed).toBeLessThan(1.5);
    expect(heavyNursery(3e5)!.cloud.radius / AU_KM).toBeCloseTo(birth.heavyCloudAu, -2);
  });
});

describe('inside', () => {
  it.each(lives)('has layers from the outside in at every moment: $title', (life) => {
    for (let s = 0; s <= life.seconds; s += 0.1) {
      const age = life.ageAt(s);
      const inside = insideAt(life, age);
      if (!inside) continue;
      const edges = inside.layers.map(({ edge }) => edge);
      expect(edges[0]).toBe(1);
      expect(edges.length).toBeLessThanOrEqual(MOST_LAYERS);
      expect(edges.every((edge, i) => edge > 0 && (i === 0 || edge < edges[i - 1]))).toBe(true);
    }
  });

  it('knows the layers of the Sun today, and of a neutron star', () => {
    const today = insideAt(sunLife, TODAY)!;
    expect(today.toScale).toBe(true);
    expect(today.layers.map(({ edge }) => edge)).toEqual([1, ...layers.sun]);
    const { layers: star } = insideAt(heavyLife, heavyLife.lastAge)!;
    const thick = (1 - star[2].edge) * 12.33;
    expect(Math.abs(thick - layers.crustKm)).toBeLessThan(0.1);
  });

  it('cannot cut open a cloud, an explosion or a black hole', () => {
    expect(insideAt(sunLife, sunLife.firstAge)).toBeNull();
    expect(insideAt(heavyLife, heavyLife.collapse! + 0.1)).toBeNull();
    expect(insideAt(heaviestLife, heaviestLife.lastAge)).toBeNull();
  });

  it.each(lives)('says what goes on in every stage: $title', ({ stages }) => {
    for (const { id } of stages) expect(deepInside(id).text.length).toBeGreaterThan(60);
  });
});

describe('steps', () => {
  it.each(lives)('come in order, with a source each: $title', (life) => {
    const events = lifeEvents[life.id];
    events.forEach(({ age, text, source }, i) => {
      expect(age).toBeGreaterThanOrEqual(i === 0 ? life.firstAge : events[i - 1].age);
      expect(age).toBeLessThan(life.lastAge);
      expect(source.length).toBeGreaterThan(5);
      expect(text).not.toMatch(/—/);
      // As much as fits above the time bar.
      expect(text.length).toBeLessThan(330);
    });
    expect(eventAt(life.id, life.firstAge)).toBe(events[0]);
    for (const { start, end } of life.stages) {
      // No long part of the story without a word.
      const seconds = life.secondsAt(end) - life.secondsAt(start);
      expect(seconds).toBeLessThanOrEqual(26);
    }
  });

  it('point to stages and places that exist', () => {
    const stages = new Set(lives.flatMap((life) => life.stages.map(({ id }) => id)));
    const nebulaIds = new Set<string>(nebulae.map(({ id }) => id));
    for (const [stage, all] of Object.entries(likenesses)) {
      expect(stages).toContain(stage);
      for (const { place } of all ?? []) {
        if (!place) continue;
        const known =
          nebulaIds.has(place) || starPlace(place) || sizeEntry(place) || bodyById(place);
        expect(known, place).toBeTruthy();
      }
    }
  });

  it('moves the zone of liquid water as published', () => {
    const [now, tip] = [TODAY, TIP].map((age) => habitableZone(sunLife.stateAt(age))!);
    zone.today.forEach((au, i) => expect(now[i]).toBeCloseTo(au, 2));
    zone.tip.forEach((au, i) => expect(Math.abs(tip[i] / au - 1)).toBeLessThan(0.02));
  });
});

describe('edges in the disc', () => {
  it('are where they were measured for the Sun, and further out around brighter stars', () => {
    const sun = discEdges(1);
    // Dullemond & Monnier 2010; Lecar et al. 2006.
    expect(sun.dust / AU_KM).toBeCloseTo(0.1, 6);
    expect(sun.ice / AU_KM).toBeCloseTo(2.7, 6);
    expect(discEdges(4).ice / sun.ice).toBeCloseTo(2, 6);
  });
});
