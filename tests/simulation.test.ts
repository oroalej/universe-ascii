import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  showOverview,
  visitEarthPast,
  visitEarthYear,
  visitEclipse,
  visitEruptions,
  visitField,
  visitFlyby,
  visitLanding,
  visitLife,
  visitMerger,
  visitMoment,
  visitPlumes,
  visitShower,
  visitShield,
  visitSpiral,
  visitMoonStory,
  visitTide,
  visitWeather,
} from '@/app/actions.ts';
import { advanceEarth, EARTH_KM, EARTH_PLACE, earthView } from '@/app/earthPast.ts';
import { cloudsAt, eruptionView } from '@/app/eruptions.ts';
import { advanceLife } from '@/app/life.ts';
import { heavyLife } from '@/core/stars/otherLives.ts';
import { fieldExtent, fieldStrength, spiralStrength } from '@/app/magnetism.ts';
import { landingMarks, sunAltitude } from '@/app/landings.ts';
import { activeShowers, streamStrengths, upcomingShowers } from '@/app/meteors.ts';
import { upcomingEclipses } from '@/app/eclipseDates.ts';
import { moments } from '@/app/moments.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { guideMerger, MERGER_PLACE, MERGER_VIEWS, mergerView } from '@/app/merger.ts';
import { currentOrbit, orbitalPeriodDays } from '@/app/orbits.ts';
import { activeMoons, enceladusAnomaly, plumeStrength, tritonSunLatitude } from '@/app/plumes.ts';
import { journeyOf, loopOf } from '@/app/ProbePath.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { advanceMoonStory, MOON_PLACE, moonStoryView } from '@/app/moonStory.ts';
import { advanceTides, TIDE_PLACE, tideView } from '@/app/tides.ts';
import { weatherViews } from '@/app/weather.ts';
import { shieldedPlanets, shieldNow, shieldStrength, windView } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { flybys } from '@/core/bodies/stories/flybys.ts';
import { AU_KM } from '@/core/constants.ts';
import { landingById, landingSites, landingsOn } from '@/core/landings/index.ts';
import { lapRate, LENGTH_KM, TIME_SECONDS } from '@/core/gravity/firstWave.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, dot, length, sub } from '@/core/math/vec3.ts';
import { HELIOSPHERE_NOSE } from '@/core/physics/heliosphere.ts';
import { showers } from '@/core/physics/meteors.ts';
import { locateEclipse } from '@/scene/eclipseMark.ts';
import { locateFlare } from '@/scene/flareMark.ts';
import { locateMergerMarks } from '@/scene/mergerMarks.ts';
import { locatePlumeMarks } from '@/scene/plumeMarks.ts';
import { locateMoonStoryMarks } from '@/scene/moonStoryMarks.ts';
import { locateTideMarks } from '@/scene/tideMarks.ts';
import { locateEarthMarks } from '@/scene/earthMarks.ts';
import { useSettings } from '@/state/settings.ts';
import { DAY, IMPACT } from '@/core/earth/impact.ts';
import { earthStory } from '@/core/earth/story.ts';
import { daysAt, moonStory, startOf } from '@/core/moon/story.ts';
import { type TideId, tideStories } from '@/core/tides/index.ts';
import { BROKEN, MARS } from '@/core/tides/tornMoon.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import horizonsPlumes from './fixtures/horizons-moon-plumes.json';

const FRAME = 1 / 60;
/** Files that fail to load, and the number of requests for each file. */
const broken = new Set<string>();
const requests = new Map<string, number>();

beforeEach(() => {
  broken.clear();
  requests.clear();
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    requests.set(file, (requests.get(file) ?? 0) + 1);
    if (broken.has(file)) throw new TypeError('Failed to fetch');
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function start(tdb: number): Promise<Simulation> {
  const simulation = await Simulation.create(tdb);
  simulation.clock.playing = false;
  simulation.tick(FRAME);
  return simulation;
}
const run = (simulation: Simulation, seconds: number) => {
  for (let t = 0; t < seconds; t += FRAME) simulation.tick(FRAME);
};
const separation = (simulation: Simulation, id: string) =>
  distance(simulation.rig.position, simulation.views.get(id)!.position);
const loaded = (simulation: Simulation, id: string) =>
  vi.waitFor(() => {
    simulation.tick(FRAME);
    expect(simulation.store.isWaitingFor(id)).toBe(false);
  });

describe('landing sites', () => {
  const marksNow = (simulation: Simulation) => {
    const { focusId } = useSettings.getState();
    const settings = { satellites: true, focusId, clockRate: 0 };
    simulation.views.updateCamera(simulation.rig.position, 1e-3, settings);
    return landingMarks(simulation);
  };
  /** How far a site is from the middle of the view, as a share of its distance. */
  const offCentre = (simulation: Simulation, id: string) => {
    const mark = marksNow(simulation).find(({ site }) => site.id === id);
    if (!mark) return Infinity;
    const { place } = mark;
    const along = -dot(place, simulation.rig.backward);
    return Math.sqrt(Math.max(0, dot(place, place) - along ** 2)) / along;
  };

  it('are seen from above at the moment of touchdown, and stay there as the body turns', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    for (const id of ['apollo-11', 'curiosity', 'phoenix', 'venera-9', 'huygens']) {
      const site = landingById(id)!;
      visitLanding(simulation, site);
      await vi.waitFor(() => {
        simulation.tick(FRAME);
        expect(simulation.rig.focusId).toBe(site.body);
      });
      run(simulation, 4);
      expect(offCentre(simulation, id), id).toBeLessThan(1e-3);
      expect(formatUtc(simulation.clock.tdb).slice(0, 16)).toContain(site.landed.slice(0, 10));
      simulation.clock.set(simulation.clock.tdb + 0.31);
      run(simulation, 0.1);
      expect(offCentre(simulation, id), id).toBeLessThan(1e-3);
    }
  });

  it('appear once something has landed, on the near side only', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    simulation.navigator.flyTo('moon', {}, true);
    simulation.tick(FRAME);
    const all = landingsOn('moon').length;
    const seen = () => marksNow(simulation).filter(({ site }) => site.body === 'moon').length;
    expect(seen()).toBeGreaterThan(0);
    expect(seen()).toBeLessThan(all);
    simulation.clock.set(calendarToTdb(1965, 1, 1));
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(formatUtc(simulation.snapshot.tdb).slice(0, 4)).toBe('1965');
    });
    expect(seen()).toBe(0);
  });

  it('are left behind by a trip to a body, and kept by a link', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    visitLanding(simulation, landingById('apollo-17')!, 'now');
    run(simulation, 4);
    expect(formatUtc(simulation.clock.tdb).slice(0, 10)).toBe('2026-12-22');
    expect(sunAltitude(simulation, landingById('apollo-17')!)).not.toBeNull();
    const { rig, clock } = simulation;
    const { focusId, siteId } = useSettings.getState();
    expect([focusId, siteId]).toEqual(['moon', 'apollo-17']);
    const link = formatView({
      ...{ tdb: clock.tdb, focus: focusId, site: siteId, motion: null },
      ...{ trueLength: false, galaxy: false },
      ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
    });
    focusBody(simulation, 'mars');
    run(simulation, 3);
    expect(useSettings.getState().siteId).toBeNull();
    expect(rig.up[2]).toBeCloseTo(1, 3);

    applyView(simulation, parseView(link));
    simulation.tick(FRAME);
    expect(useSettings.getState().siteId).toBe('apollo-17');
    expect(offCentre(simulation, 'apollo-17')).toBeLessThan(2e-3);
  });

  it('are on dates and bodies that the app can show', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    for (const site of landingSites.filter(({ body }) => ['eros', 'titan'].includes(body))) {
      visitLanding(simulation, site);
      await vi.waitFor(() => {
        simulation.tick(FRAME);
        expect(simulation.views.get(site.body)?.available).toBe(true);
      });
    }
  });
});

