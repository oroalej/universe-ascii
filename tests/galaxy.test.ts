import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyView, focusBody, visitGalaxy } from '@/app/actions.ts';
import { FarTime, galaxyPace } from '@/app/FarTime.ts';
import { galaxyParts, GALAXY_POSITION, locateInGalaxy } from '@/app/galaxy.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG } from '@/core/constants.ts';
import { drawGalaxyMap } from '@/core/galaxy/galaxyMap.ts';
import { ClusterOrbits, globularClusters } from '@/core/galaxy/globularClusters.ts';
import { createCrowd, createMilkyWay } from '@/core/galaxy/milkyWay.ts';
import { orbitRate, swingRate, TURNING, turned } from '@/core/galaxy/rotation.ts';
import {
  BLACK_HOLE,
  closestDistance,
  fastestSpeed,
  GRAVITATIONAL_RADIUS_KM,
  nextClosest,
  periodOf,
  phaseAt,
  placeOnOrbit,
  seenFromEarth,
  SHADOW,
  sStars,
  TOWARDS_SUN,
} from '@/core/galaxy/sagittariusA.ts';
import {
  armRadius,
  arms,
  armSpan,
  barDensity,
  drawBarMap,
  finish,
  fromBar,
  placeAt,
  starFormingRegions,
  toBar,
  warpAt,
} from '@/core/galaxy/structure.ts';
import { ECLIPTIC_TO_ICRF, GALACTIC_TO_ICRF } from '@/core/math/frames.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { distance, dot, length, normalize, type Vec3 } from '@/core/math/vec3.ts';
import {
  type GalacticPoint,
  KMS,
  KPC_KM,
  lapsOf,
  SUN_GALACTIC_RADIUS_KPC,
  sunGalacticPath,
  turningPoints,
} from '@/core/physics/galacticOrbit.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { sunPath, sunPlaceAt } from '@/core/galaxy/sunPath.ts';
import { galaxyMarks } from '@/scene/galaxyMarks.ts';
import { useSettings } from '@/state/settings.ts';
import published from './fixtures/globular-orbits.json' with { type: 'json' };

const NOW = calendarToTdb(2026, 12, 22);
const radiusOf = ([x, y]: Readonly<Vec3>): number => Math.hypot(x, y);
const closestPasses = (path: GalacticPoint[]): number[] =>
  turningPoints(path).near.map(({ myr }) => myr);

describe('the Sun’s path around the Galaxy', () => {
  const past = sunGalacticPath(-450, 1801);

  it('swings in and out as fast as in the published models', () => {
    // Khalil et al. 2025: 161.5 million years in smooth gravity, 154.5 with the bar and the arms.
    const [first, second] = closestPasses(sunGalacticPath(-600, 2401, { smooth: true }));
    expect(first - second).toBeGreaterThan(157);
    expect(first - second).toBeLessThan(165);
    const last = closestPasses(past)[0];
    const next = closestPasses(sunGalacticPath(300, 1201))[0];
    expect(next - last).toBeGreaterThan(151);
    expect(next - last).toBeLessThan(158);
  });

  it('is no circle, and never the same lap twice', () => {
    const { near, far } = turningPoints(past);
    const radii = past.map(({ position }) => radiusOf(position));
    expect(Math.min(...radii)).toBeGreaterThan(7.7);
    expect(Math.max(...radii)).toBeLessThan(10.2);
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(1.2);
    expect(Math.abs(far[0].radius - far[1].radius)).toBeGreaterThan(0.3);
    expect(near.length).toBeGreaterThanOrEqual(2);
    const laps = lapsOf(past).at(-1)!;
    expect(450 / laps).toBeGreaterThan(205);
    expect(450 / laps).toBeLessThan(240);
  });

  it('crosses the middle of the disc every 30 to 50 million years', () => {
    const heights = past.map(({ position }) => position[2]);
    const crossings = heights.filter((z, i) => i > 0 && z * heights[i - 1] < 0).length;
    expect(450 / crossings).toBeGreaterThan(30);
    expect(450 / crossings).toBeLessThan(50);
    expect(Math.max(...heights.map(Math.abs))).toBeLessThan(0.16);
  });

  it('does not depend on the length of the steps', () => {
    const finer = sunGalacticPath(-450, 3601).at(-1)!.position;
    expect(distance(past.at(-1)!.position, finer)).toBeLessThan(0.01);
  });

  it('keeps its angular momentum while the gravity is the same all around', () => {
    const swept = (a: GalacticPoint, b: GalacticPoint) =>
      a.position[0] * b.position[1] - a.position[1] * b.position[0];
    const path = sunGalacticPath(-600, 1201, { smooth: true });
    expect(swept(path.at(-2)!, path.at(-1)!) / swept(path[0], path[1])).toBeCloseTo(1, 4);
  });
});

