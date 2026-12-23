import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AuroraModel } from '@/app/AuroraModel.ts';
import { beltReach, driftsEast, RadiationModel } from '@/app/radiation.ts';
import { DEG } from '@/core/constants.ts';
import { length } from '@/core/math/vec3.ts';
import { ActivityRecord } from '@/core/physics/aurora.ts';
import {
  type BeltIndex,
  EarthBelts,
  passingBeltOn,
  STORM_2012,
  STORM_2024,
} from '@/core/physics/earthBelts.ts';
import { dipoleOf } from '@/core/physics/magneticField.ts';
import { harmonicsOf, modelRadius } from '@/core/physics/planetFields.ts';
import { ElectronBelt, fluxAt, plasmapause } from '@/core/physics/radialDiffusion.ts';
import {
  type BeltPlanet,
  beltShapes,
  fieldAlong,
  levelAt,
  offsetDipole,
  planetTable,
  TABLE,
  timesOf,
} from '@/core/physics/radiationBelts.ts';
import { calendarToTdb } from '@/core/time/index.ts';

const data = (file: string) => readFileSync(new URL(`../public/data/${file}`, import.meta.url));
const index = JSON.parse(data('radiation/earth.json').toString()) as BeltIndex;
const bytes = new Uint8Array(data('radiation/earth.bin'));
const { start } = (
  JSON.parse(data('aurora/index.json').toString()) as { activity: { start: string } }
).activity;
const [year, month, day] = start.split('-').map(Number);
const record = new ActivityRecord(
  calendarToTdb(year, month, day),
  new Uint8Array(data('aurora/kp.bin')),
);
const measured = () => new EarthBelts(index, bytes, (tdb) => record.kpAt(tdb) ?? 2);

/** Where something is largest. */
function peakOf(value: (l: number) => number, from: number, to: number): number {
  let best = from;
  for (let l = from; l <= to; l += 0.02) if (value(l) > value(best)) best = l;
  return best;
}

describe('belts of the Earth', () => {
  const belts = measured();

  it('has the protons of AP-8 close to the Earth and the electrons of AE-8 in two belts', () => {
    // Sawyer & Vette 1976 and Vette 1991: per cm2 and s, protons above 10 MeV, electrons above 1 MeV.
    const protons = peakOf((l) => belts.usual('ions', l), 1.1, 9);
    expect(protons).toBeGreaterThan(1.6);
    expect(protons).toBeLessThan(1.9);
    expect(belts.usual('ions', protons)).toBeCloseTo(Math.log10(3.4e5), 1);
    expect(belts.usual('ions', 4)).toBeLessThan(1);
    const outer = peakOf((l) => belts.usual('electrons', l), 3, 9);
    expect(outer).toBeGreaterThan(4);
    expect(outer).toBeLessThan(5.2);
    expect(belts.usual('electrons', 2.3)).toBeLessThan(belts.usual('electrons', outer) - 1);
    // Fewer the further a place is from the equator.
    expect(belts.usual('electrons', 5, 40)).toBeLessThan(belts.usual('electrons', 5) - 0.3);
  });

  it('agrees with AE-8 in the mean of ten years, although storms move the electrons', () => {
    const at = [3.5, 4, 4.5, 5, 5.5, 6, 6.6];
    const sums = at.map(() => 0);
    let days = 0;
    for (let tdb = calendarToTdb(2001, 1, 1); tdb < calendarToTdb(2011, 1, 1); tdb += 2.125) {
      belts.moveTo(tdb);
      at.forEach((l, i) => (sums[i] += 10 ** belts.fluxOn(tdb, 'electrons', l)));
      days++;
    }
    at.forEach((l, i) => {
      const ratio = sums[i] / days / 10 ** belts.usual('electrons', l);
      expect(ratio, `at ${l} radii`).toBeGreaterThan(0.45);
      expect(ratio, `at ${l} radii`).toBeLessThan(2.2);
    });
  });

  it('gains electrons closer to the Earth in the storm of May 2024', () => {
    const [before, after] = [STORM_2024 - 0.5, STORM_2024 + 2];
    belts.moveTo(before);
    const calm = belts.outerPeak(before);
    belts.moveTo(after);
    const storm = belts.outerPeak(after);
    expect(storm.flux).toBeGreaterThan(calm.flux + 0.5);
    expect(storm.l).toBeLessThanOrEqual(calm.l);
  });

  it('has a third belt in September 2012 and after May 2024, and none in between', () => {
    expect(passingBeltOn(STORM_2012 - 1)).toBeNull();
    // Baker et al. 2013: from 3.0 to 3.5 radii, for four weeks.
    expect(passingBeltOn(STORM_2012 + 14)?.at).toBeCloseTo(3.25, 1);
    expect(passingBeltOn(calendarToTdb(2012, 10, 5))).toBeNull();
    const june = calendarToTdb(2024, 6, 20, 12);
    expect(passingBeltOn(june)?.since).toBe('May 2024');
    belts.moveTo(june);
    const flux = (l: number) => belts.fluxOn(june, 'electrons', l);
    // Li et al. 2025: between 2.5 and 3.5 radii, apart from the outer belt.
    expect(flux(3)).toBeGreaterThan(flux(3.5));
    expect(flux(5)).toBeGreaterThan(flux(3.5));
  });

  it('comes to the same belts whether the clock ran or jumped', () => {
    const [ran, jumped] = [measured(), measured()];
    const end = calendarToTdb(2003, 11, 20, 1);
    for (let tdb = end - 90; tdb < end; tdb += 0.2) ran.moveTo(tdb);
    for (const one of [ran, jumped]) one.moveTo(end);
    for (const l of [3, 4, 5, 6]) {
      const [a, b] = [ran, jumped].map((one) => one.fluxOn(end, 'electrons', l));
      expect(a).toBeCloseTo(b, 2);
    }
  });
});