describe('camera flights', () => {
  it('continue smoothly when another trip interrupts them', async () => {
    const simulation = await start(calendarToTdb(2026, 1, 1));
    for (const next of ['neptune', 'mars', 'mars']) {
      const before = [...simulation.rig.position] as [number, number, number];
      simulation.navigator.flyTo(next);
      simulation.tick(1e-6);
      expect(distance(before, simulation.rig.position) / AU_KM).toBeLessThan(0.01);
      run(simulation, 0.7);
    }
    run(simulation, 3);
    expect(separation(simulation, 'mars')).toBeCloseTo(simulation.rig.distance, 0);
  });

  it('never pass through a planet', async () => {
    const simulation = await start(calendarToTdb(2026, 1, 1));
    for (const [moon, planet] of [
      ['phobos', 'mars'],
      ['mimas', 'saturn'],
      ['io', 'jupiter'],
    ]) {
      const radius = bodyById(planet)!.radius.equatorial;
      for (let i = 0; i < 8; i++) {
        simulation.clock.set(calendarToTdb(2026, 1, 1) + i * 3.37);
        simulation.navigator.flyTo(moon, {}, true);
        simulation.tick(FRAME);
        simulation.navigator.flyTo(planet);
        for (let t = 0; t < 2.4; t += FRAME) {
          simulation.tick(FRAME);
          expect(separation(simulation, planet)).toBeGreaterThan(radius);
        }
      }
    }
  });

  it('ride along with a satellite, with the ground below', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    simulation.navigator.flyTo('iss', {}, true);
    const above = () => {
      const { up, position } = simulation.rig;
      const earth = simulation.views.get('earth')!.position;
      const height = distance(position, earth);
      return position.reduce((sum, value, i) => sum + ((value - earth[i]) / height) * up[i], 0);
    };
    // A quarter of an orbit at a time.
    for (let i = 0; i < 4; i++) {
      simulation.clock.set(simulation.clock.tdb + 23 / 1440);
      run(simulation, 1);
      expect(above()).toBeGreaterThan(0.999);
      expect(separation(simulation, 'iss')).toBeLessThan(1);
    }
    // Back at a planet, north is up again.
    simulation.navigator.flyTo('mars', {}, true);
    simulation.tick(FRAME);
    expect(simulation.rig.up[2]).toBeCloseTo(1, 6);
  });

  it('wait at the Earth for a satellite that is not there on the date', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    simulation.navigator.flyTo('iss', {}, true);
    simulation.clock.set(calendarToTdb(1998, 1, 1));
    // The positions of the planets for that year have to load first.
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe('earth');
    });
    simulation.clock.set(calendarToTdb(2001, 1, 1));
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe('iss');
    });
  });

  it('travel with a probe, and wait at the Sun until it is launched', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    await loaded(simulation, 'voyager-1');
    simulation.navigator.flyTo('voyager-1', {}, true);
    simulation.clock.playing = true;
    simulation.clock.setRate(86_400);
    run(simulation, 2);
    expect(separation(simulation, 'voyager-1')).toBeLessThan(0.1);
    expect(simulation.rig.up[2]).toBeCloseTo(1, 6);

    simulation.clock.playing = false;
    simulation.clock.set(calendarToTdb(1977, 1, 1));
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe('sun');
    });
    simulation.clock.set(calendarToTdb(1978, 1, 1));
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe('voyager-1');
    });
  });

  it('never dip into the Earth on the way to a satellite', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    for (const id of ['earth', 'iss', 'goes-19', 'hubble', 'tiangong', 'lageos-1', 'moon', 'iss']) {
      const { radius } = bodyById('earth')!;
      simulation.navigator.flyTo(id);
      for (let t = 0; t < 3; t += FRAME) {
        simulation.tick(FRAME);
        expect(separation(simulation, 'earth'), id).toBeGreaterThan(radius.equatorial);
      }
    }
  });

  it('wait for a body without a position, then set off', async () => {
    const simulation = await start(calendarToTdb(1900, 1, 1));
    await loaded(simulation, 'apophis');
    const { distance: before } = simulation.rig;
    focusBody(simulation, 'apophis');
    run(simulation, 3);
    expect(simulation.rig.focusId).toBe('sun');
    expect(simulation.rig.distance).toBeCloseTo(before, 0);

    simulation.clock.set(calendarToTdb(2020, 1, 1));
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe('apophis');
    });
  });
});

