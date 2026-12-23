import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyView, focusBody, visitMeeting } from '@/app/actions.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { loadMeetingStars, meetingStars, meetingView } from '@/app/meeting.ts';
import { MeetingTime } from '@/app/MeetingTime.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import {
  apartAt,
  birthRateAt,
  closingSpeedAt,
  FIRST_GAS,
  GAS_COUNT,
  gasLeftAt,
  isOne,
  memberAt,
  MILKY_WAY_STARS,
  myrAt,
  paceAt,
  peakOfBirths,
  outcomes,
  secondsAt,
  STAR_COUNT,
  starAt,
  starFrames,
  type StarTracks,
  sunLikeStars,
  unpackStars,
} from '@/core/galaxy/meeting.ts';
import { DISCS, smallGalaxyStars } from '@/core/galaxy/meetingDiscs.ts';
import { distance, dot, length, type Vec3 } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { locateMeetingMarks } from '@/scene/meetingMarks.ts';
import published from './fixtures/meeting.json';

const { merge, miss } = outcomes;

function finish<T>(job: Generator<void, T, void>): T {
  for (;;) {
    const { done, value } = job.next();
    if (done) return value;
  }
}

describe('the paths of the Milky Way and Andromeda', () => {
  it('start where the two are today', () => {
    const { today } = published;
    for (const { id } of [merge, miss]) {
      expect(Math.abs(apartAt(id, 0) - today.distance)).toBeLessThan(2 * today.distanceError);
      expect(Math.abs(closingSpeedAt(id, 0) - today.closing)).toBeLessThan(2 * today.closingError);
    }
  });

  it('meet when the published study says', () => {
    const { range } = published.merger;
    expect(merge.closest.myr).toBeGreaterThan(range[0]);
    expect(merge.closest.myr).toBeLessThan(range[1]);
    expect(merge.closest.apart).toBeLessThan(30);
    expect(isOne(merge, merge.closest.myr)).toBe(false);
    expect(isOne(merge, merge.end)).toBe(true);
    // The Large Magellanic Cloud goes first in both.
    for (const { ends } of [merge, miss]) {
      expect(ends[3]).toBeGreaterThan(published.lmc.median / 2);
      expect(ends[3]).toBeLessThan(published.lmc.median * 1.5);
    }
  });

  it('stay far apart in the other future', () => {
    expect(miss.closest.apart).toBeGreaterThan(200);
    expect(closingSpeedAt('miss', miss.end)).toBeLessThan(0);
    expect(isOne(miss, miss.end)).toBe(false);
  });

  it('have no jumps', () => {
    for (const { id, end, ends } of [merge, miss]) {
      for (let myr = 0; myr < end; myr += 5) {
        for (let member = 0; member < 4; member++) {
          // A small galaxy that has been swallowed goes to the middle of the other one at once.
          if (myr < ends[member] + 50 && myr > ends[member] - 50) continue;
          const step = distance(memberAt(id, member, myr), memberAt(id, member, myr + 5));
          expect(step, `${id} ${member} ${myr}`).toBeLessThan(7);
        }
      }
    }
  });

  it('are told in stages that follow each other', () => {
    for (const outcome of [merge, miss]) {
      for (let myr = 0; myr <= outcome.end; myr += 137) {
        expect(myrAt(outcome, secondsAt(outcome, myr))).toBeCloseTo(myr, 6);
      }
      expect(myrAt(outcome, outcome.seconds)).toBeCloseTo(outcome.end, 6);
      // The pace never jumps, and the story never goes back.
      let last = paceAt(outcome, 0);
      for (let seconds = 0.1; seconds < outcome.seconds; seconds += 0.1) {
        const pace = paceAt(outcome, seconds);
        expect(pace).toBeGreaterThan(0);
        expect(Math.abs(pace - last)).toBeLessThan(6);
        last = pace;
      }
    }
    const stage = (id: string) => merge.stages.find((one) => one.id === id)!;
    const [first, apart, second, one] = ['first', 'apart', 'second', 'shells'].map(stage);
    expect(merge.closest.myr).toBeGreaterThan(first.start);
    expect(merge.closest.myr).toBeLessThan(first.end);
    // Furthest apart after the first pass, then together for good.
    const far = Array.from({ length: 60 }, (_, i) => first.start + 400 + i * 25)
      .filter((myr) => myr < second.start)
      .reduce((best, myr) => (apartAt('merge', myr) > apartAt('merge', best) ? myr : best));
    expect(far).toBeGreaterThan(apart.start);
    expect(far).toBeLessThan(apart.end);
    for (let myr = one.start + 100; myr <= one.end; myr += 25) {
      expect(isOne(merge, myr), String(myr)).toBe(true);
    }
  });
});

