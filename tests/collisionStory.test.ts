import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  visitApophis,
  visitBirthday,
  visitCollision,
  visitMerger,
  visitMission,
  visitMoment,
  visitReach,
  visitTide,
  visitVisitors,
} from '@/app/actions.ts';
import {
  advanceCollision,
  cameraOf,
  COLLISION_PLACE,
  collisionView,
  riddenOn,
} from '@/app/collisions/index.ts';
import { jupiterAxes } from '@/app/collisions/comet.ts';
import { collisionMarks, collisionSpots } from '@/app/collisions/marks.ts';
import { moments } from '@/app/moments.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { skyLeft } from '@/app/weather.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { distance, dot, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { search } from '@/ui/search.ts';

const FRAME = 1 / 60;
const TODAY = calendarToTdb(2026, 12, 23);

let simulation: Simulation;
beforeEach(async () => {
  useSettings.setState(useSettings.getInitialState());
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
  simulation = await Simulation.create(TODAY);
  simulation.clock.playing = false;
  simulation.tick(FRAME);
});
afterEach(() => vi.unstubAllGlobals());

/** As the scene does in every frame. */
function step(): void {
  simulation.collision.active = useSettings.getState().collision !== null;
  advanceCollision(simulation, FRAME);
  simulation.tick(FRAME);
}
async function settled(): Promise<void> {
  const { collision } = simulation;
  const isReady = (seconds: number) => cameraOf(collision.story).ready(seconds);
  // Also what the story needs later on.
  await vi.waitFor(() => expect(isReady(collision.story.seconds)).toBe(true), { timeout: 20_000 });
  await vi.waitFor(
    () => {
      step();
      expect(isReady(collision.seconds)).toBe(true);
      expect(simulation.store.hasPlanets(simulation.collision.tdb)).toBe(true);
      expect(simulation.collision.arrival).toBeNull();
      expect(simulation.rig.flying).toBe(false);
    },
    { interval: 0, timeout: 20_000 },
  );
}
const marksNow = () => {
  const { marks, scales } = collisionSpots(collisionView(simulation, 0.002)!);
  return [...marks, ...scales.flatMap(({ ticks }) => ticks)].map(({ id }) => id);
};

/** How fast the camera zooms, in doublings a second, and how fast it turns, in degrees a second. */
function pace() {
  const { rig } = simulation;
  let was = { distance: rig.distance, backward: [...rig.backward] as Vec3 };
  return () => {
    const cosine = Math.min(1, dot(rig.backward, was.backward));
    const zoom = Math.abs(Math.log2(rig.distance / was.distance)) / FRAME;
    const turn = (Math.acos(cosine) * 180) / Math.PI / FRAME;
    was = { distance: rig.distance, backward: [...rig.backward] as Vec3 };
    return { zoom, turn };
  };
}

describe('the stories of collisions', () => {
  it.each(['comet', 'dart'] as const)(
    '%s: plays to its end, and the camera never jumps',
    { timeout: 60_000 },
    async (id) => {
      visitCollision(simulation, id);
      await settled();
      const { collision, rig, clock } = simulation;
      const story = collisionStories[id];
      const stages = new Set<string>();
      const moved = pace();
      while (collision.seconds < story.seconds - 0.05) {
        const { seconds } = collision;
        step();
        expect(collision.seconds).toBeGreaterThan(seconds);
        expect(rig.focusId).toBe(COLLISION_PLACE);
        expect(clock.tdb).toBeCloseTo(story.dateAt(collision.seconds), 9);
        stages.add(story.stageAt(collision.seconds).id);
        const { zoom, turn } = moved();
        expect(zoom, `zoom at ${seconds}`).toBeLessThan(10);
        // Where the camera turns with the ground of Jupiter, the sky fades away.
        if (riddenOn(simulation) === null || skyLeft(simulation) === 1) {
          expect(turn, `turn at ${seconds}`).toBeLessThan(105);
        }
        const outside = (body: string, km: number) =>
          expect(distance(rig.position, simulation.views.get(body)!.position)).toBeGreaterThan(km);
        outside('jupiter', 67_000);
        outside('earth', 6400);
      }
      expect([...stages]).toEqual(story.stages.map((stage) => stage.id));
    },
  );

  it('keeps the scars on Jupiter in view while days fly by', { timeout: 60_000 }, async () => {
    visitCollision(simulation, 'comet');
    await settled();
    const { collision, rig } = simulation;
    const under = () =>
      applyTranspose([0, 0, 0], jupiterAxes(collision.tdb), normalize([0, 0, 0], rig.backward));
    for (const [stage, from] of [
      ['six-days', 4],
      ['fading', 0],
    ] as const) {
      collision.seek(collision.story.startOf(stage) + from);
      for (let i = 0; i < 180; i++) step();
      let last = under();
      while (collision.story.stageAt(collision.seconds).id === stage && collision.playing) {
        step();
        const now = under();
        expect(dot(now, last), `second ${collision.seconds}`).toBeGreaterThan(Math.cos(0.01));
        last = now;
      }
    }
  });

  it('names what is there', { timeout: 60_000 }, async () => {
    const known = new Set(collisionMarks.map((mark) => mark.id));
    const seen = new Set<string>();
    for (const id of ['comet', 'dart'] as const) {
      visitCollision(simulation, id);
      await settled();
      const { collision } = simulation;
      const { seconds } = collisionStories[id];
      collision.playing = false;
      for (let at = 0.5; at < seconds; at += 0.5) {
        collision.seek(at);
        // Until the camera has caught up.
        for (let i = 0; i < 12; i++) step();
        for (const mark of marksNow()) {
          expect(known.has(mark), mark).toBe(true);
          seen.add(mark);
        }
      }
    }
    // Two pieces were gone before anything hit, and the last ones come while others are told of.
    const never = [...known].filter((mark) => !seen.has(mark) && !mark.startsWith('crash-piece-'));
    expect(never).toEqual([]);
  });

  it('hands the clock back when it is left', async () => {
    const { clock } = simulation;
    const { tdb } = clock;
    visitCollision(simulation, 'dart');
    await settled();
    expect(clock.tdb).toBeCloseTo(collisionStories.dart.dateAt(0), 0);
    focusBody(simulation, 'mars');
    expect(useSettings.getState().collision).toBeNull();
    expect(clock.tdb).toBeCloseTo(tdb, 6);
    visitCollision(simulation, 'comet');
    await settled();
    visitTide(simulation, 'star');
    expect(useSettings.getState()).toMatchObject({ collision: null, tide: 'star' });
    expect(clock.tdb).toBeCloseTo(tdb, 6);
    visitCollision(simulation, 'dart');
    visitCollision(simulation, 'comet');
    visitMerger(simulation, 'holes');
    expect(clock.tdb).toBeCloseTo(tdb, 6);
  });

  it.each([
    ['Apophis', () => visitApophis(simulation)],
    ['a birthday', () => visitBirthday(simulation)],
    ['the visitors from other stars', () => visitVisitors(simulation)],
    ['a flash of light', () => visitReach(simulation, 'flash')],
  ])('shares the clock with %s', async (_, visitOther) => {
    const { clock } = simulation;
    const { tdb } = clock;
    clock.playing = true;
    const handedBack = () => {
      focusBody(simulation, 'mars');
      expect(clock.tdb).toBeCloseTo(tdb, 6);
      expect(clock.playing).toBe(true);
    };
    visitOther();
    visitCollision(simulation, 'comet');
    await settled();
    expect(clock.tdb).toBeCloseTo(simulation.collision.tdb, 6);
    handedBack();
    visitCollision(simulation, 'dart');
    await settled();
    visitOther();
    handedBack();
  });

  it('shares the clock with the replay of a mission', async () => {
    const { clock, mission, missionCamera, collision } = simulation;
    clock.playing = true;
    const { rate } = clock;
    visitMission(simulation);
    missionCamera.advance(FRAME);
    simulation.tick(FRAME);
    expect(clock.tdb).toBeCloseTo(mission.tdb, 6);
    visitCollision(simulation, 'comet');
    expect(mission.active).toBe(false);
    await settled();
    expect(clock.tdb).toBeCloseTo(collision.tdb, 6);
    visitMission(simulation);
    expect(collision.active).toBe(false);
    expect(useSettings.getState()).toMatchObject({ collision: null, mission: mission.story.id });
    missionCamera.advance(FRAME);
    simulation.tick(FRAME);
    expect(clock.tdb).toBeCloseTo(mission.tdb, 6);
    focusBody(simulation, 'mars');
    expect(clock).toMatchObject({ playing: true, rate });
  });

  it('stays where it is until the story is loaded', async () => {
    const { rig, store } = simulation;
    const { focusId } = rig;
    visitCollision(simulation, 'comet');
    expect(store.hasPlanets(collisionStories.comet.dateAt(0))).toBe(false);
    step();
    expect(rig).toMatchObject({ focusId, flying: false });
    expect(collisionView(simulation, 0.002)).toBeNull();
    expect(simulation.collision.seconds).toBeLessThan(0.01);
    await settled();
    expect(rig.focusId).toBe(COLLISION_PLACE);
  });

  it('is kept by a link', async () => {
    applyView(simulation, parseView('#view=collision-dart&seconds=95.5'));
    await settled();
    const { collision, rig, clock } = simulation;
    expect(collision.playing).toBe(false);
    expect(collision.seconds).toBeCloseTo(95.5, 6);
    expect(collision.story.id).toBe('dart');
    const link = formatView({
      ...{ tdb: clock.tdb, focus: 'sun', site: null, motion: null },
      ...{ trueLength: false, galaxy: false },
      ...{ collision: { id: collision.story.id, seconds: collision.seconds } },
      ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
    });
    expect(parseView(link).collision).toEqual({ id: 'dart', seconds: 95.5 });
    expect(parseView('#view=collision-comet&seconds=soon').collision).toEqual({
      id: 'comet',
      seconds: 0,
    });
    expect(parseView('#view=collision-moon').collision).toBeNull();
  });

  it('is found under Events and by the search', async () => {
    for (const [event, id, stage, words] of [
      ['comet-crash-1994', 'comet', 'first-strike', 'shoemaker'],
      ['dart-2022', 'dart', 'last-pictures', 'dimorphos'],
    ] as const) {
      const moment = moments.find((one) => one.id === event)!;
      visitMoment(simulation, moment);
      const { collision } = simulation;
      expect(collision.story.id).toBe(id);
      expect(collision.story.stageAt(collision.seconds).id).toBe(stage);
      const hits = search(simulation, words, TODAY);
      const story = hits.find((hit) => hit.title === collisionStories[id].title);
      expect(story, words).toBeDefined();
      story!.go(simulation);
      expect(useSettings.getState().collision).toBe(id);
    }
  });
});
