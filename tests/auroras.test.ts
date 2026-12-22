import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AuroraModel } from '@/app/AuroraModel.ts';
import { DEG } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import { length, type Vec3 } from '@/core/math/vec3.ts';
import {
  ActivityRecord,
  type AuroraIndex,
  auroraReach,
  ovalEdges,
  stormName,
  sunMagneticLongitude,
  TYPICAL_KP,
} from '@/core/physics/aurora.ts';
import { calendarToTdb } from '@/core/time/index.ts';

const file = (name: string) => readFileSync(`public/data/aurora/${name}`);
const index = JSON.parse(file('index.json').toString()) as AuroraIndex;
const maps = new Int16Array(new Uint8Array(file('magnetic.bin')).buffer);
const thirds = new Uint8Array(file('kp.bin'));
const record = new ActivityRecord(calendarToTdb(1957, 10, 1), thirds);

/** Direction on magnetic axes above a place, between the points of the map. */
function magnetic(epoch: number, latitude: number, longitude: number): Vec3 {
  const { rows, columns } = index;
  const row = ((latitude + 90) / 180) * (rows - 1);
  const column = (((longitude + 360) % 360) / 360) * columns;
  const out: Vec3 = [0, 0, 0];
  for (const [r, a] of [
    [Math.floor(row), 1 - (row % 1)],
    [Math.ceil(row), row % 1],
  ]) {
    for (const [c, b] of [
      [Math.floor(column), 1 - (column % 1)],
      [Math.ceil(column) % columns, column % 1],
    ]) {
      const at = ((epoch * rows + r) * columns + c) * 3;
      for (let axis = 0; axis < 3; axis++) out[axis] += (maps[at + axis] / 32767) * a * b;
    }
  }
  const size = length(out);
  return [out[0] / size, out[1] / size, out[2] / size];
}
const magneticLatitude = (epoch: number, latitude: number, longitude: number) =>
  Math.asin(magnetic(epoch, latitude, longitude)[2]) / DEG;

describe('the ring of auroras', () => {
  it('reaches as far as NOAA says, in calm and in storm', () => {
    // "Tips on viewing the aurora": 66 degrees at Kp 0 down to 48 at Kp 9.
    for (const kp of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      expect(Math.abs(auroraReach(kp) - (66 - 2 * kp))).toBeLessThan(4);
    }
    expect(auroraReach(9)).toBeLessThanOrEqual(48.01);
  });

  it('is wider and further out on the night side', () => {
    for (const kp of [1, 3, 5, 9]) {
      const [noon, midnight] = [ovalEdges(kp, 12), ovalEdges(kp, 0)];
      expect(midnight.outer).toBeGreaterThan(noon.outer);
      expect(midnight.outer - midnight.inner).toBeGreaterThan(noon.outer - noon.inner);
    }
  });

  it('has its edges in order at every hour', () => {
    for (let kp = 0; kp <= 9; kp += 0.5) {
      for (let hour = 0; hour < 24; hour++) {
        const { inner, outer, glow } = ovalEdges(kp, hour);
        expect(inner).toBeGreaterThan(5);
        expect(outer).toBeGreaterThan(inner);
        expect(glow).toBeGreaterThan(inner);
      }
    }
  });
});

describe('the magnetic map', () => {
  // AACGM-v2 at 110 km in 2024, from the aacgmv2 package at the places themselves.
  it.each([
    ['Tromsø', 69.65, 18.96, 67.2],
    ['Kiruna', 67.86, 20.23, 65.3],
    ['Fairbanks', 64.84, -147.72, 65.2],
    ['McMurdo', -77.85, 166.67, -80.0],
  ])('has %s at the right magnetic latitude', (_, latitude, longitude, expected) => {
    const now = index.epochs.indexOf(2025);
    expect(Math.abs(magneticLatitude(now, latitude, longitude) - expected)).toBeLessThan(0.6);
  });

  it('moves with the field over two centuries', () => {
    const [then, now] = [0, index.epochs.length - 1];
    const london = [then, now].map((epoch) => magneticLatitude(epoch, 51.5, 0));
    expect(Math.abs(london[0] - london[1])).toBeGreaterThan(2);
  });

  it('holds unit vectors, one map for every epoch', () => {
    expect(maps.length).toBe(index.epochs.length * index.rows * index.columns * 3);
    for (let i = 0; i < maps.length; i += 3 * 97) {
      const size = Math.hypot(maps[i], maps[i + 1], maps[i + 2]) / 32767;
      expect(size).toBeCloseTo(1, 3);
    }
  });

  it('counts magnetic time from the Sun', () => {
    const dipole = index.dipoles[index.epochs.length - 1];
    const base = sunMagneticLongitude(dipole, direction(0, 0));
    const later = sunMagneticLongitude(dipole, direction(90, 0));
    const turned = ((later - base) / DEG + 360) % 360;
    expect(Math.abs(turned - 90)).toBeLessThan(6);
  });
});

describe('the record of magnetic storms', () => {
  it('has the great storms at their published levels', () => {
    // GFZ: Kp 9 at the start of 11 May 2024, on 29 October 2003 and in the night after 13 March 1989.
    expect(record.kpAt(calendarToTdb(2024, 5, 11, 1))).toBe(9);
    expect(record.kpAt(calendarToTdb(2024, 5, 11, 10))).toBe(9);
    expect(record.kpAt(calendarToTdb(2003, 10, 29, 7))).toBe(9);
    expect(record.kpAt(calendarToTdb(1989, 3, 13, 22))).toBe(9);
    expect(record.kpAt(calendarToTdb(1989, 3, 13, 7, 40))).toBeCloseTo(8.667, 2);
  });

  it('ends where the measurements end', () => {
    expect(thirds.length).toBe(index.activity.count);
    expect(Math.max(...thirds.subarray(0, 100_000))).toBeLessThanOrEqual(27);
    expect(record.kpAt(record.start - 0.1)).toBeNull();
    expect(record.kpAt(record.end + 0.1)).toBeNull();
    expect(record.smoothKpAt(record.end + 0.1)).toBeNull();
    expect(new AuroraModel().activityAt(0)).toEqual({ kp: TYPICAL_KP, measured: false });
  });

  it('has the typical level in its middle', () => {
    const sorted = thirds.slice().sort();
    expect(sorted[sorted.length >> 1] / 3).toBeCloseTo(TYPICAL_KP, 5);
  });

  it('names storms like NOAA', () => {
    expect([2, 3, 4, 5, 6, 7, 8.67, 9].map(stormName)).toEqual([
      'quiet',
      'unsettled',
      'active',
      'minor storm',
      'moderate storm',
      'strong storm',
      'severe storm',
      'extreme storm',
    ]);
  });
});
