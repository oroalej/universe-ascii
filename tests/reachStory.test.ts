import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyView, focusBody, lookBackFrom, visitReach } from '@/app/actions.ts';
import { advanceReach, lightTimeTo, REACH_PLACE, reachShot, reachView } from '@/app/reach.ts';
import { sceneSettings } from '@/app/sceneSettings.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { dot, length, sub } from '@/core/math/vec3.ts';
import { flash } from '@/core/reach/flash.ts';
import { watcherAt } from '@/core/reach/watchers.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { reachMarks, reachRings } from '@/scene/reachMarks.ts';
import { type ReachId, useSettings } from '@/state/settings.ts';
import horizons from './fixtures/horizons-light-times.json';

const FRAME = 1 / 60;
const PARTS: readonly ReachId[] = ['flash', 'radio', 'seen'];

beforeEach(() => {
  useSettings.getState().goTo({});
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
});
afterEach(() => vi.unstubAllGlobals());

async function start(tdb = calendarToTdb(2026, 12, 23)): Promise<Simulation> {
  const simulation = await Simulation.create(tdb);
  simulation.tick(FRAME);
  return simulation;
}
/** As the scene does in every frame. */
function step(simulation: Simulation): void {
  simulation.reach.active = useSettings.getState().reach !== null;
  advanceReach(simulation, FRAME);
  simulation.tick(FRAME);
  simulation.reachView = reachView(simulation);
}
const land = (simulation: Simulation) => {
  do step(simulation);
  while (simulation.rig.flying);
};

describe('the time that light needs', () => {
  it('is that of JPL Horizons', async () => {
    const simulation = await start(horizons.arrivesTdb);
    for (const [id, seconds] of Object.entries(horizons.seconds)) {
      const sent = horizons.arrivesTdb - seconds / SECONDS_PER_DAY;
      await vi.waitFor(() => expect(lightTimeTo(simulation, id, sent)).not.toBeNull());
      const found = lightTimeTo(simulation, id, sent)!;
      expect(Math.abs(found / seconds - 1), id).toBeLessThan(1e-8);
    }
  });
});