describe('views of the solar wind', () => {
  afterEach(() => useSettings.setState(useSettings.getInitialState()));
  /** What the scene does every frame before it draws. */
  const look = ({ views, rig }: Simulation) =>
    views.updateCamera(rig.position, 1e-3, {
      ...{ satellites: true, focusId: rig.focusId, clockRate: 0 },
    });

  it('show the whole heliosphere from its side, whatever was switched off', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    useSettings.getState().setToggle('solarWind', false);
    showOverview(simulation, 'heliosphere');
    run(simulation, 4);
    look(simulation);
    expect(useSettings.getState().toggles.solarWind).toBe(true);
    expect(windView(simulation, true)).toMatchObject({ inner: 0, heliosphere: 1, shield: 0 });
    const [x, y, z] = simulation.rig.backward;
    const across = x * HELIOSPHERE_NOSE[0] + y * HELIOSPHERE_NOSE[1] + z * HELIOSPHERE_NOSE[2];
    expect(Math.abs(across)).toBeLessThan(0.1);
  });

  it('show the shield of the Earth without the wind between the planets', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    visitShield(simulation, 'earth');
    run(simulation, 4);
    look(simulation);
    expect(simulation.rig.focusId).toBe('earth');
    expect(windView(simulation, true)).toMatchObject({ inner: 0, outer: 0, shield: 1 });
    expect(windView(simulation, false).shield).toBe(0);
  });

  it.each(shieldedPlanets)('show the shield of %s, and let it move', async (id) => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    visitShield(simulation, id);
    run(simulation, 4);
    look(simulation);
    expect(windView(simulation, true)).toMatchObject({ near: id, shield: 1 });
    const before = shieldNow(simulation, id)!;
    run(simulation, 3);
    const after = shieldNow(simulation, id)!;
    // Only the Sun's cycle and the orbit move the shocks of Venus and Mars.
    if (before.edge) expect(after.edge!.nose / before.edge.nose).not.toBeCloseTo(1, 3);
    expect(after.shock).not.toBe(before.shock);
  });

  it.each(['jupiter', 'saturn', 'mars'] as const)(
    'leave the shield out of close-ups of the storms on %s, but can go on to it',
    async (body) => {
      const simulation = await start(calendarToTdb(2026, 12, 22));
      visitWeather(
        simulation,
        weatherViews.find((view) => view.body === body)!,
      );
      // Some are on another date, for which the positions have to load.
      await vi.waitFor(() => {
        simulation.tick(FRAME);
        expect(simulation.rig.focusId).toBe(body);
      });
      run(simulation, 4);
      look(simulation);
      expect(windView(simulation, true).shield).toBe(0);
      visitShield(simulation, body);
      run(simulation, 4);
      look(simulation);
      expect(useSettings.getState().weatherId).toBeNull();
      expect(windView(simulation, true)).toMatchObject({ near: body, shield: 1 });
    },
  );

  it('show the whole field of the Sun and of every planet', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    for (const id of ['sun', ...shieldedPlanets]) {
      useSettings.getState().setToggle('magnetism', false);
      visitField(simulation, id);
      run(simulation, 4);
      look(simulation);
      expect(simulation.rig.focusId).toBe(id);
      expect(useSettings.getState().toggles.magnetism).toBe(true);
      expect(fieldStrength(simulation, { id, ...fieldExtent(id) }), id).toBeGreaterThan(0.9);
    }
  });

  it('show the spiral of the Sun only when asked for, and one planet’s edge at a time', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    expect(useSettings.getState().spiral).toBe(false);
    visitSpiral(simulation);
    run(simulation, 4);
    look(simulation);
    expect(useSettings.getState().spiral).toBe(true);
    expect(spiralStrength(simulation)).toBeGreaterThan(0.9);
    expect(shieldedPlanets.filter((id) => shieldStrength(simulation, id) > 0)).toEqual([]);
    focusBody(simulation, 'mars');
    expect(useSettings.getState().spiral).toBe(false);
  });

  it('draw paths that pass exactly through their probe', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    for (const [id, pathOf] of [
      ['voyager-2', journeyOf],
      ['jwst', loopOf],
    ] as const) {
      await loaded(simulation, id);
      const path = pathOf(simulation, id)!;
      path.update();
      const now = path.ages.indexOf(0);
      const { local } = simulation.views.get(id)!;
      sub(local, simulation.views.get(id)!.position, simulation.rig.position);
      for (let axis = 0; axis < 3; axis++) {
        expect(path.positions[now * 3 + axis] / local[axis]).toBeCloseTo(1, 6);
      }
      // Its neighbours on the line are close by, in the past and ahead.
      expect(path.ages[now - 1]).toBeGreaterThan(0);
      expect(path.ages[now + 1]).toBeLessThan(0);
    }
  });
});

describe('flybys', () => {
  it('keep the planet behind the probe, and stay like that in a link', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    const flyby = flybys.find(({ probe, body }) => probe === 'voyager-2' && body === 'neptune')!;
    visitFlyby(simulation, flyby);
    expect(useSettings.getState().focusId).toBe('voyager-2');
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^1989-08-25/);
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe('voyager-2');
    });
    run(simulation, 9);

    const { rig, snapshot, clock } = simulation;
    const toNeptune = () => {
      const way = sub(
        [0, 0, 0],
        snapshot.get('neptune')!.position,
        snapshot.get('voyager-2')!.position,
      );
      return apply([0, 0, 0], ICRF_TO_ECLIPTIC, way);
    };
    const inFront = () => -dot(rig.backward, toNeptune()) / length(toNeptune());
    for (const hours of [-1, 0, 2]) {
      clock.set(flyby.tdb + hours / 24);
      run(simulation, 0.1);
      expect(inFront(), `after ${hours} hours`).toBeGreaterThan(0.95);
    }

    const before = [...rig.backward];
    const { yaw, pitch } = simulation.navigator.sharedAngles;
    const link = formatView({
      tdb: clock.tdb,
      focus: 'voyager-2',
      site: null,
      distance: rig.distance,
      yaw,
      pitch,
      motion: null,
      trueLength: false,
      galaxy: false,
    });
    applyView(simulation, parseView(link));
    simulation.rig.backward.forEach((x, i) => expect(x).toBeCloseTo(before[i], 2));
  });
});

