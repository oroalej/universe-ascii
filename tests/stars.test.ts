import { PerspectiveCamera } from 'three';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  showStarMap,
  visitLanding,
  visitWeather,
  watchPass,
} from '@/app/actions.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { FarTime } from '@/app/FarTime.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { StarSky } from '@/app/starSky.ts';
import { StarViews } from '@/app/StarViews.ts';
import { weatherById } from '@/app/weather.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { landingSites } from '@/core/landings/index.ts';
import { ECLIPTIC_TO_ICRF, direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { cross, distance, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { allStarPlaces, starMatches, starPlace, stars } from '@/core/stars/catalogue.ts';
import {
  closePasses,
  closestPass,
  DRIFT_LIMIT,
  driftVelocity,
  sidewaysSpeed,
} from '@/core/stars/drift.ts';
import { balanceTemperature, habitableZone, starlight, sunMagnitude } from '@/core/stars/light.ts';
import {
  LIGHT_YEAR_KM,
  offsetInSystem,
  planetEllipse,
  starDistanceKm,
  starPosition,
  systemAxes,
} from '@/core/stars/position.ts';
import { stories } from '@/core/stars/stories.ts';
import { bulkOf, isLocked, isWeighed, transitDepth } from '@/core/stars/worlds.ts';
import { jdToTdb } from '@/core/time/index.ts';
import { StarSystem } from '@/scene/StarSystem.ts';
import { useSettings } from '@/state/settings.ts';
import measured from './fixtures/stars.json' with { type: 'json' };

const place = (id: string) => {
  const found = starPlace(id);
  if (!found) throw new Error(id);
  return found;
};
/** Angle from north through east, and the angle between two directions, on ICRF axes. */
function onSky(from: Vec3, to: Vec3) {
  const [a, b] = [from, to].map((v) => {
    const icrf = apply([0, 0, 0], ECLIPTIC_TO_ICRF, v);
    return normalize(icrf, icrf);
  });
  const east = normalize([0, 0, 0], [-a[1], a[0], 0]);
  const north = cross([0, 0, 0], a, east);
  const gap = sub([0, 0, 0], b, a);
  const angle = Math.atan2(dot(gap, east), dot(gap, north)) / DEG;
  return { separation: (length(gap) / DEG) * 3600, angle: (angle + 360) % 360 };
}
const yearToTdb = (year: number) => (year - 2000) * 365.25;

describe('nearby stars', () => {
  it('have ids of their own', () => {
    const ids = allStarPlaces.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => bodyById(id))).toEqual([]);
    expect(stars.every((star) => star.temperature > 200 && star.radius > 0)).toBe(true);
  });

  it('are at the published distances and directions', () => {
    for (const { id, lightYears, ra, dec } of measured.stars) {
      const { star } = place(id);
      const away = starDistanceKm(star) / LIGHT_YEAR_KM;
      expect(Math.abs(away / lightYears - 1), id).toBeLessThan(0.015);
      const there = starPosition(star, 0);
      const expected = apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec));
      expect(onSky(expected, there).separation, id).toBeLessThan(3);
    }
  });

  it('move across the sky as fast as measured', () => {
    // Barnard's Star is the fastest: 10.39 arcseconds per year.
    const { star } = place('barnards-star');
    const moved = onSky(starPosition(star, 0), starPosition(star, yearToTdb(2100)));
    expect(moved.separation / 100).toBeCloseTo(10.39, 1);
  });

  it('follow the measured orbits of double stars', () => {
    for (const { id, year, separation, angle } of measured.doubles) {
      const tdb = yearToTdb(year);
      const { star } = place(id);
      const center = starPosition(star, tdb);
      const [main, partner] = [id, `${id}-b`].map((name) => {
        const offset = offsetInSystem(place(name), tdb);
        return offset.map((value, i) => value + center[i]) as Vec3;
      });
      const seen = onSky(main, partner);
      expect(Math.abs(seen.separation - separation), `${id} ${year}`).toBeLessThan(0.03);
      expect(Math.abs(seen.angle - angle), `${id} ${year}`).toBeLessThan(0.3);
    }
  });
});

