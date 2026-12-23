import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shotAt } from '@/app/tides.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { length, type Vec3 } from '@/core/math/vec3.ts';
import { fallOf, followFall, type Hole, lapTime } from '@/core/tides/fall.ts';
import { tideStories } from '@/core/tides/index.ts';
import { between, parseRecord, smoothWeights } from '@/core/tides/record.ts';
import {
  arcsAt,
  BROKEN,
  distanceAfter,
  followOrbit,
  MARS,
  orbitOf,
  PHOBOS,
  phobosAt,
  RING,
  ringAt,
  SINKING_CM,
  YEARS_LEFT,
} from '@/core/tides/tornMoon.ts';
import {
  BURSTS,
  burstAt,
  CLOSEST,
  cloudRadius,
  DISTANCE_LIGHT_YEARS,
  EVENT,
  HOLE,
  lightAt,
  returned,
  starAt,
  TORN,
} from '@/core/tides/tornStar.ts';
import { tideMoment } from '@/ui/tideFacts.tsx';
import published from './fixtures/tides.json';

const off = (value: number, expected: number) => Math.abs(value / expected - 1);
const DAYS_PER_YEAR = 365.25;

/** Moves something on in small steps under a pull, by the leapfrog method. */
function step(
  pull: (place: Vec3) => Vec3,
  place: Vec3,
  speed: Vec3,
  time: number,
  size: number,
): void {
  const kick = (share: number) => {
    const pulled = pull(place);
    for (let k = 0; k < 3; k++) speed[k] += pulled[k] * size * share;
  };
  for (let at = 0; at < Math.round(time / size); at++) {
    kick(0.5);
    for (let k = 0; k < 3; k++) place[k] += speed[k] * size;
    kick(0.5);
  }
}

/** A file of tools/tides/pack.py. */
function load(id: 'star' | 'moon') {
  const { buffer, byteOffset, byteLength } = readFileSync(`public/data/tides/${id}.bin`);
  return parseRecord(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer);
}

describe('a star torn apart', () => {
  const { nicholl2020, nicholl2024, eso2018, guillochon2013 } = published;

  it('shines as was measured', () => {
    let energy = 0;
    for (let day = 0.5; day < 5000; day++) energy += lightAt(day) * SECONDS_PER_DAY;
    expect(off(energy, nicholl2020.energy)).toBeLessThan(0.1);
    expect(lightAt(EVENT.peak)).toBeCloseTo(nicholl2020.peakPower, -38);
    expect(cloudRadius(20) / (20 * SECONDS_PER_DAY)).toBeCloseTo(nicholl2020.cloud, 6);
    expect(off(DISTANCE_LIGHT_YEARS, eso2018.lightYears)).toBeLessThan(0.01);
  });

  it('bursts as often and as long as was measured', () => {
    const [first] = BURSTS.seen;
    const day = nicholl2024.every / 24;
    expect(burstAt(first)).toBeCloseTo(1, 6);
    expect(burstAt(first + 10 * day)).toBeCloseTo(1, 6);
    expect(burstAt(first + 10.5 * day)).toBeLessThan(0.001);
    const bright = Array.from({ length: 4840 }, (_, i) => burstAt(first + (i / 4840) * day));
    const hours = (bright.filter((value) => value > 0.1).length / 4840) * nicholl2024.every;
    expect(hours).toBeGreaterThan(nicholl2024.last[0]);
    expect(hours).toBeLessThan(nicholl2024.last[1] + 1);
  });

  it('loses more than in the published fit, and less than everything', () => {
    expect(TORN.torn).toBeGreaterThan(guillochon2013.lost);
    expect(TORN.torn).toBeLessThan(1);
    expect(EVENT.depth).toBeLessThan(guillochon2013.allAt);
    expect(TORN.returns + TORN.escapes).toBeCloseTo(TORN.torn, 3);
    // About half of what is lost comes back, some of it only after many years.
    expect(off(TORN.returns, TORN.escapes)).toBeLessThan(0.1);
    expect(returned(TORN.firstBack - 3)).toBe(0);
    expect(returned(1800)).toBeGreaterThan(0.8 * TORN.returns * EVENT.star);
    expect(returned(1800)).toBeLessThan(TORN.returns * EVENT.star);
  });

  it('comes as close to the hole as in the fit', () => {
    expect(off(length(starAt(0)), CLOSEST)).toBeLessThan(1e-3);
    expect(length(starAt(-1))).toBeGreaterThan(CLOSEST);
  });

  it.each([0.99, 0.9999, 1.0001, 1.01])('falls like in small steps, %s', (boost) => {
    const hole: Hole = HOLE;
    // The pull of Nelson & Papaloizou 2000.
    const pull = (place: Vec3): Vec3 => {
      const away = length(place);
      const force = (-hole.gm / away ** 3) * (1 + (6 * hole.gravitational) / away);
      return [place[0] * force, place[1] * force, place[2] * force];
    };
    const speed =
      Math.sqrt(((2 * hole.gm) / CLOSEST) * (1 + (3 * hole.gravitational) / CLOSEST)) * boost;
    const place: Vec3 = [CLOSEST, 0, 0];
    const moving: Vec3 = [0, speed * Math.cos(0.3), speed * Math.sin(0.3)];
    step(pull, place, moving, 7, 0.0005);
    // From here on, as after the last moment of the simulation.
    const fall = fallOf([...place], [...moving], 7, hole);
    expect(Number.isFinite(lapTime(fall, hole))).toBe(boost < 1);
    step(pull, place, moving, 20, 0.0005);
    const { place: found } = followFall(fall, 27, hole);
    const gap = Math.hypot(...found.map((value, k) => value - place[k]));
    expect(gap / length(place)).toBeLessThan(0.01);
  });
});

