import { Box3, type BufferAttribute, Mesh } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyView, showMission, focusBody, visitMission } from '@/app/actions.ts';
import { relativeTo } from '@/app/MissionFlight.ts';
import { attitude, groundSpeed } from '@/app/missionAttitude.ts';
import { followed, MissionTrack } from '@/app/missionPath.ts';
import { shotAim, shotDistance, shotOf } from '@/app/missionShots.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { distance, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type CraftLook, type MissionId, missions } from '@/core/missions/index.ts';
import {
  footprints,
  LEAVES,
  paceAt,
  sinceHatch,
  things,
  walkers,
} from '@/core/missions/moonwalk.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { astronaut } from '@/scene/astronautModel.ts';
import { type LoosePart, missionModel, preparations } from '@/scene/missionModels.ts';
import { useSettings } from '@/state/settings.ts';
import { missionNotes } from '@/ui/missionNotes.tsx';
import { search } from '@/ui/search.ts';
import horizons from './fixtures/horizons-missions.json';
import { angleBetween, at, mission, useReplay } from './replay.ts';

const replay = useReplay();
const { goTo, heightOf, between } = replay;
let simulation: Simulation;
beforeEach(() => {
  ({ simulation } = replay);
});

describe('the paths of the missions', () => {
  // The largest errors that the cards and docs/accuracy.md give.
  const largest = (id: string, center: string): number => {
    if (id === 'apollo-11') return 0.1;
    if (id === 'cassini') return center === 'ssb' ? 31 : 17;
    // The rest of the way to the Moon has burns that are too short to be in the path.
    if (id === 'artemis-2') return 45;
    return center === 'ssb' ? 131 : center === 'earth' ? 5 : 0.4;
  };

  it('agree with positions from JPL Horizons that they were not built from', async () => {
    for (const { mission: id, center, jd, position } of horizons.samples) {
      await goTo(mission(id), jd - 2451545);
      const view = simulation.flight.list[0];
      const own = center === 'ssb' ? view.position : relativeTo(simulation, view, center)!.position;
      const found = applyTranspose([0, 0, 0], ICRF_TO_ECLIPTIC, own);
      const what = `${id} from ${center} on ${jd}`;
      expect(distance(found, position as unknown as Vec3), what).toBeLessThan(largest(id, center));
    }
  });

  it('pass each planet as close as was published', async () => {
    const passes = [
      // NASA/JPL and ESA press releases on each of these.
      ['cassini', 'venus', '1998-04-26T13:44:43', 284, 5],
      ['cassini', 'earth', '1999-08-18T03:28:26', 1171, 10],
      ['cassini', 'enceladus', '2009-11-21T02:10:00', 1600, 30],
      ['rosetta', 'mars', '2007-02-25T01:57:00', 250, 30],
    ] as const;
    for (const [id, planet, time, height, room] of passes) {
      let least = Infinity;
      for (let minutes = -30; minutes <= 30; minutes += 0.25) {
        await goTo(mission(id), at(time) + minutes / 1440);
        least = Math.min(least, heightOf(id, planet));
      }
      expect(Math.abs(least - height), planet).toBeLessThan(room);
    }
  });

  it('put Apollo 11 into the orbits that NASA wrote down', async () => {
    const apollo = mission('apollo-11');
    await goTo(apollo, apollo.launch + (3 * 3600) / 86_400 / 2);
    expect(heightOf('apollo-11', 'earth')).toBeGreaterThan(175);
    expect(heightOf('apollo-11', 'earth')).toBeLessThan(200);
    await goTo(apollo, at('1969-07-20T12:00:00'));
    expect(heightOf('apollo-11', 'moon')).toBeGreaterThan(90);
    expect(heightOf('apollo-11', 'moon')).toBeLessThan(130);
  });

  it('bring Eagle down to the ground and never below it', async () => {
    const apollo = mission('apollo-11');
    const landed = at('1969-07-20T20:17:39.9');
    let last = Infinity;
    for (let seconds = -700; seconds <= 0; seconds += 5) {
      await goTo(apollo, landed + seconds / 86_400);
      const height = heightOf('eagle', 'moon');
      expect(height, `${seconds} s`).toBeGreaterThan(-0.0005);
      last = height;
    }
    expect(last).toBeLessThan(0.002);
    // It then turns with the Moon.
    await goTo(apollo, landed + 0.5);
    const eagle = simulation.flight.get('eagle')!;
    const own = relativeTo(simulation, eagle, 'moon')!;
    const speed = groundSpeed('moon', simulation.snapshot.tdb, own.position, own.velocity);
    expect(length(speed)).toBeLessThan(1e-5);
  });

  it('let the landers go right where the ships are', async () => {
    const releases = [
      // Agree with the published 0.35 m/s and 0.187 m/s to a tenth of a metre per second.
      ['cassini', 'huygens', '2004-12-25T02:00:00', 0.35],
      ['rosetta', 'philae', '2014-11-12T08:35:00', 0.187],
    ] as const;
    for (const [ship, lander, time, speed] of releases) {
      await goTo(mission(ship), at(time) + 1 / 86_400);
      expect(between(ship, lander)).toBeLessThan(0.002);
      await goTo(mission(ship), at(time) + 601 / 86_400);
      expect(Math.abs((between(ship, lander) * 1000) / 600 - speed)).toBeLessThan(0.15);
    }
  });

  it('drop Huygens on Titan through the published heights', async () => {
    const heights = [
      ['2005-01-14T09:06:00', 1270],
      ['2005-01-14T09:10:23', 155],
      ['2005-01-14T09:42:21', 60],
      ['2005-01-14T11:38:10', 0],
    ] as const;
    for (const [time, height] of heights) {
      await goTo(mission('cassini'), at(time));
      expect(Math.abs(heightOf('huygens', 'titan') - height), time).toBeLessThan(3);
    }
  });

  it('end with Rosetta next to the ground of the comet, in the light of the Sun', async () => {
    const story = mission('rosetta');
    await goTo(story, story.end);
    const body = bodyById('churyumov-gerasimenko')!;
    const own = relativeTo(simulation, simulation.flight.get('rosetta')!, body.id)!;
    const place = applyTranspose([0, 0, 0], bodyAxes(body, story.end), own.position);
    // About 2 km from the middle, on the smaller lobe (ESA, "Rosetta's last words").
    expect(length(place)).toBeCloseTo(2.03, 2);
    expect(place[0]).toBeGreaterThan(0);
  });

  it('keep the comet in step on the day its rotation changes', () => {
    const body = bodyById('churyumov-gerasimenko')!;
    const { rotation } = body;
    if (rotation?.model !== 'iau' || !rotation.later) throw new Error('no change');
    const [before, after] = [-1e-6, 1e-6].map((days) =>
      bodyAxes(body, rotation.later!.from + days),
    );
    before.forEach((value, i) => expect(Math.abs(value - after[i])).toBeLessThan(0.03));
  });
});