describe('the drift of the stars', () => {
  it('takes them past the Sun as published', () => {
    for (const { id, lightYears, year } of measured.passes) {
      const pass = closestPass(place(id).star)!;
      expect(Math.abs(pass.distance / LIGHT_YEAR_KM / lightYears - 1), id).toBeLessThan(0.035);
      expect(Math.abs((pass.years + 2000) / year - 1), id).toBeLessThan(0.03);
    }
    // Scholz's Star first, UCAC4 642-113039 last.
    const near = closePasses(5 * LIGHT_YEAR_KM).map(({ star }) => star.id);
    for (const { id } of measured.passes) expect(near).toContain(id);
  });

  it('is as fast as published', () => {
    const { star } = place('barnards-star');
    expect(sidewaysSpeed(star)).toBeCloseTo(90, 0);
    const kmS = length(driftVelocity(star)) / (365.25 * 86_400);
    expect(Math.abs(kmS - 142.6)).toBeLessThan(0.4);
  });

  it('keeps wide pairs together', () => {
    const [a, b] = ['struve-2398-a', 'struve-2398-b'].map((id) => driftVelocity(place(id).star));
    expect(a).toEqual(b);
  });

  it('only shows while the map is in view, and turns around at the end', () => {
    const drift = FarTime.nearbyStars(true);
    drift.active = true;
    drift.setRate(10_000);
    for (let t = 0; t < 10.5; t += 0.1) drift.advance(0.1);
    expect(drift.rate).toBe(-10_000);
    expect(drift.years).toBeLessThan(DRIFT_LIMIT);
    expect(drift.years).toBeGreaterThan(0.9 * DRIFT_LIMIT);
    drift.active = false;
    for (let t = 0; t < 2; t += 0.1) drift.advance(0.1);
    expect(drift.years).toBe(0);
  });

  it('moves the map and the sky, but not the places to fly to', () => {
    const views = new StarViews();
    const { years } = closestPass(place('ross-248').star)!;
    const far: Vec3 = [0, 0, 40 * LIGHT_YEAR_KM];
    views.update(far, 0.01, 0, { years, active: true });
    expect(views.closest.star.id).toBe('ross-248');
    expect(length(views.closest.position) / LIGHT_YEAR_KM).toBeCloseTo(3.03, 1);
    const there = views.locate(place('ross-248'), 0, [0, 0, 0]);
    expect(length(there) / LIGHT_YEAR_KM).toBeCloseTo(10.3, 1);
    // Back today, a camera next to a star finds its system.
    views.update(there, 0.01, 0);
    expect(views.current?.star.id).toBe('ross-248');
    expect(views.closest.star.id).toBe('proxima-centauri');
  });
});

describe('facts about the stars', () => {
  it('put them in the right constellations', () => {
    for (const [id, name] of Object.entries(measured.constellations)) {
      expect(place(id).star.constellation, id).toBe(name);
    }
    expect(new Set(stars.map(({ constellation }) => constellation)).size).toBeLessThanOrEqual(88);
  });

  it('tell stories only about places that exist', () => {
    for (const id of Object.keys(stories)) expect(starPlace(id), id).toBeDefined();
  });

  it('give planets the published gravity and density', () => {
    const { planet: e, star } = place('trappist-1-e');
    // Agol et al. 2021: 0.817 times the Earth's gravity, 4.885 g/cm3.
    expect(bulkOf(e!).gravity).toBeCloseTo(8.01, 1);
    expect(bulkOf(e!).density).toBeCloseTo(4.885, 1);
    expect(isWeighed(e!)).toBe(true);
    expect(isLocked(star, e!)).toBe(true);
    // arXiv 2606.18355: 6.9 g/cm3.
    expect(bulkOf(place('gj-367-b').planet!).density).toBeCloseTo(6.9, 0);
    // No planet is denser than iron: https://arxiv.org/abs/2502.07867 only gives a limit.
    const dense = allStarPlaces.filter(
      ({ planet }) => planet && isWeighed(planet) && bulkOf(planet).density > 12,
    );
    expect(dense).toEqual([]);
    // The Earth in front of the Sun: 84 parts in a million.
    const earth = { ...e!, radius: 1, axis: 1 };
    expect(transitDepth({ ...star, radius: 1 }, earth) * 1e6).toBeCloseTo(84, 0);
    expect(isLocked({ ...star, mass: 1 }, earth)).toBe(false);
  });

  it('say how every planet was found', () => {
    const methods = new Set(allStarPlaces.flatMap(({ planet }) => planet?.method ?? []));
    expect([...methods].sort()).toEqual(['image', 'sway', 'timing', 'transit', 'velocity']);
  });
});

