import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  visitBirthday,
  visitCollision,
  visitReach,
  visitTrip,
  visitTripStage,
} from '@/app/actions.ts';
import { STORIES } from '@/app/placeViews.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { advanceTrip, dateBetween, TRIP_PLACE } from '@/app/trip.ts';
import { tripEyes } from '@/app/tripView.ts';
import { followZoom } from '@/app/visits/cosmos.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { earthRotationAngle } from '@/core/orientation/earth.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { ut1Days } from '@/core/time/scales.ts';
import { FIRST, type TripChoice } from '@/core/trip/choice.ts';
import { GOAL_IDS } from '@/core/trip/goals.ts';
import { MACHINE_IDS, machineById } from '@/core/trip/machines.ts';
import { GO } from '@/core/trip/story.ts';
import { drawTrip, roundTimes, tripMarks } from '@/scene/tripMarks.ts';
import { useSettings } from '@/state/settings.ts';
import { search } from '@/ui/search.ts';
import { tripMoment, tripPace } from '@/ui/tripFacts.tsx';

const FRAME = 1 / 60;
const NOW = Date.UTC(2026, 11, 23, 4);

let simulation: Simulation;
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
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** As the scene does in every frame. */
function step(seconds = FRAME): void {
  advanceTrip(simulation, seconds);
  simulation.tick(seconds);
}
/** Until the data is there and the camera has arrived. */
async function arrive(): Promise<void> {
  const { trip, rig } = simulation;
  const there = (): boolean =>
    rig.focusId === TRIP_PLACE &&
    !trip.move &&
    trip.film !== null &&
    trip.filmed?.film === trip.film &&
    trip.filmed.machine === trip.machine;
  for (let i = 0; i < 3000 && !there(); i++) {
    step();
    // Files are read in between.
    if (i % 4 === 0) await new Promise((done) => setTimeout(done));
  }
  expect(there()).toBe(true);
}

interface Pose {
  distance: number;
  backward: Vec3;
  up: Vec3;
}
const DEGREES = 180 / Math.PI;
/** Degrees from one direction to another. */
const angle = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  2 * Math.asin(Math.min(1, distance(a, b) / 2)) * DEGREES;

/** How fast the camera zooms, in powers of ten a second, and turns and rolls, in degrees a second, and how that jumps. */
class Motion {
  readonly most = { zoom: 0, turn: 0, zoomJump: 0, turnJump: 0 };
  private last: Pose | null = null;
  private speed: { zoom: number; turn: number } | null = null;