describe('Phobos', () => {
  const { agrusa2026, blackMittal2015, lainey2021 } = published;

  it('sinks as fast as its orbit says', () => {
    // Kepler's third law: as it speeds up, it comes closer by two thirds of that.
    const share = (4 / 3) * (lainey2021.ahead / (lainey2021.pace * DAYS_PER_YEAR));
    expect(off(SINKING_CM, share * PHOBOS.distance * 1e5)).toBeLessThan(1e-3);
    expect(off((distanceAfter(0) - distanceAfter(1000)) * 100, SINKING_CM)).toBeLessThan(1e-3);
  });

  it('breaks up where and when published', () => {
    expect(off(BROKEN.breaksAt / MARS.radius, agrusa2026.limit)).toBeLessThan(0.03);
    const [soonest, latest] = blackMittal2015.breaksIn;
    expect(YEARS_LEFT).toBeGreaterThan(soonest);
    expect(YEARS_LEFT).toBeLessThan(latest);
    expect(distanceAfter(YEARS_LEFT)).toBeCloseTo(BROKEN.breaksAt, 3);
  });

  it('comes closer without a jump, from today into the simulation', () => {
    const today = -YEARS_LEFT * DAYS_PER_YEAR;
    expect(phobosAt(today)).toBeCloseTo(PHOBOS.distance, 0);
    const [enters] = BROKEN.way[0];
    expect(Math.abs(phobosAt(enters - 1e-6) - phobosAt(enters + 1e-6))).toBeLessThan(1);
    expect(phobosAt(-1e9)).toBeGreaterThan(phobosAt(-1e6));
  });

  it('leaves two arcs, one ahead and lower, one behind and higher', () => {
    const [[ahead, low], [behind, high]] = arcsAt(0.05);
    expect(ahead).toBeGreaterThan(0);
    expect(behind).toBeLessThan(0);
    expect(low).toBeLessThan(BROKEN.breaksAt);
    expect(high).toBeGreaterThan(BROKEN.breaksAt);
  });

  it('is followed by its rubble on orbits that agree with small steps', () => {
    // Mars with its flattening.
    const pull = ([x, y, z]: Vec3): Vec3 => {
      const away = Math.hypot(x, y, z);
      const flat = 1.5 * MARS.flattening * (MARS.radius / away) ** 2;
      const up = 5 * (z / away) ** 2;
      const force = -MARS.gm / away ** 3;
      return [
        force * x * (1 + flat * (1 - up)),
        force * y * (1 + flat * (1 - up)),
        force * z * (1 + flat * (3 - up)),
      ];
    };
    const place: Vec3 = [7300, 0, 4];
    const speed: Vec3 = [0.004, Math.sqrt(MARS.gm / 7300) * 1.001, 0.001];
    const orbit = orbitOf([...place], [...speed]);
    const [startAngle] = followOrbit(orbit, 0);
    const days = 3;
    step(pull, place, speed, days * SECONDS_PER_DAY, 5);
    const [angle, away, height] = followOrbit(orbit, days);
    expect(Math.abs(away - Math.hypot(place[0], place[1]))).toBeLessThan(15);
    expect(Math.abs(height - place[2])).toBeLessThan(3);
    // It goes around about 14 times. The two may be apart by a hundredth of a lap.
    const apart = angle - startAngle - Math.atan2(place[1], place[0]);
    expect(Math.abs(Math.sin(apart / 2))).toBeLessThan(0.03);
  });

  it('becomes a ring that grows, and is gone within the published time', () => {
    const [soonest, latest] = blackMittal2015.ringLasts.map((years) => years * DAYS_PER_YEAR);
    const young = ringAt(1000);
    const old = ringAt(RING.reachesAir);
    expect(old.outer - old.inner).toBeGreaterThan(young.outer - young.inner);
    expect(old.inner).toBeGreaterThanOrEqual(MARS.radius);
    expect(ringAt(soonest).left).toBeGreaterThan(0.5);
    expect(ringAt(latest).left).toBeLessThan(0.05);
  });
});