describe('planets of other stars', () => {
  it('pass in front of their stars on the measured dates', () => {
    for (const { id, bjd } of measured.transits) {
      const { star, planet } = place(id);
      const offset = offsetInSystem(place(id), jdToTdb(bjd));
      const towards = starPosition(star, 0).map((value) => -value) as Vec3;
      normalize(towards, towards);
      const ahead = dot(offset, towards);
      const aside = Math.sqrt(Math.max(0, dot(offset, offset) - ahead ** 2));
      expect(ahead, id).toBeGreaterThan(0);
      // In days. The planets pull on each other, so each comes up to two hours early or late.
      const speed = (TAU * planet!.axis * AU_KM) / planet!.period;
      expect(aside / speed, id).toBeLessThan(0.1);
    }
  });

  it('obey Kepler’s third law', () => {
    for (const { planet, star } of allStarPlaces) {
      // Those seen in pictures circle too slowly for a measured period.
      if (!planet || !star.mass || planet.period > 36_525) continue;
      const total = star.mass + planet.mass / 332_946;
      const axis = Math.cbrt(total * (planet.period / 365.25) ** 2);
      expect(Math.abs(planet.axis / axis - 1), planet.id).toBeLessThan(0.12);
    }
  });

  it('keep to orbits that lie flat on the axes of the view', () => {
    const { star } = place('trappist-1');
    const axes = systemAxes(star)!;
    const up: Vec3 = [axes[2], axes[5], axes[8]];
    for (const planet of star.planets!) {
      const { major, minor } = planetEllipse(star, planet);
      const height = Math.abs(dot(up, major)) + Math.abs(dot(up, minor));
      expect(height / length(major)).toBeLessThan(0.02);
    }
  });

  it('get the published amount of light', () => {
    for (const { id, light, kelvin } of measured.light) {
      const { star, planet } = place(id);
      expect(Math.abs(starlight(star, planet!) / light - 1), id).toBeLessThan(0.08);
      // The archive's temperature is for a planet that reflects nothing.
      const dark = balanceTemperature(star, planet!) / 0.7 ** 0.25;
      expect(Math.abs(dark / kelvin - 1), id).toBeLessThan(0.03);
    }
  });

  it('could have liquid water in the published belt', () => {
    const sun = { ...stars[0], temperature: 5780, luminosity: 1 };
    // Kopparapu et al. 2014 for the Sun: S = 1.107 and 0.356.
    expect(habitableZone(sun)!.inner).toBeCloseTo(1.107 ** -0.5, 6);
    expect(habitableZone(sun)!.outer).toBeCloseTo(0.356 ** -0.5, 6);
    const { star } = place('trappist-1');
    const zone = habitableZone(star)!;
    const inside = star.planets!.filter(({ axis }) => axis > zone.inner && axis < zone.outer);
    expect(inside.map(({ letter }) => letter)).toEqual(['e', 'f', 'g']);
  });

  it('are found by either name', () => {
    const found = (query: string) =>
      allStarPlaces.filter((entry) => starMatches(entry, query)).map(({ id }) => id);
    expect(found('proxima')).toContain('proxima-centauri-b');
    expect(found('gj 411 b')).toEqual(['lalande-21185-b']);
  });
});