  watch(seconds: number): void {
    const { rig } = simulation;
    const now: Pose = {
      distance: rig.distance,
      backward: [...rig.backward],
      up: [...rig.up],
    };
    for (const value of [now.distance, ...now.backward, ...now.up]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    const { last, most } = this;
    this.last = now;
    if (!last) return;
    const zoom = Math.log10(now.distance / last.distance) / seconds;
    const turn = (angle(now.backward, last.backward) + angle(now.up, last.up)) / 2 / seconds;
    most.zoom = Math.max(most.zoom, Math.abs(zoom));
    most.turn = Math.max(most.turn, turn);
    if (this.speed) {
      most.zoomJump = Math.max(most.zoomJump, Math.abs(zoom - this.speed.zoom));
      most.turnJump = Math.max(most.turnJump, Math.abs(turn - this.speed.turn));
    }
    this.speed = { zoom, turn };
  }
}

function play(until: number, seconds: number): Motion {
  const { trip } = simulation;
  const motion = new Motion();
  trip.playing = true;
  while (trip.seconds < until && trip.playing) {
    step(seconds);
    motion.watch(seconds);
  }
  return motion;
}

/** The film from its start to its end, in steps that are small where the camera moves. */
async function watch(choice: Partial<TripChoice>): Promise<Motion['most']> {
  visitTrip(simulation, choice);
  await arrive();
  const { trip } = simulation;
  const { most } = play(trip.film!.seconds, 1 / 30);
  expect(trip.seconds).toBeCloseTo(trip.film!.seconds, 1);
  return most;
}

describe('the film of the trip', () => {
  it.each(GOAL_IDS)('leads to %s without a jump', { timeout: 30_000 }, async (goal) => {
    for (const flight of ['coast', 'straight'] as const) {
      const most = await watch({ goal, flight });
      const far = { edge: 1, star: 2, galaxy: 4, all: 6 }[goal as string] ?? 0;
      expect(most.zoom, flight).toBeLessThan(6 + far);
      expect(most.turn, flight).toBeLessThan(75);
      expect(most.zoomJump, flight).toBeLessThan(0.2);
      expect(most.turnJump, flight).toBeLessThan(4);
    }
  });

  it('keeps the vehicle in view next to the Earth and next to the goal', async () => {
    for (const goal of ['moon', 'mars', 'saturn', 'neptune'] as const) {
      for (const flight of ['coast', 'straight'] as const) {
        visitTrip(simulation, { goal, flight });
        await arrive();
        const { trip, rig, views } = simulation;
        const { out, back, there, seconds } = trip.film!;
        trip.playing = false;
        for (const at of [0.5, GO, out.leave - 0.5, back!.arrive + 0.2, there, seconds]) {
          trip.seek(at);
          trip.filmed = { ...trip.filmed!, at: trip.seconds };
          step();
          const own = drawTrip(simulation).sights.find(({ chosen }) => chosen)!;
          const name = `${goal} ${flight} at ${at.toFixed(1)}`;
          expect(length(own.local) / rig.distance, name).toBeGreaterThan(0.6);
          expect(length(own.local) / rig.distance, name).toBeLessThan(1.4);
          if (at < there) continue;
          // The goal is in the picture, and large.
          const [{ body, position }, sun] = [views.get(goal)!, views.get('sun')!];
          const local = tripEyes(simulation)!.fromSun(sub([0, 0, 0], position, sun.position));
          const ahead = -dot(local, rig.backward) / length(local);
          expect(Math.acos(ahead) * DEGREES, name).toBeLessThan(35);
          expect((2 * body.radius.mean) / length(local), name).toBeGreaterThan(0.2);
        }
      }
    }
  });

  it('writes only what it knows', { timeout: 20_000 }, async () => {
    const ids = new Set(tripMarks.map(({ id }) => id));
    for (const machine of ['starship', 'new-horizons', 'car'] as const) {
      for (const goal of ['moon', 'mars', 'sun', 'neptune', 'edge', 'all'] as const) {
        visitTrip(simulation, { machine, goal });
        await arrive();
        const { trip } = simulation;
        trip.playing = false;
        for (let seconds = 0; seconds <= trip.film!.seconds; seconds += 1.3) {
          trip.seek(seconds);
          trip.filmed = { ...trip.filmed!, at: seconds };
          step();
          const { lines, marks } = drawTrip(simulation);
          expect(new Set(marks.map((mark) => mark.id)).size).toBe(marks.length);
          for (const mark of marks) {
            expect(ids.has(mark.id)).toBe(true);
            expect(mark.text).not.toMatch(/NaN|undefined|Infinity|—/);
          }
          const numbers = lines.flatMap(({ points, light }) => [...points.flat(), ...light]);
          expect(numbers.every(Number.isFinite)).toBe(true);
          expect(`${tripMoment(simulation)} ${tripPace(simulation)}`).not.toMatch(/NaN|undef|Inf/);
        }
      }
    }
  });

  it('marks round times along the way', () => {
    for (const total of [0.3, 1.3, 45, 4e3, 4e5, 1.9e7, 5e8, 7e12, 6e24]) {
      const marks = roundTimes(total);
      expect(marks.length, `${total}`).toBeGreaterThan(0);
      expect(marks.length, `${total}`).toBeLessThan(10);
      for (const { seconds, text } of marks) {
        expect(seconds).toBeLessThan(total);
        expect(text).toMatch(/^[\d,.]+ [a-z]/);
      }
    }
    expect(roundTimes(222 * 86_400).map(({ text }) => text)).toEqual([
      '50 days',
      '100 days',
      '150 days',
      '200 days',
    ]);
  });
});

describe('choosing', () => {
  it('opens with Starship to Mars', async () => {
    visitTrip(simulation);
    await arrive();
    const { trip } = simulation;
    expect(trip.choice).toEqual(FIRST);
    expect(trip.choice).toMatchObject({ machine: 'starship', goal: 'mars' });
    expect(trip.way!.coast).not.toBeNull();
    expect(useSettings.getState().trip).toEqual(FIRST);
  });

  it('starts over from the list of stories, even when it is open', async () => {
    const row = STORIES.find(({ id }) => id === 'trip')!;
    row.go!(simulation);
    await arrive();
    const { trip } = simulation;
    trip.seek(trip.film!.seconds);
    trip.playing = false;
    row.go!(simulation);
    expect([trip.seconds, trip.playing]).toEqual([0, true]);
  });

  it('keeps the film that someone picks while its way is looked for', async () => {
    // Each part of the search takes a frame of its own.
    let calls = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => 10 * calls++);
    visitTrip(simulation);
    const { trip } = simulation;
    const sought = (): string | undefined =>
      (trip as unknown as { seeking: { key: string } | null }).seeking?.key;
    for (let i = 0; i < 9000 && sought() !== 'jupiter true'; i++) {
      step();
      if (i % 4 === 0) await new Promise((done) => setTimeout(done));
    }
    expect(sought()).toBe('jupiter true');
    visitTrip(simulation, { goal: 'jupiter' });
    step();
    const { film } = trip;
    expect(film!.way.goal.id).toBe('jupiter');
    expect(sought()).toBe('jupiter true');
    for (let i = 0; i < 9000 && sought() === 'jupiter true'; i++) step();
    step();
    expect(trip.film).toBe(film);
  });

  it('goes on with another vehicle from the same place in the film', async () => {
    visitTrip(simulation, { goal: 'jupiter', flight: 'straight' });
    await arrive();
    const { trip } = simulation;
    trip.seek(4);
    step();
    const { seconds } = trip;
    visitTrip(simulation, { machine: 'voyager' });
    expect(trip.choice).toEqual({ machine: 'voyager', goal: 'jupiter', flight: 'straight' });
    expect(useSettings.getState().trip).toEqual(trip.choice);
    expect(trip.seconds).toBeCloseTo(seconds, 1);
    step();
    expect(trip.move).not.toBeNull();
    const motion = new Motion();
    for (let i = 0; i < 1200 && trip.move; i++) {
      step();
      motion.watch(FRAME);
      if (i % 4 === 0) await new Promise((done) => setTimeout(done));
    }
    expect(trip.move).toBeNull();
    expect(motion.most.zoomJump).toBeLessThan(0.2);
  });

  it('shows another way from its start, and gets there smoothly', { timeout: 20_000 }, async () => {
    visitTrip(simulation);
    await arrive();
    const { trip } = simulation;
    for (const change of [
      { goal: 'moon' },
      { goal: 'neptune' },
      { machine: 'concorde' },
      { goal: 'galaxy' },
      { machine: 'parker', goal: 'sun' },
      { machine: 'starship', goal: 'venus', flight: 'straight' },
    ] as Partial<TripChoice>[]) {
      visitTrip(simulation, change);
      expect(trip.seconds).toBe(0);
      const motion = new Motion();
      let took = 0;
      do {
        step();
        motion.watch(FRAME);
        took += FRAME;
        // Files are read in between.
        if (Math.round(took / FRAME) % 4 === 0) await new Promise((done) => setTimeout(done));
      } while ((trip.move || trip.filmed?.film !== trip.film) && took < 14);
      const name = JSON.stringify(change);
      expect(took, name).toBeLessThan(9.6);
      // Out from one vehicle and down to another, the top of the way is short.
      expect(motion.most.zoomJump, name).toBeLessThan(0.9);
      expect(motion.most.turnJump, name).toBeLessThan(1);
    }
  });

  it('flies straight ahead only where a vehicle or a goal needs it, or on request', async () => {
    const { trip } = simulation;
    for (const [machine, goal, flight, coasts] of [
      ['starship', 'saturn', 'coast', true],
      ['starship', 'saturn', 'straight', false],
      ['starship', 'star', 'coast', false],
      ['car', 'moon', 'coast', false],
      ['parker', 'sun', 'coast', false],
    ] as const) {
      visitTrip(simulation, { machine, goal, flight });
      await arrive();
      expect(trip.way!.coast !== null, `${machine} ${goal}`).toBe(coasts);
    }
    // What was wanted comes back with a goal that allows it.
    visitTrip(simulation, { machine: 'starship', goal: 'mars' });
    await arrive();
    expect(trip.way!.coast).not.toBeNull();
  });

  it('goes to the parts of the film', async () => {
    visitTrip(simulation);
    await arrive();
    const { trip } = simulation;
    for (const [i, { id }] of trip.film!.stages.entries()) {
      visitTripStage(simulation, i);
      expect(trip.stage!.id).toBe(id);
      expect(trip.playing).toBe(true);
    }
  });

  it('is found by the names of the vehicles and of the places', () => {
    const titles = (words: string) =>
      search(simulation, words, simulation.clock.tdb).map((hit) => JSON.stringify(hit));
    for (const [words, title] of [
      ['starship', 'Trip with SpaceX Starship'],
      ['concorde', 'Trip with Concorde'],
      ['x15', 'Trip with the X-15'],
      ['fastest car', 'Trip with '],
      ['how long to mars', 'How long to Mars'],
      ['trip to neptune', 'How long to Neptune'],
      ['how long would it take', 'How long would it take?'],
      ['how long to get to jupiter', 'How long to Jupiter'],
      ['starship to the moon', 'Starship to the Moon'],
      ['starship to the moon', 'Starship to a Moon base'],
      ['starship to mars', 'Starship to Mars'],
      ['x15 to neptune', 'The X-15 to Neptune'],
    ]) {
      expect(
        titles(words).some((hit) => hit.includes(title)),
        words,
      ).toBe(true);
    }
  });
});

