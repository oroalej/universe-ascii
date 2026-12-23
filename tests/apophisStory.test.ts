import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  tellBirthdayOf,
  visitApophis,
  visitMerger,
  visitMoment,
  visitReach,
} from '@/app/actions.ts';
import { advanceApophis, APOPHIS_PATH, sceneryAt, shotAt } from '@/app/apophis.ts';
import { apophisPath } from '@/app/apophisPath.ts';
import { moments } from '@/app/moments.ts';
import { STORIES, viewsOf } from '@/app/placeViews.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { EARTH_KM, FLYBY } from '@/core/apophis/flyby.ts';
import { apophisStory } from '@/core/apophis/story.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { search } from '@/ui/search.ts';

const FRAME = 1 / 60;
let simulation: Simulation;
beforeEach(async () => {
  useSettings.setState(useSettings.getInitialState());
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
  simulation = await Simulation.create(calendarToTdb(2026, 12, 23));
  simulation.clock.playing = false;
  simulation.tick(FRAME);
});
afterEach(() => vi.unstubAllGlobals());

/** As the scene does in every frame. */
function step(seconds = FRAME): void {
  advanceApophis(simulation, seconds);
  simulation.tick(seconds);
}
/** Until everything that the story needs is here, and the camera has arrived. */
const ready = () =>
  vi.waitFor(
    () => {
      for (let i = 0; i < 30; i++) step();
      expect(simulation.rig.focusId).toBe(APOPHIS_PATH);
      expect(simulation.rig.flying).toBe(false);
    },
    { timeout: 20_000 },
  );

describe('the story of Apophis', () => {
  it('plays to its end without a jump', { timeout: 60_000 }, async () => {
    visitApophis(simulation);
    await ready();
    const { apophis, rig, clock } = simulation;
    const stages = new Set<string>();
    let [far, look] = [rig.distance, [...rig.backward] as Vec3];
    for (let i = 0; i < 300 / FRAME && apophis.seconds < apophisStory.seconds - 0.05; i++) {
      step();
      if (i % 200 === 0) await Promise.resolve();
      stages.add(apophis.place.stage.id);
      expect(clock.tdb).toBeCloseTo(apophis.tdb, 9);
      // From the Sun to a probe is a factor of 10 billion. Even so, no frame changes the scale by more than this.
      expect(
        Math.max(far / rig.distance, rig.distance / far),
        String(apophis.seconds),
      ).toBeLessThan(1.3);
      expect(dot(look, rig.backward), String(apophis.seconds)).toBeGreaterThan(
        Math.cos((Math.PI / 2) * FRAME),
      );
      [far, look] = [rig.distance, [...rig.backward]];
    }
    expect(stages.size).toBe(apophisStory.stages.length);
    expect(rig.focusId).toBe(APOPHIS_PATH);
  });

  it('keeps what a stage is about in the picture', async () => {
    await simulation.store.loadPlanets(FLYBY.closest);
    for (let at = 0; at < apophisStory.seconds; at += 0.5) {
      const { stage, since } = apophisStory.at(at);
      const scenery = sceneryAt(simulation, apophisStory.dateAt(at));
      if (!scenery || since < 5 || since > stage.seconds - 2) continue;
      const shot = shotAt(scenery, at);
      const [x, y, z] = [0, 1, 2].map((i) => [shot.axes[i], shot.axes[i + 3], shot.axes[i + 6]]);
      const eye = shot.center.map((value, i) => value + x[i] * shot.distance) as Vec3;
      /** On the screen, in halves of its height from the middle. */
      const seen = (place: Readonly<Vec3>): [number, number] => {
        const way = sub([0, 0, 0], place, eye);
        const depth = -dot(way, x as Vec3) * Math.tan((22.5 * Math.PI) / 180);
        return [dot(way, y as Vec3) / depth, dot(way, z as Vec3) / depth];
      };
      const subject: Record<string, Readonly<Vec3>[]> = {
        ...{ rock: [[0, 0, 0]], escort: [[0, 0, 0]], chase: [scenery.sun], orbit: [scenery.sun] },
        ...{ scare: [scenery.earth], night: [scenery.earth], moon: [scenery.earth, [0, 0, 0]] },
        ...{ ring: [scenery.earth, [0, 0, 0]], closest: [scenery.earth, [0, 0, 0]] },
        ...{ shaken: [scenery.earth, [0, 0, 0]], bent: [scenery.earth, [0, 0, 0]], after: [] },
      };
      for (const place of subject[stage.id]) {
        const [right, up] = seen(place);
        // Between the panels of a wide screen, and above the time bar.
        expect(Math.abs(right), `${stage.id} ${at}`).toBeLessThan(1.4);
        expect(Math.abs(up), `${stage.id} ${at}`).toBeLessThan(0.85);
      }
      // Never inside of the Earth.
      expect(distance(eye, scenery.earth), String(at)).toBeGreaterThan(1.5 * EARTH_KM);
    }
  });

  it('looks from the usual side after a stage was chosen on the way there', async () => {
    visitApophis(simulation);
    await vi.waitFor(() => {
      for (let i = 0; i < 20; i++) step();
      expect(simulation.rig.focusId).toBe(APOPHIS_PATH);
    });
    expect(simulation.rig.flying).toBe(true);
    visitApophis(simulation, 'night');
    await ready();
    simulation.rig.rotate(0.9, 0.2);
    step();
    visitApophis(simulation, 'night');
    for (let i = 0; i < 400; i++) step();
    expect(simulation.rig.yaw).toBeCloseTo(0, 2);
    expect(simulation.rig.pitch).toBeCloseTo(0, 2);
  });

  it.each(['night', 'scare', 'closest', 'orbit'] as const)(
    'leaves %s from where the camera is',
    async (stage) => {
      visitApophis(simulation, stage);
      await ready();
      // Whatever is next to the camera stays where it is, although the date jumps back.
      const next = simulation.apophis.view!.anchor;
      const away = () => {
        const { focusPosition, backward, distance: far } = simulation.rig;
        const eye = backward.map((part, i) => focusPosition[i] + part * far) as Vec3;
        return distance(eye, simulation.views.get(next)!.position);
      };
      const before = away();
      focusBody(simulation, 'earth');
      step();
      // The first frame of a flight over 150 million km leads less than 2,000 km away.
      expect(Math.abs(away() - before)).toBeLessThan(0.05 * before + 2000);
    },
  );

  it('gives the clock back, and hands it over to other stories', () => {
    const { clock, apophis } = simulation;
    const { tdb } = clock;
    visitApophis(simulation, 'closest');
    step();
    expect(formatUtc(clock.tdb)).toContain('2029-04-13');
    expect(apophis.dateBefore).toBe(tdb);
    visitMerger(simulation, 'holes');
    expect(apophis.active).toBe(false);
    expect(clock.tdb).toBe(tdb);

    visitReach(simulation, 'flash');
    visitApophis(simulation, 'closest');
    step();
    tellBirthdayOf(simulation, { utcMs: Date.UTC(1990, 4, 11), city: null, timeKnown: false });
    expect(useSettings.getState().apophis).toBe(false);
    visitApophis(simulation);
    expect(simulation.birthday.active).toBe(false);
    focusBody(simulation, 'mars');
    expect(clock.tdb).toBeCloseTo(tdb, 2);
  });

  it('keeps a date that was just chosen', () => {
    visitApophis(simulation, 'closest');
    step();
    visitMoment(
      simulation,
      moments.find(({ id }) => id === 'lunar-eclipse-2029')!,
    );
    expect(simulation.apophis.active).toBe(false);
    expect(formatUtc(simulation.clock.tdb)).toContain('2029-06-26');
  });
});