describe('dates and loading', () => {
  it('ends at the last moment someone asked for', async () => {
    const simulation = await start(calendarToTdb(2026, 1, 1));
    visitMoment(
      simulation,
      moments.find((m) => m.id === 'halley-1986')!,
    );
    visitMoment(
      simulation,
      moments.find((m) => m.id === 'lunar-eclipse-2029')!,
    );
    simulation.clock.playing = false;
    await vi.waitFor(() => {
      simulation.store.prefetch(calendarToTdb(1985, 11, 20));
      expect(simulation.store.hasPlanets(calendarToTdb(1985, 11, 20))).toBe(true);
      expect(simulation.store.hasPlanets(simulation.clock.tdb)).toBe(true);
    });
    run(simulation, 3);
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^2029-06-26/);
    expect(simulation.rig.focusId).toBe('moon');
  });

  it('asks again for an orbit that failed to load', async () => {
    broken.add('ephemeris/halley.bin');
    const simulation = await start(calendarToTdb(2026, 1, 1));
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    run(simulation, 1);
    expect(requests.get('ephemeris/halley.bin')).toBe(1);

    broken.clear();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10_000);
    await loaded(simulation, 'halley');
    expect(requests.get('ephemeris/halley.bin')).toBe(2);
    expect(simulation.snapshot.get('halley')).toBeDefined();
  });

  it('never shows a date before 1800', async () => {
    const simulation = await start(calendarToTdb(1700, 1, 1));
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^1800-01-01/);
  });
});

describe('orbital periods', () => {
  const periodOf = (simulation: Simulation, id: string) => {
    const body = bodyById(id)!;
    return orbitalPeriodDays(body, currentOrbit(simulation, body)!);
  };

  it('match the published sidereal periods of moons', async () => {
    const simulation = await start(calendarToTdb(2026, 1, 1));
    // Days, JPL planetary satellite mean elements.
    for (const [id, days] of [
      ['moon', 27.3217],
      ['mimas', 0.9424],
      ['callisto', 16.689],
      ['triton', 5.8769],
    ] as const) {
      expect(periodOf(simulation, id) / days, id).toBeCloseTo(1, 4);
    }
  });

  it('do not swing with the wobble of the Sun', async () => {
    const simulation = await start(calendarToTdb(2006, 1, 1));
    await loaded(simulation, 'sedna');
    const spread = (id: string) => {
      const periods = [0, 3, 6, 9, 12].map((years) => {
        simulation.clock.set(calendarToTdb(2006 + years, 1, 1));
        simulation.tick(FRAME);
        return periodOf(simulation, id);
      });
      return Math.max(...periods) / Math.min(...periods) - 1;
    };
    expect(spread('sedna')).toBeLessThan(0.01);
    expect(spread('neptune')).toBeLessThan(0.002);
  });
});

describe('meteor showers', () => {
  const december = calendarToTdb(2026, 12, 14, 12);

  it('show the streams near the Earth from above the inner planets only', async () => {
    const simulation = await start(december);
    showOverview(simulation, 'inner');
    for (let i = 0; i < 400; i++) simulation.tick(FRAME);
    const strengths = streamStrengths(simulation, true);
    const strong = showers.filter((_, index) => strengths[index] > 0.5).map(({ id }) => id);
    expect(strong).toContain('geminids');
    expect(strong).not.toContain('perseids');
    expect(streamStrengths(simulation, false).every((value) => value === 0)).toBe(true);
    focusBody(simulation, 'earth');
    for (let i = 0; i < 400; i++) simulation.tick(FRAME);
    expect(streamStrengths(simulation, true).every((value) => value === 0)).toBe(true);
  });

  it('take you to the night side of the Earth at the peak', async () => {
    const simulation = await start(december);
    const next = upcomingShowers(december)[0];
    visitShower(simulation, next);
    for (let i = 0; i < 400; i++) simulation.tick(FRAME);
    await vi.waitFor(() => expect(simulation.rig.focusId).toBe('earth'));
    expect(activeShowers(simulation.snapshot.tdb).map(({ shower }) => shower.id)).toContain(
      next.shower.id,
    );
    const [earth, sun] = ['earth', 'sun'].map((id) => simulation.views.get(id)!.position);
    const toCamera = sub([0, 0, 0], simulation.rig.position, earth);
    const toSun = sub([0, 0, 0], sun, earth);
    expect(dot(toCamera, toSun)).toBeLessThan(0);
  });
});