describe('the clock', () => {
  it('is given back when the story is left', async () => {
    const { clock, trip } = simulation;
    clock.setRate(3600);
    clock.playing = true;
    const { tdb } = clock;
    visitTrip(simulation, { goal: 'saturn' });
    await arrive();
    expect(clock.tdb).not.toBe(tdb);
    focusBody(simulation, 'mars');
    expect(trip.active).toBe(false);
    expect(useSettings.getState().trip).toBeNull();
    expect(clock.tdb).toBe(tdb);
    expect(clock.rate).toBeLessThanOrEqual(3600);
    expect(clock.playing).toBe(true);
  });

  it('lets the next view find the planets where they are', async () => {
    const { rig, views, reach } = simulation;
    const sunlit = (): number => {
      for (let i = 0; i < 900 && rig.flying; i++) step();
      const toSun = views.get('earth')!.position.map((x) => -x);
      return dot(rig.backward, toSun as Vec3) / length(toSun as Vec3);
    };
    focusBody(simulation, 'earth');
    const usual = sunlit();
    visitTrip(simulation, { goal: 'jupiter' });
    await arrive();
    focusBody(simulation, 'earth');
    expect(sunlit()).toBeCloseTo(usual, 2);
    visitTrip(simulation, { goal: 'jupiter' });
    await arrive();
    visitReach(simulation, 'flash');
    step();
    expect(distance(reach.origin, views.get('earth')!.position)).toBeLessThan(1000);
  });

  it('goes from one story to the next', async () => {
    const { clock, trip, reach, birthday } = simulation;
    const { tdb } = clock;
    visitBirthday(simulation, 'planets');
    visitTrip(simulation);
    expect(birthday.active).toBe(false);
    await arrive();
    visitReach(simulation, 'flash');
    expect(trip.active).toBe(false);
    expect(reach.held?.tdb).toBe(tdb);
    visitTrip(simulation);
    expect(reach.held).toBeNull();
    step();
    visitBirthday(simulation, 'planets');
    expect(trip.active).toBe(false);
    focusBody(simulation, 'mars');
    expect(clock.tdb).toBe(tdb);
  });
});

