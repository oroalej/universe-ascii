import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { moonShot, moonSpot, shadowTip } from '@/app/moonStory.ts';
import { G_KM3_KG_S2 } from '@/core/constants.ts';
import { length } from '@/core/math/vec3.ts';
import { basins } from '@/core/moon/basins.ts';
import {
  BORN_AGO,
  daysPerYear,
  DISTANCE,
  driftAt,
  EARTH_RADIUS,
  moonAt,
  monthAt,
  tideStrength,
  widthInSky,
} from '@/core/moon/drift.ts';
import { evidence, TABLE_RADIUS } from '@/core/moon/evidence.ts';
import {
  around,
  ballsAt,
  followBall,
  freshMoments,
  parseBirth,
  patternsAt,
} from '@/core/moon/record.ts';
import { agoAt, birth, daysAt, moonStory, startOf, TODAY } from '@/core/moon/story.ts';
import { theiaSpot } from '@/scene/MoonStory.ts';
import { moonStoryMarks } from '@/scene/moonStoryMarks.ts';
import { moonMoment } from '@/ui/moonStoryFacts.tsx';
import published from './fixtures/moon-story.json';

const off = (value: number, expected: number) => Math.abs(value / expected - 1);
const record = (() => {
  const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync('public/data/moon/birth.bin'));
  return parseBirth(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer);
})();

describe('the way of the Moon', () => {
  it('is as measured today', () => {
    const { distance, day, tilt } = moonAt(0);
    expect(distance).toBeCloseTo(DISTANCE, 0);
    expect(day).toBeCloseTo(24, 1);
    expect(tilt).toBeCloseTo(23.4, 0);
    expect(monthAt(distance)).toBeCloseTo(27.32, 2);
    expect(tideStrength(distance)).toBeCloseTo(1, 3);
    expect(widthInSky(distance)).toBeCloseTo(0.52, 2);
    expect(driftAt(0)).toBe(published.williamsBoggs2016.drift);
    // The table of the past was not fitted to that, but agrees.
    expect(off(driftAt(1e6), published.williamsBoggs2016.drift)).toBeLessThan(0.03);
  });

  it('agrees with old rocks, shells and corals', () => {
    const { lantink2022, winter2020, wells1963 } = published;
    const joffre = moonAt(lantink2022.ago);
    expect(off(joffre.distance, lantink2022.distance)).toBeLessThan(0.025);
    expect(joffre.day).toBeCloseTo(lantink2022.day, 0);
    expect(daysPerYear(moonAt(winter2020.ago).day)).toBeCloseTo(winter2020.daysPerYear, -1);
    const corals = daysPerYear(moonAt(wells1963.ago).day);
    expect(Math.abs(corals - wells1963.daysPerYear)).toBeLessThan(wells1963.off);
    // Farhat et al. compare their curve with these rocks: most are within about two errors of it.
    const near = evidence.filter(({ ago, away: [value, error] }) => {
      const gap = moonAt(ago).distance / TABLE_RADIUS - value;
      return Math.abs(gap) < 2 * error + 0.5;
    });
    expect(near.length).toBeGreaterThanOrEqual(evidence.length - 2);
  });

  it('gives to the lap what it takes from the turning Earth', () => {
    const { earth, moon } = { earth: 5.9722e24, moon: 7.346e22 };
    const shared = (earth * moon) / (earth + moon);
    const total = (ago: number) => {
      const { distance, day } = moonAt(ago);
      const lap = shared * Math.sqrt(G_KM3_KG_S2 * (earth + moon) * distance);
      return lap + (0.3307 * earth * EARTH_RADIUS ** 2 * 2 * Math.PI) / (day * 3590);
    };
    const now = total(0);
    // The Sun raises tides as well, and has taken a few percent since the beginning.
    for (const ago of [1e9, 2e9, 3e9, 4e9]) {
      expect(total(ago) / now).toBeGreaterThan(0.99);
      expect(total(ago) / now).toBeLessThan(1.12);
    }
    expect(off(total(-1e9), now)).toBeLessThan(2e-3);
  });

  it('goes outwards all the time while days get longer, without a jump', () => {
    let last = moonAt(BORN_AGO);
    expect(last.distance).toBeCloseTo(birth.moon.distance, -2);
    for (let share = 0.002; share <= 1.2; share += 0.002) {
      const next = moonAt(BORN_AGO * (1 - share));
      expect(next.distance).toBeGreaterThanOrEqual(last.distance);
      expect(next.day).toBeGreaterThan(last.day - 0.06);
      if (share > 0.004) expect(next.distance - last.distance).toBeLessThan(25_000);
      last = next;
    }
  });

  it('leaves total eclipses behind when published', () => {
    const tipAt = (years: number) =>
      shadowTip({ ago: -years, state: moonAt(-years), sun: [1, 0, 0] }).tip;
    const { from, to } = published.eclipses;
    expect(tipAt(0)).toBeLessThan(-EARTH_RADIUS);
    expect(tipAt(from)).toBeLessThan(EARTH_RADIUS);
    expect(tipAt(to)).toBeGreaterThan(EARTH_RADIUS);
  });
});