describe('electrons in storms', () => {
  it('peak closer to the Earth the stronger the storms are, as in Shprits et al. 2005', () => {
    const peaks = [2, 4, 6].map((kp) => {
      const belt = new ElectronBelt(() => kp);
      belt.moveTo(0);
      const flux = (l: number) => fluxAt(l, belt.at(l, 0));
      const l = peakOf(flux, 2, 6.9);
      return { l, flux: flux(l) };
    });
    expect(peaks[0].l).toBeGreaterThan(peaks[1].l);
    expect(peaks[1].l).toBeGreaterThan(peaks[2].l);
    expect(peaks[2].flux).toBeGreaterThan(10 * peaks[0].flux);
    // Carpenter & Anderson 1992.
    expect(plasmapause(0)).toBeCloseTo(5.6);
    expect(plasmapause(9)).toBeCloseTo(1.46);
  });
});

describe('belts of the other planets', () => {
  it('have gaps where moons and rings are', () => {
    const ions = (id: keyof typeof beltShapes, l: number) => levelAt(beltShapes[id], 'ions', l);
    // Io, Mimas and Enceladus, in radii of their planet.
    expect(ions('jupiter', 5.9)).toBeLessThan(0.6 * ions('jupiter', 5));
    expect(ions('jupiter', 5.9)).toBeLessThan(0.6 * ions('jupiter', 7));
    for (const moon of [2.51, 3.08, 3.95]) {
      expect(ions('saturn', moon)).toBeLessThan(0.3 * ions('saturn', moon - 0.15));
      expect(ions('saturn', moon)).toBeLessThan(0.3 * ions('saturn', moon + 0.25));
    }
    for (const l of [1.3, 1.7, 2.2]) {
      expect(ions('saturn', l)).toBe(0);
      expect(levelAt(beltShapes.saturn, 'electrons', l)).toBe(0);
    }
    expect(peakOf((l) => levelAt(beltShapes.neptune, 'electrons', l), 2, 14)).toBeCloseTo(7, 1);
  });

  it.each(['jupiter', 'saturn', 'uranus', 'neptune'] as const)('of %s end at the clouds', (id) => {
    const { bytes: levels } = planetTable(id);
    const reach = beltReach(id);
    for (let row = 0; row < TABLE.latitudes; row++) {
      const latitude = (TABLE.highest * row) / (TABLE.latitudes - 1);
      for (let column = 0; column < TABLE.shells; column++) {
        const l = 1 + ((reach - 1) * column) / (TABLE.shells - 1);
        if (l * Math.cos(latitude) ** 2 > 0.99) continue;
        const at = (row * TABLE.shells + column) * 4;
        expect(levels[at] + levels[at + 1]).toBe(0);
      }
    }
  });
});