describe('solar eclipses', () => {
  it('start just before the shadow arrives, with the path in view', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    for (const { id, tdb } of upcomingEclipses(simulation.clock.tdb)) {
      visitEclipse(simulation, tdb);
      await vi.waitFor(() => {
        simulation.tick(FRAME);
        const lead = (simulation.eclipses.at(simulation.clock.tdb)?.greatest ?? 0) - tdb;
        expect(Math.abs(lead), id).toBeLessThan(0.001);
      });
      simulation.clock.playing = false;
      const { eclipses, clock, rig, views } = simulation;
      const path = eclipses.pathOf(eclipses.at(clock.tdb)!)!;
      expect((path.start - clock.tdb) * 1440, id).toBeGreaterThan(15);
      expect((path.start - clock.tdb) * 1440, id).toBeLessThan(21);
      for (let i = 0; i < 400; i++) simulation.tick(FRAME);
      expect(rig.focusId).toBe('earth');

      // The middle of the shadow is on the near side, except near sunrise and sunset.
      const { times } = path.center;
      for (const time of times.filter((_, i) => i % 10 === 5 && i > 10 && i < 110)) {
        clock.set(time);
        simulation.tick(FRAME);
        const earth = views.get('earth')!;
        const { local, position } = earth;
        sub(local, position, rig.position);
        earth.pixels = 100;
        expect(locateEclipse(simulation), `${id} ${formatUtc(time)}`).not.toBeNull();
      }
    }
  });

  it('go back to 1919', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    visitMoment(
      simulation,
      moments.find((moment) => moment.eclipse)!,
    );
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.eclipses.at(simulation.clock.tdb)?.type).toBe('total');
    });
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^1919-05-29/);
  });

  it('are left out between new moons', async () => {
    const simulation = await start(calendarToTdb(2027, 8, 10));
    expect(simulation.eclipses.at(simulation.clock.tdb)).toBeNull();
    expect(locateEclipse(simulation)).toBeNull();
  });
});

describe('plasma bursts', () => {
  it('are visited just before the next one leaves, over the edge of the Sun', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22, 10));
    const before = simulation.clock.tdb;
    visitEruptions(simulation);
    expect(useSettings.getState().eruptions).toBe(true);
    expect(simulation.clock.tdb).toBeGreaterThan(before);
    expect(simulation.clock.tdb - before).toBeLessThan(2.5);
    // At ten minutes a second, twelve seconds later.
    run(simulation, 12);
    const [cloud] = cloudsAt(simulation.clock.tdb);
    expect(cloud.distance).toBeGreaterThan(1.05 * 695_700);
    expect(cloud.distance).toBeLessThan(6 * 695_700);
    expect(eruptionView(simulation, true)).toEqual({ prominences: 1, flares: 1, clouds: 1 });
    focusBody(simulation, 'sun');
    expect(useSettings.getState().eruptions).toBe(false);
  });

  it('name the strongest flare in view, and stay out of the picture elsewhere', async () => {
    const simulation = await start(calendarToTdb(2024, 5, 11, 0, 30));
    const placeViews = () =>
      simulation.views.updateCamera(simulation.rig.position, 1e-3, {
        satellites: false,
        focusId: useSettings.getState().focusId,
        clockRate: 0,
      });
    visitEruptions(simulation);
    run(simulation, 5);
    placeViews();
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^2024-05-11 01:/);
    expect(locateFlare(simulation)?.name).toBe('X5.8 flare');
    expect(eruptionView(simulation, false).clouds).toBe(0);
    focusBody(simulation, 'earth');
    run(simulation, 4);
    placeViews();
    expect(eruptionView(simulation, true)).toEqual({ prominences: 0, flares: 0, clouds: 0 });
    expect(locateFlare(simulation)).toBeNull();
  });
});

describe('plumes on moons', () => {
  const placeViews = (simulation: Simulation) =>
    simulation.views.updateCamera(simulation.rig.position, 1e-3, {
      satellites: false,
      focusId: useSettings.getState().focusId,
      clockRate: 0,
    });
  const arrived = async (simulation: Simulation, id: string) => {
    await vi.waitFor(() => {
      simulation.tick(FRAME);
      expect(simulation.rig.focusId).toBe(id);
    });
    run(simulation, 9);
    placeViews(simulation);
  };

  it('of Enceladus are strongest when JPL Horizons has it farthest from Saturn', async () => {
    const dateOf = ([year, month, day, hour, minute]: number[]) =>
      calendarToTdb(year, month, day, hour, minute);
    for (const { closest, farthest } of horizonsPlumes.enceladus) {
      const simulation = await start(dateOf(closest));
      await loaded(simulation, 'enceladus');
      const degrees = (tdb: number) => (enceladusAnomaly(simulation, tdb) * 180) / Math.PI;
      // Ten degrees are an hour. The distance hardly changes then.
      expect(Math.abs(((degrees(dateOf(closest)) + 180) % 360) - 180)).toBeLessThan(10);
      expect(Math.abs(degrees(dateOf(farthest)) - 180)).toBeLessThan(10);
    }
  });

  it('are in view and named after a visit, and too small to see from elsewhere', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22, 12));
    for (const id of activeMoons) {
      visitPlumes(simulation, id);
      expect(useSettings.getState().focusId).toBe(id);
      expect(useSettings.getState().eruptions).toBe(true);
      await arrived(simulation, id);
      expect(plumeStrength(simulation, id)).toBe(1);
      const names = [...locatePlumeMarks(simulation, true).keys()];
      if (id === 'io') expect(names.length).toBeGreaterThan(2);
      if (id === 'triton') expect(names).toEqual(['plume-mahilani', 'plume-hili']);
      expect(locatePlumeMarks(simulation, false).size).toBe(0);
    }
    // Triton is shown on the day that Voyager 2 flew past.
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^1989-08-25/);
    expect(tritonSunLatitude(simulation)).toBeCloseTo(-45.4, 1);
    focusBody(simulation, 'earth');
    expect(useSettings.getState().eruptions).toBe(false);
    await arrived(simulation, 'earth');
    for (const id of activeMoons) expect(plumeStrength(simulation, id)).toBe(0);
  });

  it('stand over the edge of Io in the view of a past event', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    visitMoment(
      simulation,
      moments.find(({ id }) => id === 'tvashtar-2007')!,
    );
    await arrived(simulation, 'io');
    expect(formatUtc(simulation.clock.tdb)).toMatch(/^2007-03-01/);
    const tvashtar = locatePlumeMarks(simulation, true).get('plume-tvashtar')!;
    const { local } = simulation.views.get('io')!;
    const along = dot(tvashtar, local) / dot(local, local);
    const aside = distance(tvashtar, local.map((value) => value * along) as typeof tvashtar);
    expect(aside).toBeGreaterThan(bodyById('io')!.radius.mean);
  });
});