describe('the files of what was computed', () => {
  it.each(['star', 'moon'] as const)('%s: every piece at every moment', (id) => {
    const { count, moments, ending } = load(id);
    expect(count).toBe(id === 'star' ? 12_000 : BROKEN.grains);
    expect(ending).toHaveLength(count * 6);
    expect(ending.every(Number.isFinite)).toBe(true);
    moments.forEach(({ time, step: size, places }, i) => {
      expect(places).toHaveLength(count * 3);
      expect(size).toBeGreaterThan(0);
      if (i) expect(time).toBeGreaterThan(moments[i - 1].time);
    });
  });

  it('finds the moments around a time, and a smooth way through them', () => {
    const moments = [0, 1, 3, 4].map((time) => ({ time }));
    expect(between(moments, 2)).toEqual({ index: 1, share: 0.5 });
    expect(between(moments, -5)).toEqual({ index: 0, share: 0 });
    expect(between(moments, 9)).toEqual({ index: 2, share: 1 });
    const weights = smoothWeights([0, 1, 3, 4], 0.25);
    // Something at an even pace stays at it.
    expect(weights.reduce((sum, weight, i) => sum + weight * moments[i].time, 0)).toBeCloseTo(1.5);
    expect(weights.reduce((sum, weight) => sum + weight)).toBeCloseTo(1);
  });
});

describe('a smooth way', () => {
  it('passes through its places and never overshoots', () => {
    const way = smoothWay([0, 1, 3, 4, 6], [2, 5, 5, 1, 0]);
    expect([0, 1, 3, 4, 6].map(way)).toEqual([2, 5, 5, 1, 0]);
    expect([-1, 9].map(way)).toEqual([2, 0]);
    expect(way(2)).toBeCloseTo(5, 12);
    for (let at = 0.05; at < 6; at += 0.05) {
      const rise = way(at) - way(at - 0.05);
      expect(at < 1.01 ? rise : -rise).toBeGreaterThan(-1e-9);
    }
  });
});

describe('both stories', () => {
  it.each(Object.values(tideStories))('$name: every second has its moment', (story) => {
    for (let second = 0.25; second < story.seconds; second += 0.25) {
      const moment = story.momentAt(second);
      expect(moment).toBeGreaterThan(story.momentAt(second - 0.25));
      expect(story.secondsAt(moment)).toBeCloseTo(second, 2);
      expect(shotAt(story, second).distance).toBeGreaterThan(0);
    }
    for (const { text } of story.stages) {
      expect(text.length).toBeLessThanOrEqual(260);
      expect(text).not.toContain('\u2014');
    }
  });

  it('move the camera without a jerk', () => {
    for (const story of Object.values(tideStories)) {
      const step = 0.05;
      const zoom = (at: number) => Math.log(shotAt(story, at).distance);
      let before = 0;
      for (let at = step; at < story.seconds; at += step) {
        const pace = (zoom(at) - zoom(at - step)) / step;
        // Never more than about 5 times closer or further in a second, and it gets there little by little.
        expect(Math.abs(pace)).toBeLessThan(1.7);
        expect(Math.abs(pace - before)).toBeLessThan(0.25);
        before = pace;
      }
    }
  });

  it('say when they are', () => {
    const { star, moon } = tideStories;
    expect(tideMoment(star, 0)).toBe('at closest approach');
    expect(tideMoment(star, 30)).toBe('30 days after closest approach');
    expect(tideMoment(moon, moon.momentAt(0))).toBe('today');
    expect(tideMoment(moon, 0)).toBe('as it breaks up');
  });
});
