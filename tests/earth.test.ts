import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { DataUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { CRATER, EARTH_KM, earthShot } from '@/app/earthPast.ts';
import { carbonAt, dayAt, iceAgeAt, seaLevelAt, temperatureAt } from '@/core/earth/climate.ts';
import { earthEventAt, earthEvents, extinctions } from '@/core/earth/events.ts';
import {
  aftermathAt,
  DAY,
  dustReach,
  FIRST_DAYS,
  HOUR,
  IMPACT,
  IMPACTOR,
  inYears,
  placeAfterImpact,
  sinceImpactAt,
  WAVE_MAP,
  waveFrontAt,
} from '@/core/earth/impact.ts';
import {
  lavaAt,
  lookAt,
  meanLook,
  softLavaAt,
  softLookAt,
  START,
  strikes,
} from '@/core/earth/look.ts';
import { earthMaps, ICE_SHEET, JOIN, mapsAt, OLDEST_MAP } from '@/core/earth/maps.ts';
import { directionTo, earthNames, nameAt, placeOf, spotAt } from '@/core/earth/places.ts';
import { APPROACH, earthStory, startOf } from '@/core/earth/story.ts';
import { EarthTime } from '@/app/EarthTime.ts';
import { dot, length, type Vec3 } from '@/core/math/vec3.ts';
import { earthMoment } from '@/ui/earthFacts.tsx';
import published from './fixtures/earth.json';

const M = 1e6;
const look = (moment: number) => lookAt(moment, (moment - IMPACT) * 365.25 * DAY);
/** Degrees between two directions. */
const apart = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  (Math.acos(Math.min(1, dot(a, b))) * 180) / Math.PI;

describe('the story of the Earth', () => {
  it('goes from the first grains to today without a step back', () => {
    expect(earthStory.momentAt(0)).toBe(START);
    expect(earthStory.momentAt(earthStory.seconds)).toBeCloseTo(0, 6);
    let last = -Infinity;
    for (let at = 0; at <= earthStory.seconds; at += 0.05) {
      const moment = earthStory.momentAt(at);
      expect(moment, `${at} s`).toBeGreaterThanOrEqual(last);
      last = moment;
    }
  });

  it('finds each moment again', () => {
    for (let at = 0.5; at < earthStory.seconds; at += 1.7) {
      const since = earthStory.sinceImpact(at);
      const inFirstDays = at >= APPROACH && at < APPROACH + FIRST_DAYS.takes;
      const back = inFirstDays
        ? earthStory.secondsAfterImpact(since)
        : earthStory.secondsAt(earthStory.momentAt(at));
      expect(back).toBeCloseTo(at, 2);
    }
  });

  it('has one stage after the other, each of them long enough to read', () => {
    const { stages } = earthStory;
    for (const [i, { id, start, end, seconds, text }] of stages.entries()) {
      expect(seconds, id).toBeGreaterThan(9);
      expect(start, id).toBe(i === 0 ? START : stages[i - 1].end);
      expect(end, id).toBeGreaterThan(start);
      expect(text.length, id).toBeGreaterThan(120);
      expect(earthStory.stageAt(startOf(id) + 0.01).id).toBe(id);
    }
  });

  it('tells its steps in the order of time, each with a source', () => {
    for (const [i, event] of earthEvents.entries()) {
      if (i > 0) expect(event.at, event.title).toBeGreaterThan(earthEvents[i - 1].at);
      expect(event.source, event.title).toMatch(/\w{3}/);
      expect(event.at).toBeGreaterThanOrEqual(START);
      expect(event.at).toBeLessThan(0);
      // A click on a step shows that step.
      const at = earthStory.secondsAt(event.at) + 1e-3;
      expect(earthEventAt(earthStory.momentAt(at)).title).toBe(event.title);
    }
    expect(new Set(earthEvents.map(({ title }) => title)).size).toBe(earthEvents.length);
    for (const { at, name } of extinctions) {
      expect(earthEventAt(at + 100).at, name).toBeLessThanOrEqual(at + 100);
    }
  });

  it('says when it is in words', () => {
    const at = (seconds: number) =>
      earthMoment({ moment: IMPACT + inYears(seconds), sinceImpact: seconds });
    expect(at(-120)).toBe('2 minutes before the impact');
    expect(at(150)).toBe('3 minutes after the impact');
    expect(at(0)).toBe('the impact, 66 million years ago');
    expect(earthMoment({ moment: 0, sinceImpact: 2e15 })).toBe('today');
  });
});

describe('the pace of the story', () => {
  it('changes by less than five times in a tenth of a second', () => {
    // The magma ocean begins with a stop, and the impact is told in seconds.
    for (let at = startOf('oceans'); at < APPROACH - 1; at += 0.1) {
      const [now, next] = [earthStory.perSecond(at), earthStory.perSecond(at + 0.1)];
      const change = Math.abs(Math.log10(next / now));
      expect(change, `${at.toFixed(1)} s`).toBeLessThan(0.7);
    }
  });

  it('dissolves on a jump, but not while it plays', () => {
    const time = new EarthTime(true);
    time.active = true;
    time.advance(0.016);
    expect(time.seen.share).toBe(1);
    time.seek(200);
    expect(time.seen).toEqual({ before: expect.closeTo(0.016, 1), share: 0 });
    time.playing = false;
    for (let i = 0; i < 120; i++) time.advance(1 / 60);
    expect(time.seen.share).toBe(1);
  });
});

describe('its camera', () => {
  it('neither jumps nor races', () => {
    const step = 0.05;
    let last = earthShot(0);
    for (let at = step; at <= earthStory.seconds; at += step) {
      const next = earthShot(at);
      const zoom = Math.abs(Math.log10(next.distance / last.distance)) / step;
      expect(zoom, `zoom at ${at.toFixed(2)} s`).toBeLessThan(1.6);
      const turn =
        apart(
          directionTo(last.longitude, last.latitude),
          directionTo(next.longitude, next.latitude),
        ) / step;
      expect(turn, `turn at ${at.toFixed(2)} s`).toBeLessThan(32);
      last = next;
    }
  });

  it('stays outside of the Earth', () => {
    for (let at = 0; at <= earthStory.seconds; at += 0.05) {
      const { distance, near } = earthShot(at);
      // It circles the ground, or the asteroid above it, once it is near.
      if (near < 0.5) expect(distance, `${at} s`).toBeGreaterThan(1.3);
    }
  });
});

describe('the impact', () => {
  const { range2022, morgan2022 } = published;

  it('runs from the approach through two days', () => {
    expect(sinceImpactAt(0)).toBe(-FIRST_DAYS.approach);
    expect(sinceImpactAt(FIRST_DAYS.takes)).toBeCloseTo(FIRST_DAYS.until, 3);
    for (const seconds of [-250, -10, 0, 5, 90, 600, HOUR, DAY]) {
      expect(sinceImpactAt(placeAfterImpact(seconds))).toBeCloseTo(seconds, 3);
    }
  });

  it('sends its wave around the land as in the published computation', () => {
    const { wide, high } = WAVE_MAP;
    const codes = new Uint16Array(readFileSync(`public/data/${WAVE_MAP.file}`).buffer.slice(0));
    expect(codes).toHaveLength(wide * high);
    const hours = Array.from(codes, (code) => DataUtils.fromHalfFloat(code));
    const arrival = ([x, y, z]: Readonly<Vec3>) => {
      const row = Math.floor((0.5 + Math.asin(z) / Math.PI) * high);
      const column = Math.floor((0.5 + Math.atan2(y, x) / (2 * Math.PI)) * wide);
      return hours[Math.min(high - 1, row) * wide + (column % wide)];
    };
    const crater = spotAt('chicxulub', IMPACT);
    expect(arrival(crater)).toBeLessThan(0.05);
    const near = hours.flatMap((at, i) => {
      if (at > range2022.minutes / 60) return [];
      const [row, column] = [Math.floor(i / wide), i % wide];
      const place = directionTo(
        ((column + 0.5) / wide) * 360 - 180,
        ((row + 0.5) / high) * 180 - 90,
      );
      return [apart(place, crater) * (Math.PI / 180) * EARTH_KM];
    });
    expect(Math.abs(Math.max(...near) - range2022.km)).toBeLessThan(80);
    // Out into the Atlantic, through the gap between the Americas, and across the oceans.
    const { atlantic, pacific, mostOceans } = range2022.hours;
    expect(arrival(directionTo(-58, 27))).toBeGreaterThan(atlantic);
    expect(arrival(directionTo(-62, 24))).toBeLessThan(2 * atlantic);
    const west = arrival(directionTo(-95, 6));
    expect(west).toBeGreaterThan(pacific);
    expect(west).toBeLessThan(pacific + 3);
    const reached = (limit: number) => {
      let [sum, all] = [0, 0];
      hours.forEach((at, i) => {
        const weight = Math.cos(((Math.floor(i / wide) + 0.5) / high - 0.5) * Math.PI);
        all += weight;
        if (at < limit) sum += weight;
      });
      return sum / all;
    };
    expect(reached(mostOceans)).toBeGreaterThan(0.7);
    expect(reached(range2022.everywhere)).toBeGreaterThan(0.98);
    for (const at of [0.5, 2, 8, 20]) {
      expect(Math.abs(arrival(waveFrontAt(at * HOUR)) - at)).toBeLessThan(0.1 + 0.08 * at);
    }
  });

  it('sends its dust around the Earth as was computed', () => {
    const around = Math.PI * EARTH_KM;
    expect(2 * dustReach(HOUR)).toBeGreaterThan(morgan2022.acrossAfterAnHour);
    const [from, to] = morgan2022.closes;
    expect(dustReach(from * HOUR) / around).toBeLessThan(0.99);
    expect(dustReach(to * HOUR) / around).toBeGreaterThan(0.99);
  });

  it('falls where the crater is', () => {
    const { longitude, latitude } = IMPACTOR.crater;
    expect(length(CRATER)).toBeCloseTo(1, 6);
    expect(apart(spotAt('chicxulub', 0), directionTo(longitude, latitude))).toBeLessThan(0.1);
  });

  it('is dark and cold for years, and then not any more', () => {
    const years = (count: number) => aftermathAt(count * 365.25 * DAY);
    expect(aftermathAt(-1)).toMatchObject({ dark: 0, glow: 0, cold: 0 });
    expect(aftermathAt(4 * HOUR).glow).toBeGreaterThan(0.9);
    expect(aftermathAt(4 * DAY).dark).toBeCloseTo(1, 6);
    expect(years(4).cold).toBeGreaterThan(0.9);
    expect(years(1000)).toMatchObject({ dark: 0, glow: 0, cold: 0, fires: 0 });
    const colder = temperatureAt(IMPACT - 1)! - temperatureAt(IMPACT + 5)!;
    expect(colder).toBeGreaterThanOrEqual(morgan2022.colder[0]);
    expect(colder).toBeLessThanOrEqual(morgan2022.colder[1]);
  });
});

describe('the climate', () => {
  const { gowan2021, tierney2020, judd2024, lantink2022 } = published;

  it('follows the ice', () => {
    const coldest = -gowan2021.thousands * 1000;
    expect(iceAgeAt(coldest)).toBeCloseTo(1, 6);
    expect(iceAgeAt(0)).toBeCloseTo(0, 2);
    expect(seaLevelAt(coldest) * -1000).toBeCloseTo(gowan2021.metres, 6);
    expect(temperatureAt(-150)! - temperatureAt(coldest)!).toBeCloseTo(tierney2020.colder, 1);
    expect(carbonAt(0)).toContain('420');
    for (let ago = 0; ago < 3e6; ago += 1000) {
      expect(iceAgeAt(-ago), `${ago}`).toBeGreaterThanOrEqual(-1e-6);
      expect(iceAgeAt(-ago), `${ago}`).toBeLessThanOrEqual(1);
      // No leap, not even where the maps begin.
      expect(Math.abs(iceAgeAt(-ago) - iceAgeAt(-ago - 1000))).toBeLessThan(0.2);
    }
  });

  it('stays close to what another study finds', () => {
    for (let age = 485; age >= 0; age--) {
      const mean = temperatureAt(-age * M)!;
      expect(mean, `${age}`).toBeGreaterThan(judd2024.coldest - 4);
      expect(mean, `${age}`).toBeLessThan(judd2024.hottest + 1);
    }
    expect(temperatureAt(-700 * M)).toBeNull();
  });

  it('has shorter days in the past', () => {
    expect(dayAt(-lantink2022.age * M)).toBeCloseTo(lantink2022.hours, 6);
    expect(dayAt(0)).toBe(24);
  });

  it('freezes all over twice, and thaws', () => {
    expect(look(-700 * M).iceTo).toBeLessThan(1);
    expect(look(-640 * M).iceTo).toBeLessThan(1);
    for (const age of [800, 652, 600, 300]) expect(look(-age * M).iceTo).toBeGreaterThan(90);
  });
});

describe('the look of the Earth', () => {
  const when = (at: number) =>
    [earthStory.momentAt(at), earthStory.sinceImpact(at)] as readonly [number, number];

  it('flows from one stage into the next', () => {
    const step = 0.1;
    const most = { iceTo: 60, haze: 0.6, water: 0.6, molten: 0.6, antarctica: 0.6, warmer: 14 };
    let last = softLookAt(0, when);
    for (let at = step; at < earthStory.seconds; at += step) {
      const next = softLookAt(at, when);
      for (const [field, limit] of Object.entries(most) as [keyof typeof most, number][]) {
        const pace = Math.abs(next[field] - last[field]) / step;
        expect(pace, `${field} at ${at.toFixed(1)} s`).toBeLessThan(limit);
      }
      last = next;
    }
  });

  it('still freezes all over, and thaws in between', () => {
    const iceTo = (millionsAgo: number) =>
      softLookAt(earthStory.secondsAt(-millionsAgo * M), when).iceTo;
    for (const age of [690, 640]) expect(iceTo(age), `${age}`).toBeLessThan(1);
    for (const age of [800, 652, 600]) expect(iceTo(age), `${age}`).toBeGreaterThan(90);
  });

  it('dissolves into another after a jump', () => {
    const [old, now] = [look(-700 * M), look(-300 * M)];
    const middle = meanLook([
      [now, 0.25],
      [old, 0.75],
    ]);
    expect(middle.iceTo).toBeCloseTo(0.25 * now.iceTo + 0.75 * old.iceTo, 6);
    expect(middle.sea[2]).toBeCloseTo(0.25 * now.sea[2] + 0.75 * old.sea[2], 6);
    expect(middle.sheet).toBe(now.sheet);
  });

  it('lets lava come and go softly', () => {
    const step = 0.1;
    let last = softLavaAt(0, when);
    for (let at = step; at < earthStory.seconds; at += step) {
      const next = softLavaAt(at, when);
      next.forEach((flood, turn) => {
        const change = Math.abs((flood?.bare ?? 0) - (last[turn]?.bare ?? 0));
        expect(change, `turn ${turn} at ${at.toFixed(1)} s`).toBeLessThan(0.12);
      });
      last = next;
    }
  });

  it('changes without a jump', () => {
    const fields = ['radius', 'molten', 'steam', 'haze', 'water', 'islands', 'plants'] as const;
    let last = lookAt(START, -1e18);
    for (let at = 0.05; at < earthStory.seconds; at += 0.05) {
      const next = lookAt(earthStory.momentAt(at), earthStory.sinceImpact(at));
      for (const field of fields) {
        expect(next[field], `${field} at ${at.toFixed(2)} s`).toBeGreaterThanOrEqual(0);
        expect(next[field], `${field} at ${at.toFixed(2)} s`).toBeLessThanOrEqual(1);
        expect(Math.abs(next[field] - last[field]), `${field} at ${at.toFixed(2)} s`).toBeLessThan(
          0.17,
        );
      }
      last = next;
    }
    expect(last.radius).toBeCloseTo(1, 3);
  });

  it('has lava and strikes at their time only', () => {
    expect(lavaAt(-251.9 * M)?.spot).toBe('siberian-traps');
    expect(lavaAt(-201.5 * M)?.spot).toBe('atlantic-traps');
    expect(lavaAt(-66.2 * M)?.spot).toBe('deccan');
    expect(lavaAt(-719 * M)?.spot).toBe('franklin');
    expect(lavaAt(-150 * M)).toBeNull();
    for (const { moment } of strikes) expect(moment).toBeLessThan(-OLDEST_MAP * M);
  });
});

describe('the maps', () => {
  it('are all there, and no others', () => {
    const files = [...earthMaps.map(({ file }) => file), ICE_SHEET.file].map((n) => `${n}.webp`);
    for (const file of files) expect(existsSync(`public/data/earth/${file}`), file).toBe(true);
    const wave = WAVE_MAP.file.replace('earth/', '');
    expect(readdirSync('public/data/earth').sort()).toEqual([...files, wave].sort());
    for (const file of files) {
      const start = readFileSync(`public/data/earth/${file}`).subarray(0, 12).toString('latin1');
      expect(start.slice(8), file).toBe('WEBP');
    }
  });

  it('follow each other', () => {
    for (let i = 1; i < earthMaps.length; i++) {
      const step = earthMaps[i - 1].age - earthMaps[i].age;
      // Twice at the join, where one plate model takes over from the other.
      expect(step).toBeGreaterThanOrEqual(earthMaps[i].age === JOIN ? 0 : 5);
      expect(step).toBeLessThanOrEqual(10);
    }
    for (let age = 1900; age >= 0; age -= 0.7) {
      const { from, to, share } = mapsAt(-age * M);
      expect(to).toBe(from + 1);
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
      const shown = earthMaps[from].age + share * (earthMaps[to].age - earthMaps[from].age);
      expect(shown).toBeCloseTo(Math.min(OLDEST_MAP, age), 6);
    }
    expect(mapsAt(0)).toEqual({ from: earthMaps.length - 2, to: earthMaps.length - 1, share: 1 });
  });

  it('put places where they are today, and where they were', () => {
    const today: [Parameters<typeof spotAt>[0], number, number][] = [
      ['india', 79, 21],
      ['laurentia', -95, 55],
      ['patagonia', -69, -43],
      ['greenland', -40, 72],
    ];
    for (const [id, longitude, latitude] of today) {
      expect(apart(spotAt(id, 0), directionTo(longitude, latitude)), id).toBeLessThan(0.1);
    }
    const { latitude, age } = published.klages2020;
    expect(Math.abs(placeOf(spotAt('west-antarctica', -age * M))[1] - latitude)).toBeLessThan(3);
    // India runs north by more than 10 cm a year before it meets Asia.
    const [from, to] = [placeOf(spotAt('india', -70 * M)), placeOf(spotAt('india', -50 * M))];
    const cm = ((to[1] - from[1]) * 111.2e5) / 20e6;
    expect(cm).toBeGreaterThan(10);
    expect(cm).toBeLessThan(18);
  });

  it('carry names that move with the land', () => {
    expect(new Set(earthNames.map(({ id }) => id)).size).toBe(earthNames.length);
    for (const name of earthNames) {
      const middle = (-(name.from + name.to) / 2) * M;
      expect(length(nameAt(name, middle)!), name.id).toBeCloseTo(1, 3);
      expect(nameAt(name, -(name.from + 1) * M), name.id).toBeNull();
      // Plates drift by degrees in a million years, not by tens of them.
      const near = nameAt(name, middle + 0.1 * (name.from - name.to))!;
      const last = nameAt(name, middle)!;
      expect(apart(near, last), name.id).toBeLessThan(2 + 0.15 * (name.from - name.to));
    }
  });
});