describe('the colliding black holes', () => {
  it('are reached from the Earth without losing the last kilometres to rounding', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    simulation.navigator.flyTo('earth', {}, true);
    simulation.tick(FRAME);
    const { tdb } = simulation.clock;
    visitMerger(simulation, 'holes');
    expect(mergerView(simulation)).toBeNull();
    let last = Infinity;
    while (simulation.rig.flying) {
      simulation.tick(FRAME);
      const view = mergerView(simulation);
      if (!view) continue;
      const away = length(view.offset);
      expect(away).toBeLessThan(last * 1.0001);
      expect(last / away === Infinity || last / away < 2.5).toBe(true);
      last = away;
    }
    run(simulation, 1);
    const { offset, strength } = mergerView(simulation)!;
    const wanted = simulation.fitDistance(MERGER_VIEWS.holes.distance);
    expect(length(offset) / wanted).toBeCloseTo(1, 3);
    expect(strength).toBe(1);
    // Nothing of the Galaxy is left around them, and the clock of the solar system was left alone.
    expect(Object.values(galaxyParts(simulation)).every((part) => !part)).toBe(true);
    expect(simulation.clock.tdb - tdb).toBeLessThan(1);
  });

  it('carry names, first two and then one', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    const { mergerTime } = simulation;
    visitMerger(simulation, 'holes');
    while (simulation.rig.flying) simulation.tick(FRAME);
    const names = (seconds: number) => {
      mergerTime.set(seconds);
      return locateMergerMarks(simulation, true).map(({ id }) => id);
    };
    expect(names(-0.1)).toEqual(['merger-heavier', 'merger-lighter']);
    const [heavier, lighter] = locateMergerMarks(simulation, true);
    expect(distance(heavier.at, lighter.at) / LENGTH_KM).toBeCloseTo(8.46, 1);
    expect(names(-0.002)).toEqual(['merger-touching']);
    expect(names(0.01)).toEqual(['merger-final']);
    expect(locateMergerMarks(simulation, false)).toEqual([]);
  });

  it('slow down towards the crash, and start over', async () => {
    const { mergerTime } = await start(calendarToTdb(2026, 12, 22));
    mergerTime.now();
    mergerTime.active = true;
    const first = mergerTime.seconds;
    const pace = (seconds: number) => {
      mergerTime.set(seconds);
      return mergerTime.pace;
    };
    // No lap is over in less than half a second.
    for (let seconds = first; seconds < 0; seconds += 0.001) {
      const laps = (lapRate(seconds / TIME_SECONDS) / TIME_SECONDS) * pace(seconds);
      expect(laps).toBeGreaterThan(0.2);
      expect(laps).toBeLessThan(2);
    }
    expect(pace(0)).toBeCloseTo(1 / 200, 6);
    mergerTime.setRate(1);
    expect(pace(0)).toBe(1);
    mergerTime.now();
    mergerTime.setRate(1 / 20);
    let realSeconds = 0;
    do {
      mergerTime.advance(FRAME);
      realSeconds += FRAME;
    } while (mergerTime.seconds !== first && realSeconds < 60);
    expect(realSeconds).toBeGreaterThan(15);
    expect(realSeconds).toBeLessThan(30);
  });

  it('move the camera along with the waves, until someone takes over', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    const { rig, mergerTime } = simulation;
    visitMerger(simulation, 'holes');
    const follow = (seconds: number) => {
      mergerTime.set(seconds);
      for (let i = 0; i < 90; i++) {
        guideMerger(simulation, FRAME);
        simulation.tick(FRAME);
      }
      return rig.distance;
    };
    while (rig.flying) simulation.tick(FRAME);
    const close = follow(0);
    expect(mergerView(simulation)!.sheet).toBe(0);
    expect(follow(0.05)).toBeGreaterThan(4 * close);
    expect(mergerView(simulation)!.sheet).toBe(1);
    expect(follow(0.2)).toBeLessThan(2 * close);
    rig.zoom(1.1);
    const own = follow(0);
    expect(follow(0.05)).toBeCloseTo(own, 0);
    // The view of the waves, and a link to an exact view, stay where they are.
    visitMerger(simulation, 'waves');
    expect(rig.guided).toBe(false);
    applyView(simulation, parseView('#view=black-holes&d=9000'));
    expect(rig.guided).toBe(false);
    applyView(simulation, parseView('#view=black-holes'));
    expect(rig.guided).toBe(true);
  });

  it('make way for the life of the Sun, and the other way round', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    visitLife(simulation);
    visitMerger(simulation, 'holes');
    expect(useSettings.getState()).toMatchObject({ merger: true, life: false });
    while (simulation.rig.flying) simulation.tick(FRAME);
    expect(mergerView(simulation)?.strength).toBe(1);
    visitLife(simulation);
    expect(useSettings.getState()).toMatchObject({ merger: false, life: true });
    expect(simulation.rig.guided).toBe(false);
    while (simulation.rig.flying) simulation.tick(FRAME);
    expect(mergerView(simulation)).toBeNull();
    expect(simulation.rig.focusId).toBe('sun');
  });

  it('do not let the explosion of a star pass while the camera is on its way there', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    const { rig, life } = simulation;
    visitMerger(simulation, 'holes');
    while (rig.flying) simulation.tick(FRAME);
    visitLife(simulation, heavyLife, heavyLife.collapse!);
    const { seconds } = life;
    const step = () => {
      advanceLife(simulation, FRAME);
      simulation.tick(FRAME);
    };
    step();
    while (rig.flying) step();
    expect(life.seconds).toBe(seconds);
    step();
    expect(life.seconds).toBeGreaterThan(seconds);
  });

  it('are kept by a link, and left behind by a trip to a body', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 22));
    applyView(simulation, parseView('#view=black-holes&seconds=-0.03'));
    simulation.tick(FRAME);
    expect(simulation.rig.focusId).toBe(MERGER_PLACE);
    expect(simulation.mergerTime.seconds).toBeCloseTo(-0.03, 6);
    expect(useSettings.getState().merger).toBe(true);
    const { rig, clock, mergerTime } = simulation;
    const link = formatView({
      ...{ tdb: clock.tdb, focus: 'sun', site: null, motion: null },
      ...{ trueLength: false, galaxy: false, mergerSeconds: mergerTime.seconds },
      ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
    });
    expect(parseView(link)).toMatchObject({ merger: true, seconds: -0.03 });
    focusBody(simulation, 'mars');
    expect(useSettings.getState().merger).toBe(false);
    run(simulation, 9);
    expect(mergerView(simulation)).toBeNull();
    expect(rig.focusId).toBe('mars');
    expect(rig.distance).toBeLessThan(1e5);
  });
});

