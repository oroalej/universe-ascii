import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  visitApophis,
  visitBirthday,
  visitMerger,
  visitMission,
  visitReach,
  visitTails,
  visitVisitors,
} from '@/app/actions.ts';
import { currentPassage } from '@/app/orbits.ts';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { comesFrom, gapWithoutPush, goesTo, knownPath, visitorPlace } from '@/app/visitorPaths.ts';
import { advanceVisitors, VISITOR_PLACE } from '@/app/visitors.ts';
import { constellationAt } from '@/core/birthday/constellations.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { AU_KM, DEG, GM_SUN } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ECLIPTIC_TO_ICRF } from '@/core/math/frames.ts';
import { apply, applyTranspose, identity, multiply, transpose } from '@/core/math/mat3.ts';
import { cross, distance, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { missions } from '@/core/missions/index.ts';
import { tumblingBodyToIcrf, tumblingOf } from '@/core/orientation/tumbling.ts';
import { passageOf } from '@/core/physics/passage.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import { lightAt, lightOf, magnitudesBelow } from '@/core/visitors/flicker.ts';
import {
  dateOf,
  followed,
  pathEvents,
  skySigns,
  type VisitId,
  type VisitorId,
  VISITORS,
  visits,
} from '@/core/visitors/index.ts';
import { PASSES } from '@/core/visitors/passes.ts';
import { secondSpotAt, southOnSky } from '@/core/visitors/secondSpot.ts';
import { locateVisitorMarks } from '@/scene/visitorMarks.ts';
import { useSettings } from '@/state/settings.ts';

const FRAME = 1 / 60;
/** A slower computer, which also makes the long test shorter. */
const FILM = 1 / 30;
const NOW = utcMsToTdb(Date.UTC(2026, 11, 23));

let simulation: Simulation;
beforeEach(async () => {
  useSettings.setState(useSettings.getInitialState());
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
  simulation = await Simulation.create(NOW);
  simulation.clock.playing = false;
  await simulation.store.loadPaths();
  simulation.tick(FRAME);
});
afterEach(() => vi.unstubAllGlobals());

/** As the scene does in every frame. */
function step(seconds = FRAME): void {
  advanceVisitors(simulation, seconds);
  simulation.tick(seconds);
  const { views, rig } = simulation;
  views.updateCamera(rig.position, 1e-3, { satellites: false, focusId: rig.focusId, clockRate: 0 });
}
/** Opens the story and lets the data of its dates arrive. */
async function open(id: VisitId, seconds = 0): Promise<void> {
  visitVisitors(simulation, id, seconds);
  await vi.waitFor(
    () => {
      step();
      expect(simulation.rig.flying).toBe(false);
      expect(simulation.visitors.seconds).toBeGreaterThan(seconds);
    },
    { timeout: 10_000, interval: 1 },
  );
}

/** From the Sun on ICRF axes, km and km/s. */
async function fromSun(id: VisitorId, tdb: number) {
  await simulation.store.loadPlanets(tdb);
  const [own, sun] = [createState(), createState()];
  expect(simulation.store.stateAt(id, tdb, own)).toBe(true);
  simulation.system.stateAt('sun', tdb, sun);
  return {
    position: sub([0, 0, 0], own.position, sun.position),
    velocity: sub([0, 0, 0], own.velocity, sun.velocity),
  };
}

/** Whether a visitor is in the picture. A screen is about 1.6 times as wide as it is high. */
function expectInPicture(id: VisitorId, at: string): void {
  const { views, rig } = simulation;
  const { local } = views.get(id)!;
  const { backward } = rig;
  const right = normalize([0, 0, 0], cross([0, 0, 0], rig.up, backward));
  const up = cross([0, 0, 0], backward, right);
  const ahead = -dot(local, backward);
  const slope = Math.tan((FIELD_OF_VIEW / 2) * DEG);
  expect(ahead, at).toBeGreaterThan(0);
  expect(Math.abs(dot(local, up)) / ahead / slope, at).toBeLessThan(0.9);
  expect(Math.abs(dot(local, right)) / ahead / slope / 1.6, at).toBeLessThan(0.9);
}

describe('the story of the visitors', () => {
  it.each(visits.map(({ id }) => id))(
    '%s: plays to its end without a jump, with the visitor in the picture',
    { timeout: 60_000 },
    async (id) => {
      await open(id);
      const { visitors, rig, clock } = simulation;
      const { story } = visitors;
      const seen = new Set<string>();
      let [far, tdb] = [rig.distance, clock.tdb];
      let look: Vec3 = [...rig.backward];
      let still = 0;
      for (let i = 0; i < 300 / FILM && visitors.seconds < story.seconds - 0.05; i++) {
        const before = visitors.seconds;
        step(FILM);
        if (visitors.seconds === before) {
          // The planets of the next years are still on their way.
          still++;
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        const at = `${id} at ${visitors.seconds.toFixed(1)} s`;
        seen.add(story.stageAt(visitors.seconds).id);
        expect(rig.focusId).toBe(VISITOR_PLACE);
        expect(clock.tdb, at).toBeGreaterThanOrEqual(tdb);
        // A dive to something a few hundred metres wide needs a fast zoom, but never a jump.
        expect(Math.max(far / rig.distance, rig.distance / far), at).toBeLessThan(1.35);
        // The camera never swings around faster than 60 degrees in a second.
        expect(dot(look, rig.backward), at).toBeGreaterThan(Math.cos(60 * DEG * FILM));
        const one = followed(id);
        if (one && i % 3 === 0) expectInPicture(one, at);
        [far, tdb, look] = [rig.distance, clock.tdb, [...rig.backward]];
      }
      expect(seen.size).toBe(story.stages.length);
      expect(still).toBeLessThan(300);
    },
  );

  it('has dates that only go forwards, and a text for every stage', () => {
    for (const { id, stages } of visits) {
      const dates = stages.flatMap((stage) => stage.dates.map(([, date]) => dateOf(date)));
      expect(
        dates.every((date, i) => i === 0 || date >= dates[i - 1]),
        id,
      ).toBe(true);
      expect(new Set(stages.map((stage) => stage.id)).size).toBe(stages.length);
      for (const { text, seconds } of stages) {
        // People read about 4 words a second.
        expect(text.split(' ').length / seconds, `${id}: ${text}`).toBeLessThan(4.3);
      }
    }
  });

  it('takes the clock, and gives it back', async () => {
    const { clock, visitors } = simulation;
    clock.playing = true;
    clock.setRate(3600);
    const { tdb } = clock;
    await open('atlas-3i', 60);
    expect(formatUtc(clock.tdb)).toContain('2025-');
    visitMerger(simulation, 'holes');
    expect(visitors.active).toBe(false);
    expect([clock.tdb, clock.rate, clock.playing]).toEqual([tdb, 3600, true]);
  });

  it('hands the clock on to the other stories that need it', async () => {
    const { clock, visitors, birthday, reach, apophis } = simulation;
    const { tdb } = clock;
    await open('oumuamua', 30);
    visitBirthday(simulation);
    expect([visitors.active, birthday.active]).toEqual([false, true]);
    await open('borisov', 30);
    expect([visitors.active, birthday.active]).toEqual([true, false]);
    visitReach(simulation, 'flash');
    expect([visitors.active, reach.active]).toEqual([false, true]);
    await open('atlas-3i', 30);
    visitApophis(simulation);
    expect([visitors.active, apophis.active]).toEqual([false, true]);
    expect(simulation.clockStory).toBe(apophis);
    expect(apophis.dateBefore).toBe(tdb);
    await open('together', 5);
    expect(apophis.active).toBe(false);
    expect(visitors.active).toBe(true);
    visitMerger(simulation, 'holes');
    expect(clock.tdb).toBe(tdb);
  });

  it('takes over from a mission, which leaves its date behind', async () => {
    const { clock, visitors, mission } = simulation;
    const { rate, playing } = clock;
    await open('atlas-3i', 30);
    visitMission(simulation, missions[0]);
    expect([visitors.active, mission.active]).toEqual([false, true]);
    mission.drive(clock);
    const { tdb } = clock;
    expect(tdb).toBe(mission.tdb);
    await open('borisov', 5);
    expect([visitors.active, mission.active]).toEqual([true, false]);
    expect(visitors.dateBefore).toBe(tdb);
    visitMerger(simulation, 'holes');
    expect([clock.tdb, clock.rate, clock.playing]).toEqual([tdb, rate, playing]);
  });

  it('stays on the date when the reader goes to the visitor itself', async () => {
    await open('borisov', 47);
    const { tdb } = simulation.clock;
    expect(formatUtc(tdb)).toContain('2019-1');
    focusBody(simulation, 'borisov');
    expect(simulation.visitors.active).toBe(false);
    expect(simulation.clock.tdb).toBe(tdb);
  });

  it('shows tails that are awake, whatever the date of the story', async () => {
    await open('atlas-3i', 86);
    expect(formatUtc(simulation.clock.tdb)).toContain('2025-11');
    visitTails(simulation, 'atlas-3i');
    expect(formatUtc(simulation.clock.tdb)).toContain('2025-10');
  });

  it('is kept by links', async () => {
    await open('atlas-3i', 62);
    const { visitors, rig } = simulation;
    const { yaw, pitch } = rig;
    const link = formatView({
      ...{ tdb: NOW, focus: 'atlas-3i', site: null, distance: rig.distance, yaw, pitch },
      ...{ motion: null, trueLength: false, galaxy: false },
      visitor: { id: 'atlas-3i', seconds: visitors.seconds },
    });
    focusBody(simulation, 'venus');
    applyView(simulation, parseView(link));
    expect(useSettings.getState().visitor).toBe('atlas-3i');
    expect(visitors.seconds).toBeCloseTo(62, 0);
    expect(parseView('#view=from-other-stars&part=comet&at=x').visitor).toEqual({
      ...{ id: 'together', seconds: 0 },
    });
  });
});

describe('the second bright spot of Borisov', () => {
  it('shows on 30 March 2020 only, on the side of the Sun', async () => {
    const shown = (date: string) => secondSpotAt(dateOf(date))?.shown ?? 0;
    expect(['2020-03-28', '2020-03-30', '2020-04-03'].map(shown)).toEqual([0, 1, 0]);
    const tdb = dateOf('2020-03-30');
    expect(secondSpotAt(tdb)!.apart).toBeCloseTo(230);
    // Jewitt et al. 2020: at a position angle of 180 degrees, which is sunward.
    const { position } = await fromSun('borisov', tdb);
    const [sun, earth] = [createState(), createState()];
    simulation.system.stateAt('sun', tdb, sun);
    simulation.system.stateAt('earth', tdb, earth);
    const sight = sub([0, 0, 0], position, sub([0, 0, 0], earth.position, sun.position));
    const south = southOnSky(sight, [0, 0, 1]);
    expect(dot(south, sight)).toBeCloseTo(0, 3);
    expect(south[2]).toBeLessThan(0);
    expect(dot(south, position)).toBeLessThan(0);
  });
});

describe('a link into the story', () => {
  /** The distance of the camera in a new tab, a while after a link was opened there. */
  async function reopened(id: VisitId, seconds: number): Promise<{ sent: number; got: number }> {
    await open(id, seconds);
    const { visitors, rig } = simulation;
    visitors.playing = false;
    // The reader has moved a little closer than the story would.
    rig.zoom(0.8);
    for (let i = 0; i < 120; i++) step();
    const { yaw, pitch, distance: sent } = rig;
    const link = formatView({
      ...{ tdb: visitors.dateBefore!, focus: id, site: null, distance: sent, yaw, pitch },
      ...{ motion: null, trueLength: false, galaxy: false },
      visitor: { id, seconds: visitors.seconds },
    });
    useSettings.setState(useSettings.getInitialState());
    simulation = await Simulation.create(parseView(link).tdb);
    applyView(simulation, parseView(link));
    simulation.visitors.playing = false;
    await vi.waitFor(
      () => {
        step();
        expect(simulation.visitors.linked).toBe(false);
      },
      { timeout: 10_000, interval: 1 },
    );
    for (let i = 0; i < 30; i++) step();
    return { sent, got: simulation.rig.distance };
  }

  it.each([
    ['oumuamua', 4],
    ['oumuamua', 25],
    ['borisov', 15],
    ['atlas-3i', 13],
    ['together', 20],
  ] as const)('opens %s at %i s from the same distance', async (id, seconds) => {
    const { sent, got } = await reopened(id, seconds);
    expect(got / sent).toBeCloseTo(1, 1);
    focusBody(simulation, 'earth');
    expect(simulation.clock.tdb).toBeCloseTo(NOW, 1);
  });
});

describe('the paths of the visitors', () => {
  it('pass the Sun as the card says', async () => {
    for (const id of VISITORS) {
      const { closest, far } = PASSES[id];
      // Before the planets got to change anything, and at the closest point.
      const before = passageOf(await fromSun(id, dateOf('1900-01-01')), GM_SUN)!;
      expect(before.excessSpeed, id).toBeCloseTo(far, 1);
      const sun = pathEvents[id].find((event) => event.id === 'sun')!;
      const { position, velocity } = await fromSun(id, dateOf(sun.date));
      expect(length(position) / AU_KM, id).toBeCloseTo(closest, 3);
      // At that moment it moves exactly sideways.
      expect(Math.abs(dot(position, velocity)) / length(position), id).toBeLessThan(0.05);
    }
  });

  it('come closest to the planets when the story says so', { timeout: 20_000 }, async () => {
    const meetings = [
      ['oumuamua', 'earth', 'earth', 24.2],
      ['borisov', 'earth', 'earth', 289.8],
      ['atlas-3i', 'mars', 'mars', 28.97],
      ['atlas-3i', 'earth', 'earth', 268.9],
      ['atlas-3i', 'jupiter', 'jupiter', 53.6],
    ] as const;
    for (const [id, planet, event, km] of meetings) {
      const tdb = dateOf(pathEvents[id].find((one) => one.id === event)!.date);
      await simulation.store.loadPlanets(tdb);
      const gap = (at: number): number => {
        const [own, other] = [createState(), createState()];
        simulation.store.stateAt(id, at, own);
        simulation.system.stateAt(planet, at, other);
        return distance(own.position, other.position);
      };
      expect(gap(tdb) / 1e6, `${id} and ${planet}`).toBeCloseTo(km, km > 100 ? 0 : 1);
      expect(gap(tdb), `${id} and ${planet}`).toBeLessThan(
        Math.min(gap(tdb - 0.05), gap(tdb + 0.05)),
      );
    }
  });

  it('start and end in the constellations that the story names', () => {
    const inSky = (way: Readonly<Vec3>): string =>
      constellationAt(normalize([0, 0, 0], apply([0, 0, 0], ECLIPTIC_TO_ICRF, way)));
    for (const id of VISITORS) {
      const path = knownPath(simulation, id)!;
      expect(skySigns[id].from, id).toContain(inSky(comesFrom(path)));
      expect(skySigns[id].to, id).toContain(inSky(goesTo(path)));
    }
  });

  it('bend as much as the story says', () => {
    const turn = (id: VisitorId): number => {
      const path = knownPath(simulation, id)!;
      const [came, goes] = [comesFrom(path), goesTo(path)];
      return 180 - Math.acos(dot(came, goes) / length(came) / length(goes)) / DEG;
    };
    expect(turn('oumuamua')).toBeCloseTo(113, 0);
    expect(turn('borisov')).toBeCloseTo(35, 0);
    expect(turn('atlas-3i')).toBeCloseTo(19, 0);
  });

  it('are as far out today as the story says', () => {
    const today = VISITORS.map(
      (id) => distance(visitorPlace(simulation, id, NOW)!, [0, 0, 0]) / AU_KM,
    );
    expect(today.map(Math.round)).toEqual([56, 50, 15]);
  });

  it('are hyperbolas, and those of the planets are not', () => {
    for (const id of VISITORS)
      expect(currentPassage(simulation, bodyById(id)!)!.eccentricity).toBeGreaterThan(1);
    expect(currentPassage(simulation, bodyById('earth')!)).toBeNull();
    // A parabola with a little more speed than it needs.
    const speed = Math.sqrt((2 * GM_SUN) / AU_KM + 100);
    const passage = passageOf({ position: [AU_KM, 0, 0], velocity: [0, speed, 0] }, GM_SUN)!;
    expect(passage.excessSpeed).toBeCloseTo(10, 9);
    expect(passage.closest / AU_KM).toBeCloseTo(1, 9);
    expect(passage.normal).toEqual([0, 0, 1]);
  });
});

describe('the push that ’Oumuamua got', () => {
  it(
    'moved it by about 40,000 km in the 75 days in which it was watched',
    { timeout: 20_000 },
    async () => {
      const [found, last] = ['found', 'last'].map((id) =>
        dateOf(pathEvents.oumuamua.find((event) => event.id === id)!.date),
      );
      await Promise.all([simulation.store.loadPlanets(found), simulation.store.loadPlanets(last)]);
      expect(length(gapWithoutPush(simulation, found)!)).toBe(0);
      const gap = length(gapWithoutPush(simulation, last - 0.01)!);
      expect(gap).toBeGreaterThan(36_000);
      expect(gap).toBeLessThan(41_000);
      expect(gapWithoutPush(simulation, last + 1)).toBeNull();
    },
  );
});

describe('the light of ’Oumuamua', () => {
  const body = bodyById('oumuamua')!;
  const rotation = body.rotation!;

  it('is that of a sphere, for a sphere', () => {
    const sun: Vec3 = [1, 0, 0];
    const lit = (degrees: number): number =>
      lightOf([1, 1, 1], sun, [Math.cos(degrees * DEG), Math.sin(degrees * DEG), 0]);
    for (const degrees of [5, 20, 60, 120]) {
      const half = (degrees * DEG) / 2;
      // The published formula for a sphere of the same kind of surface.
      const share = 1 - Math.sin(half) * Math.tan(half) * Math.log(1 / Math.tan(half / 2));
      expect(lit(degrees) / lit(0), `${degrees} degrees`).toBeCloseTo(share, 6);
    }
  });

  it('gets about ten times fainter and brighter as it tumbles', async () => {
    const tdb = dateOf('2017-10-26');
    const { position } = await fromSun('oumuamua', tdb);
    const earth = createState();
    const sun = createState();
    simulation.system.stateAt('earth', tdb, earth);
    simulation.system.stateAt('sun', tdb, sun);
    const toSun = position.map((part) => -part) as Vec3;
    const toEye = sub([0, 0, 0], sub([0, 0, 0], earth.position, sun.position), position);
    const light = Array.from({ length: 400 }, (_, i) =>
      lightAt({ radius: body.radius, rotation }, tdb + i / 200, toSun, toEye),
    );
    const swing = magnitudesBelow(Math.min(...light), Math.max(...light));
    expect(swing).toBeGreaterThan(2);
    expect(swing).toBeLessThan(3);
  });

  it('comes from a body that tumbles freely', () => {
    if (rotation.model !== 'tumbling') throw new Error('It tumbles');
    const { swingDays, spinDays } = tumblingOf(rotation).before;
    expect(swingDays * 24).toBeCloseTo(7.34, 6);
    // A flat body that leans this far turns slowly around its own axis: 7.34 / (cos(74 degrees) * (1 - 0.5141)).
    expect(spinDays * 24).toBeCloseTo(54.8, 1);
    const at = (tdb: number) => tumblingBodyToIcrf(rotation, tdb, identity());
    const square = multiply(at(NOW), transpose(at(NOW)));
    square.forEach((part, i) => expect(part).toBeCloseTo(i % 4 === 0 ? 1 : 0, 12));
    // Its spin, from two moments close together, times the widths squared: that has to stay put.
    const [a, b, c] = semiAxes(body.radius);
    const inertia = [b * b + c * c, a * a + c * c, a * a + b * b];
    const angularMomentum = (tdb: number): Vec3 => {
      const h = 1e-6;
      const [now, next] = [at(tdb - h), at(tdb + h)];
      const spin: Vec3 = [0, 0, 0];
      for (let axis = 0; axis < 3; axis++) {
        const unit: Vec3 = [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];
        const [from, to] = [now, next].map((turn) => apply([0, 0, 0], turn, unit));
        const middle = apply([0, 0, 0], at(tdb), unit);
        const moved = sub([0, 0, 0], to, from);
        const part = cross([0, 0, 0], middle, moved);
        part.forEach((value, i) => (spin[i] += value / (4 * h)));
      }
      const own = applyTranspose([0, 0, 0], at(tdb), spin);
      return apply([0, 0, 0], at(tdb), own.map((part, i) => part * inertia[i]) as Vec3);
    };
    const first = angularMomentum(NOW);
    for (const hours of [1.3, 4, 9.1, 30]) {
      const later = angularMomentum(NOW + hours / 24);
      const cosine = dot(first, later) / length(first) / length(later);
      expect(Math.acos(Math.min(1, cosine)) / DEG, `after ${hours} hours`).toBeLessThan(3);
    }
  });
});

describe('what is written next to the visitors', () => {
  it(
    'has no two texts in one place, and never more than there is room for',
    { timeout: 60_000 },
    async () => {
      for (const { id, seconds } of visits) {
        await open(id);
        for (let at = 1; at < seconds; at += 3) {
          simulation.visitors.seek(at);
          for (let i = 0; i < 3; i++) step();
          await new Promise((resolve) => setTimeout(resolve, 0));
          const marks = locateVisitorMarks(simulation);
          const ids = marks.map((mark) => mark.id);
          expect(new Set(ids).size, `${id} at ${at} s`).toBe(ids.length);
          for (const mark of marks) expect(mark.at.every(Number.isFinite), mark.text).toBe(true);
          const one = followed(id);
          if (one && simulation.views.get(one)?.available) {
            expect(marks.some(({ text }) => text.endsWith('km/s'))).toBe(true);
          }
        }
      }
    },
  );
});
