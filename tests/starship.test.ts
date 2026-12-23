import { Box3, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { relativeTo } from '@/app/MissionFlight.ts';
import { groundSpeed } from '@/app/missionAttitude.ts';
import { column } from '@/app/Turning.ts';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { addScaled, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type CraftLook, missions } from '@/core/missions/index.ts';
import { MARS_BASE, marsBaseNames } from '@/core/missions/marsBase.ts';
import { MOON_BASE, moonBaseNames } from '@/core/missions/moonBase.ts';
import { groundHeight, heightAt, placeOf, poleNames } from '@/core/missions/southPole.ts';
import { LAUNCH, MARS_LANDING, STARSHIP } from '@/core/missions/starship.ts';
import { FIRST_FILL, SECOND_FILL, STAGING } from '@/core/missions/starshipMoon.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { missionModel } from '@/scene/missionModels.ts';
import { portsOut } from '@/scene/moonLanderFlight.ts';
import { missionNotes } from '@/ui/missionNotes.tsx';
import { search } from '@/ui/search.ts';
import { angleBetween, at, mission, useReplay } from './replay.ts';

const replay = useReplay();
const { goTo, heightOf, between } = replay;
const moon = () => mission('starship-moon');
const mars = () => mission('starship-mars');
const planned = () => missions.filter((story) => story.planned);

/** Place and speed of a craft from the middle of a body, on ecliptic axes, km and km/s. */
const from = (craft: string, body: string) =>
  relativeTo(replay.simulation, replay.simulation.flight.get(craft)!, body)!;

/** How fast it is over the ground, km/s. */
function overGround(craft: string, body: string): number {
  const { position, velocity } = from(craft, body);
  return length(groundSpeed(body, replay.simulation.snapshot.tdb, position, velocity));
}

/** Latitude and longitude below a craft, degrees. */
function placeBelow(craft: string, body: string): [number, number] {
  const { simulation } = replay;
  const axes = bodyAxes(bodyById(body)!, simulation.snapshot.tdb);
  const [x, y, z] = applyTranspose([0, 0, 0], axes, from(craft, body).position);
  return [Math.atan2(z, Math.hypot(x, y)) / DEG, (Math.atan2(y, x) / DEG + 360) % 360];
}

/** How high the Sun stands over the ground below a craft, degrees. */
function sunHeight(craft: string, body: string): number {
  const { position } = from(craft, body);
  const sun = scale([0, 0, 0], from(craft, 'sun').position, -1);
  return 90 - angleBetween(position, sun) / DEG;
}

describe('missions that nobody has flown', () => {
  it('say so on their card, in their first text and in the search', () => {
    expect(planned().map(({ id }) => id)).toEqual(['starship-moon', 'starship-mars']);
    for (const story of planned()) {
      expect(story.launch).toBeGreaterThan(at('2026-12-23T00:00:00'));
      expect(story.stages[0].text).toMatch(/^Upcoming: nobody has flown this yet\./);
      expect(story.planned!.hoped).toMatch(/\.$/);
      expect(missionNotes[story.id].sources.length).toBeGreaterThan(4);
      const [found] = search(replay.simulation, story.title, at('2026-12-23T00:00:00'));
      expect(found.what).toMatch(/planned/);
    }
    const upcoming = search(replay.simulation, 'upcoming', at('2026-12-23T00:00:00'));
    expect(upcoming.map(({ title }) => title)).toEqual(
      expect.arrayContaining(planned().map(({ title }) => title)),
    );
    for (const word of ['SpaceX', 'Starship', 'Moon base', 'Mars base']) {
      const hits = search(replay.simulation, word, at('2026-12-23T00:00:00'));
      expect(hits.map(({ what }) => what).join(), word).toMatch(/planned/);
    }
  });

  it('give no date for what has none', () => {
    for (const story of planned()) {
      const touchdown = story.stages.findIndex(({ id }) => id === 'landing');
      const later = story.stages.slice(touchdown + 1).filter(({ id }) => id !== 'steps');
      expect(later.length).toBeGreaterThan(2);
      for (const { when, id } of later) expect(when, id).toBeTruthy();
    }
  });

  it('have names of their own for each craft and each place in the bases', () => {
    const ids = missions.flatMap(({ craft }) => craft.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const [names, end] of [
      [moonBaseNames, MOON_BASE.end],
      [marsBaseNames, MARS_BASE.end],
    ] as const) {
      expect(names.length).toBeGreaterThan(6);
      expect(new Set(names.map(({ id }) => id)).size).toBe(names.length);
      for (const { id, from: first, to = Infinity, at: place } of names) {
        expect(first, id).toBeLessThan(end);
        expect(to, id).toBeGreaterThan(first);
        expect(length(place), id).toBeLessThan(3000);
      }
    }
  });

  it('coast with the pull of the Earth, the Moon, the Sun and Mars alone', async () => {
    const coasts = [
      ['starship-moon', 'moon-starship', 'earth', '2028-09-05T14:00:00'],
      ['starship-moon', 'moon-starship', 'earth', '2028-09-07T00:00:00'],
      ['starship-moon', 'moon-starship', 'earth', '2028-09-09T12:00:00'],
      ['starship-moon', 'moon-starship', 'moon', '2028-09-11T03:00:00'],
      ['starship-mars', 'mars-starship', 'earth', '2031-02-06T09:00:00'],
      ['starship-mars', 'mars-starship', 'mars', '2031-09-08T06:00:00'],
    ] as const;
    const HALF = 20 / SECONDS_PER_DAY;
    for (const [id, craft, center, utc] of coasts) {
      const speeds: Vec3[] = [];
      for (const way of [-1, 1]) {
        await goTo(mission(id), at(utc) + way * HALF);
        speeds.push([...from(craft, center).velocity]);
      }
      await goTo(mission(id), at(utc));
      const { position } = from(craft, center);
      const change = scale([0, 0, 0], sub([0, 0, 0], speeds[1], speeds[0]), 1 / 40);
      const pull = scale([0, 0, 0], position, -gmOf(center)! / length(position) ** 3);
      for (const other of ['sun', 'earth', 'moon'].filter((body) => body !== center)) {
        // On the craft, less that on the middle of the body from which it is measured.
        const own = from(craft, other).position;
        const its = sub([0, 0, 0], own, position);
        addScaled(pull, pull, own, -gmOf(other)! / length(own) ** 3);
        addScaled(pull, pull, its, gmOf(other)! / length(its) ** 3);
      }
      const off = length(sub([0, 0, 0], change, pull)) / length(pull);
      expect(off, `${craft} at ${utc}`).toBeLessThan(0.004);
    }
  });
});

describe('Starship to the Moon', () => {
  it('climbs as the webcast of flight 15 showed, and its booster comes back to the tower', async () => {
    const story = moon();
    // Seconds, km/s over the ground, and km.
    for (const [seconds, speed, height, room] of [
      [60, 0.394, 8.3, 0.03],
      [138, 1.614, 55.6, 0.03],
      // It has to get a little faster than that flight, for an orbit of 281 km.
      [488, 7.315, 162, 0.15],
    ]) {
      await goTo(story, story.launch + seconds / SECONDS_PER_DAY);
      expect(Math.abs(overGround('moon-starship', 'earth') - speed), `${seconds} s`).toBeLessThan(
        room,
      );
      const off = Math.abs(heightOf('moon-starship', 'earth') - height);
      // The Earth is flatter further north.
      expect(off, `${seconds} s`).toBeLessThan(seconds > 300 ? 7 : 0.7);
    }
    let highest = 0;
    for (let seconds = 200; seconds < 240; seconds += 4) {
      await goTo(story, story.launch + seconds / SECONDS_PER_DAY);
      highest = Math.max(highest, heightOf('super-heavy', 'earth'));
    }
    expect(Math.abs(highest - 92.3)).toBeLessThan(0.7);
    await goTo(story, story.launch + (LAUNCH.caught - 0.05) / SECONDS_PER_DAY);
    expect(between('super-heavy', 'starship-tower')).toBeLessThan(0.1);
    expect(overGround('super-heavy', 'earth')).toBeLessThan(0.002);
  });

  it('goes through the orbits that SpaceX wrote down', async () => {
    const story = moon();
    await goTo(story, at('2028-09-04T18:00:00'));
    expect(Math.abs(length(from('moon-starship', 'earth').position) - 6378.14 - 281)).toBeLessThan(
      14,
    );
    let furthest = 0;
    for (let hours = 0; hours < 9; hours += 0.1) {
      await goTo(story, at('2028-09-04T21:10:00') + hours / 24);
      furthest = Math.max(furthest, length(from('moon-starship', 'earth').position) - 6378.14);
    }
    expect(Math.abs(furthest - 34_534)).toBeLessThan(100);
    await goTo(story, at('2028-09-11T02:00:00'));
    expect(Math.abs(heightOf('moon-starship', 'moon') - 120)).toBeLessThan(6);
  });

  it('comes down softly on the ridge at the south pole, in the light of the low Sun', async () => {
    const story = moon();
    const touchdown = at('2028-09-11T06:00:00');
    let last = Infinity;
    for (let seconds = -600; seconds < 0; seconds += 6) {
      await goTo(story, touchdown + seconds / SECONDS_PER_DAY);
      const height = heightOf('moon-starship', 'moon');
      expect(height, `${seconds} s`).toBeGreaterThan(0);
      expect(height, `${seconds} s`).toBeLessThan(last + 1);
      last = height;
    }
    await goTo(story, touchdown - 0.05 / SECONDS_PER_DAY);
    expect(overGround('moon-starship', 'moon')).toBeLessThan(0.002);
    const [latitude, longitude] = placeBelow('moon-starship', 'moon');
    expect(latitude).toBeCloseTo(-89.45, 2);
    expect(longitude).toBeCloseTo(222.69, 1);
    expect(sunHeight('moon-starship', 'moon')).toBeGreaterThan(1);
    expect(sunHeight('moon-starship', 'moon')).toBeLessThan(2.2);
  });
});

/** Plays a part of a mission, and looks at each picture. */
async function play(id: string, from: number, to: number, look: () => void): Promise<void> {
  const step = 1 / 30;
  const story = mission(id);
  await goTo(story, story.dateAt(from));
  const { mission: time, missionCamera, flight, rig, store } = replay.simulation;
  time.seek(from);
  time.playing = true;
  while (time.seconds < to) {
    if (!store.hasPlanets(time.tdb)) await store.loadPlanets(time.tdb);
    missionCamera.advance(step);
    replay.simulation.tick(step);
    flight.updateCamera(rig.position, 0.004, step);
    look();
  }
}

/** Where a stage begins, seconds of the film. */
const startOf = (id: string, stage: string): number => {
  const story = mission(id);
  return story.secondsAt(story.stages.find((one) => one.id === stage)!.start);
};

describe('what is in the picture of Starship', () => {
  it.each(['starship-moon', 'starship-mars'])(
    'is there for as long as its stage lasts in %s',
    { timeout: 30_000 },
    async (id) => {
      const story = mission(id);
      for (let seconds = 0; seconds < story.seconds; seconds += 0.25) {
        const tdb = story.dateAt(seconds);
        await goTo(story, tdb);
        const { mission: time, flight } = replay.simulation;
        const { craft, id: stage } = time.stage;
        expect(flight.get(craft)!.available, `${stage}, ${seconds} s`).toBe(true);
        if (stage === 'catch' && tdb > story.launch + LAUNCH.caught / SECONDS_PER_DAY) {
          expect(flight.get('starship-tower')!.available, `${seconds} s`).toBe(true);
        }
      }
    },
  );

  it('keeps Orion on its nose for as long as they are docked', async () => {
    const { flight } = replay.simulation;
    let burnt = 0;
    const begins = startOf('starship-moon', 'orbit');
    await play('starship-moon', begins, begins + 14.9, () => {
      const [ship, orion] = ['moon-starship', 'orion'].map((id) => flight.get(id)!);
      const way = sub([0, 0, 0], orion.position, ship.position);
      expect(angleBetween(way, column(ship.axes!, 0)) / DEG).toBeLessThan(0.01);
      expect(angleBetween(way, column(orion.axes!, 0)) / DEG).toBeGreaterThan(179.9);
      expect(length(way) * 1000).toBeCloseTo(STARSHIP.ship / 2 + 3.1, 1);
      if (ship.burning) burnt++;
    });
    expect(burnt).toBeGreaterThan(30);
  });

  it('has its ports out for as long as another ship is next to them', () => {
    for (const { close, off } of [FIRST_FILL, SECOND_FILL]) {
      for (const tdb of [close, off]) {
        expect(portsOut((tdb - STAGING) * SECONDS_PER_DAY)).toBe(1);
      }
    }
  });

  it('stands in the light of the Sun on both grounds', async () => {
    for (const [id, craft] of [
      ['starship-moon', 'moon-starship'],
      ['starship-mars', 'mars-starship'],
    ] as const) {
      const story = mission(id);
      for (const stage of story.stages.slice(-3)) {
        await goTo(story, stage.start);
        const { flight } = replay.simulation;
        expect(flight.get(craft)!.available, stage.id).toBe(true);
        expect(flight.sunSeen, `${id}, ${stage.id}`).toBe(1);
      }
    }
  });

  it('does not jump when Orion docks and leaves, and when the lander touches the ground', async () => {
    const { flight } = replay.simulation;
    const last = new Map<string, Vec3>();
    for (const [stage, from, to] of [
      ['orion', 10, 20],
      ['orbit', 14, 24],
    ] as const) {
      last.clear();
      const begins = startOf('starship-moon', stage);
      await play('starship-moon', begins + from, begins + to, () => {
        const [ship, orion] = ['moon-starship', 'orion'].map((id) => flight.get(id)!);
        const way = sub([0, 0, 0], orion.position, ship.position);
        const before = last.get('orion');
        const turned = before ? angleBetween(before, way) / DEG : 0;
        const moved = before ? length(sub([0, 0, 0], way, before)) * 1000 : 0;
        expect(turned, stage).toBeLessThan(5);
        expect(moved, stage).toBeLessThan(6);
        last.set('orion', way);
      });
    }
    let before: Vec3 | null = null;
    const lands = moon().secondsAt(at('2028-09-11T06:00:00'));
    await play('starship-moon', lands - 1, lands + 1, () => {
      const side = column(flight.get('moon-starship')!.axes!, 2);
      if (before) expect(angleBetween(before, side) / DEG).toBeLessThan(0.5);
      before = side;
    });
  });
});

describe('the ground at the south pole of the Moon', () => {
  it('is level where the ship lands and the base grows, and gets rougher further out', () => {
    const heights = (away: number) =>
      Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 12) * Math.PI;
        return groundHeight([away * Math.sin(angle), away * Math.cos(angle)]);
      });
    for (const away of [20, 100, 200, 400]) {
      for (const height of heights(away)) expect(Math.abs(height), `${away} m`).toBeLessThan(1);
    }
    const far = heights(20_000);
    expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(1500);
  });

  it('stays below the ship all the way down', async () => {
    const story = moon();
    const touchdown = at('2028-09-11T06:00:00');
    for (let seconds = -600; seconds < 0; seconds += 5) {
      await goTo(story, touchdown + seconds / SECONDS_PER_DAY);
      const below = heightAt(...placeOf(...placeBelow('moon-starship', 'moon')));
      const above = heightOf('moon-starship', 'moon') - below;
      expect(above, `${seconds} s`).toBeGreaterThan(seconds < -60 ? 0.3 : 0);
    }
  });

  it('has its craters where maps have them', () => {
    // The middle of Shackleton is 0.1 degrees from the pole, and each degree is 30.3 km.
    const pole = Math.hypot(...placeOf(-90, 0));
    expect(pole).toBeCloseTo(0.55 * 30.32, 1);
    const shackleton = poleNames().find(({ name }) => name === 'Shackleton')!;
    const [up, east, north] = shackleton.middle;
    expect(Math.hypot(east, north) / 1000).toBeGreaterThan(pole - 5);
    expect(Math.hypot(east, north) / 1000).toBeLessThan(pole + 5);
    expect(shackleton.at[0] - up).toBeGreaterThan(3000);
  });
});

