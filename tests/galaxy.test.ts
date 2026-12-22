import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyView, focusBody, visitGalaxy } from '@/app/actions.ts';
import { galaxyParts, GALAXY_POSITION, locateInGalaxy } from '@/app/galaxy.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG } from '@/core/constants.ts';
import { createCrowd, createMilkyWay } from '@/core/galaxy/milkyWay.ts';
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
  drawGalaxyMap,
  finish,
  globularClusters,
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
  KPC_KM,
  lapsOf,
  SUN_GALACTIC_RADIUS_KPC,
  sunGalacticPath,
  turningPoints,
} from '@/core/physics/galacticOrbit.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { galaxyMarks } from '@/scene/galaxyMarks.ts';
import { useSettings } from '@/state/settings.ts';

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
    // G007.47+00.05 at 20.4 kpc: Sanna et al. 2017.
    const far = starFormingRegions.reduce((a, b) => (b[0] > a[0] ? b : a));
    const azimuth = Math.atan2(far[1], -far[0]) / DEG;
    const scutum = arms.find(({ id }) => id === 'scutum')!;
    const gaps = [0, -360].map((lap) => Math.abs(armRadius(scutum, azimuth + lap) - radiusOf(far)));
    expect(distance(far, [-SUN_GALACTIC_RADIUS_KPC, 0, 0])).toBeCloseTo(20.4, 0);
    expect(Math.min(...gaps)).toBeLessThan(0.6);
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
    // M 13: 7.1 kpc away at longitude 59.0 and latitude 40.9 degrees.
    const m13 = fromSun(find('M 13'));
    expect(length(m13)).toBeCloseTo(7.1, 0);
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
    const nothing = { home: false, sky: 0, neighbours: 0, disc: 0, crowd: 0, stars: 0, hole: 0 };
    expect(galaxyParts(simulation)).toEqual({ ...nothing, home: true, sky: 1 });
    visitGalaxy(simulation, 'above');
    arrive(simulation);
    expect(galaxyParts(simulation)).toEqual({ ...nothing, disc: 1 });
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
    for (const { id, position } of galaxyMarks) {
      const place = position(NOW, 1);
      expect(place.every(Number.isFinite), id).toBe(true);
      const [x, y, z] = toGalactic(place).map((km) => km / KPC_KM);
      expect(Math.hypot(x - SUN_GALACTIC_RADIUS_KPC, y, z), id).toBeLessThan(17);
    }
    expect(length(locateInGalaxy([-SUN_GALACTIC_RADIUS_KPC, 0, 0]))).toBe(0);
    expect(new Set(galaxyMarks.map(({ id }) => id)).size).toBe(galaxyMarks.length);
  });
});