describe('the computed birth', () => {
  it('leaves a disc and a day like in published computations', () => {
    const { canup2004, salmon2012 } = published;
    const [least, most] = canup2004.disc;
    expect(birth.orbiting).toBeGreaterThan(least);
    expect(birth.orbiting).toBeLessThan(most);
    expect(birth.fromTheia).toBeGreaterThan(canup2004.fromTheia);
    // The Moon has only a small core of iron.
    expect(birth.iron).toBeLessThan(0.05);
    expect(birth.earthDay).toBeGreaterThan(canup2004.day[0]);
    expect(birth.earthDay).toBeLessThan(canup2004.day[1]);
    expect(birth.moon.mass).toBeGreaterThan(0.5);
    expect(birth.moon.mass).toBeLessThan(1.3);
    const away = birth.moon.distance / EARTH_RADIUS;
    expect(away).toBeGreaterThan(salmon2012.distance[0]);
    expect(away).toBeLessThan(salmon2012.distance[1]);
    expect(birth.gathered / 24).toBeLessThan(salmon2012.days);
  });

  it('gives the melt a new pattern again and again, without a jump', () => {
    const { head } = record;
    const fresh = freshMoments(head);
    const known = head.moments.slice(head.from);
    let before = patternsAt(head, fresh, known[0]);
    for (let hours = known[0]; hours < birth.end; hours += 0.01) {
      const now = patternsAt(head, fresh, hours);
      expect(now.share).toBeGreaterThanOrEqual(0);
      expect(now.share).toBeLessThanOrEqual(1);
      expect(Math.abs(now.share - before.share)).toBeLessThan(0.11);
      // A pattern is only swapped while it cannot be seen.
      if (now.one !== before.one) expect(now.share).toBeGreaterThan(0.89);
      if (now.two !== before.two) expect(now.share).toBeLessThan(0.11);
      for (const moment of [now.one, now.two])
        expect(known[moment]).toBeLessThanOrEqual(hours + 1e-9);
      before = now;
    }
  });

  it('is packed with every grain at every moment', () => {
    const { head, places, heat, apart, matter, heights, warmth, balls } = record;
    expect(places).toHaveLength(head.moments.length - head.from);
    expect(heights).toHaveLength(head.moments.length);
    expect(warmth).toHaveLength(head.moments.length);
    expect(matter).toHaveLength(head.grains);
    expect(matter.every((kind) => kind <= 3)).toBe(true);
    for (const all of places) expect(all).toHaveLength(3 * head.grains);
    for (const all of [...heat, ...apart]) expect(all).toHaveLength(head.grains);
    head.moments.forEach((hours, i) => {
      if (i) expect(hours).toBeGreaterThan(head.moments[i - 1]);
    });
    // The ground is never far from where the Earth ends.
    const [first] = heights;
    const mean = first.reduce((sum, value) => sum + value, 0) / first.length;
    expect(mean * head.height).toBeGreaterThan(5.5);
    expect(mean * head.height).toBeLessThan(7.5);
    expect(balls[0].masses).toHaveLength(head.balls);
    const heaviest = balls[balls.length - 1].masses[0] * head.each;
    expect(off(heaviest / 73.46, birth.moon.mass)).toBeLessThan(0.02);
  });

  it('follows the balls from one moment to the next', () => {
    const { head } = record;
    const [early, late] = [new Float32Array(4 * head.balls), new Float32Array(4 * head.balls)];
    for (const hours of [birth.end + 5, birth.end + 200, birth.gathered - 30]) {
      ballsAt(record, hours, early);
      ballsAt(record, hours + 0.02, late);
      // The largest one moves on by less than a radius of the Earth in a minute.
      const gap = Math.hypot(...[0, 1, 2].map((k) => early[k] - late[k]));
      expect(gap).toBeLessThan(1);
      expect(Math.hypot(early[0], early[1], early[2])).toBeGreaterThan(9);
    }
  });

  it('moves a ball like Kepler says', () => {
    const gm = 0.066743 * 3.6 ** 2 * 5972.2;
    const place: number[] = [];
    const round = 2 * Math.PI * Math.sqrt(30 ** 3 / gm);
    const start = [30, 0, 0, 0, Math.sqrt(gm / 30), 0];
    followBall(start, 1, round / 4, place);
    expect(place[0]).toBeCloseTo(0, 4);
    expect(place[1]).toBeCloseTo(30, 4);
    followBall(start, 1, 40 * round, place);
    expect(place[0]).toBeCloseTo(30, 3);
    // Half a lap on a long orbit, and one that never comes back.
    const long = [20, 0, 0, 0, Math.sqrt(gm * (2 / 20 - 1 / 50)), 0];
    followBall(long, 1, Math.PI * Math.sqrt(50 ** 3 / gm), place);
    expect(place[0]).toBeCloseTo(-80, 3);
    followBall([20, 0, 0, 0, 1.6 * Math.sqrt(gm / 20), 0], 1, 100, place);
    expect(Math.hypot(...place.slice(0, 3))).toBeGreaterThan(500);
  });

  it('finds the moments around a time', () => {
    const { four, weights } = around([0, 1, 3, 4], 2);
    expect(four).toEqual([0, 1, 2, 3]);
    expect(weights.reduce((sum, weight) => sum + weight)).toBeCloseTo(1, 12);
    expect(around([0, 1, 3, 4], -2).weights[1]).toBeCloseTo(1, 12);
    expect(around([0, 1, 3, 4], 9).weights[2]).toBeCloseTo(1, 12);
    // Theia comes closer until it touches.
    expect(length(theiaSpot(-1))).toBeGreaterThan(length(theiaSpot(-0.5)));
    expect(length(theiaSpot(0))).toBeLessThan(12_000);
  });
});