describe('the structure of the Milky Way', () => {
  it('has its arms where the measured regions are', () => {
    // Median distance to the closest arm, compared with places turned by a quarter of a lap.
    const gap = (place: Readonly<Vec3>, turn: number): number => {
      const radius = radiusOf(place);
      const azimuth = Math.atan2(place[1], -place[0]) / DEG + turn;
      const gaps = arms.flatMap((arm) =>
        [-720, -360, 0, 360].map((lap) => {
          const [from, to] = armSpan(arm);
          const at = azimuth + lap;
          return at < from || at > to ? Infinity : Math.abs(armRadius(arm, at) - radius);
        }),
      );
      return Math.min(...gaps);
    };
    const median = (turn: number): number => {
      const outside = starFormingRegions.filter((place) => radiusOf(place) > 4);
      const sorted = outside.map((place) => gap(place, turn)).sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    expect(starFormingRegions.length).toBeGreaterThan(190);
    expect(median(0)).toBeLessThan(0.3);
    expect(median(0)).toBeLessThan(0.6 * median(90));
  });

  it('continues the Scutum-Centaurus arm through the region measured on the far side', () => {
    // G007.47+00.05 at 20.4 kpc, give or take 2.5: Reid et al. 2019, table 1.
    const far = starFormingRegions.reduce((a, b) => (b[0] > a[0] ? b : a));
    const azimuth = Math.atan2(far[1], -far[0]) / DEG;
    const scutum = arms.find(({ id }) => id === 'scutum')!;
    const gaps = [0, -360].map((lap) => Math.abs(armRadius(scutum, azimuth + lap) - radiusOf(far)));
    expect(distance(far, [-SUN_GALACTIC_RADIUS_KPC, 0, 0])).toBeCloseTo(20.4, 0);
    expect(Math.min(...gaps)).toBeLessThan(2.5);
  });

  it('has a bar of the published mass, whose near end is on the side the Sun moves to', () => {
    // Sormani et al. 2022: 1.28 and 0.33 times 10^10 solar masses for the two parts drawn here.
    const step = 0.12;
    let mass = 0;
    for (let x = step / 2; x < 5.5; x += step)
      for (let y = step / 2; y < 4; y += step)
        for (let z = step / 2; z < 3; z += step) mass += 8 * barDensity(x, y, z) * step ** 3;
    expect(mass).toBeGreaterThan(1.53);
    expect(mass).toBeLessThan(1.69);
    const [x, y] = placeAt(3, 28 * DEG);
    expect(toBar(x, y)[0]).toBeCloseTo(3, 9);
    expect(y).toBeGreaterThan(0);
    // Thicker away from the middle: a peanut from the side.
    expect(barDensity(1.5, 0, 1.1)).toBeGreaterThan(barDensity(0, 0, 1.1));
  });

  it('is bent up on one side and down on the other', () => {
    const heights = Array.from({ length: 360 }, (_, i) => warpAt(15, i * DEG));
    expect(Math.max(...heights)).toBeCloseTo(0.00019 * 15 ** 3.08, 2);
    expect(Math.min(...heights)).toBeCloseTo(-Math.max(...heights), 6);
    expect(Math.abs(warpAt(5, 1))).toBeLessThan(0.03);
  });

  it('puts star clusters where they are in the sky', () => {
    const find = (name: string) => globularClusters.find((g) => g.name === name)!.position;
    const fromSun = ([x, y, z]: Vec3): Vec3 => [x + SUN_GALACTIC_RADIUS_KPC, y, z];
    // M 13: 7.42 kpc away at longitude 59.0 and latitude 40.9 degrees.
    const m13 = fromSun(find('M 13'));
    expect(length(m13)).toBeCloseTo(7.42, 6);
    expect(Math.atan2(m13[1], m13[0]) / DEG).toBeCloseTo(59, 0);
    expect(Math.asin(m13[2] / length(m13)) / DEG).toBeCloseTo(40.9, 0);
  });

  it('draws the same stars on every visit, within the Galaxy', () => {
    const map = finish(drawGalaxyMap(96));
    const bar = finish(drawBarMap());
    expect([...map.values, ...bar.values].every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
    const { positions, colors, sizes } = createMilkyWay(map, bar);
    expect(positions).toHaveLength(colors.length);
    expect(sizes).toHaveLength(positions.length / 3);
    expect(positions.every(Number.isFinite)).toBe(true);
    expect(createMilkyWay(map, bar).positions).toEqual(positions);
    expect(createCrowd().positions.every(Number.isFinite)).toBe(true);
  });
});

describe('the turning Milky Way', () => {
  const azimuthOf = ([x, y]: Float32Array): number => Math.atan2(y, -x);
  const angleBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  it('turns its stars as fast as Gaia measured, and faster near the centre', () => {
    // Speeds of circular orbits near the Sun: Khalil et al. 2025. Swings: Binney & Tremaine 2008
    // give 37 ± 3 km/s per kpc, for a Sun that is a little closer to the centre.
    expect((orbitRate(8.275) / KMS) * 8.275).toBeCloseTo(240.9, 0);
    expect(swingRate(8.275) / KMS).toBeGreaterThan(34);
    expect(swingRate(8.275) / KMS).toBeLessThan(42);
    expect(orbitRate(3)).toBeGreaterThan(TURNING.bar);
    expect(orbitRate(5)).toBeGreaterThan(TURNING.arms);
    expect(orbitRate(12)).toBeLessThan(TURNING.arms);
  });

  it('turns the way the Sun goes', () => {
    const [x, y] = turned(-SUN_GALACTIC_RADIUS_KPC, 0, 0.1);
    expect(y).toBeGreaterThan(0);
    expect(Math.hypot(x, y)).toBeCloseTo(SUN_GALACTIC_RADIUS_KPC, 9);
    expect(sunPlaceAt(4)[1]).toBeGreaterThan(0.5);
    expect(toBar(...fromBar(2, 0.7))).toEqual([expect.closeTo(2, 9), expect.closeTo(0.7, 9)]);
  });

  it('has everything measured at its own place today, and brings it back there', () => {
    const milkyWay = createMilkyWay(finish(drawGalaxyMap(96)), finish(drawBarMap()));
    const today = milkyWay.positions.slice();
    const find = (place: Readonly<Vec3>) => {
      for (let i = 0; i < today.length; i += 3) {
        if (distance([today[i], today[i + 1], today[i + 2]], place) < 1e-5) return i / 3;
      }
      return -1;
    };
    for (const place of [...starFormingRegions, ...globularClusters.map((g) => g.position)]) {
      const at = find(place);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(milkyWay.light[at]).toBe(1);
    }
    milkyWay.moveTo(130);
    expect(milkyWay.positions.every(Number.isFinite)).toBe(true);
    expect(milkyWay.light.every((light) => light >= 0 && light <= 1)).toBe(true);
    const moved = today.filter((value, i) => Math.abs(value - milkyWay.positions[i]) > 0.1);
    expect(moved.length).toBeGreaterThan(0.6 * today.length);
    milkyWay.moveTo(0);
    expect(milkyWay.positions).toEqual(today);
  });

  it('keeps young stars near their arms while the old ones move on', () => {
    // The brightest young stars, seen from the arms, after most of a lap.
    const milkyWay = createMilkyWay(finish(drawGalaxyMap(96)), finish(drawBarMap()));
    const today = milkyWay.positions.slice();
    milkyWay.moveTo(200);
    const drifts = (first: number, last: number) => {
      const angles: number[] = [];
      for (let i = first; i < last; i++) {
        const [a, b] = [today, milkyWay.positions].map((all) => all.subarray(i * 3, i * 3 + 2));
        if (Math.hypot(...a) < 4.5) continue;
        angles.push(Math.abs(angleBetween(azimuthOf(a) + TURNING.arms * 200, azimuthOf(b))));
      }
      return angles.sort((a, b) => a - b)[Math.floor(angles.length / 2)];
    };
    expect(drifts(0, 2600)).toBeLessThan(0.15);
    expect(drifts(3200, 4500)).toBeGreaterThan(0.6);
  });

  it('sends the star clusters along their published orbits', () => {
    const orbits = new ClusterOrbits();
    const places = new Float32Array(globularClusters.length * 3);
    const reach = globularClusters.map(() => [Infinity, 0]);
    for (let myr = 0; myr >= -2000; myr -= 1) {
      orbits.moveTo(myr, places);
      reach.forEach((ends, i) => {
        const far = Math.hypot(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]);
        ends[0] = Math.min(ends[0], far);
        ends[1] = Math.max(ends[1], far);
      });
    }
    const errors = globularClusters.flatMap(({ name }, i) => {
      const [, far] = (published.orbits as Record<string, number[]>)[name] ?? [];
      // Those that go further out need longer than this for one lap.
      return far && far < 40 ? [Math.abs(reach[i][1] / far - 1)] : [];
    });
    errors.sort((a, b) => a - b);
    expect(errors.length).toBeGreaterThan(130);
    expect(errors[Math.floor(errors.length / 2)]).toBeLessThan(0.04);
    expect(errors[Math.floor(errors.length * 0.9)]).toBeLessThan(0.17);
    // Omega Centauri never leaves the inner Galaxy.
    const omega = globularClusters.findIndex(({ name }) => name === 'Omega Cen');
    expect(reach[omega][1]).toBeGreaterThan(6.4);
    expect(reach[omega][1]).toBeLessThan(7.5);
  });

  it('carries the Sun along its path', () => {
    expect(distance(sunPlaceAt(0), sunPath[0].position)).toBeLessThan(1e-9);
    expect(distance(sunPlaceAt(-100), sunPath[400].position)).toBeLessThan(1e-9);
    const step = distance(sunPlaceAt(0.01), sunPlaceAt(-0.01));
    expect(step / 0.02 / KMS).toBeCloseTo(251.8, 0);
    for (const myr of [-450, 450]) expect(length(sunPlaceAt(myr))).toBeGreaterThan(7.5);
  });

  it('counts the time in millions of years, and returns to today afterwards', () => {
    const time = FarTime.galaxy(true);
    time.active = true;
    for (let i = 0; i < 100; i++) time.advance(0.1);
    expect(time.years / 1e6).toBeCloseTo(50, 0);
    time.set(1e12);
    expect(time.years).toBe(450e6);
    time.active = false;
    for (let t = 0; t < 2; t += 0.1) time.advance(0.1);
    expect(time.years).toBe(0);
    // The view of the gas bubbles starts more slowly.
    time.usualRate = galaxyPace('bubbles');
    time.advance(0.1);
    time.active = true;
    time.advance(1);
    expect(time.years).toBe(1e6);
  });
});

describe('Sagittarius A*', () => {
  const s2 = sStars[0];
  const years = (year: number) => (year - 2000) * DAYS_PER_JULIAN_YEAR;

  it('has orbits as long as the published ones', () => {
    // Years: GRAVITY 2022 for S2, Gillessen et al. 2017 for the others.
    const published = { S2: 16.05, S38: 19.2, S1: 166, S12: 58.9, S24: 331, S175: 96.2 };
    for (const [name, period] of Object.entries(published)) {
      const star = sStars.find((s) => s.name === name)!;
      expect(Math.abs(periodOf(star) / period - 1), name).toBeLessThan(0.04);
    }
  });

  it('lets S2 pass 120 au from the black hole at 7,700 km/s, last in May 2018', () => {
    expect(closestDistance(s2) / AU_KM).toBeCloseTo(120, -0.5);
    expect(fastestSpeed(s2)).toBeGreaterThan(7600);
    expect(fastestSpeed(s2)).toBeLessThan(7850);
    const at = (year: number) => length(placeOnOrbit(s2, phaseAt(s2, years(year)))) / AU_KM;
    expect(at(2018.3789)).toBeCloseTo(closestDistance(s2) / AU_KM, 1);
    expect(at(2018.3)).toBeGreaterThan(at(2018.3789));
    expect(nextClosest(s2, NOW)).toBeCloseTo(2034.42, 1);
    const [a, b] = [0, 1e-6].map((extra) => placeOnOrbit(s2, extra));
    const seconds = 1e-6 * periodOf(s2) * DAYS_PER_JULIAN_YEAR * 86_400;
    expect(distance(a, b) / seconds / fastestSpeed(s2)).toBeCloseTo(1, 3);
  });

  it('shows S2 where telescopes saw it: north of the black hole when it is furthest', () => {
    // S2 is furthest near (east 0.03, north 0.18) arcseconds: GRAVITY 2018, figure 1.
    const icrf = apply([0, 0, 0], ECLIPTIC_TO_ICRF, placeOnOrbit(s2, 0.5));
    const away = apply([0, 0, 0], GALACTIC_TO_ICRF, [1, 0, 0]);
    const east = normalize([0, 0, 0], [-away[1], away[0], 0]);
    const north: Vec3 = [
      away[1] * east[2] - away[2] * east[1],
      away[2] * east[0] - away[0] * east[2],
      away[0] * east[1] - away[1] * east[0],
    ];
    const arcseconds = (axis: Vec3) => dot(icrf, axis) / AU_KM / BLACK_HOLE.distance;
    expect(arcseconds(north)).toBeGreaterThan(0.15);
    expect(arcseconds(north)).toBeLessThan(0.21);
    expect(Math.abs(arcseconds(east))).toBeLessThan(0.08);
  });

  it('has a shadow of the size that the Event Horizon Telescope measured', () => {
    const shadow = seenFromEarth(2 * SHADOW * GRAVITATIONAL_RADIUS_KM);
    expect(Math.abs(shadow - BLACK_HOLE.ring)).toBeLessThan(2.3);
  });

  it('lies in the direction of Sagittarius', () => {
    const icrf = apply([0, 0, 0], ECLIPTIC_TO_ICRF, GALAXY_POSITION);
    const [x, y, z] = normalize([0, 0, 0], icrf);
    // 17h 45m 40s, -29.008 degrees; the galactic axes point 0.07 degrees beside it.
    expect(((Math.atan2(y, x) / DEG + 360) % 360) - 266.417).toBeCloseTo(0, 0);
    expect(Math.asin(z) / DEG).toBeCloseTo(-29, 0);
    expect(dot(normalize([0, 0, 0], GALAXY_POSITION), TOWARDS_SUN)).toBeCloseTo(-1, 8);
    expect(length(GALAXY_POSITION) / KPC_KM).toBeCloseTo(SUN_GALACTIC_RADIUS_KPC, 9);
  });
});

describe('visiting the Galaxy', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
    });
    useSettings.setState({ motion: null, galaxy: false, trueLength: false, focusId: 'sun' });
  });
  afterEach(() => vi.unstubAllGlobals());

  const arrive = (simulation: Simulation) => {
    for (let t = 0; t < 6; t += 1 / 30) simulation.tick(1 / 30);
  };

  it('shows one thing at a time on the way from the solar system to the black hole', async () => {
    const simulation = await Simulation.create(NOW);
    simulation.tick(1 / 60);
    const nothing = {
      ...{ home: false, sky: 0, neighbours: 0, disc: 0, crowd: 0, stars: 0, hole: 0 },
      ...{ core: 0, inner: 0, bubbles: 0, streams: 0 },
    };
    expect(galaxyParts(simulation)).toEqual({ ...nothing, home: true, sky: 1 });
    visitGalaxy(simulation, 'above');
    arrive(simulation);
    expect(galaxyParts(simulation)).toEqual({ ...nothing, disc: 1 });
    visitGalaxy(simulation, 'streams');
    arrive(simulation);
    expect(galaxyParts(simulation)).toEqual({ ...nothing, disc: 1, streams: 1 });
    visitGalaxy(simulation, 'core');
    arrive(simulation);
    expect(galaxyParts(simulation)).toMatchObject({ core: 1, inner: 0, stars: 0, hole: 0 });
    expect(galaxyParts(simulation).disc).toBeLessThan(0.5);
    visitGalaxy(simulation, 'mini-spiral');
    arrive(simulation);
    expect(galaxyParts(simulation)).toMatchObject({ disc: 0, core: 1, inner: 1, stars: 0 });
    visitGalaxy(simulation, 'stars');
    arrive(simulation);
    expect(galaxyParts(simulation)).toMatchObject({ home: false, disc: 0, stars: 1, hole: 0 });
    visitGalaxy(simulation, 'hole');
    arrive(simulation);
    expect(galaxyParts(simulation)).toEqual({ ...nothing, hole: 1 });
    // The camera is on our side of the black hole.
    const away = distance(simulation.rig.position, GALAXY_POSITION) / GRAVITATIONAL_RADIUS_KM;
    expect(away).toBeLessThan(80);
    focusBody(simulation, 'earth');
    arrive(simulation);
    expect(galaxyParts(simulation).home).toBe(true);
    expect(useSettings.getState().galaxy).toBe(false);
  });

  it('keeps the view in a link', async () => {
    const simulation = await Simulation.create(NOW);
    const link = {
      ...{ tdb: NOW, focus: 'sun', site: null, motion: null, trueLength: true, galaxy: true },
      ...{ yaw: 1.5, pitch: 0.25, distance: 2.5e17 },
    };
    const view = parseView(formatView(link));
    expect(view).toMatchObject({ galaxy: true, trueLength: true, focus: null });
    applyView(simulation, view);
    expect(simulation.rig.distance).toBeCloseTo(2.5e17, -13);
    expect(simulation.rig.pitch).toBeCloseTo(0.25, 6);
    applyView(simulation, parseView('#view=galaxy'));
    expect(simulation.rig.distance / KPC_KM).toBeGreaterThan(20);
  });

  it('puts every name where its thing is', () => {
    const toGalactic = (place: Vec3) =>
      applyTranspose([0, 0, 0], GALACTIC_TO_ICRF, apply([0, 0, 0], ECLIPTIC_TO_ICRF, place));
    const moments = Array.from({ length: 31 }, (_, i) => (i - 15) * 30).map((myr) => ({
      tdb: NOW,
      myr,
      coreMyr: 0,
      height: 1,
    }));
    for (const { id, part, position } of galaxyMarks) {
      const places = moments.map((moment) => position(moment)).filter((place) => place !== null);
      const place = places[0];
      expect(place.every(Number.isFinite), id).toBe(true);
      const [x, y, z] = toGalactic(place).map((km) => km / KPC_KM);
      expect(Math.hypot(x - SUN_GALACTIC_RADIUS_KPC, y, z), id).toBeLessThan(
        part === 'streams' ? 110 : 26,
      );
    }
    expect(length(locateInGalaxy([-SUN_GALACTIC_RADIUS_KPC, 0, 0]))).toBe(0);
    expect(new Set(galaxyMarks.map(({ id }) => id)).size).toBe(galaxyMarks.length);
  });
});
