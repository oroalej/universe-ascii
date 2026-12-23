import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { massShare, type PointBody, pointSystems } from '@/app/lagrange.ts';
import { AU_KM, J2000_JD, TAU } from '@/core/constants.ts';
import { finish } from '@/core/galaxy/structure.ts';
import {
  coast,
  depthAt,
  drawGravityMap,
  driftTime,
  hillRadius,
  jacobiConstant,
  lagrangePoints,
  mapLevels,
  type Motion,
  POINTS,
  slopeAt,
  STABLE_BELOW,
} from '@/core/gravity/lagrange.ts';
import {
  haloWay,
  JPL_MOON_SHARE,
  MOON_HALOS,
  waysAround,
  waysFrom,
} from '@/core/gravity/pointWays.ts';
import { createOrbit, placeOnOrbit, type TrojanIndex, Trojans } from '@/core/gravity/trojans.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { dot, length, type Vec3 } from '@/core/math/vec3.ts';
import fixture from './fixtures/horizons-trojans.json';

const systems = Object.keys(pointSystems) as PointBody[];

describe('Lagrange points', () => {
  it('are where JPL has them for the Earth and the Moon', () => {
    // Three-Body Periodic Orbit API of JPL, which counts from the centre of mass.
    const { L1, L2, L3, L4 } = lagrangePoints(JPL_MOON_SHARE);
    expect(L1[0] - JPL_MOON_SHARE).toBeCloseTo(0.836915125772357, 10);
    expect(L2[0] - JPL_MOON_SHARE).toBeCloseTo(1.15568216544488, 10);
    expect(L3[0] - JPL_MOON_SHARE).toBeCloseTo(-1.00506264581028, 10);
    expect(Math.hypot(...L4)).toBeCloseTo(1, 12);
    expect(Math.hypot(L4[0] - 1, L4[1])).toBeCloseTo(1, 12);
  });

  it.each(systems)('of %s feel no push', (id) => {
    const mu = massShare(id);
    const points = lagrangePoints(mu);
    for (const point of POINTS) {
      const [x, y] = points[point];
      expect(Math.hypot(...slopeAt(mu, x, y)), point).toBeLessThan(1e-9);
    }
    expect(mu).toBeLessThan(STABLE_BELOW);
    // The first order of the distance to L1 and L2 is the Hill radius.
    expect((points.L2[0] - 1) / hillRadius(mu)).toBeCloseTo(1, 0);
  });

  it('are 1.5 million km from the Earth, and lose a craft in weeks', () => {
    const mu = massShare('earth');
    const { L1, L2 } = lagrangePoints(mu);
    // To the second order, r = (mu / 3)^(1/3) times 1 -+ r / 3, with the mass of the Moon counted in.
    const r = hillRadius(mu);
    expect((1 - L1[0]) * AU_KM).toBeCloseTo(r * (1 - r / 3) * AU_KM, -3);
    expect((L2[0] - 1) * AU_KM).toBeCloseTo(r * (1 + r / 3) * AU_KM, -3);
    expect((L2[0] - 1) * AU_KM).toBeCloseTo(1.507e6, -4);
    // Wikipedia, Lagrange point: 23 days, and some 150 years for L3.
    expect((driftTime(mu, 'L2') / TAU) * 365.25).toBeCloseTo(23, 0);
    expect(driftTime(mu, 'L3') / TAU).toBeGreaterThan(50);
  });

  it('are passes and hilltops on the map', () => {
    for (const id of systems) {
      const mu = massShare(id);
      const at = lagrangePoints(mu);
      const [l1, l2, l3, l4] = [at.L1, at.L2, at.L3, at.L4].map(([x, y]) => depthAt(mu, x, y));
      expect(l1).toBeGreaterThan(l2);
      expect(l2).toBeGreaterThan(l3);
      expect(l3).toBeGreaterThan(l4);
      expect(l4).toBeCloseTo(0, 12);
      expect(mapLevels(mu)).toEqual(expect.arrayContaining([l1, l2, l3]));
    }
  });

  it('has its lines at places of equal height', () => {
    const mu = JPL_MOON_SHARE;
    const { ends, heights, gaps } = finish(drawGravityMap(mu));
    expect(heights.length).toBe(ends.length / 4);
    expect(gaps.length).toBe(heights.length);
    const levels = mapLevels(mu);
    let off = 0;
    for (let i = 0; i < ends.length; i += 202) {
      const depth = depthAt(mu, ends[i - (i % 2)], ends[i - (i % 2) + 1]);
      const nearest = Math.min(...levels.map((level) => Math.abs(Math.log(depth / level))));
      if (nearest > 0.05) off++;
    }
    expect(off).toBeLessThan(ends.length / 202 / 50);
  });
});

