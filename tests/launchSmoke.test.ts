import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math/vec3.ts';
import {
  ARTEMIS,
  blowing,
  type Climb,
  type Clouds,
  padClouds,
  SATURN,
  splashMist,
  TRAIL_NUMBERS,
  trailBehind,
} from '@/core/missions/smoke.ts';
import { SMOKE_CELLS, SMOKE_FROM, SmokeGrid, type SmokePuff } from '@/core/missions/SmokeGrid.ts';
import { LAUNCH, MARS_LANDING } from '@/core/missions/starship.ts';
import { DUST, marsDust, STARSHIP_CLOUDS, STARSHIP_START } from '@/core/missions/starshipSmoke.ts';
import { columbiaParachutes } from '@/scene/recoveryModel.ts';
import { settling } from '@/scene/parts/parachute.ts';

/** The numbers of the cell at a place, m from the middle of the launch pad: up, east and north. */
function cellAt(numbers: Uint8Array, place: Readonly<Vec3>): number[] {
  const [up, east, north] = place.map((value, k) => Math.floor((value - SMOKE_FROM[k]) / 8));
  const at = 4 * (up + SMOKE_CELLS[0] * (east + SMOKE_CELLS[1] * north));
  return [...numbers.slice(at, at + 4)];
}

const cloud = (place: Vec3, more: Partial<SmokePuff> = {}): SmokePuff => ({
  ...{ place, flow: [0, 0, 0], radius: 30, density: 1, smoke: 0, heat: 0 },
  ...more,
});

describe('the box of smoke at the launch pad', () => {
  it('is darker below a cloud and on its far side from the Sun', () => {
    const grid = new SmokeGrid();
    grid.add(cloud([60, 0, 0]));
    grid.finish([0.2, 0.98, 0]);
    const [dense, sunlight, skylight] = cellAt(grid.cells, [60, 0, 0]);
    expect(dense).toBeGreaterThan(180);
    const [, sunny] = cellAt(grid.cells, [60, 30, 0]);
    const [, shaded] = cellAt(grid.cells, [60, -30, 0]);
    expect(sunny).toBeGreaterThan(1.5 * sunlight);
    expect(shaded).toBeLessThan(0.6 * sunlight);
    const [, , below] = cellAt(grid.cells, [30, 0, 0]);
    expect(below).toBeLessThan(0.8 * skylight);
    // Far from it, all of the light gets through.
    expect(cellAt(grid.cells, [60, 0, 250]).slice(0, 3)).toEqual([0, 255, 255]);
  });

  it('knows how the smoke moves, how it glows and how dark it is', () => {
    const grid = new SmokeGrid();
    grid.add(cloud([60, 0, 100], { flow: [0, 0, 45], heat: 1, smoke: 1 }));
    grid.finish([1, 0, 0]);
    const [up, east, north, glow] = cellAt(grid.flow, [60, 0, 100]);
    expect([up, east]).toEqual([128, 128]);
    expect(north / 255).toBeCloseTo(0.75, 2);
    expect(glow).toBe(255);
    expect(cellAt(grid.cells, [60, 0, 100])[3]).toBe(255);
  });
});

describe('the smoke of a launch', () => {
  it.each([
    ['Saturn V', SATURN],
    ['the Space Launch System', ARTEMIS],
    ['Starship', STARSHIP_START],
  ])('starts with the engines of %s, grows, and stays above the ground', (_, start) => {
    const sizeAt = (t: number) => {
      const puffs: SmokePuff[] = [];
      const there = padClouds(t, start, (puff) => puffs.push(puff));
      for (const { place, flow, radius } of puffs) {
        expect([...place, ...flow, radius].every(Number.isFinite)).toBe(true);
        expect(place[0]).toBeGreaterThan(-25);
      }
      return there ? puffs.reduce((sum, { radius }) => sum + radius ** 3, 0) : 0;
    };
    expect(sizeAt(start.ignition - 0.1)).toBe(0);
    const sizes = [1, 3, 6, 12].map((after) => sizeAt(start.ignition + after));
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
  });

  it('hangs behind the rocket, wider with age, from below the engines down to the ground', () => {
    const climb: Climb = (t) => ({
      place: [2 * Math.max(0, t) ** 2, 0, 0],
      velocity: [4 * Math.max(0, t), 0, 0],
    });
    const trail = new Float32Array(40 * TRAIL_NUMBERS);
    expect(trailBehind(0, climb, SATURN, trail)).toBe(false);
    expect(trailBehind(20, climb, SATURN, trail)).toBe(true);
    const points = Array.from({ length: 40 }, (_, i) => [
      ...trail.slice(TRAIL_NUMBERS * i, TRAIL_NUMBERS * (i + 1)),
    ]);
    expect(points[0][0]).toBeLessThan(climb(20)!.place[0]);
    expect(points[39][0]).toBeLessThan(20);
    for (let i = 1; i < 40; i++) expect(points[i][0]).toBeLessThan(points[i - 1][0]);
    expect(points[30][3]).toBeGreaterThan(points[2][3]);
  });
});