describe('the discs', () => {
  it('are tilted as published', () => {
    const { milkyWay, andromeda } = published.spins;
    expect(dot(DISCS[0].spin, milkyWay as [number, number, number])).toBeCloseTo(1, 3);
    expect(dot(DISCS[1].spin, andromeda as [number, number, number])).toBeCloseTo(1, 2);
    for (const { spin } of DISCS) expect(length(spin)).toBeCloseTo(1, 2);
  });

  it('of the small galaxies are small', () => {
    const { places, members } = smallGalaxyStars();
    expect(places).toHaveLength(members.length * 3);
    const radii = members.map((_, i) => Math.hypot(...places.slice(3 * i, 3 * i + 3)));
    expect(Math.max(...radii)).toBeLessThan(25);
  });
});

describe('the simulated stars', () => {
  let tracks: StarTracks;
  beforeEach(async () => {
    const packed = await readFile('public/data/meeting/stars.bin');
    tracks ??= finish(unpackStars(new Uint8Array(gunzipSync(packed))));
  });

  const spread = (from: number, count: number, member: number, myr: number): number => {
    const middle = memberAt('merge', member, myr);
    const radii = Array.from({ length: count }, (_, i) =>
      distance(starAt(tracks, from + i, myr), middle),
    );
    return radii.sort((a, b) => a - b)[Math.floor(count / 2)];
  };

  it('belong to galaxies of the right size, around the right middles', () => {
    const { suns, mwDisc, mwBulge, m31Disc } = starFrames.parts;
    const [first] = starFrames.times;
    expect(spread(0, suns, 0, first)).toBeCloseTo(8.2, 0);
    // Half of the light of a disc is within 1.68 times its scale length.
    expect(spread(suns, mwDisc, 0, first) / (1.68 * 2.6)).toBeCloseTo(1, 0);
    expect(spread(suns + mwDisc, mwBulge, 0, first)).toBeLessThan(2.5);
    expect(spread(MILKY_WAY_STARS, m31Disc, 1, first) / (1.68 * 5.3)).toBeCloseTo(1, 0);
  });

  it('are born from gas as often as today, and more often in the merger', () => {
    const { milkyWay, andromeda, burst } = published.births;
    const [first] = starFrames.times;
    // It begins at the measured rates, and has used up some of its gas by the first frame.
    expect(birthRateAt(first)).toBeGreaterThan(milkyWay[0]);
    expect(birthRateAt(first)).toBeLessThan(milkyWay[1] + andromeda[1]);
    expect(peakOfBirths).toBeGreaterThan(merge.closest.myr);
    const rise = birthRateAt(peakOfBirths) / birthRateAt(first);
    expect(rise).toBeGreaterThan(burst[0]);
    expect(rise).toBeLessThan(burst[1]);
    // Those that are shown stand for all of them.
    expect(tracks.births).toHaveLength(GAS_COUNT);
    for (const myr of [first, 6000, 8000]) {
      const gas = tracks.births.filter((birth) => birth === 0 || birth > myr).length;
      expect(gas / GAS_COUNT / gasLeftAt(myr)).toBeCloseTo(1, 1);
    }
  });

  it('come from the thin discs of gas', () => {
    const [first] = starFrames.times;
    const { mwGas, m31Gas } = starFrames.parts;
    // Thickest at 5 and 10 kpc.
    expect(spread(FIRST_GAS, mwGas, 0, first)).toBeGreaterThan(5);
    expect(spread(FIRST_GAS + mwGas, m31Gas, 1, first)).toBeGreaterThan(10);
    expect(spread(FIRST_GAS + mwGas, m31Gas, 1, first)).toBeLessThan(28);
  });

  it('move smoothly between the frames', () => {
    const { times } = starFrames;
    let furthest = 0;
    for (let i = 1; i < times.length - 1; i += 3) {
      for (let star = 0; star < STAR_COUNT; star += 97) {
        const [before, after] = [times[i] - 0.01, times[i] + 0.01];
        furthest = Math.max(
          furthest,
          distance(starAt(tracks, star, before), starAt(tracks, star, after)),
        );
      }
    }
    // 0.02 million years at 700 km/s.
    expect(furthest).toBeLessThan(0.03);
  });

  it('send stars like the Sun outwards, about as often as published', () => {
    const { further, beyond50 } = published.sun;
    expect(Math.abs(sunLikeStars.further - further)).toBeLessThan(0.1);
    expect(Math.abs(sunLikeStars.beyond50 - beyond50)).toBeLessThan(0.1);
    const { end } = merge;
    const example = distance(starAt(tracks, 0, end), memberAt('merge', 0, end));
    expect(example / sunLikeStars.median).toBeCloseTo(1, 1);
  });
});