describe('things that move with two bodies', () => {
  it('keep the constant of Jacobi', () => {
    const start: Motion = [0.48, 0.85, 0.02, 0.01, -0.01, 0];
    const mu = JPL_MOON_SHARE;
    const way = coast(mu, start, 20, 400);
    // Speeds from neighbours on the way, which is good to a few parts in a thousand.
    const step = 20 / 399;
    const at = (i: number) => Array.from(way.subarray(i * 3, i * 3 + 3));
    const [before, here, after] = [at(299), at(300), at(301)];
    const speed = after.map((v, axis) => (v - before[axis]) / (2 * step));
    const later = [...here, ...speed] as unknown as Motion;
    expect(jacobiConstant(mu, later)).toBeCloseTo(jacobiConstant(mu, start), 3);
  });

  it.each(MOON_HALOS)('come back on the orbit $id from JPL', (halo) => {
    const { places, points } = haloWay(halo);
    const [first, last] = [0, points - 1].map((i) => places.subarray(i * 3, i * 3 + 3));
    expect(Math.hypot(...first.map((v, i) => v - last[i]))).toBeLessThan(2e-3);
  });

  it('leave L1 and L2 and stay around L4 and L5', () => {
    const mu = JPL_MOON_SHARE;
    const { L2, L4 } = lagrangePoints(mu);
    const gone = waysFrom(mu, 'L2', 12, 3);
    const stay = waysAround(mu, 'L4', 12, 3);
    const furthest = ({ places, points }: typeof gone, i: number, [x, y]: typeof L2) => {
      let most = 0;
      for (let j = 0; j < points; j++) {
        const at = (i * points + j) * 3;
        most = Math.max(most, Math.hypot(places[at] - x, places[at + 1] - y));
      }
      return most;
    };
    const left = Array.from({ length: 12 }, (_, i) => furthest(gone, i, L2));
    expect(left.filter((far) => far > hillRadius(mu)).length).toBeGreaterThan(9);
    for (let i = 0; i < 12; i++) {
      expect(furthest(stay, i, L4)).toBeLessThan(0.9);
    }
  });
});

describe('Trojans', () => {
  let trojans: Trojans;
  beforeAll(async () => {
    const read = (file: string) => readFile(`public/data/trojans/${file}`);
    const index = JSON.parse(String(await read('index.json'))) as TrojanIndex;
    const { buffer } = new Uint8Array(await read('orbits.bin'));
    trojans = new Trojans(index, new Int16Array(buffer));
  });

  it('run ahead of their planet and behind it', () => {
    const { groups, count } = trojans;
    expect(groups.map(({ planet }) => planet)).toEqual([
      ...['jupiter', 'mars', 'saturn', 'uranus', 'neptune'],
    ]);
    expect(count).toBeGreaterThan(540);
    for (const { ahead, behind, count: all } of groups) expect(ahead + behind).toBe(all);
  });

  it.each(fixture.samples)(
    '$name on JD $jd is where Horizons has it',
    ({ planet, jd, position }) => {
      const group = trojans.groups.find((one) => one.planet === planet)!;
      const wanted = apply([0, 0, 0], ICRF_TO_ECLIPTIC, position as Vec3);
      const place: Vec3 = [0, 0, 0];
      const orbit = createOrbit();
      // The list has no names, so the closest one of its planet has to be it.
      const angles = Array.from({ length: group.count }, (_, i) => {
        placeOnOrbit(trojans.orbitAt(group.first + i, jd - J2000_JD, orbit), 0, place);
        return Math.acos(dot(place, wanted) / length(place) / length(wanted));
      });
      expect((Math.min(...angles) * 360) / TAU).toBeLessThan(0.5);
    },
  );
});