describe('the replay', () => {
  it.each(missions)('of $name goes through all of its stages in order', (story) => {
    const { stages, seconds, marks } = story;
    let last = -Infinity;
    for (let t = 0; t <= seconds; t += 0.05) {
      const date = story.dateAt(t);
      expect(date, `${t} s`).toBeGreaterThan(last);
      expect(story.speedAt(t)).toBeGreaterThan(0);
      last = date;
    }
    expect(story.dateAt(seconds)).toBeCloseTo(story.end, 9);
    stages.forEach((stage, i) => {
      const from = story.stageStarts[i];
      expect(story.dateAt(from), stage.id).toBeCloseTo(stage.start, 9);
      expect(story.secondsAt(stage.start)).toBeCloseTo(from, 3);
      for (const [when, date] of stage.beats ?? []) {
        expect(story.secondsAt(date), stage.id).toBeCloseTo(from + when, 3);
      }
    });
    for (const { tdb, label } of marks) {
      expect(tdb, label).toBeGreaterThanOrEqual(story.launch);
      expect(tdb, label).toBeLessThanOrEqual(story.end);
    }
  });

  it('has a short text and a view for each stage, and sources for each mission', () => {
    for (const story of missions) {
      expect(new Set(story.stages.map(({ id }) => id)).size).toBe(story.stages.length);
      for (const stage of story.stages) {
        expect(stage.text, stage.id).toMatch(/^[A-Z].*[.]$/);
        expect(stage.text.length, stage.id).toBeLessThan(260);
        expect(stage.text).not.toMatch(/\u2014| - |'/);
        const shot = shotOf(story, stage);
        expect(shotDistance(shot, 0)).toBeCloseTo(shot.distance, 9);
        expect(shotDistance(shot, 1)).toBeCloseTo(shot.to ?? shot.distance, 9);
        for (const [place, wanted] of shot.via ?? []) {
          expect(shotDistance(shot, place) / wanted).toBeCloseTo(1, 6);
        }
      }
      expect(missionNotes[story.id].sources.length).toBeGreaterThan(3);
    }
  });

  it('has room for the names of the stages under the slider', () => {
    // On a wide screen the slider is 1,350 px wide, and a letter 6.3 px.
    for (const { seconds, stages } of missions) {
      for (const { name, seconds: long } of stages) {
        const room = Math.floor((1350 * long) / seconds / 6.3);
        const lines = name.split(' ').reduce<string[]>((made, word) => {
          const longer = `${made.at(-1)} ${word}`;
          if (made.length > 0 && longer.length <= room) return [...made.slice(0, -1), longer];
          return [...made, word];
        }, []);
        expect(lines.length, name).toBeLessThan(3);
        expect(Math.max(...lines.map((line) => line.length)), name).toBeLessThanOrEqual(room);
      }
    }
  });

  it('knows how every craft is turned and where the camera is, all the way', async () => {
    for (const story of missions) {
      for (let t = 0.01; t < story.seconds; t += 1.7) {
        await goTo(story, story.dateAt(t));
        const what = `${story.id} at ${t.toFixed(1)} s`;
        const { stage } = simulation.mission;
        const main = simulation.flight.whole(stage.craft)!;
        expect(main.available, what).toBe(true);
        for (const view of simulation.flight.list) {
          if (view.available) expect(attitude(simulation, view), what).not.toBeNull();
        }
      }
    }
  });

  it('keeps its craft in the picture while the camera flies to the next stage', async () => {
    const { rig, missionCamera, store } = simulation;
    let flights = 0;
    for (const story of missions) {
      for (const stage of story.stages.slice(1)) {
        await goTo(story, stage.start - 1e-6);
        missionCamera.advance(0.01);
        rig.settle();
        simulation.tick(0.01);
        await goTo(story, stage.start + 1e-6);
        await store.loadPlanets(stage.start);
        const aside: number[] = [];
        for (let t = 0; t < 6; t += 0.1) {
          missionCamera.advance(0.1);
          simulation.tick(0.1);
          const craft = simulation.flight.whole(stage.craft)!;
          const way = sub([0, 0, 0], craft.position, rig.position);
          aside.push(Math.PI - angleBetween(way, rig.backward));
        }
        // The picture is 45 degrees high. Some views look at a planet, with the craft somewhere on its path around it.
        if (Math.max(aside[0], aside.at(-1)!) > 0.38) continue;
        flights++;
        expect(Math.max(...aside), `${story.id}, ${stage.id}`).toBeLessThan(0.4);
      }
    }
    expect(flights).toBeGreaterThan(30);
  });

  it('lets the way down fade after a landing', async () => {
    const apollo = mission('apollo-11');
    const track = new MissionTrack(
      simulation,
      apollo.craft.find(({ id }) => id === 'eagle')!,
    );
    const landed = at('1969-07-20T20:17:39.9');
    const lightAfter = async (seconds: number): Promise<number> => {
      await goTo(apollo, landed + seconds / 86_400);
      track.update();
      return track.left;
    };
    expect(await lightAfter(-10)).toBe(1);
    expect(await lightAfter(5)).toBeGreaterThan(0.9);
    expect(await lightAfter(600)).toBe(0);
  });

  it('keeps showing Eagle when it has docked again', async () => {
    const apollo = mission('apollo-11');
    await goTo(apollo, at('1969-07-21T21:38:00'));
    expect(simulation.flight.get('eagle')!.available).toBe(false);
    expect(simulation.flight.whole('eagle')!.look).toBe('apollo-reunited');
  });

  it('runs, stops at the end, and gives the clock back', async () => {
    const { mission: replay, clock, store } = simulation;
    const { rate } = clock;
    await store.loadMission('rosetta');
    await store.loadPlanets(mission('rosetta').launch);
    visitMission(simulation, mission('rosetta'));
    // The first seconds go by on the flight there.
    for (let i = 0; i < 160; i++) {
      simulation.missionCamera.advance(0.05);
      simulation.tick(0.05);
      // Chunks of planets arrive from the disk in between.
      await new Promise((resolve) => setTimeout(resolve));
    }
    expect(replay.active).toBe(true);
    expect(replay.seconds).toBeGreaterThan(0.5);
    expect(clock.tdb).toBeCloseTo(replay.tdb, 6);
    replay.seek(replay.story.seconds - 0.01);
    await store.loadPlanets(replay.story.end);
    for (let i = 0; i < 80; i++) simulation.missionCamera.advance(0.05);
    expect(replay.tdb).toBeCloseTo(replay.story.end, 6);
    replay.release(clock);
    expect(clock.rate).toBe(rate);
  });
});

describe('the models of the missions', () => {
  it('has Eagle and Rosetta in their published sizes', () => {
    const sizeOf = (look: CraftLook) => {
      const { hull, panels } = missionModel(look).geometry;
      const box = new Box3();
      for (const part of [hull, panels]) {
        if (part) box.expandByObject(new Mesh(part));
      }
      return { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
    };
    // 31 feet across the legs, between feet that are 37 inches wide.
    expect(Math.abs(sizeOf('eagle').y - 9.4)).toBeLessThan(0.15);
    // 32.7 m from tip to tip.
    expect(Math.abs(sizeOf('rosetta').y - 32.3)).toBeLessThan(1.2);
    // The capsule, 3.9 m wide and 3.5 m high.
    expect(Math.abs(sizeOf('capsule').z - 3.9)).toBeLessThan(0.1);
    expect(Math.abs(sizeOf('capsule').x - 3.6)).toBeLessThan(0.25);
  });

  it('makes all of them in steps before they are needed', { timeout: 20_000 }, () => {
    for (const story of missions) {
      const looks = new Set(story.craft.flatMap(({ phases }) => phases.map(({ look }) => look)));
      const steps = preparations(story);
      expect(steps.length).toBeGreaterThanOrEqual(looks.size);
      for (const step of steps) step();
    }
  });
});

describe('the moonwalk of Apollo 11', () => {
  it('has the experiments where the Lunar Reconnaissance Orbiter measured them', () => {
    // Latitude and longitude, degrees: LROC 2016 for Eagle and the seismometer, laser ranging for the mirror.
    const eagle = [0.67416, 23.47314];
    const measured = { seismometer: [0.67322, 23.47315], reflector: [0.67344, 23.473073] };
    const metres = (bodyById('moon')!.radius.mean * 1000 * Math.PI) / 180;
    for (const [id, [latitude, longitude]] of Object.entries(measured)) {
      const [north, west] = things.find((thing) => thing.id === id)!.place;
      expect(Math.abs(north - (latitude - eagle[0]) * metres)).toBeLessThan(0.5);
      expect(Math.abs(west - (eagle[1] - longitude) * metres)).toBeLessThan(0.5);
    }
  });

  it('has the television camera at its known distances', () => {
    const [camera, mirror, seismometer, flag] = [
      ...(['television', 'reflector', 'seismometer', 'flag'] as const),
    ].map((id) => things.find((thing) => thing.id === id)!.place);
    const apart = (a: readonly number[], b: readonly number[]) =>
      Math.hypot(a[0] - b[0], a[1] - b[1]);
    expect(Math.abs(apart(camera, mirror) - 40)).toBeLessThan(1.5);
    expect(Math.abs(apart(camera, seismometer) - 47.5)).toBeLessThan(1.5);
    expect(Math.abs(apart(camera, [0, 0]) - 21)).toBeLessThan(1);
    expect(apart(flag, [0, 0])).toBeCloseTo(8.2, 1);
  });

  it('lets both men walk without jumps, and not through Eagle', () => {
    for (const walker of walkers) {
      const { stops } = walker;
      expect(paceAt(walker, stops[0].at - 1)).toBeNull();
      expect(paceAt(walker, stops[stops.length - 1].at + 1)).toBeNull();
      let last = paceAt(walker, stops[0].at)!.place;
      for (let t = stops[0].at; t < stops[stops.length - 1].at; t += 1) {
        const { place, heading } = paceAt(walker, t)!;
        expect(Number.isFinite(heading)).toBe(true);
        expect(distance(place, last), `${walker.id} at ${t}`).toBeLessThan(0.6);
        // The lower half of Eagle is 4.6 m wide.
        if (place[0] < 0.3) expect(Math.hypot(place[1], place[2])).toBeGreaterThan(2.4);
        last = place;
      }
      const prints = footprints(walker);
      expect(prints.length).toBeGreaterThan(100);
      for (let i = 1; i < prints.length; i++) {
        expect(prints[i].at).toBeGreaterThanOrEqual(prints[i - 1].at);
      }
    }
    expect(LEAVES).toBeGreaterThan(sinceHatch('111:39:13'));
  });

  it('keeps their feet on the ground, and their legs in step', () => {
    const [chest, , shin, , otherShin] = astronaut(walkers[0], 0);
    const lowest = (part: LoosePart, age: number): number => {
      const mesh = new Mesh(part.geometry);
      expect(part.move(mesh, age, 0)).toBe(true);
      mesh.updateMatrix();
      return new Box3().setFromBufferAttribute(
        part.geometry.clone().applyMatrix4(mesh.matrix).getAttribute('position') as BufferAttribute,
      ).min.x;
    };
    let strides = 0;
    for (let t = sinceHatch('109:25:00'); t < sinceHatch('111:32:00'); t += 7) {
      const pace = paceAt(walkers[0], t)!;
      const feet = Math.min(lowest(shin, t), lowest(otherShin, t));
      // Up to a hop above the ground, and never far below it when he stands on his toes.
      expect(feet - pace.place[0], `at ${t}`).toBeGreaterThan(-0.12);
      expect(feet - pace.place[0], `at ${t}`).toBeLessThan(0.06);
      expect(lowest(chest, t)).toBeGreaterThan(0.6);
      if (pace.effort > 0.9) strides++;
      if (pace.effort === 0) expect(pace.place[0]).toBe(0);
    }
    expect(strides).toBeGreaterThan(50);
  });

  it('is filmed from close by, without a jump', () => {
    const { stages } = mission('apollo-11');
    const shot = shotOf(
      mission('apollo-11'),
      stages.find(({ id }) => id === 'surface')!,
    );
    let last = shotAim(shot, 0);
    for (let at = 0.001; at <= 1; at += 0.001) {
      const aim = shotAim(shot, at);
      expect(distance(aim, last)).toBeLessThan(0.6);
      last = aim;
    }
    expect(shotAim(shot, 1)).toEqual(shot.aims!.at(-1)![1]);
    expect(shotAim({ ...shot, aims: undefined }, 0.5)).toEqual([0, 0, 0]);
  });

  it('stands on the turning ground, with the ladder to the west', async () => {
    await goTo(mission('apollo-11'), at('1969-07-21T04:00:00'));
    const eagle = simulation.flight.get('eagle')!;
    expect(eagle.look).toBe('eagle-landed');
    const axes = attitude(simulation, eagle)!;
    const moon = bodyAxes(bodyById('moon')!, simulation.snapshot.tdb);
    const north = axes[1] * moon[2] + axes[4] * moon[5] + axes[7] * moon[8];
    expect(north).toBeGreaterThan(0.999);
  });
});

describe('leaving a mission', () => {
  it('flies away from the craft, and not out of the middle of the target', async () => {
    const apollo = mission('apollo-11');
    await goTo(apollo, at('1969-07-21T04:00:00'));
    visitMission(simulation, apollo, 'surface');
    await goTo(apollo, at('1969-07-21T04:00:00'));
    simulation.missionCamera.advance(0.01);
    simulation.rig.settle();
    simulation.tick(0.01);
    const from: Vec3 = [...simulation.rig.position];
    focusBody(simulation, 'mars');
    simulation.missionCamera.advance(0.02);
    simulation.tick(0.02);
    expect(simulation.mission.active).toBe(false);
    // The Moon goes on, so not to the metre.
    expect(distance(simulation.rig.position, from)).toBeLessThan(1e4);
    const mars = simulation.views.get('mars')!.position;
    expect(distance(simulation.rig.position, mars)).toBeGreaterThan(1e7);
  });

  it('forgets the camera of a link that was never shown', () => {
    const link = '#t=2015-08-13T02:00:00Z&view=mission&mission=rosetta&d=5e8&yaw=1&pitch=0.4';
    applyView(simulation, parseView(link));
    focusBody(simulation, 'mars');
    simulation.missionCamera.advance(0.02);
    expect(simulation.missionCamera).toMatchObject({ shared: null, shown: '' });
  });

  it('hides a craft that races around, forwards and backwards', async () => {
    const cassini = mission('cassini');
    await goTo(cassini, at('2016-01-01T00:00:00'));
    simulation.mission.playing = true;
    const view = simulation.flight.get('cassini')!;
    const forwards = followed(simulation, view);
    simulation.mission.reverse();
    expect(followed(simulation, view)).toBe(forwards);
    expect(forwards).toBeLessThan(1);
  });
});

describe('getting there', () => {
  it('works from a link', async () => {
    for (const { id, stages } of missions) {
      const { start } = stages[3];
      const link = formatView({
        ...{ tdb: start, focus: 'sun', site: null, distance: 0.03, yaw: 1, pitch: 0.4 },
        ...{ motion: null, trueLength: false, galaxy: false, mission: id },
      });
      const view = parseView(link);
      expect(view.mission).toBe<MissionId>(id);
      applyView(simulation, view);
      expect(useSettings.getState().mission).toBe(id);
      expect(simulation.mission.story.id).toBe(id);
      expect(simulation.mission.tdb).toBeCloseTo(start, 4);
    }
    expect(parseView('#view=mission&mission=__proto__').mission).toBeNull();
  });

  it('works from the search', () => {
    const hits = search(simulation, 'apollo 11', simulation.clock.tdb);
    expect(hits.length).toBeGreaterThan(0);
    const found = search(simulation, 'grand finale', simulation.clock.tdb);
    expect(found.map(({ title }) => title).join()).toMatch(/Grand Finale/);
  });

  it('starts with the first known position', () => {
    showMission(simulation, mission('cassini'));
    expect(simulation.mission.tdb).toBeCloseTo(mission('cassini').stages[0].start, 6);
  });

  it('counts distances from the right place', async () => {
    const story = mission('cassini');
    await goTo(story, at('2000-12-30T10:05:00'));
    const own = relativeTo(simulation, simulation.flight.get('cassini')!, 'jupiter')!;
    // NASA/JPL: about 9.7 million km from Jupiter.
    expect(length(own.position) / 9.72e6).toBeCloseTo(1, 1);
    const sun = simulation.snapshot.get('sun')!;
    const icrf = applyTranspose([0, 0, 0], ICRF_TO_ECLIPTIC, simulation.flight.list[0].position);
    expect(length(sub([0, 0, 0], icrf, sun.position)) / AU_KM).toBeGreaterThan(4.5);
  });
});