describe('opening the trip', () => {
  it('keeps its own card where the camera comes from the Milky Way', async () => {
    const { rig } = simulation;
    rig.maxDistance = 1e18;
    rig.zoom(1e17 / rig.distance);
    for (let i = 0; i < 300; i++) step();
    expect(rig.distance).toBeGreaterThan(9e16);
    simulation.trip.waits = true;
    visitTrip(simulation);
    for (let i = 0; i < 5; i++) {
      step();
      followZoom(simulation);
    }
    expect(useSettings.getState().galaxy).toBe(false);
    simulation.trip.waits = false;
    await arrive();
    expect(useSettings.getState().galaxy).toBe(false);
  });

  it('waits until the vehicle is built', async () => {
    const { trip, rig } = simulation;
    trip.waits = true;
    visitTrip(simulation);
    for (let i = 0; i < 60; i++) {
      step();
      await new Promise((done) => setTimeout(done));
    }
    expect(rig.focusId).not.toBe(TRIP_PLACE);
    trip.waits = false;
    await arrive();
  });

  it('leads the date over years without a spinning Earth or jumping sunlight', () => {
    const [from, to] = [calendarToTdb(2026, 12, 23, 4), calendarToTdb(2028, 12, 9, 15)];
    for (const [a, b] of [
      [from, to],
      [to, from],
      [from, calendarToTdb(2027, 5, 22)],
      [from, from + 0.4],
    ]) {
      const [turns, suns]: number[][] = [[], []];
      const steps = 240;
      for (let i = 0; i <= steps; i++) {
        const tdb = dateBetween(a, b, i / steps);
        turns.push(earthRotationAngle(ut1Days(tdb)));
        suns.push((2 * Math.PI * tdb) / 365.2564);
      }
      expect(dateBetween(a, b, 0)).toBeCloseTo(a, 6);
      expect(dateBetween(a, b, 1)).toBeCloseTo(b, 6);
      for (const [list, most] of [
        [turns, 2],
        [suns, 2],
      ] as const) {
        const jumps = list.slice(1).map((value, i) => {
          const by = value - list[i];
          return Math.abs(Math.atan2(Math.sin(by), Math.cos(by))) * DEGREES;
        });
        const worst = Math.max(...jumps);
        expect(worst, `${b - a} days, ${list === turns} at ${jumps.indexOf(worst)}`).toBeLessThan(
          most,
        );
      }
    }
  });

  it('plays forward, whatever it did before', async () => {
    const { trip } = simulation;
    visitTrip(simulation);
    trip.setRate(-4);
    focusBody(simulation, 'mars');
    visitTrip(simulation, { machine: 'concorde' });
    expect(trip.rate).toBe(1);
    await arrive();
    expect(trip.playing).toBe(true);
  });

  it('never shows two vehicles inside each other', async () => {
    visitTrip(simulation, { goal: 'jupiter', flight: 'straight' });
    await arrive();
    const { trip } = simulation;
    visitTrip(simulation, { machine: 'station' });
    const seen: string[] = [];
    step();
    for (let i = 0; i < 600 && trip.move; i++) {
      const shown = drawTrip(simulation).sights;
      expect(shown.length).toBe(1);
      if (seen.at(-1) !== shown[0].machine.id) seen.push(shown[0].machine.id);
      step();
    }
    expect(seen).toEqual(['starship', 'station']);
  });

  it('goes straight to the last of several vehicles', async () => {
    visitTrip(simulation, { goal: 'jupiter', flight: 'straight' });
    await arrive();
    const { trip } = simulation;
    const seen: string[] = [];
    const look = () => {
      step();
      for (const { machine } of drawTrip(simulation).sights) {
        if (seen.at(-1) !== machine.id) seen.push(machine.id);
      }
    };
    for (const id of ['station', 'car'] as const) {
      visitTrip(simulation, { machine: id });
      for (let i = 0; i < 12; i++) look();
    }
    while (trip.move) look();
    expect(seen).toEqual(['starship', 'car']);
  });

  it('stays with the vehicle in front of the camera where the choice changes twice', async () => {
    visitTrip(simulation, { goal: 'mars' });
    await arrive();
    const { rig } = simulation;
    const inFront = (): number =>
      Math.min(...drawTrip(simulation).sights.map(({ local }) => length(local) / rig.distance));
    visitTrip(simulation, { goal: 'moon' });
    for (let i = 0; i < 20; i++) step();
    expect(inFront()).toBeCloseTo(1, 0);
    visitTrip(simulation, { goal: 'venus' });
    for (let i = 0; i < 15; i++) {
      step();
      expect(inFront()).toBeCloseTo(1, 0);
    }
    await arrive();
    expect(inFront()).toBeCloseTo(1, 0);
  });

  it('waits at its start while the planets still load, whatever is pressed', () => {
    const { trip } = simulation;
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    visitTrip(simulation, { goal: 'neptune' });
    trip.setRate(-1);
    for (let i = 0; i < 2; i++) trip.togglePlaying();
    expect(trip.film).toBeNull();
    expect(trip.seconds).toBe(0);
  });

  it('works out its dates anew when it opens on a later day', async () => {
    visitTrip(simulation, { goal: 'moon' });
    await arrive();
    const { trip } = simulation;
    const before = trip.way!.leaves;
    focusBody(simulation, 'earth');
    vi.mocked(Date.now).mockReturnValue(NOW + 27 * 86_400_000);
    visitTrip(simulation, { goal: 'moon' });
    await arrive();
    expect(trip.way!.leaves).toBeGreaterThan(before + 20);
  });

  it('does not load the years between the date before and that of the trip', async () => {
    simulation.clock.set(calendarToTdb(1810, 5, 1));
    await simulation.store.loadPlanets(simulation.clock.tdb);
    const loads = vi.spyOn(globalThis, 'fetch');
    visitTrip(simulation, { goal: 'mars' });
    await arrive();
    const files = loads.mock.calls.map(([url]) => String(url));
    for (const year of [1850, 1900, 1950]) expect(files.join()).not.toContain(`de440-${year}`);
  });

  it('shows how fast time passes at the speed that is set', async () => {
    visitTrip(simulation, { goal: 'mars' });
    await arrive();
    const { trip } = simulation;
    const usual = tripPace(simulation);
    trip.setRate(4);
    expect(tripPace(simulation)).not.toBe(usual);
    trip.setRate(-1);
    expect(tripPace(simulation)).toBe(`Back ${usual}`);
  });
});