describe('Starship to Mars', () => {
  it('takes seven months, and is as fast as it has to be', async () => {
    const story = mars();
    await goTo(story, at('2031-02-08T00:00:00'));
    const { position, velocity } = from('mars-starship', 'earth');
    // Twice the energy that is left far from the Earth, km2/s2.
    const c3 = length(velocity) ** 2 - (2 * gmOf('earth')!) / length(position);
    expect(c3).toBeGreaterThan(11);
    expect(c3).toBeLessThan(14);
    const entry = at('2031-09-08T13:56:52.4');
    await goTo(story, entry);
    expect(length(from('mars-starship', 'mars').position) - 3396.19).toBeCloseTo(125, 0);
    expect(length(from('mars-starship', 'mars').velocity)).toBeCloseTo(6.48, 1);
    expect(entry - at('2031-02-06T12:00:00')).toBeCloseTo(214, 0);
  });

  it('is braked by the air, and never feels more than a crew can take', async () => {
    const story = mars();
    const touchdown = at('2031-09-08T14:04:28.8');
    const speeds: Vec3[] = [];
    let most = 0;
    for (let seconds = -455; seconds < 0; seconds += 5) {
      await goTo(story, touchdown + seconds / SECONDS_PER_DAY);
      expect(heightOf('mars-starship', 'mars'), `${seconds} s`).toBeGreaterThan(-0.001);
      const { position, velocity } = from('mars-starship', 'mars');
      speeds.push([...velocity]);
      if (speeds.length < 2) continue;
      const push = scale([0, 0, 0], sub([0, 0, 0], speeds.at(-1)!, speeds.at(-2)!), 0.2);
      addScaled(push, push, position, gmOf('mars')! / length(position) ** 3);
      most = Math.max(most, length(push) / 9.80665e-3);
    }
    expect(most).toBeGreaterThan(3);
    expect(most).toBeLessThan(5);
    // More than 99 percent of its energy goes into the air.
    await goTo(story, touchdown - (MARS_LANDING.touchdown + 0.5) / SECONDS_PER_DAY);
    expect((overGround('mars-starship', 'mars') / 6.48) ** 2).toBeLessThan(0.01);
    await goTo(story, touchdown - 0.02 / SECONDS_PER_DAY);
    expect(overGround('mars-starship', 'mars')).toBeLessThan(0.002);
    const [, longitude] = placeBelow('mars-starship', 'mars');
    expect(longitude).toBeCloseTo(203.35, 1);
  });

  it('lands in daylight, with the Sun still up at the end of the story', async () => {
    const story = mars();
    for (const tdb of [at('2031-09-08T14:04:40'), story.end - 1e-6]) {
      await goTo(story, tdb);
      expect(sunHeight('mars-starship', 'mars')).toBeGreaterThan(8);
    }
  });

  it('falls on its belly, with its lift where the path says, and lands on its tail', async () => {
    const story = mars();
    const touchdown = at('2031-09-08T14:04:28.8');
    const nose = async (seconds: number): Promise<{ wind: number; up: number }> => {
      await goTo(story, touchdown + seconds / SECONDS_PER_DAY);
      const { flight, snapshot } = replay.simulation;
      flight.updateCamera([0, 0, 0], 1e-3, 1e3);
      const [x, , , y, , , z] = flight.get('mars-starship')!.axes!;
      const { position, velocity } = from('mars-starship', 'mars');
      const way = groundSpeed('mars', snapshot.tdb, position, velocity);
      return {
        wind: angleBetween([x, y, z], way) / DEG,
        up: angleBetween([x, y, z], position) / DEG,
      };
    };
    for (const seconds of [-440, -340, -240, -140, -60]) {
      expect((await nose(seconds)).wind, `${seconds} s`).toBeCloseTo(65, 0);
    }
    expect((await nose(-30)).wind).toBeGreaterThan(170);
    expect((await nose(-0.5)).up).toBeLessThan(6);
  });
});

describe('the models of Starship', () => {
  it('have the sizes that SpaceX publishes', () => {
    const size = (look: CraftLook) => {
      const { hull, panels } = missionModel(look).geometry;
      const all = new Box3();
      for (const part of [hull, panels]) if (part) all.expandByObject(new Mesh(part));
      return all.max.clone().sub(all.min);
    };
    expect(Math.abs(size('moon-stack').x - 124)).toBeLessThan(1.5);
    expect(Math.abs(size('super-heavy').x - 72)).toBeLessThan(1.5);
    for (const look of ['starship', 'tanker', 'moon-starship'] as const) {
      expect(Math.abs(size(look).x - STARSHIP.ship), look).toBeLessThan(3);
    }
    // "Slightly longer" than the lander, in the drawing of NASA's inspector general.
    expect(size('depot').x).toBeGreaterThan(size('moon-starship').x);
    expect(size('depot').x).toBeLessThan(STARSHIP.ship + 6);
  });
});