describe('what tides tear apart', () => {
  const step = (simulation: Simulation) => {
    advanceTides(simulation, FRAME);
    simulation.tick(FRAME);
  };

  it.each(['star', 'moon'] as const)('%s: plays to its end without a jump', async (id) => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const { rig, tides, clock } = simulation;
    const { tdb } = clock;
    visitTide(simulation, id);
    const from = tides.seconds;
    step(simulation);
    while (rig.flying) step(simulation);
    // The story waits for the camera.
    expect(tides.seconds).toBeCloseTo(from, 6);
    expect(rig.focusId).toBe(TIDE_PLACE);
    let last = length(tideView(simulation, 0.01)!.middle);
    while (tides.seconds < tideStories[id].seconds - 0.1) {
      step(simulation);
      const { middle } = tideView(simulation, 0.01)!;
      const away = length(middle);
      expect(Math.max(away / last, last / away)).toBeLessThan(1.12);
      // Never inside Mars or in the hole.
      expect(away).toBeGreaterThan(id === 'moon' ? MARS.radius : 1.2e6);
      last = away;
    }
    // The clock of the solar system was left alone.
    expect(clock.tdb - tdb).toBeLessThan(0.01);
  });

  it('carries the names of what is there', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const names = (id: TideId, day: number) => {
      applyView(simulation, parseView(`#view=torn-${id}&day=${day}`));
      step(simulation);
      // As the scene does before it draws.
      simulation.tideView = tideView(simulation, 0.002);
      return locateTideMarks(simulation, true).map((mark) => mark.id);
    };
    expect(names('star', -0.1)).toEqual(['tide-star', 'tide-hole']);
    expect(names('star', 5)).toEqual(
      expect.arrayContaining(['tide-escapes', 'tide-returns', 'tide-left']),
    );
    expect(names('star', 1556)).toContain('tide-visitor');
    const { moon } = tideStories;
    expect(names('moon', moon.momentAt(3))).toEqual(['tide-phobos']);
    expect(names('moon', moon.momentAt(12))).toEqual(['tide-phobos', 'tide-mars', 'tide-limit']);
    expect(names('moon', 0.2)).toEqual(['tide-inwards', 'tide-outwards']);
    expect(names('moon', 1e9)).toContain('tide-ring');
    expect(names('moon', moon.momentAt(84))).toContain('tide-rain');
    focusBody(simulation, 'mars');
    run(simulation, 9);
    expect(tideView(simulation, 0.002)).toBeNull();
  });

  it('is kept by a link, and makes way for other stories', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const { rig, clock, tides } = simulation;
    applyView(simulation, parseView('#view=torn-moon&day=0.3'));
    expect(tides.playing).toBe(false);
    expect(tides.moment).toBeCloseTo(0.3, 4);
    const link = formatView({
      ...{ tdb: clock.tdb, focus: 'sun', site: null, motion: null },
      ...{ trueLength: false, galaxy: false, tide: { id: 'moon', day: tides.moment } },
      ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
    });
    const { tide } = parseView(link);
    expect(tide?.id).toBe('moon');
    expect(tide?.day).toBeCloseTo(0.3, 3);
    visitTide(simulation, 'star');
    expect(useSettings.getState()).toMatchObject({ tide: 'star' });
    visitMerger(simulation, 'holes');
    expect(useSettings.getState()).toMatchObject({ tide: null, merger: true });
    visitTide(simulation, 'moon', tideStories.moon.secondsAt(BROKEN.endDays));
    expect(useSettings.getState()).toMatchObject({ tide: 'moon', merger: false });
    // An unknown day shows the start.
    applyView(simulation, parseView('#view=torn-star&day=soon'));
    expect(tides.seconds).toBeCloseTo(0, 6);
  });
});