describe('the story of our light and our radio', () => {
  it.each(PARTS)('%s: plays to its end without a jump of the camera', async (id) => {
    const simulation = await start();
    const { rig, reach } = simulation;
    visitReach(simulation, id);
    land(simulation);
    expect(rig.focusId).toBe(REACH_PLACE);
    expect(reach.seconds).toBeLessThan(2 * FRAME);
    let [last, pace] = [rig.distance, 0];
    while (reach.playing && reach.seconds < reach.course.seconds - FRAME) {
      step(simulation);
      const now = Math.log10(rig.distance / last) / FRAME;
      expect(Math.abs(now), `at ${reach.seconds}`).toBeLessThan(3.2);
      expect(Math.abs(now - pace), `at ${reach.seconds}`).toBeLessThan(0.12);
      [last, pace] = [rig.distance, now];
    }
    // The angles are where the story says, so that nothing has added up.
    expect(rig.distance / simulation.fitDistance(reachShot(id, reach.seconds))).toBeCloseTo(1, 3);
  });

  it('jumps to another part of the story within a few seconds, and smoothly', async () => {
    const simulation = await start();
    const { rig, reach } = simulation;
    visitReach(simulation, 'flash');
    land(simulation);
    visitReach(simulation, 'flash', 60);
    let last = rig.distance;
    reach.playing = false;
    for (let t = 0; t < 6; t += FRAME) {
      step(simulation);
      expect(rig.distance / last).toBeGreaterThan(0.999);
      last = rig.distance;
    }
    expect(last / simulation.fitDistance(reachShot('flash', reach.seconds))).toBeCloseTo(1, 1);
  });

  it('holds the clock, and gives it back', async () => {
    const simulation = await start();
    const { clock, reach } = simulation;
    clock.setRate(3600);
    clock.playing = true;
    const { tdb } = clock;
    visitReach(simulation, 'flash', flash.secondsAt(4 * 3600));
    land(simulation);
    // Four hours of light later the planets are four hours further.
    expect((clock.tdb - tdb) * 24).toBeCloseTo(4, 1);
    visitReach(simulation, 'radio');
    land(simulation);
    expect(clock.tdb).toBeCloseTo(tdb, 6);
    focusBody(simulation, 'mars');
    expect(reach.held).toBeNull();
    expect(clock.tdb).toBeCloseTo(tdb, 6);
    expect(clock.playing).toBe(true);
    expect(clock.rate).toBeLessThanOrEqual(3600);
    step(simulation);
    expect(simulation.reachView).toBeNull();
  });

  it('can run in real time, and back', async () => {
    const simulation = await start();
    const { reach } = simulation;
    visitReach(simulation, 'flash', flash.secondsAt(100));
    land(simulation);
    const { control, speeds } = simulation.time;
    expect(control).toBe(reach);
    control.setRate(speeds[0].rate);
    const from = reach.value;
    for (let i = 0; i < 300; i++) step(simulation);
    expect(reach.value - from).toBeCloseTo(5, 1);
    control.reverse();
    for (let i = 0; i < 300; i++) step(simulation);
    expect(reach.value).toBeCloseTo(from, 1);
  });

  it('is kept by a link', async () => {
    const simulation = await start();
    for (const part of PARTS) {
      applyView(simulation, parseView(`#view=light&part=${part}&at=31.4`));
      step(simulation);
      expect(useSettings.getState().reach).toBe(part);
      expect(simulation.reach.seconds).toBeCloseTo(31.4, 2);
      expect(simulation.reach.playing).toBe(false);
    }
    const { rig, clock } = simulation;
    const link = formatView({
      ...{ tdb: clock.tdb, yaw: rig.yaw, pitch: rig.pitch, distance: rig.distance },
      ...{ focus: 'sun', site: null, motion: null, trueLength: false, galaxy: false },
      reach: { part: 'seen', seconds: 31.4 },
    });
    expect(parseView(link).reach).toEqual({ part: 'seen', seconds: 31.4 });
  });

  it('names what the light gets to, never as NaN', async () => {
    const simulation = await start();
    for (const part of PARTS) {
      visitReach(simulation, part, 0, { instant: true });
      const { seconds } = simulation.reach.course;
      let names = 0;
      for (let at = 0; at <= seconds; at += 2) {
        simulation.reach.seek(at);
        for (let i = 0; i < 60; i++) step(simulation);
        const marks = reachMarks(simulation);
        names = Math.max(names, marks.length);
        for (const { at: place, age } of marks) {
          expect([...place, age].every(Number.isFinite)).toBe(true);
        }
        for (const { km } of reachRings(simulation)) expect(km).toBeGreaterThan(0);
      }
      expect(names, part).toBeGreaterThan(8);
    }
  }, 20_000);

  it('leaves out only what hides the flash', async () => {
    const simulation = await start();
    const { toggles } = useSettings.getState();
    visitReach(simulation, 'flash', 0, { instant: true });
    step(simulation);
    expect(sceneSettings(simulation).toggles).toEqual({
      ...toggles,
      ...{ satellites: false, magnetism: false, skyLights: false, solarWind: false },
    });
    focusBody(simulation, 'earth');
    expect(sceneSettings(simulation).toggles).toEqual(toggles);
  });
});

describe('looking back at the Earth', () => {
  it('from the side of the star, on the day when the light left', async () => {
    const simulation = await start();
    for (const id of ['proxima-centauri', 'vega', 'trappist-1']) {
      const { todayTdb } = simulation.reach;
      const watcher = watcherAt(id, todayTdb)!;
      lookBackFrom(simulation, watcher);
      const age = (todayTdb - simulation.clock.tdb) / DAYS_PER_JULIAN_YEAR;
      expect(age, id).toBeCloseTo(watcher.distance, 3);
      // The place of the Earth on that day may have to load first.
      await vi.waitFor(() => {
        land(simulation);
        const way = sub(
          [0, 0, 0],
          simulation.rig.position,
          simulation.views.get('earth')!.position,
        );
        const towards = dot(way, watcher.position) / length(way) / length(watcher.position);
        expect(towards, id).toBeGreaterThan(0.9999);
        expect(length(way)).toBeLessThan(60_000);
      });
    }
  });
});
