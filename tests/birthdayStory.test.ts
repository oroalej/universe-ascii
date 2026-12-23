import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  exploreBirthday,
  focusBody,
  tellBirthdayOf,
  visitBirthday,
  visitMerger,
  visitReach,
} from '@/app/actions.ts';
import { ageAt } from '@/app/birthdayAge.ts';
import { advanceBirthday, BIRTHDAY_PATH, birthdayShot } from '@/app/birthday.ts';
import { birthSky } from '@/app/birthdaySky.ts';
import { loadCities } from '@/app/cities.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { closestEvents, eventsBetween, highlights } from '@/app/spaceEvents.ts';
import type { City } from '@/core/birthday/cities.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance, dot, length } from '@/core/math/vec3.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { search } from '@/ui/search.ts';

const FRAME = 1 / 60;
const NOW = Date.UTC(2026, 11, 23, 4);
const MANILA = 1701668;

let simulation: Simulation;
let manila: City;
beforeEach(async () => {
  useSettings.setState(useSettings.getInitialState());
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  simulation = await Simulation.create(calendarToTdb(2026, 12, 23));
  simulation.clock.playing = false;
  simulation.tick(FRAME);
  manila = (await loadCities()).find(({ id }) => id === MANILA)!;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const born = (time: string, city = manila) =>
  tellBirthdayOf(simulation, { utcMs: Date.parse(time), city, timeKnown: true });
/** As the scene does in every frame. */
function step(): void {
  advanceBirthday(simulation, FRAME);
  simulation.tick(FRAME);
}
/** Until the way of the Earth through that life is known. */
const ready = () =>
  vi.waitFor(
    () => {
      step();
      expect(simulation.birthday.ready).toBe(true);
    },
    { timeout: 20_000 },
  );

describe('the story of a birthday', () => {
  it.each(['2026-12-20T03:00Z', '1990-05-11T22:30Z', '1921-01-09T10:00Z'])(
    'born %s: plays to its end without a jump',
    { timeout: 60_000 },
    async (time) => {
      born(time);
      await ready();
      const { birthday, rig, clock } = simulation;
      const stages = new Set<string>();
      let [far, was, still] = [rig.distance, rig.focusId, 0];
      let look = [...rig.backward] as const;
      for (let i = 0; i < 200 / FRAME && birthday.seconds < birthday.story.seconds - 0.05; i++) {
        const before = birthday.seconds;
        step();
        if (birthday.seconds === before) still += FRAME;
        stages.add(birthday.story.at(birthday.seconds).stage.id);
        expect(clock.tdb).toBeCloseTo(birthday.tdb, 9);
        // At another place, the distance is counted from there.
        if (rig.focusId === was && !rig.flying) {
          expect(Math.max(far / rig.distance, rig.distance / far)).toBeLessThan(1.03);
          // The camera never swings around faster than 90 degrees in a second.
          expect(dot(look, rig.backward)).toBeGreaterThan(Math.cos((Math.PI / 2) * FRAME));
        }
        [far, was, look] = [rig.distance, rig.focusId, [...rig.backward]];
      }
      expect(stages.size).toBe(8);
      // Four flights, and nothing else that makes the story wait.
      expect(still).toBeLessThan(25);
      expect(rig.focusId).toBe(BIRTHDAY_PATH);
    },
  );

  it('has a view for every moment', { timeout: 20_000 }, async () => {
    born('1990-05-11T22:30Z');
    await ready();
    const { story } = simulation.birthday;
    for (let at = 0; at < story.seconds; at += 0.25) {
      const shot = birthdayShot(simulation, at)!;
      expect(length(shot.backward)).toBeCloseTo(1, 9);
      expect(length(shot.up)).toBeCloseTo(1, 9);
      expect(dot(shot.up, shot.backward)).toBeCloseTo(0, 9);
      expect(shot.distance).toBeGreaterThan(5000);
    }
  });

  it('gives the clock back, unless it was just set to a date', () => {
    const { clock, birthday } = simulation;
    const { tdb } = clock;
    born('1990-05-11T22:30Z');
    step();
    expect(formatUtc(clock.tdb)).toContain('1990-05-11');
    visitMerger(simulation, 'holes');
    expect(birthday.active).toBe(false);
    expect(clock.tdb).toBe(tdb);

    visitBirthday(simulation, 'planets');
    step();
    exploreBirthday(simulation);
    expect(formatUtc(clock.tdb)).toBe('1990-05-11 22:30:00');
    expect(useSettings.getState().birthday).toBe(false);
    focusBody(simulation, 'mars');
    expect(formatUtc(clock.tdb)).toBe('1990-05-11 22:30:00');
  });

  it('hands the clock over to the story about our light, and takes it from there', () => {
    const { clock, reach } = simulation;
    const { tdb } = clock;
    born('1990-05-11T22:30Z');
    step();
    visitReach(simulation, 'flash');
    expect(reach.held?.tdb).toBe(tdb);
    clock.set(tdb + 3);
    born('1990-05-11T22:30Z');
    step();
    expect(formatUtc(clock.tdb)).toContain('1990-05-11');
    focusBody(simulation, 'mars');
    expect(clock.tdb).toBe(tdb);
  });

  it('starts with an example at noon', async () => {
    visitBirthday(simulation);
    await vi.waitFor(() => expect(simulation.birthday.birth.city).not.toBeNull());
    const { birth } = simulation.birthday;
    const time = new Intl.DateTimeFormat('en-GB', {
      ...{ timeZone: birth.city!.zone, dateStyle: 'short', timeStyle: 'short' },
    }).format(birth.utcMs);
    expect(birth.example).toBe(true);
    expect(time).toBe('01/01/2000, 12:00');
  });

  it('knows how old somebody is, by the calendar of their city', () => {
    // Already 12 May in Manila.
    born('1990-05-11T22:30Z');
    expect(ageAt(simulation, calendarToTdb(2026, 5, 11, 15))).toBe(35);
    expect(ageAt(simulation, calendarToTdb(2026, 5, 11, 17))).toBe(36);
    expect(ageAt(simulation, calendarToTdb(1980, 1, 1))).toBe(0);
  });

  it('has a sky for the card, with the eclipses around it', async () => {
    born('1990-05-11T22:30Z');
    const sky = await vi.waitFor(() => {
      step();
      const found = birthSky(simulation);
      expect(found?.eclipses).toBeTruthy();
      return found!;
    });
    expect(sky.horizon?.overhead).toBe('Pegasus');
    // NASA GSFC, Five Millennium Catalog of Solar Eclipses: 26 January and 22 July 1990.
    expect(formatUtc(sky.eclipses!.before!.greatest)).toContain('1990-01-26');
    expect(formatUtc(sky.eclipses!.after!.greatest)).toContain('1990-07-22');
  });

  it('is found by what people would type', () => {
    for (const words of ['birthday', 'moon phase when i was born', 'cosmic microwave background'])
      expect(
        search(simulation, words, simulation.clock.tdb).some((hit) =>
          JSON.stringify(hit).includes('irthday'),
        ),
        words,
      ).toBe(true);
  });
});

describe('a link to a birthday', () => {
  const linkTo = (birthday: Parameters<typeof formatView>[0]['birthday']) =>
    formatView({
      ...{ tdb: 0, focus: 'earth', site: null, motion: null, trueLength: false, galaxy: false },
      ...{ distance: 3e4, yaw: 0, pitch: 0, birthday },
    });

  it('keeps the moment, the city and the place in the story', async () => {
    const shared = { born: Date.parse('1990-05-11T22:30Z'), city: MANILA, timeKnown: false };
    const link = linkTo({ ...shared, seconds: 62.5 });
    expect(parseView(link).birthday).toEqual({ ...shared, seconds: 62.5 });
    applyView(simulation, parseView(link));
    const { birthday } = simulation;
    await vi.waitFor(() => expect(birthday.birth.city?.id).toBe(MANILA));
    expect(birthday.birth).toMatchObject({ utcMs: shared.born, timeKnown: false, example: false });
    expect(birthday.seconds).toBeCloseTo(62.5, 6);
    expect(birthday.playing).toBe(false);
  });

  it('shows the example for a day that cannot be', () => {
    for (const day of ['soon', '1650-01-01T00:00Z', '2399-01-01T00:00Z', ''])
      expect(parseView(`#view=birthday&born=${day}&city=x`).birthday).toEqual({
        ...{ born: null, city: null, timeKnown: true, seconds: 0 },
      });
  });
});

describe('what happened in space', () => {
  it('is listed by date, each once', () => {
    const all = eventsBetween(-1e6, 1e6);
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    expect(all.map(({ tdb }) => tdb)).toEqual(all.map(({ tdb }) => tdb).sort((a, b) => a - b));
    for (const { id, title, detail } of all)
      expect(Math.min(title.length, detail.length), id).toBeGreaterThan(5);
    expect(highlights(all, 5)).toHaveLength(5);
  });

  it('knows what was close to a day', () => {
    const near = closestEvents(calendarToTdb(1969, 7, 1), 3).map(({ id }) => id);
    expect(near).toContain('apollo-11');
    expect(closestEvents(calendarToTdb(1850, 1, 1), 3)).toEqual([]);
  });

  it('can all be visited', () => {
    for (const event of eventsBetween(-1e6, 1e6)) {
      expect(() => event.go(simulation), event.id).not.toThrow();
      for (let i = 0; i < 20; i++) simulation.tick(0.25);
      expect(Number.isFinite(distance(simulation.rig.position, [0, 0, 0])), event.id).toBe(true);
    }
  });

  it('has the comets at the Sun on their dates', async () => {
    const { store, system } = simulation;
    const all = eventsBetween(-1e6, 1e6);
    await store.loadPaths();
    for (const [id, comet] of [
      ['halley-1986', 'halley'],
      ['hale-bopp-1997', 'hale-bopp'],
    ]) {
      const { tdb } = all.find((event) => event.id === id)!;
      const away: number[] = [];
      for (const at of [tdb - 2, tdb, tdb + 2]) {
        await store.loadPlanets(at);
        const [sun, body] = [createState(), createState()];
        expect(system.stateAt('sun', at, sun) && system.stateAt(comet, at, body)).toBe(true);
        away.push(distance(sun.position, body.position));
      }
      expect(away[1], id).toBeLessThan(Math.min(away[0], away[2]));
    }
  });
});
