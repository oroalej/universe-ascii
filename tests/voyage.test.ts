import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  visitApophis,
  visitGalaxy,
  visitMerger,
  visitMoment,
  visitVoyage,
} from '@/app/actions.ts';
import { CARRIERS, carrierOf, carriersMoved } from '@/app/carriers.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { moments } from '@/app/moments.ts';
import { STORIES } from '@/app/placeViews.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { showVoyage } from '@/app/visits/voyage.ts';
import {
  advanceVoyage,
  homeOf,
  shiftOf,
  shiftOfSpace,
  travellerPlace,
  VOYAGE_PLACE,
} from '@/app/voyage.ts';
import { AU_KM } from '@/core/constants.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { direction } from '@/core/math/frames.ts';
import { add, distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { calendarToTdb, utcMsToTdb } from '@/core/time/index.ts';
import {
  GALAXY_VELOCITY,
  GROUP_VELOCITY,
  movedBy,
  SUN_AROUND,
  SUN_VELOCITY,
  sunMovedAround,
  sunMovedBy,
  TRAVELLERS,
  velocityAt,
} from '@/core/voyage/space.ts';
import { distanceAt, paceAt, voyageStory, yearsAt } from '@/core/voyage/story.ts';
import { useSettings } from '@/state/settings.ts';
import { search } from '@/ui/search.ts';

const DEG = 180 / Math.PI;
const FRAME = 1 / 60;
const TODAY = calendarToTdb(2026, 12, 24);

const angle = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  Math.acos(Math.min(1, dot(a, b) / (length(a) * length(b)))) * DEG;

describe('how fast we move through space', () => {
  // Planck Collaboration 2020, A&A 641, A1, table 3: speeds in km/s, galactic longitude and latitude.
  it('agrees with the Planck Collaboration', () => {
    expect(length(SUN_VELOCITY)).toBeCloseTo(369.82, 1);
    expect(angle(SUN_VELOCITY, direction(264.021, 48.253))).toBeLessThan(0.05);
    expect(Math.abs(length(GALAXY_VELOCITY) - 565)).toBeLessThan(5);
    expect(angle(GALAXY_VELOCITY, direction(265.76, 28.38))).toBeLessThan(0.5);
    expect(length(GROUP_VELOCITY)).toBeCloseTo(620, 6);
  });

  it('is the way of the Milky Way and the way around in it', () => {
    expect(distance(add([0, 0, 0], GALAXY_VELOCITY, SUN_AROUND), SUN_VELOCITY)).toBeLessThan(1e-9);
    // The paths start with the speeds of today.
    expect(distance(velocityAt(sunMovedBy, -0.03), SUN_VELOCITY)).toBeLessThan(1);
    expect(
      distance(
        velocityAt((t) => movedBy('milky-way', t), -0.03),
        GALAXY_VELOCITY,
      ),
    ).toBeLessThan(1);
    // Disc against way: the pole of the Galaxy is the third axis.
    expect(90 - angle(GALAXY_VELOCITY, [0, 0, 1])).toBeCloseTo(28, 0);
  });

  it('says true numbers in the texts', () => {
    const { galaxy, sun, stars, planets } = Object.fromEntries(
      voyageStory.stages.map(({ id, text }) => [id, text]),
    );
    expect(galaxy).toContain('28 degrees');
    // The Sun's fastest and slowest time in the story.
    const speeds = Array.from({ length: 449 }, (_, i) => length(velocityAt(sunMovedBy, -0.1 - i)));
    expect(sun).toContain('about 800');
    expect(Math.max(...speeds)).toBeGreaterThan(785);
    expect(Math.max(...speeds)).toBeLessThan(815);
    expect(Math.min(...speeds)).toBeGreaterThan(355);
    const year = 365.25 * 86_400;
    expect((length(SUN_VELOCITY) * year) / AU_KM).toBeCloseTo(78, 0);
    expect(planets).toContain('78 times');
    // A Milky Way of 100,000 light-years, as wide as the Earth: the orbit of Neptune is 60.2 times as wide as ours is far.
    const model = 1_275_620_000 / (100_000 * LIGHT_YEAR_KM);
    expect(60.2 * AU_KM * model).toBeCloseTo(12.1, 0);
    expect(stars).toContain('12 centimetres');
    expect(LIGHT_YEAR_KM / length(SUN_VELOCITY) / year).toBeCloseTo(810.6, 0);
  });

  it('brings Andromeda closer by about 110 km/s', () => {
    const apart = (myr: number) => {
      const today = [-377, 618, -286] as Vec3;
      return length(
        add([0, 0, 0], today, sub([0, 0, 0], movedBy('andromeda', myr), movedBy('milky-way', myr))),
      );
    };
    const speed = (apart(-20) - apart(-5)) / 15 / 0.0010227;
    expect(speed).toBeGreaterThan(95);
    expect(speed).toBeLessThan(125);
  });

  it('agrees with full simulations of the Large Magellanic Cloud', () => {
    // From the middle of the Milky Way, kpc on galactic axes.
    const LMC_TODAY: Vec3 = [-1, -40.6, -27.5];
    const kpc = (myr: number) =>
      length(
        add([0, 0, 0], LMC_TODAY, sub([0, 0, 0], movedBy('lmc', myr), movedBy('milky-way', myr))),
      );
    // Our own with particles for both halos: 103 to 105 kpc. It was closest about 50 million years ago.
    expect(kpc(-450)).toBeGreaterThan(95);
    expect(kpc(-450)).toBeLessThan(110);
    expect(kpc(-50)).toBeCloseTo(47.5, 0);
    // About 50 km/s in half a billion years: Vasiliev et al. 2021.
    const pulled = distance(
      velocityAt((t) => movedBy('milky-way', t), -0.5),
      velocityAt((t) => movedBy('milky-way', t), -449),
    );
    expect(pulled).toBeGreaterThan(40);
    expect(pulled).toBeLessThan(60);
  });

  it('has smooth paths', () => {
    const paths = [...TRAVELLERS.map((id) => (t: number) => movedBy(id, t)), sunMovedAround];
    paths.forEach((path, n) => {
      expect(length(path(0))).toBeLessThan(1e-9);
      let before = velocityAt(path, -0.5);
      for (let t = -1; t > voyageStory.begins / 1e6; t -= 0.5) {
        const now = velocityAt(path, t);
        expect(distance(now, before), `${n} at ${t}`).toBeLessThan(8);
        before = now;
      }
    });
  });
});

describe('the course of the story', () => {
  it('zooms in by 28 billion times, from 3.5 million light-years', () => {
    const heights = Array.from({ length: voyageStory.seconds * 4 }, (_, i) => distanceAt(i / 4));
    expect(Math.max(...heights) / Math.min(...heights) / 1e9).toBeCloseTo(28, 0);
  });

  it('runs from 450 million years ago until today, and never backwards', () => {
    expect(voyageStory.begins / 1e6).toBeGreaterThan(-450);
    expect(voyageStory.begins / 1e6).toBeLessThan(-440);
    expect(yearsAt(voyageStory.seconds)).toBe(0);
    for (let t = 0; t < voyageStory.seconds - 0.06; t += 0.05) {
      const [now, next] = [yearsAt(t), yearsAt(t + 0.05)];
      expect(next, String(t)).toBeGreaterThan(now);
      // As fast as its table says.
      expect((next - now) / 0.05 / paceAt(t + 0.025), String(t)).toBeCloseTo(1, 1);
    }
  });

  it('zooms without a jerk', () => {
    const rate = (t: number) => Math.log(distanceAt(t + 0.05) / distanceAt(t)) / 0.05;
    for (let t = 0; t < voyageStory.seconds - 0.2; t += 0.1) {
      expect(Math.abs(rate(t)), String(t)).toBeLessThan(4);
      expect(Math.abs(rate(t + 0.1) - rate(t)), String(t)).toBeLessThan(0.45);
    }
  });
});

describe('the story in the app', () => {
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
  function step(seconds = FRAME): void {
    advanceVoyage(simulation, seconds);
    simulation.tick(seconds);
  }
  const ready = () =>
    vi.waitFor(
      () => {
        for (let i = 0; i < 30; i++) step();
        const { rig, voyage, cosmos } = simulation;
        expect(cosmos.place('ngc-224')).toBeTruthy();
        expect(rig.focusId).toBe(VOYAGE_PLACE);
        expect(rig.flying || voyage.rewinding).toBe(false);
      },
      { timeout: 20_000 },
    );

  it('plays to its end without a jump', { timeout: 60_000 }, async () => {
    visitVoyage(simulation);
    await ready();
    const { voyage, rig, clock } = simulation;
    const stages = new Set<string>();
    let [far, look, center] = [
      rig.distance,
      [...rig.backward] as Vec3,
      [...rig.focusPosition] as Vec3,
    ];
    for (let i = 0; i < 300 / FRAME && voyage.seconds < voyageStory.seconds - 0.02; i++) {
      step();
      // The planets of those years may still be loading.
      if (i % 200 === 0 || !simulation.store.hasPlanets(voyage.tdb))
        await new Promise(setImmediate);
      stages.add(voyage.place.stage.id);
      const at = voyage.seconds.toFixed(2);
      expect(clock.tdb).toBeCloseTo(voyage.tdb, 9);
      expect(Math.max(far / rig.distance, rig.distance / far), at).toBeLessThan(1.08);
      expect(dot(look, rig.backward), at).toBeGreaterThan(Math.cos((Math.PI / 6) * FRAME));
      expect(distance(center, rig.focusPosition) / rig.distance, at).toBeLessThan(0.08);
      [far, look, center] = [rig.distance, [...rig.backward], [...rig.focusPosition]];
    }
    expect(stages.size).toBe(voyageStory.stages.length);
    expect(rig.focusId).toBe(VOYAGE_PLACE);
    // It ends today.
    expect(Math.abs(clock.tdb - utcMsToTdb(Date.now()))).toBeLessThan(1);
  });

  it('opens at any stage without a turn of the camera', async () => {
    for (const { id } of [...voyageStory.stages, voyageStory.stages[0]].reverse()) {
      focusBody(simulation, 'earth');
      step();
      visitVoyage(simulation, id);
      let look = [...simulation.rig.backward] as Vec3;
      for (let i = 0; i < 5 / FRAME; i++) {
        step();
        const turn = angle(look, simulation.rig.backward);
        expect(turn, `${id} ${i}`).toBeLessThan(6);
        look = [...simulation.rig.backward];
      }
    }
  });

  it('goes on from where it is when another stage is picked on the way', async () => {
    visitVoyage(simulation);
    await ready();
    visitVoyage(simulation, 'neighbours');
    const { voyage } = simulation;
    for (let i = 0; i < 2.5 / FRAME; i++) step();
    visitVoyage(simulation, 'stars');
    let before = voyage.shown;
    for (let i = 0; i < 3 / FRAME; i++) {
      step();
      expect(Math.abs(voyage.shown - before)).toBeLessThan(1);
      before = voyage.shown;
    }
    expect(voyage.place.stage.id).toBe('stars');
  });

  it('gives back the date also on the way in', () => {
    const { clock } = simulation;
    clock.set(calendarToTdb(1995, 5, 1));
    const { tdb } = clock;
    visitVoyage(simulation);
    for (let i = 0; i < 60; i++) step();
    // No planet jumps: the date moves by and by.
    expect(clock.tdb).toBeGreaterThan(tdb);
    expect(clock.tdb).toBeLessThan(calendarToTdb(2010, 1, 1));
    focusBody(simulation, 'earth');
    expect(clock.tdb).toBe(tdb);
  });

  it('opens at once from a link', () => {
    showVoyage(simulation, 60);
    step();
    expect(simulation.rig.flying).toBe(false);
    expect(simulation.voyage.shown).toBe(60);
    expect(simulation.voyage.years).toBeCloseTo(yearsAt(60), 6);
  });

  it('moves the galaxies past the Sun, and leaves the space behind', async () => {
    visitVoyage(simulation, 'neighbours');
    await ready();
    const { myr } = simulation.voyage;
    expect(myr).toBeLessThan(-190);
    const center = travellerPlace(simulation, 'milky-way')!;
    // The Sun is at the edge of its circle, whatever moves on.
    expect(length(center) / KPC_KM).toBeGreaterThan(7.5);
    expect(length(center) / KPC_KM).toBeLessThan(10.5);
    expect(length(shiftOfSpace(myr)) / KPC_KM).toBeCloseTo(length(sunMovedBy(myr)), 6);
    // Points of the list move as their carriers do. The scene adds what the Sun has moved.
    const moved = carriersMoved(myr);
    for (const [i, id] of TRAVELLERS.entries()) {
      const seen = sub([0, 0, 0], shiftOf(id, myr), shiftOfSpace(myr));
      expect(distance(seen, moved[i].map((v) => v * MPC_KM) as Vec3) / KPC_KM).toBeLessThan(1e-6);
    }
  });

  it('leaves out what is only known of today around the centre of the Milky Way', async () => {
    visitGalaxy(simulation, 'bubbles');
    await vi.waitFor(() => {
      step();
      expect(galaxyParts(simulation).bubbles).toBeGreaterThan(0.5);
    });
    visitVoyage(simulation);
    await ready();
    const { rig, voyage } = simulation;
    // As close to the centre as somebody can zoom.
    rig.zoom(0.001);
    for (let i = 0; i < 2 / FRAME; i++) step();
    expect(voyage.myr).toBeLessThan(-300);
    const parts = galaxyParts(simulation);
    expect(parts.disc).toBeGreaterThan(0.5);
    expect([parts.core, parts.inner, parts.bubbles, parts.streams]).toEqual([0, 0, 0, 0]);
  });

  it('knows which galaxies go together', async () => {
    void simulation.cosmos.load();
    await vi.waitFor(() => expect(simulation.cosmos.place('ngc-224')).toBeTruthy());
    const galaxies = simulation.cosmos.galaxies!;
    const carriers = new Map(galaxies.map((galaxy) => [galaxy.id, carrierOf(galaxy)]));
    const of = (id: string) => CARRIERS[carriers.get(id)! - 1];
    expect(of('ngc-224')).toBe('andromeda');
    expect(of('ngc-221')).toBe('andromeda');
    expect(of('ngc-598')).toBe('triangulum');
    expect(of('eso056-115')).toBe('lmc');
    expect(of('ngc-292')).toBe('lmc');
    // M81 is outside of our group, and moves almost as it does.
    expect(of('ngc-3031')).toBe('group');
    // Virgo A does not come along.
    expect(carriers.get('ngc-4486')).toBe(0);
    expect(homeOf(simulation, 'andromeda')).not.toBeNull();
  });

  it('gives the clock back, and hands it over to other stories', () => {
    const { clock, voyage } = simulation;
    const { tdb } = clock;
    visitVoyage(simulation, 'planets');
    step();
    expect(voyage.dateBefore).toBe(tdb);
    visitMerger(simulation, 'holes');
    expect(voyage.active).toBe(false);
    expect(clock.tdb).toBeCloseTo(tdb, 6);

    visitVoyage(simulation);
    visitApophis(simulation);
    expect(voyage.active).toBe(false);
    visitVoyage(simulation);
    expect(simulation.apophis.active).toBe(false);
    visitGalaxy(simulation, 'above');
    expect(useSettings.getState().voyage).toBe(false);
    expect(clock.tdb).toBeCloseTo(tdb, 2);
  });

  it('brings everything back to today once it is left', async () => {
    visitVoyage(simulation);
    await ready();
    focusBody(simulation, 'saturn');
    expect(simulation.voyage.myr).toBeLessThan(-400);
    for (let i = 0; i < 6 / FRAME; i++) step();
    expect(simulation.voyage.years).toBe(0);
    expect(shiftOf('lmc', simulation.voyage.myr)).toEqual([0, 0, 0]);
    expect(simulation.rig.focusId).toBe('saturn');
  });

  it('keeps a date that was just chosen', () => {
    visitVoyage(simulation, 'planets');
    step();
    const moment = moments.find(({ id }) => id === 'lunar-eclipse-2029')!;
    visitMoment(simulation, moment);
    expect(simulation.voyage.active).toBe(false);
    expect(Math.abs(simulation.clock.tdb - calendarToTdb(2029, 6, 26))).toBeLessThan(1);
  });

  it('opens from the list, the search and a link', () => {
    const told = () => {
      expect(useSettings.getState().voyage).toBe(true);
      return voyageStory.at(simulation.voyage.seconds).stage.id;
    };
    STORIES.find(({ id }) => id === 'voyage')!.go(simulation);
    expect(told()).toBe('galaxy');
    for (const [words, stage] of [
      ['565 km/s', 'galaxy'],
      ['vortex', 'planets'],
    ]) {
      focusBody(simulation, 'earth');
      search(simulation, words, TODAY)
        .find(({ what }) => what === 'Moving through space')!
        .go(simulation);
      expect(told(), words).toBe(stage);
    }
    focusBody(simulation, 'earth');
    const link = formatView({
      ...{ tdb: 0, focus: 'sun', site: null, distance: 1, yaw: 0, pitch: 0 },
      ...{ motion: null, look: null, trueLength: false, galaxy: false, voyage: 60.4 },
    });
    applyView(simulation, parseView(link));
    expect(told()).toBe('stars');
    expect(simulation.voyage.seconds).toBeCloseTo(60.4, 1);
    expect(simulation.voyage.playing).toBe(false);
  });
});
