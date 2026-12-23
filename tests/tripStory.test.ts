import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  tripWith,
  visitBirthday,
  visitReach,
  visitTrip,
} from '@/app/actions.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { advanceTrip, TRIP_PLACE } from '@/app/trip.ts';
import { tripEyes } from '@/app/tripView.ts';
import { followZoom } from '@/app/visits/cosmos.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { MACHINE_IDS, type MachineId, machineById } from '@/core/trip/machines.ts';
import { BEATS, kmAt, passing, stages, startOf, TRIP_SECONDS } from '@/core/trip/story.ts';
import { drawTrip, tripMarks } from '@/scene/tripMarks.ts';
import { useSettings } from '@/state/settings.ts';
import { search } from '@/ui/search.ts';
import { tripPace } from '@/ui/tripFacts.tsx';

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
  for (let i = 0; i < 3000 && (trip.move || rig.focusId !== TRIP_PLACE); i++) {
    step();
    // Files are read in between.
    if (i % 4 === 0) await new Promise((done) => setTimeout(done));
  }
  expect(rig.focusId).toBe(TRIP_PLACE);
  expect(trip.move).toBeNull();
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

describe('the film of the trip', () => {
  it('plays to its end without a jump', { timeout: 30_000 }, async () => {
    visitTrip(simulation);
    await arrive();
    const { trip } = simulation;
    const { most } = play(TRIP_SECONDS, 1 / 30);
    expect(trip.seconds).toBeCloseTo(TRIP_SECONDS, 1);
    expect(most.zoom).toBeLessThan(3);
    expect(most.turn).toBeLessThan(45);
    expect(most.zoomJump).toBeLessThan(0.15);
    expect(most.turnJump).toBeLessThan(2.5);
    expect(trip.playing).toBe(false);
  });

  it.each(MACHINE_IDS.slice(1))('shows the way of %s without a jump', async (id) => {
    tripWith(simulation, id);
    await arrive();
    const { trip } = simulation;
    const { most } = play(BEATS.go + 1, 1 / 30);
    expect(trip.stage.id).toBe('start');
    expect(most.zoom).toBeLessThan(3.2);
    expect(most.turn).toBeLessThan(40);
    expect(most.zoomJump).toBeLessThan(0.15);
    expect(most.turnJump).toBeLessThan(2.5);
  });

  it('keeps the vehicle in the middle of the ride, and each planet beside it', async () => {
    visitTrip(simulation, 'moon');
    await arrive();
    const { trip, rig, views } = simulation;
    for (const id of ['moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const) {
      trip.playing = false;
      trip.seek(passing(id) - 1);
      trip.filmed = trip.seconds;
      step();
      const own = drawTrip(simulation).sights.find(({ chosen }) => chosen)!;
      expect(length(own.local) / rig.distance).toBeGreaterThan(0.6);
      expect(length(own.local) / rig.distance).toBeLessThan(1.4);
      expect(trip.km).toBeCloseTo(kmAt(trip.seconds), 6);
      // The planet is in the picture, and larger than the vehicle seems small.
      const [{ body, position }, sun] = [views.get(id)!, views.get('sun')!];
      const local = tripEyes(simulation)!.fromSun(sub([0, 0, 0], position, sun.position));
      const ahead = -dot(local, rig.backward) / length(local);
      expect(Math.acos(ahead) * DEGREES, id).toBeLessThan(35);
      expect((2 * body.radius.mean) / length(local), id).toBeGreaterThan(0.2);
    }
  });

  it('writes only what it knows', { timeout: 20_000 }, async () => {
    const ids = new Set(tripMarks.map(({ id }) => id));
    for (const id of ['parker', 'new-horizons', 'apollo', 'x43', 'car'] as const) {
      tripWith(simulation, id);
      await arrive();
      const { trip } = simulation;
      trip.playing = false;
      for (let seconds = 0; seconds <= TRIP_SECONDS; seconds += 1.7) {
        trip.seek(seconds);
        trip.filmed = seconds;
        step();
        const { lines, marks } = drawTrip(simulation);
        expect(new Set(marks.map((mark) => mark.id)).size).toBe(marks.length);
        for (const mark of marks) {
          expect(ids.has(mark.id)).toBe(true);
          expect(mark.text).not.toMatch(/NaN|undefined|Infinity|—/);
        }
        const numbers = lines.flatMap(({ points, light }) => [...points.flat(), ...light]);
        expect(numbers.every(Number.isFinite)).toBe(true);
      }
    }
  });
});

describe('choosing', () => {
  it('goes on with another vehicle from the same place in the film', async () => {
    visitTrip(simulation, 'jupiter');
    await arrive();
    const { trip } = simulation;
    const { seconds } = trip;
    tripWith(simulation, 'concorde');
    expect(trip.machine.id).toBe('concorde');
    expect(useSettings.getState().trip).toBe('concorde');
    expect(trip.move).not.toBeNull();
    const motion = new Motion();
    step();
    for (let i = 0; i < 1200 && trip.move; i++) {
      step();
      motion.watch(FRAME);
      if (i % 4 === 0) await new Promise((done) => setTimeout(done));
    }
    expect(trip.move).toBeNull();
    expect(motion.most.zoomJump).toBeLessThan(0.2);
    expect(trip.seconds).toBeCloseTo(seconds, 1);
  });

  it('jumps to another part within some seconds, and smoothly', { timeout: 20_000 }, async () => {
    visitTrip(simulation);
    await arrive();
    const { trip } = simulation;
    for (const stage of ['jupiter', 'pair', 'all', 'moon', 'galaxy', 'record'] as const) {
      visitTrip(simulation, stage);
      trip.playing = false;
      const motion = new Motion();
      let took = 0;
      while (trip.move && took < 12) {
        step();
        motion.watch(FRAME);
        took += FRAME;
      }
      expect(took).toBeLessThan(9.5);
      expect(trip.stage.id).toBe(stage);
      // Out from one vehicle and down to another, the top of the way is short.
      expect(motion.most.zoomJump).toBeLessThan(0.9);
      expect(motion.most.turnJump).toBeLessThan(1);
    }
  });

  it('is found by the names of the vehicles and of the stages', () => {
    const titles = (words: string) =>
      search(simulation, words, simulation.clock.tdb).map((hit) => JSON.stringify(hit));
    const vehicles = ['concorde', 'blackbird', 'x15', 'x43', 'fastest car', 'fastest spacecraft'];
    for (const words of vehicles) {
      expect(
        titles(words).some((hit) => hit.includes('Trip: ')),
        words,
      ).toBe(true);
    }
    expect(titles('how big space is').some((hit) => hit.includes('How big space is'))).toBe(true);
  });
});

describe('the clock', () => {
  it('is given back when the story is left', async () => {
    const { clock, trip } = simulation;
    clock.setRate(3600);
    clock.playing = true;
    const { tdb } = clock;
    visitTrip(simulation, 'saturn');
    await arrive();
    expect(clock.tdb).not.toBe(tdb);
    focusBody(simulation, 'mars');
    expect(trip.active).toBe(false);
    expect(useSettings.getState().trip).toBeNull();
    expect(clock.tdb).toBe(tdb);
    expect(clock.rate).toBeLessThanOrEqual(3600);
    expect(clock.playing).toBe(true);
    // The planets are back on their orbits.
    expect(simulation.snapshot.arrangement).toBeNull();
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
    visitTrip(simulation, 'jupiter');
    await arrive();
    focusBody(simulation, 'earth');
    expect(sunlit()).toBeCloseTo(usual, 2);
    visitTrip(simulation, 'jupiter');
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

  it('waits for the path of the spacecraft', async () => {
    const { trip, rig } = simulation;
    const { store } = simulation.system;
    const waiting = vi.spyOn(store, 'isWaitingFor').mockImplementation((id) => id === 'voyager-1');
    tripWith(simulation, 'voyager');
    for (let i = 0; i < 60; i++) {
      step();
      await new Promise((done) => setTimeout(done));
    }
    expect(rig.focusId).not.toBe(TRIP_PLACE);
    waiting.mockRestore();
    await arrive();
    expect(trip.machine.id).toBe('voyager');
  });

  it('plays forward, whatever it did before', async () => {
    const { trip } = simulation;
    visitTrip(simulation);
    trip.setRate(-4);
    focusBody(simulation, 'mars');
    tripWith(simulation, 'concorde');
    expect(trip.rate).toBe(1);
    await arrive();
    expect(trip.playing).toBe(true);
  });

  it('never shows two vehicles inside each other', async () => {
    visitTrip(simulation, 'jupiter');
    await arrive();
    const { trip } = simulation;
    tripWith(simulation, 'station');
    const seen: string[] = [];
    step();
    for (let i = 0; i < 600 && trip.move; i++) {
      const shown = drawTrip(simulation).sights.filter(({ strength }) => strength > 0);
      expect(shown.length).toBe(1);
      if (seen.at(-1) !== shown[0].machine.id) seen.push(shown[0].machine.id);
      step();
    }
    expect(seen).toEqual(['parker', 'station']);
  });

  it('goes straight to the last of several vehicles', async () => {
    visitTrip(simulation, 'jupiter');
    await arrive();
    const { trip } = simulation;
    const seen: string[] = [];
    const look = () => {
      step();
      for (const { machine, strength } of drawTrip(simulation).sights) {
        if (strength > 0 && seen.at(-1) !== machine.id) seen.push(machine.id);
      }
    };
    for (const id of ['station', 'car'] as const) {
      tripWith(simulation, id);
      for (let i = 0; i < 12; i++) look();
    }
    while (trip.move) look();
    expect(seen).toEqual(['parker', 'car']);
  });

  it('shows how fast time passes at the speed that is set', async () => {
    visitTrip(simulation, 'mars');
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
  const linkTo = (trip: { machine: MachineId; seconds: number }) =>
    formatView({
      ...{ tdb: 0, focus: 'earth', site: null, motion: null, trueLength: false, galaxy: false },
      ...{ distance: 3e4, yaw: 0, pitch: 0, trip },
    });

  it('keeps the vehicle and the place in the film', async () => {
    for (const id of MACHINE_IDS) {
      const shared = { machine: id, seconds: 104.5 };
      expect(parseView(linkTo(shared)).trip).toEqual(shared);
    }
    applyView(simulation, parseView(linkTo({ machine: 'x15', seconds: startOf('saturn') + 4 })));
    const { trip } = simulation;
    expect(trip.machine).toBe(machineById('x15'));
    expect(trip.playing).toBe(false);
    await arrive();
    expect(trip.stage.id).toBe('saturn');
    expect(trip.seconds).toBeCloseTo(startOf('saturn') + 4, 1);
  });

  it('changes the vehicle of a trip that is open', async () => {
    visitTrip(simulation, 'mars');
    await arrive();
    const { trip } = simulation;
    applyView(simulation, parseView(linkTo({ machine: 'voyager', seconds: trip.seconds + 1 })));
    expect(useSettings.getState().trip).toBe('voyager');
    expect(trip.move?.leaving.id).toBe('parker');
    step();
    expect(trip.move?.leaving.id).toBe('parker');
  });

  it('takes over the date of the link, and plays from the start', async () => {
    const { trip, clock } = simulation;
    visitTrip(simulation, 'mars');
    await arrive();
    trip.setRate(-1);
    const link = '#t=2030-01-01T00:00:00Z&view=trip&machine=voyager&at=0.0';
    applyView(simulation, parseView(link));
    await arrive();
    expect(trip.playing).toBe(true);
    focusBody(simulation, 'mars');
    expect(clock.tdb).toBeCloseTo(calendarToTdb(2030, 1, 1), 6);
  });

  it('knows the date from before the story', async () => {
    const { tdb } = simulation.clock;
    expect(simulation.trip.loan.date).toBeNull();
    tripWith(simulation, 'apollo');
    await arrive();
    expect(simulation.clock.tdb).not.toBe(tdb);
    expect(simulation.trip.loan.date).toBe(tdb);
  });

  it('starts with the fastest where the address makes no sense', () => {
    const { trip } = parseView('#view=trip&machine=__proto__&at=never');
    expect(trip).toEqual({ machine: null, seconds: 0 });
    applyView(simulation, parseView('#view=trip&machine=bicycle&at=99999'));
    expect(simulation.trip.machine.id).toBe('parker');
    expect(simulation.trip.seconds).toBeLessThanOrEqual(TRIP_SECONDS);
    expect(stages.map(({ id }) => id)).toContain(simulation.trip.stage.id);
  });
});
