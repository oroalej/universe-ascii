import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moments, splitMoments } from '@/app/moments.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { SPEEDS, speedIndex } from '@/app/speeds.ts';
import { TrailBuffer } from '@/app/TrailBuffer.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import {
  CHAR_COUNT,
  packShapes,
  SAMPLES,
  SHAPE_TEXELS,
  SUB_X,
  sceneScale,
} from '@/render/ascii/shapeTable.ts';
import { timeUntil } from '@/ui/format.ts';
import { parseUtc } from '@/ui/parseUtc.ts';

describe('character shapes', () => {
  /** Coverage of a font of blanks, except for two characters with known ink. */
  const coverage = new Float32Array(CHAR_COUNT * SAMPLES);
  const row = (char: string) => char.charCodeAt(0) - 32;
  coverage.fill(0.8, row('@') * SAMPLES, (row('@') + 1) * SAMPLES);
  coverage.fill(0.4, row('_') * SAMPLES + SAMPLES - 3, (row('_') + 1) * SAMPLES);
  const packed = packShapes(coverage);
  const stride = SHAPE_TEXELS * 4;
  const shape = (char: string) => [
    ...packed.subarray(row(char) * stride, row(char) * stride + SAMPLES),
  ];

  it('give the fullest character the full range', () => {
    expect(shape('@')).toEqual(Array(SAMPLES).fill(255));
    expect(shape(' ')).toEqual(Array(SAMPLES).fill(0));
  });

  it('keep the place of the ink', () => {
    expect(shape('_')).toEqual([...Array(SAMPLES - 3).fill(0), 128, 128, 128]);
  });
});

describe('TrailBuffer', () => {
  const ORIGIN = [0, 0, 0] as const;
  const sample = (tdb: number, out: [number, number, number]) => {
    out[0] = tdb;
    return tdb >= 0;
  };

  it('gives the same trail whether it is built at once or step by step', () => {
    const moving = new TrailBuffer(16, sample);
    for (const tdb of [100, 100.4, 103.7, 109.2, 104.1, 98.5, 300, 299.9]) {
      moving.update(tdb, 1, 0, ORIGIN);
      const fresh = new TrailBuffer(16, sample);
      fresh.update(tdb, 1, 0, ORIGIN);
      expect(moving.positions).toEqual(fresh.positions);
      expect(moving.ages).toEqual(fresh.ages);
    }
  });

  it('stays exact next to a camera far from the Sun', () => {
    const far = 5e9;
    const trail = new TrailBuffer(4, (tdb, out) => {
      out[0] = far + tdb;
      return true;
    });
    trail.update(7.25, 1, 0, [far, 0, 0], { drift: [10, 0, 0], shortening: 1 });
    // Now, then days 7, 6 and 5, each carried back by 10 km per day.
    expect([0, 1, 2, 3].map((i) => trail.positions[i * 3])).toEqual([7.25, 4.5, -6.5, -17.5]);
  });

  it('stops where there is no data', () => {
    const trail = new TrailBuffer(16, sample);
    trail.update(5.5, 1, 0, ORIGIN);
    // The body itself, then days 5, 4, 3, 2, 1 and 0.
    expect(trail.count).toBe(7);
  });
});

describe('links and dates', () => {
  it('restores a shared view', () => {
    const tdb = parseUtc('2027-08-02 09:40')!;
    const link = formatView({
      tdb,
      focus: 'earth',
      site: null,
      distance: 24_000,
      yaw: 1.5,
      pitch: -0.2,
      motion: 'galaxy',
      trueLength: true,
      galaxy: false,
    });
    const view = parseView(link);
    expect(view.tdb).toBeCloseTo(tdb, 8);
    expect(view).toMatchObject({
      focus: 'earth',
      distance: 24_000,
      yaw: 1.5,
      pitch: -0.2,
      motion: 'galaxy',
      trueLength: true,
    });
  });

  it('ignores nonsense in the address', () => {
    expect(parseView('#t=soon&focus=__proto__&d=-4&yaw=&pitch=x&motion=warp')).toEqual({
      tdb: null,
      focus: null,
      place: null,
      site: null,
      weather: null,
      distance: null,
      yaw: null,
      pitch: null,
      motion: null,
      mission: null,
      trueLength: false,
      life: null,
      fall: null,
      years: null,
      galaxy: false,
      merger: false,
      meeting: null,
      kilonova: false,
      seconds: null,
      tide: null,
      collision: null,
      earth: null,
      apophis: null,
      birthday: null,
      moonStory: null,
      look: null,
      points: null,
      reach: null,
      seenFrom: null,
      trip: null,
      visitor: null,
      voyage: null,
    });
  });

  it('reads typed dates and refuses impossible ones', () => {
    expect(formatUtc(parseUtc('1969-07-20 20:17')!)).toBe('1969-07-20 20:17:00');
    expect(parseUtc('2027-8-2')).toBe(parseUtc('2027-08-02 00:00'));
    for (const bad of [
      '',
      'tomorrow',
      '2027-02-30',
      '2027-13-01',
      '0050-01-01',
      '2027-01-01 25:00',
    ]) {
      expect(parseUtc(bad), bad).toBeNull();
    }
  });

  it('snaps to the offered speeds in both directions', () => {
    SPEEDS.forEach(({ rate }, i) => {
      expect(speedIndex(rate)).toBe(i);
      expect(speedIndex(-rate)).toBe(i);
    });
  });
});

describe('scene resolution', () => {
  it('renders finer only when a character has a pixel for every extra sample', () => {
    expect(sceneScale(SUB_X * 2 - 1)).toBe(1);
    expect(sceneScale(SUB_X * 2)).toBe(2);
  });
});

describe('shipped data', () => {
  it('includes every map the catalogue refers to', () => {
    const files = bodies.flatMap(({ appearance }) => [
      appearance.texture,
      appearance.nightTexture,
      appearance.reliefTexture,
      appearance.cloudTexture,
      appearance.rings?.texture,
    ]);
    for (const file of files.filter((name) => name !== undefined)) {
      expect(existsSync(`public/data/textures/${file}`), file).toBe(true);
    }
  });

  it('keeps upcoming moments apart from past ones', () => {
    const now = calendarToTdb(2026, 12, 22, 8);
    const { upcoming, past } = splitMoments(now);
    expect(upcoming.map(({ id }) => id)).toEqual([
      'cities-at-night',
      'station-over-manila',
      'iss-aurora',
      'encke-2027',
      'apophis-2029',
      'lunar-eclipse-2029',
    ]);
    expect(past[0].id).toBe('roman-2026');
    expect(past.at(-1)?.id).toBe('eclipse-1919');
    expect(upcoming.length + past.length).toBe(moments.length);
  });

  it('says how far away an event is', () => {
    expect([-0.1, 0.01, 0.34, 0.99, 1.4, 46.3, 223, 700, 1130].map(timeUntil)).toEqual([
      'now',
      'in 1 hour',
      'in 8 hours',
      'in 1 day',
      'in 1 day',
      'in 46 days',
      'in 7 months',
      'in 23 months',
      'in 3 years',
    ]);
  });

  it('has valid targets for every moment', () => {
    for (const moment of moments) {
      expect(bodyById(moment.focus), moment.id).toBeDefined();
      if (moment.seenFrom) expect(bodyById(moment.seenFrom), moment.id).toBeDefined();
      expect(SPEEDS[speedIndex(moment.rate)].rate, moment.id).toBe(moment.rate);
    }
  });
});