describe('the clock of the story', () => {
  it('stops at the end and starts over', () => {
    const time = new MeetingTime(true);
    time.active = true;
    for (let i = 0; i < 400; i++) time.advance(0.5);
    expect(time.myr).toBe(merge.end);
    expect(time.playing).toBe(false);
    time.togglePlaying();
    expect([time.playing, time.myr]).toEqual([true, 0]);
  });
});

describe('the story in the app', () => {
  let simulation: Simulation;
  beforeEach(async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
    });
    simulation = await Simulation.create(calendarToTdb(2026, 12, 22));
  });
  afterEach(() => vi.unstubAllGlobals());

  /** What the driver of the scene does with every picture. */
  const run = (seconds: number) => {
    const { meetingTime } = simulation;
    for (let i = 0; i < seconds * 10; i++) {
      meetingTime.fade(0.1);
      if (!simulation.rig.flying) meetingTime.advance(0.1);
      simulation.tick(0.1);
    }
  };

  it('takes the place of the galaxies of today, and gives it back', () => {
    simulation.clock.playing = false;
    visitMeeting(simulation);
    run(12);
    expect(meetingView(simulation)?.strength).toBe(1);
    expect(meetingView(simulation)!.myr).toBeGreaterThan(0);
    expect(galaxyParts(simulation).disc).toBe(0);
    expect(Object.values(cosmosParts(simulation)).every((part) => part === 0)).toBe(true);
    focusBody(simulation, 'earth');
    simulation.meetingTime.active = false;
    run(12);
    expect(meetingView(simulation)).toBeNull();
  });

  it('names one galaxy where there were two', async () => {
    await loadMeetingStars();
    expect(meetingStars()).not.toBeNull();
    const names = (outcome: typeof merge, myr: number, eye: Vec3 = [0, 0, 150]) =>
      locateMeetingMarks({ outcome, myr, strength: 1, eye }).map(({ id }) => id);
    expect(names(merge, 0)).toEqual([
      'meeting-milky-way',
      'meeting-andromeda',
      'meeting-apart',
      'meeting-triangulum',
      'meeting-lmc',
    ]);
    expect(names(merge, 4950)).toContain('meeting-bridge');
    for (const id of ['meeting-tail-0', 'meeting-tail-1']) {
      expect(names(merge, 5250)).toContain(id);
    }
    // From further away they would only hide the bright middles.
    for (const id of ['meeting-hole-0', 'meeting-hole-1']) {
      expect(names(merge, 5250, [0, 0, 50])).toContain(id);
      expect(names(merge, 5250)).not.toContain(id);
    }
    // It stands beside the bright middle, not over it.
    expect(names(merge, 6400, [0, -110, 0])).toContain('meeting-shell');
    expect(names(merge, 6400)).not.toContain('meeting-shell');
    expect(names(merge, peakOfBirths)).toContain('meeting-burst');
    expect(names(merge, 8000)).toEqual(['meeting-one', 'meeting-sun', 'meeting-triangulum']);
    expect(names(miss, 10_000)).toEqual([
      'meeting-milky-way',
      'meeting-andromeda',
      'meeting-apart',
    ]);
  });

  it('can be shared at any moment', () => {
    for (const outcome of [merge, miss]) {
      visitMeeting(simulation, outcome, 5200);
      simulation.rig.settle();
      const { rig, clock, meetingTime } = simulation;
      const link = formatView({
        ...{ tdb: clock.tdb, focus: 'sun', site: null },
        ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
        ...{ motion: null, look: null, trueLength: false, galaxy: false },
        ...{ meeting: meetingTime.outcome.id, years: meetingTime.myr * 1e6 },
      });
      expect(link).toContain('view=andromeda');
      meetingTime.setMyr(0);
      applyView(simulation, parseView(link));
      expect(meetingTime.outcome.id).toBe(outcome.id);
      expect(meetingTime.myr).toBeCloseTo(5200, 0);
    }
  });
});