describe('the clouds of Starship', () => {
  /** All of the balls at a moment: how much they hide together, and the furthest and the highest of them. */
  const cloudsAt = (clouds: Clouds, t: number) => {
    let [amount, far, high] = [0, 0, 0];
    clouds.fill(t, ({ place, radius, density }) => {
      amount += density * radius ** 2;
      if (density < 0.05) return;
      far = Math.max(
        far,
        Math.abs(place[1]) / clouds.box.to[1],
        Math.abs(place[2]) / clouds.box.to[2],
      );
      high = Math.max(high, place[0]);
    });
    return { amount: amount * (clouds.thick?.(t) ?? 1), far, high };
  };

  it('rise at the launch, are gone when the booster comes back, and rise again', () => {
    const amounts = [
      ...[LAUNCH.ignition - 1, 4, 200, LAUNCH.caught - 12, LAUNCH.caught, LAUNCH.caught + 40],
    ].map((t) => cloudsAt(STARSHIP_CLOUDS, t).amount);
    expect(amounts.map((amount) => amount > 0)).toEqual([false, true, false, false, true, false]);
  });

  it('are dust on Mars that stays low, inside of its box, and settles', () => {
    const { touchdown } = MARS_LANDING;
    const dust = marsDust((t) => 1.6 * Math.max(0, touchdown - t) ** 1.7);
    expect(cloudsAt(dust, touchdown - DUST.before).amount).toBe(0);
    const [landing, later] = [cloudsAt(dust, touchdown), cloudsAt(dust, touchdown + 25)];
    expect(landing.amount).toBeGreaterThan(0);
    for (const { far, high } of [landing, later]) {
      expect(far).toBeLessThan(1);
      // The ship is 52 m tall, and must not vanish in it.
      expect(high).toBeLessThan(26);
    }
    expect(later.amount).toBeLessThan(0.5 * landing.amount);
    expect(cloudsAt(dust, DUST.settles + 1).amount).toBe(0);
  });
});

describe('a capsule that falls into the sea', () => {
  it('raises mist that is gone after some seconds', () => {
    const count = (t: number) => {
      let sum = 0;
      splashMist(t, (_id, _up, _east, _north, { density }) => (sum += density));
      return sum;
    };
    expect(count(-1)).toBe(0);
    expect(count(1.2)).toBeGreaterThan(1);
    expect(count(7)).toBe(0);
  });

  it('feels the wind of a helicopter only when that is low', () => {
    expect(blowing(12)).toBe(1);
    expect(blowing(18)).toBeGreaterThan(0.2);
    expect(blowing(48)).toBe(0);
  });

  it('lets its parachutes come down next to it without a jump', () => {
    const to = [
      [13, 10],
      [3, 13],
      [15, -3],
    ] as const;
    const canopies = columbiaParachutes();
    const parts = settling(canopies, to).filter((_, i) => i % 2 === 0);
    parts.forEach(({ geometry, move }, i) => {
      const mesh = new Mesh(geometry);
      expect(move(mesh, -0.1, 0)).toBe(false);
      const [up, east, north] = canopies[i].at;
      const last = new Vector3(up, east, north);
      let t = 0;
      for (; move(mesh, t, t); t += 0.05) {
        // 9 m/s down as it is let go, and never faster than about 20 m/s with the way to its side.
        expect(mesh.position.distanceTo(last)).toBeLessThan(t === 0 ? 0.6 : 1);
        last.copy(mesh.position);
      }
      expect(t).toBeGreaterThan(4);
      expect(last.x).toBeLessThan(1);
      expect(last.y).toBeCloseTo(to[i][0], 0);
      expect(last.z).toBeCloseTo(to[i][1], 0);
    });
  });
});