describe('the trap', () => {
  const offset = (id: BeltPlanet, date = 2020) => {
    const { center } = offsetDipole(harmonicsOf(id, date));
    return { center, size: length(center) };
  };

  it('has its middle off the middle of the planet', () => {
    const { center, size } = offset('earth');
    // SPENVIS, Magnetic dipole models: table of eccentric dipoles, km, towards the western Pacific.
    for (const [date, ...place] of [
      [1980, -385.41, 247.49, 170.21],
      [2000, -401.86, 300.25, 200.61],
    ]) {
      const there = offset('earth', date).center.map((v) => v * modelRadius('earth'));
      place.forEach((v, axis) => expect(Math.abs(there[axis] - v)).toBeLessThan(3));
    }
    expect(size * modelRadius('earth')).toBeGreaterThan(550);
    expect(Math.atan2(center[1], center[0]) / DEG).toBeGreaterThan(120);
    // Ness et al. 1986: 0.3 radii. Ness et al. 1989: 0.55 radii.
    expect(offset('uranus').size).toBeCloseTo(0.33, 1);
    expect(offset('neptune').size).toBeGreaterThan(0.45);
    expect(offset('neptune').size).toBeLessThan(0.6);
  });

  it('makes its field stronger towards the poles', () => {
    expect(fieldAlong(0)).toBe(1);
    // The mirror point of a line at 60 degrees, from the formula of a dipole.
    expect(fieldAlong(60 * DEG)).toBeCloseTo(Math.sqrt(1 + 3 * 0.75) * 64, 6);
  });

  it('lets particles go around in the times of the textbook', () => {
    const field = {
      strength: dipoleOf(harmonicsOf('earth', 2020)).strength,
      radius: modelRadius('earth'),
    };
    // Walt 1994, for 1 MeV at 4.5 and 6.6 radii: about a quarter and a sixth of an hour.
    expect(timesOf('electrons', 1, 4.5, field).around).toBeCloseTo(14, 0);
    expect(timesOf('electrons', 1, 6.6, field).around).toBeCloseTo(9.5, 0);
    expect(timesOf('electrons', 1, 4.5, field).swing).toBeLessThan(0.5);
    // Slow particles take as long as their energy is small.
    const [slow, fast] = [1, 2].map((energy) => timesOf('ions', energy, 2, field).around);
    expect(slow / fast).toBeCloseTo(2, 1);
  });

  it('sends electrons east at the Earth and west at Jupiter and Saturn', () => {
    expect(driftsEast('earth', 'electrons')).toBe(true);
    expect(driftsEast('earth', 'ions')).toBe(false);
    expect(driftsEast('jupiter', 'electrons')).toBe(false);
    expect(driftsEast('saturn', 'electrons')).toBe(false);
  });
});

describe('the edge of the cold plasma', () => {
  it('moves in with the storm of May 2024 and out again after it', () => {
    const model = new RadiationModel({ data: { record } } as unknown as AuroraModel);
    const [calm, storm, after] = [-1, 0.6, 5].map((days) => model.plasmaEdgeAt(STORM_2024 + days));
    // Carpenter & Anderson 1992, with the highest Kp of the day: 9 on 10 and 11 May.
    expect(storm).toBeCloseTo(5.6 - 0.46 * 9, 2);
    expect(calm).toBeGreaterThan(storm + 1);
    expect(after).toBeGreaterThan(storm + 1);
  });
});

describe('the record that drives the storms', () => {
  it('is used as it is, and repeated by cycles of the Sun outside of it', () => {
    const model = new RadiationModel({ data: { record } } as unknown as AuroraModel);
    const inside = calendarToTdb(2003, 10, 30, 1);
    expect(model.storminessAt(inside)).toEqual({ kp: record.kpAt(inside), measuredOn: inside });
    for (const tdb of [
      calendarToTdb(2026, 12, 23),
      calendarToTdb(2090, 1, 1),
      calendarToTdb(1900, 1, 1),
    ]) {
      const { measuredOn } = model.storminessAt(tdb);
      expect(record.kpAt(measuredOn)).not.toBeNull();
      expect(Math.abs(((tdb - measuredOn) / 365.25) % 11)).toBeCloseTo(0, 6);
    }
  });
});