describe('the sky from another star', () => {
  const read = (file: string) => {
    const bytes = readFileSync(`public/data/sky/${file}`);
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  };
  const listed = read('stars.bin');
  const distances = read('star-distances.bin');
  const sky = new StarSky(listed, distances);
  const sun = sky.magnitudes.length - 1;

  it('is the usual one at home, without the Sun', () => {
    expect(sky.magnitudes[0]).toBeCloseTo(-1.44, 2);
    expect(sky.magnitudes[sun]).toBeGreaterThan(6.5);
    expect(distances.length).toBe(listed.length / 4);
    expect(distances[0]).toBeCloseTo(8.6, 1);
  });

  it('has the Sun in Cassiopeia, seen from Alpha Centauri', () => {
    const there = starPosition(place('alpha-centauri').star, 0);
    expect(sky.update(there, there)).toBe(true);
    expect(sky.magnitudes[sun]).toBeCloseTo(0.4, 1);
    const [x, y, z] = apply([0, 0, 0], ECLIPTIC_TO_ICRF, [
      ...sky.directions.subarray(sun * 3),
    ] as Vec3);
    // Opposite to Alpha Centauri as seen from here: 2h 40m, +61 degrees.
    expect((Math.atan2(y, x) / DEG + 360) % 360).toBeCloseTo(39.9, 1);
    expect(Math.asin(z) / DEG).toBeCloseTo(60.8, 1);
    // Sirius is a little farther from there than from here, and so a little dimmer.
    expect(sky.magnitudes[0]).toBeGreaterThan(-1.44);
    expect(sky.magnitudes[0]).toBeLessThan(-1);
  });

  it('gives the Sun its measured absolute magnitude at ten parsecs', () => {
    expect(sunMagnitude(32.6156)).toBeCloseTo(4.81, 3);
    expect(sunMagnitude(AU_KM / LIGHT_YEAR_KM)).toBeCloseTo(-26.76, 1);
    expect(distance([0, 0, 0], starPosition(stars[0], 0))).toBeGreaterThan(4 * LIGHT_YEAR_KM);
  });
});