describe('a link to the trip', () => {
  const linkTo = (trip: { choice: TripChoice; seconds: number }) =>
    formatView({
      ...{ tdb: 0, focus: 'earth', site: null, motion: null, trueLength: false, galaxy: false },
      ...{ distance: 3e4, yaw: 0, pitch: 0, trip },
    });

  it('keeps the vehicle, the goal and the place in the film', async () => {
    const [flights, seconds] = [['coast', 'straight'] as const, 24.5];
    for (const machine of MACHINE_IDS) {
      for (const goal of GOAL_IDS) {
        for (const flight of flights) {
          const shared = { choice: { machine, goal, flight }, seconds };
          expect(parseView(linkTo(shared)).trip).toEqual(shared);
        }
      }
    }
    const choice = { machine: 'voyager', goal: 'saturn', flight: 'coast' } as const;
    applyView(simulation, parseView(linkTo({ choice, seconds })));
    const { trip } = simulation;
    expect(trip.machine).toBe(machineById('voyager'));
    expect(trip.playing).toBe(false);
    await arrive();
    expect(trip.goal.id).toBe('saturn');
    expect(trip.stage!.id).toBe('way');
    expect(trip.seconds).toBeCloseTo(seconds, 1);
  });

  it('changes a trip that is open', async () => {
    visitTrip(simulation);
    await arrive();
    const { trip } = simulation;
    const choice: TripChoice = { machine: 'voyager', goal: 'mars', flight: 'coast' };
    applyView(simulation, parseView(linkTo({ choice, seconds: trip.seconds + 1 })));
    expect(useSettings.getState().trip).toEqual(choice);
    step();
    expect(trip.move?.leaving?.machine.id).toBe('starship');
  });

  it('takes over the date of the link, and plays from the start', async () => {
    const { trip, clock } = simulation;
    visitTrip(simulation, { goal: 'mars' });
    await arrive();
    trip.setRate(-1);
    const link = '#t=2030-01-01T00:00:00Z&view=trip&machine=voyager&goal=mars&at=0.0';
    applyView(simulation, parseView(link));
    await arrive();
    expect(trip.playing).toBe(true);
    focusBody(simulation, 'mars');
    expect(clock.tdb).toBeCloseTo(calendarToTdb(2030, 1, 1), 6);
  });

  it('knows the date from before the story', async () => {
    const { tdb } = simulation.clock;
    expect(simulation.trip.dateBefore).toBeNull();
    visitTrip(simulation, { machine: 'apollo' });
    await arrive();
    expect(simulation.clock.tdb).not.toBe(tdb);
    expect(simulation.trip.dateBefore).toBe(tdb);
  });

  it('hands the clock on to a collision and gets it back, and the date stays', async () => {
    const { trip, collision, clock } = simulation;
    const { tdb } = clock;
    visitTrip(simulation, { machine: 'apollo' });
    await arrive();
    visitCollision(simulation, 'dart');
    expect(simulation.clockStory).toBe(collision);
    expect([trip.dateBefore, collision.dateBefore]).toEqual([null, tdb]);
    visitTrip(simulation, { goal: 'jupiter' });
    await arrive();
    expect(simulation.clockStory).toBe(trip);
    expect([trip.dateBefore, collision.dateBefore]).toEqual([tdb, null]);
    focusBody(simulation, 'earth');
    expect([simulation.clockStory, clock.tdb]).toEqual([null, tdb]);
  });

  it('opens as usual where the address makes no sense', () => {
    const { trip } = parseView('#view=trip&machine=__proto__&goal=constructor&at=never');
    expect(trip).toEqual({ choice: FIRST, seconds: 0 });
    applyView(simulation, parseView('#view=trip&machine=bicycle&goal=pluto&at=99999'));
    expect(simulation.trip.choice).toEqual({ ...FIRST, goal: 'pluto' });
  });
});