describe('ways into the story', () => {
  const told = () => {
    expect(useSettings.getState().apophis).toBe(true);
    return simulation.apophis.place.stage.id;
  };
  it('from the list, the card, the dates and the search', () => {
    STORIES.find(({ id }) => id === 'apophis')!.go(simulation);
    expect(told()).toBe('rock');
    focusBody(simulation, 'earth');
    viewsOf(bodyById('apophis')!)
      .find(({ id }) => id === 'flyby')!
      .go(simulation);
    expect(told()).toBe('rock');
    focusBody(simulation, 'earth');
    visitMoment(
      simulation,
      moments.find(({ id }) => id === 'apophis-2029')!,
    );
    expect(told()).toBe('ring');
    for (const [words, stage] of [
      ['ramses', 'escort'],
      ['1 in 37', 'scare'],
    ]) {
      focusBody(simulation, 'earth');
      const found = search(simulation, words, calendarToTdb(2026, 12, 23));
      found.find(({ what }) => what === 'Apophis passes the Earth')!.go(simulation);
      expect(told(), words).toBe(stage);
    }
  });

  it('from a link, at the same second', () => {
    const link = formatView({
      ...{ tdb: 0, focus: 'apophis', site: null, distance: 1, yaw: 0, pitch: 0 },
      ...{ motion: null, look: null, trueLength: false, galaxy: false, apophis: 121.4 },
    });
    applyView(simulation, parseView(link));
    expect(told()).toBe('closest');
    expect(simulation.apophis.seconds).toBeCloseTo(121.4, 1);
    expect(simulation.apophis.playing).toBe(false);
  });
});

describe('its path', () => {
  it('leads from the old orbit to the new one', async () => {
    await vi.waitFor(() => expect(apophisPath(simulation)).not.toBeNull());
    const { before, after, straight, days, places } = apophisPath(simulation)!;
    expect(before.semiMajorAxis / 149_597_870.7).toBeCloseTo(0.922, 2);
    expect(after.semiMajorAxis / 149_597_870.7).toBeCloseTo(1.103, 2);
    // The dashed line leaves the real one at the Earth.
    const last = days.length - 1;
    const angle = Math.acos(
      dot(straight(days[last]), places[last]) /
        (length(straight(days[last])) * length(places[last])),
    );
    expect((angle * 180) / Math.PI).toBeGreaterThan(20);
    expect(length(places[0])).toBeGreaterThan(400_000);
  });
});