describe('trips to other stars', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      async (url: string) =>
        new Response(
          new Uint8Array(readFileSync(`public/data/${url.slice(url.indexOf('data/') + 5)}`)),
        ),
    );
    useSettings.setState({ motion: null, galaxy: false, focusId: 'sun', star: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  const locate = (simulation: Simulation, id: string): Vec3 => {
    const there: Vec3 = [0, 0, 0];
    expect(simulation.locate(id, there), id).toBe(true);
    return there;
  };
  /** Runs until the camera has arrived. Returns how close it came to each of the stars. */
  const fly = (simulation: Simulation, watched: string[] = []) => {
    const closest = watched.map(() => Infinity);
    for (let t = 0; t < 12; t += 1 / 60) {
      simulation.tick(1 / 60);
      watched.forEach((id, i) => {
        const there = locate(simulation, id);
        closest[i] = Math.min(closest[i], distance(simulation.rig.position, there));
      });
    }
    return closest;
  };
  const start = async () => {
    const simulation = await Simulation.create(jdToTdb(2461396.5));
    simulation.clock.playing = false;
    simulation.tick(1 / 60);
    return simulation;
  };

  it('go from planet to star map to planet, and home again', async () => {
    const simulation = await start();
    showStarMap(simulation);
    fly(simulation);
    expect(galaxyParts(simulation)).toMatchObject({ home: false, sky: 1, neighbours: 1, disc: 0 });
    for (const id of ['trappist-1-e', 'proxima-centauri', 'sirius-b']) {
      focusBody(simulation, id);
      const closest = fly(simulation, ['sun', 'proxima-centauri', 'sirius', 'trappist-1']);
      expect(useSettings.getState().star, id).toBe(id);
      const away = distance(simulation.rig.position, locate(simulation, id));
      expect(Math.abs(away / simulation.rig.distance - 1), id).toBeLessThan(1e-6);
      // Never through a star on the way.
      for (const km of closest) expect(km, id).toBeGreaterThan(1.8 * 696_000);
      expect(galaxyParts(simulation).neighbours, id).toBe(0);
    }
    focusBody(simulation, 'earth');
    fly(simulation);
    expect(useSettings.getState()).toMatchObject({ star: null, focusId: 'earth' });
    expect(galaxyParts(simulation).home).toBe(true);
  });

  it('leave a landing site behind', async () => {
    const simulation = await start();
    visitLanding(simulation, landingSites[0], 'now');
    fly(simulation);
    focusBody(simulation, 'trappist-1');
    fly(simulation);
    expect(useSettings.getState()).toMatchObject({ star: 'trappist-1', siteId: null });
    const { distance: far, position } = simulation.rig;
    expect(distance(position, locate(simulation, 'trappist-1')) / far).toBeCloseTo(1, 6);
  });

  it('start before a close pass', async () => {
    const simulation = await start();
    const pass = closestPass(place('ross-248').star)!;
    watchPass(simulation, pass);
    fly(simulation);
    expect(galaxyParts(simulation).neighbours).toBe(1);
    expect(simulation.drift.years).toBeLessThan(pass.years);
    expect(simulation.drift.years).toBeGreaterThan(pass.years - 10_000);
    const link = formatView({
      ...{ tdb: 9000, focus: 'sun', site: null, distance: 1e14, yaw: 0, pitch: 0.5 },
      ...{ motion: null, trueLength: false, galaxy: false, years: 36_300 },
    });
    applyView(simulation, parseView(link));
    expect(simulation.drift.years).toBe(36_300);
  });

  it('leave the clock as it runs, only slower next to a planet', async () => {
    const simulation = await start();
    const { clock } = simulation;
    clock.setRate(-SECONDS_PER_DAY);
    focusBody(simulation, 'trappist-1-e');
    expect(clock.rate).toBe(-1800);
    // Above the Red Spot the clock would speed up, but the camera leaves before it gets there.
    visitWeather(simulation, weatherById('great-red-spot')!);
    const { rate } = clock;
    simulation.tick(0.1);
    focusBody(simulation, 'proxima-centauri-b');
    fly(simulation);
    expect(clock.rate).toBe(rate);
  });

  it('are kept in a link', async () => {
    const simulation = await start();
    const link = {
      ...{
        tdb: 9000,
        focus: 'trappist-1-e',
        site: null,
        motion: null,
        trueLength: false,
        galaxy: false,
      },
      ...{ yaw: 1.5, pitch: 0.25, distance: 60_000 },
    };
    const view = parseView(formatView(link));
    expect(view.focus).toBe('trappist-1-e');
    applyView(simulation, view);
    simulation.tick(1 / 60);
    expect(useSettings.getState().star).toBe('trappist-1-e');
    expect(simulation.rig.distance).toBeCloseTo(60_000, 3);
    expect(parseView('#focus=trappist-1-z').focus).toBeNull();
  });
});

describe('systems on the screen', () => {
  it('are built once, however often the camera comes by', () => {
    const starViews = new StarViews();
    const simulation = { starViews, clock: { tdb: 0 }, rig: { distance: AU_KM } };
    const layer = new StarSystem(simulation as Simulation);
    const size = { width: 1000, height: 600, top: 0, left: 0 };
    const visit = (id: string) => {
      starViews.update(starPosition(place(id).star, 0), 1e-3, 0);
      layer.update({ camera: new PerspectiveCamera(), size, delta: 0, elapsed: 0 });
      return layer.object.children.map(({ uuid }) => uuid);
    };
    const first = visit('trappist-1');
    // The star, seven planets on their paths, and the belt where water could be liquid.
    expect(first).toHaveLength(1 + 2 * 7 + 1);
    expect(visit('ross-248')).not.toContain(first[0]);
    expect(visit('trappist-1')).toEqual(first);
  });
});