describe('the story of the Moon', () => {
  it('has a moment for every second, and short texts', () => {
    for (let second = 0.25; second < moonStory.seconds; second += 0.25) {
      const moment = moonStory.momentAt(second);
      expect(moment).toBeGreaterThan(moonStory.momentAt(second - 0.25));
      expect(moonStory.secondsAt(moment)).toBeCloseTo(second, 1);
    }
    for (const { text, name } of moonStory.stages) {
      expect(text.length, name).toBeLessThanOrEqual(260);
      expect(text).not.toContain('\u2014');
    }
    expect(agoAt(daysAt(2e9))).toBeCloseTo(2e9, 0);
  });

  it('moves the camera without a jerk', () => {
    const step = 0.05;
    const zoom = (at: number) => Math.log(moonShot(at).distance);
    let before = 0;
    for (let at = step; at < moonStory.seconds; at += step) {
      const pace = (zoom(at) - zoom(at - step)) / step;
      expect(Math.abs(pace), `zoom at ${at}`).toBeLessThan(1.7);
      expect(Math.abs(pace - before), `zoom starts at ${at}`).toBeLessThan(0.25);
      before = pace;
      const turn = (moonShot(at).around - moonShot(at - step).around) / step;
      // Never more than a quarter of a lap in three seconds.
      expect(Math.abs(turn), `turn at ${at}`).toBeLessThan(0.55);
    }
  });

  it('moves the Moon without a jump', () => {
    let last = moonSpot(startOf('molten'), moonAt(agoAt(moonStory.momentAt(startOf('molten')))));
    for (let at = startOf('molten') + 0.05; at < moonStory.seconds; at += 0.05) {
      const state = moonAt(agoAt(moonStory.momentAt(at)));
      const next = moonSpot(at, state);
      const gap = Math.hypot(...next.map((value, k) => value - last[k]));
      expect(gap / state.distance, `at ${at}`).toBeLessThan(0.12);
      last = next;
    }
  });

  it('knows its basins', () => {
    const { share } = published.mariaShare;
    expect(share).toBeLessThan(0.2);
    const ages = basins.map(({ ago }) => ago);
    expect([...ages].sort((a, b) => b - a)).toEqual(ages);
    const start = agoAt(moonStory.momentAt(startOf('basins')));
    for (const { ago, at } of basins) {
      expect(ago).toBeLessThan(start);
      expect(Math.abs(at[0])).toBeLessThanOrEqual(90);
    }
    const ids = moonStoryMarks.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('says when it is', () => {
    expect(moonMoment(0)).toBe('the two planets touch');
    expect(moonMoment(-0.5 / 24)).toBe('30 minutes before the collision');
    expect(moonMoment(100)).toBe('100 days after the collision');
    expect(moonMoment(daysAt(3.85e9))).toBe('3.85 billion years ago');
    expect(moonMoment(TODAY)).toBe('today');
    expect(moonMoment(daysAt(-620e6))).toBe('in 620 million years');
  });
});