describe('the story of the Moon', () => {
  const step = (simulation: Simulation) => {
    advanceMoonStory(simulation, FRAME);
    simulation.tick(FRAME);
  };
  const see = (simulation: Simulation) => (simulation.moonView = moonStoryView(simulation, 0.002))!;

  it('plays to its end without a jump', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const { rig, moonTime, clock } = simulation;
    const { tdb } = clock;
    visitMoonStory(simulation);
    const from = moonTime.seconds;
    step(simulation);
    while (rig.flying) step(simulation);
    // The story waits for the camera.
    expect(moonTime.seconds).toBeCloseTo(from, 6);
    expect(rig.focusId).toBe(MOON_PLACE);
    let last = length(see(simulation).earth);
    while (moonTime.seconds < moonStory.seconds - 0.1) {
      step(simulation);
      const { earth, moon, seconds } = see(simulation);
      const away = length(earth);
      expect(Math.max(away / last, last / away), `at ${seconds}`).toBeLessThan(1.12);
      // Never inside the Earth or the Moon.
      expect(away).toBeGreaterThan(7500);
      if (seconds > startOf('molten')) expect(length(moon)).toBeGreaterThan(2000);
      last = away;
    }
    expect(clock.tdb - tdb).toBeLessThan(0.02);
  });

  it('carries the names of what is there', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const names = (second: number) => {
      const day = moonStory.momentAt(second);
      applyView(simulation, parseView(`#view=moon-story&day=${day}`));
      step(simulation);
      while (simulation.rig.flying) step(simulation);
      for (let i = 0; i < 200; i++) step(simulation);
      see(simulation);
      return locateMoonStoryMarks(simulation, true).map(({ id }) => id.replace('moon-story-', ''));
    };
    expect(names(2)).toEqual(['theia', 'young-earth']);
    expect(names(moonStory.secondsAt(3 / 24))).toEqual(['arm', 'young-earth']);
    expect(names(startOf('gathering') + 5)).toEqual(['earth', 'roche']);
    expect(names(moonStory.secondsAt(daysAt(4.25e9)) + 0.6)).toContain('basin-0');
    expect(names(startOf('drifting') - 1)).toContain('imbrium');
    expect(names(startOf('today') - 6)).toEqual(
      expect.arrayContaining(['large-earth', 'large-moon', 'moodies', 'joffre']),
    );
    expect(names(startOf('today') + 5)).toEqual(expect.arrayContaining(['tycho', 'copernicus']));
    expect(names(startOf('today') + 18)).toEqual(['earth', 'moon', 'bulge', 'pull']);
    expect(names(moonStory.seconds - 1)).toEqual(expect.arrayContaining(['shadow', 'half', 'tip']));
    focusBody(simulation, 'mars');
    run(simulation, 9);
    expect(moonStoryView(simulation, 0.002)).toBeNull();
  });

  it('is kept by a link, and makes way for other stories', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const { rig, clock, moonTime } = simulation;
    applyView(simulation, parseView('#view=moon-story&day=0.3'));
    expect(moonTime.playing).toBe(false);
    expect(moonTime.moment).toBeCloseTo(0.3, 4);
    const link = formatView({
      ...{ tdb: clock.tdb, focus: 'sun', site: null, motion: null },
      ...{ trueLength: false, galaxy: false, moonStory: moonTime.moment },
      ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
    });
    expect(parseView(link).moonStory).toBeCloseTo(0.3, 3);
    visitTide(simulation, 'star');
    expect(useSettings.getState()).toMatchObject({ tide: 'star', moonStory: false });
    visitMoonStory(simulation, startOf('basins'));
    expect(useSettings.getState()).toMatchObject({ tide: null, moonStory: true });
    applyView(simulation, parseView('#view=moon-story&day=soon'));
    expect(moonTime.seconds).toBeCloseTo(0, 6);
  });
});

describe('the Earth through time', () => {
  const step = (simulation: Simulation) => {
    advanceEarth(simulation, FRAME);
    simulation.tick(FRAME);
  };

  it('plays to its end without a jump', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const { rig, earth, clock } = simulation;
    const { tdb } = clock;
    visitEarthPast(simulation);
    const from = earth.seconds;
    step(simulation);
    while (rig.flying) step(simulation);
    // The story waits for the camera.
    expect(earth.seconds).toBeCloseTo(from, 6);
    expect(rig.focusId).toBe(EARTH_PLACE);
    // Twice as fast, or the test takes long.
    earth.setRate(2);
    let last = length(earthView(simulation, 0.01)!.middle) - EARTH_KM;
    while (earth.seconds < earthStory.seconds - 0.1) {
      step(simulation);
      const above = length(earthView(simulation, 0.01)!.middle) - EARTH_KM;
      // Always above the ground, and never closer or further all at once.
      expect(above, `${earth.seconds} s`).toBeGreaterThan(20);
      expect(Math.max(above / last, last / above), `${earth.seconds} s`).toBeLessThan(1.35);
      last = above;
    }
    // The clock of the solar system was left alone.
    expect(clock.tdb - tdb).toBeLessThan(0.02);
  });

  it('carries the names of what is there', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    focusBody(simulation, 'earth');
    const names = (moment: number) => {
      visitEarthYear(simulation, moment);
      simulation.earth.playing = false;
      for (let t = 0; t < 9; t += FRAME) step(simulation);
      return locateEarthMarks(earthView(simulation, 0.002)!).map((mark) => mark.id);
    };
    expect(names(-4560e6)).toContain('earth-itself');
    expect(names(-251.8e6)).toContain('earth-siberian-traps');
    expect(names(IMPACT + 0.2 / 365.25)).toEqual(
      expect.arrayContaining(['earth-crater', 'earth-wave']),
    );
    expect(names(-8000)).toContain('earth-sahara');
    // Under the ice of a snowball there is nothing to name.
    expect(names(-690e6)).toEqual([]);
    focusBody(simulation, 'mars');
    run(simulation, 9);
    expect(earthView(simulation, 0.002)).toBeNull();
  });

  it('is kept by a link, and makes way for other stories', async () => {
    const simulation = await start(calendarToTdb(2026, 12, 23));
    const { rig, clock, earth } = simulation;
    const link = () =>
      formatView({
        ...{ tdb: clock.tdb, focus: 'sun', site: null, motion: null },
        ...{ trueLength: false, galaxy: false, earth: earth.shared },
        ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
      });
    applyView(simulation, parseView('#view=earth-story&years=-300000000'));
    expect(earth.playing).toBe(false);
    expect(earth.moment / -300e6).toBeCloseTo(1, 6);
    expect(parseView(link()).earth!.years / -300e6).toBeCloseTo(1, 6);
    // Years are too coarse for the first days after the impact.
    applyView(simulation, parseView('#view=earth-story&hours=0.5'));
    expect(earth.sinceImpact).toBeCloseTo(1800, 3);
    expect(parseView(link()).earth!.hours).toBeCloseTo(0.5, 5);
    visitTide(simulation, 'star');
    expect(useSettings.getState()).toMatchObject({ tide: 'star', earth: false });
    visitEarthYear(simulation, IMPACT);
    expect(useSettings.getState()).toMatchObject({ tide: null, earth: true });
    expect(Math.abs(earth.sinceImpact)).toBeLessThan(DAY);
    // An unknown year shows the start.
    applyView(simulation, parseView('#view=earth-story&years=long-ago'));
    expect(earth.seconds).toBeCloseTo(0, 6);
  });
});
