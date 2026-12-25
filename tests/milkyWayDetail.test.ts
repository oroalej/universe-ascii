import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEG, TAU } from '@/core/constants.ts';
import {
  carried,
  coreClouds,
  HOLE_ON_SKY,
  inCore,
  onRing,
  radioThreads,
  RING,
  RING_TURN,
  WIND_LOBES,
} from '@/core/galaxy/core.ts';
import { drawCoreGas, FULL_GAS, GAS_CELLS, GAS_VOLUME } from '@/core/galaxy/coreGas.ts';
import {
  coldClouds,
  evenPlaces,
  fermiBubbles,
  type GasBubble,
  risen,
  starStreams,
  streamLength,
  streamStars,
  xRayBubbles,
} from '@/core/galaxy/halo.ts';
import {
  ARM_BOX,
  armPaths,
  drawArms,
  GAS_DISC,
  moveYoungDisc,
  SHELL,
  YOUNG,
  youngDisc,
} from '@/core/galaxy/miniSpiral.ts';
import { drawNearGas, NEAR_CELLS, nearClouds, radcliffeWave } from '@/core/galaxy/nearGas.ts';
import { BLACK_HOLE } from '@/core/galaxy/sagittariusA.ts';
import { armRadius, arms, armSpan, armWidth } from '@/core/galaxy/structure.ts';
import { direction, GALACTIC_TO_ICRF } from '@/core/math/frames.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { cross, distance, dot, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';

const published = JSON.parse(readFileSync('tests/fixtures/milky-way.json', 'utf8')) as {
  miniSpiral: { points: [arm: string, east: number, north: number, away: number][] };
  fermiEdges: { points: [longitude: number, latitude: number][] };
  southernEdge: { circle: [longitude: number, latitude: number, radius: number] };
  streams: { points: [name: string, ra: number, dec: number, distance: number][] };
  youngStars: { points: [name: string, east: number, north: number][] };
  farSide: {
    points: [name: string, arm: string, l: number, b: number, away: number, error: number][];
  };
};

function finish<T>(work: Generator<void, T, void>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

describe('the gas next to the black hole', () => {
  /** Arcseconds east and north of the black hole. */
  const onSky = ([, y, z]: Readonly<Vec3>): [number, number] => {
    const [sin, cos] = [Math.sin(31.4 * DEG), Math.cos(31.4 * DEG)];
    const arcseconds = 3600 / DEG / BLACK_HOLE.distance;
    return [(y * sin - z * cos) * arcseconds, (y * cos + z * sin) * arcseconds];
  };

  it('flows where its arms were measured, and as fast', () => {
    const misses: number[] = [];
    const slips: number[] = [];
    for (const [name, east, north, away] of published.miniSpiral.points) {
      const arm = armPaths.find((path) => path.name === name)!;
      const offs = arm.places.map((place) => {
        const [e, n] = onSky(place);
        return Math.hypot(e - east, n - north);
      });
      const i = Math.min(arm.places.length - 2, Math.max(1, offs.indexOf(Math.min(...offs))));
      misses.push(offs[i]);
      // Parsecs per year between two places, as km/s.
      const years = (2 * arm.years) / (arm.places.length - 1);
      const speed = ((arm.places[i + 1][0] - arm.places[i - 1][0]) / years) * 977_792;
      slips.push(speed - away);
    }
    misses.sort((a, b) => a - b);
    // An arcsecond is an eighth of a light-year there. The arms are some six wide.
    expect(misses[Math.floor(misses.length / 2)]).toBeLessThan(0.5);
    expect(misses.at(-1)).toBeLessThan(1.5);
    const typical = slips.map(Math.abs).sort((a, b) => a - b)[Math.floor(slips.length / 2)];
    expect(typical).toBeLessThan(30);
  });

  it('takes tens of thousands of years for a lap', () => {
    for (const { period } of armPaths) {
      expect(period).toBeGreaterThan(40_000);
      expect(period).toBeLessThan(85_000);
    }
  });

  it('lies around the hole as it is seen from here', () => {
    // From the Sun, the disc is seen at 73 degrees from face-on.
    expect(length(GAS_DISC.axis)).toBeCloseTo(1, 9);
    expect(Math.abs(GAS_DISC.axis[0])).toBeCloseTo(Math.cos(72.7 * DEG), 6);
    // The exploded star is east and north of the black hole.
    const [east, north] = onSky(SHELL.center);
    expect(east).toBeCloseTo(49.4, 1);
    expect(north).toBeCloseTo(19.5, 1);
  });

  it('has the young stars where they were seen', () => {
    // The orbits come from one paper, and the places from another one.
    const places = new Float32Array(youngDisc.length * 3);
    moveYoungDisc(2010 - 2026, places);
    for (const [name, east, north] of published.youngStars.points) {
      const at = 3 * youngDisc.findIndex((star) => star.name === name);
      const [e, n] = onSky([places[at], places[at + 1], places[at + 2]]);
      expect(Math.hypot(e - east, n - north), name).toBeLessThan(0.03);
    }
  });

  it('keeps the young stars on their orbits', () => {
    const places = new Float32Array(youngDisc.length * 3);
    for (const years of [0, 700, 50_000]) {
      moveYoungDisc(years, places);
      youngDisc.forEach(({ axis, eccentricity }, i) => {
        const away = Math.hypot(...places.subarray(i * 3, i * 3 + 3));
        expect(away).toBeGreaterThan(axis * (1 - eccentricity) - 1e-4);
        expect(away).toBeLessThan(axis * (1 + eccentricity) + 1e-4);
      });
    }
    // Most of them share a disc: Paumard et al. 2006.
    const lean = youngDisc
      .filter(({ measured }) => measured)
      .map(({ near, ahead }) => dot(cross([0, 0, 0], near, ahead), YOUNG.axis));
    expect(lean.filter((cos) => cos > Math.cos(25 * DEG)).length).toBeGreaterThanOrEqual(14);
  });

  it('fills its box without touching the sides', () => {
    const values = finish(drawArms());
    const { cells } = ARM_BOX;
    expect(values).toHaveLength(cells ** 3);
    expect(values.reduce((most, value) => Math.max(most, value), 0)).toBeGreaterThan(150);
    for (let i = 0; i < cells ** 2; i++) expect(values[i]).toBeLessThan(40);
  });
});

describe('the ring of gas around the centre', () => {
  it('puts every cloud where it is on our sky', () => {
    const [x, y, z] = inCore(HOLE_ON_SKY.longitude, HOLE_ON_SKY.latitude);
    expect([x, y, z].map(Math.abs)).toEqual([0, 0, 0]);
    // Sagittarius B2 is 0.7 degrees from the black hole.
    const cloud = coreClouds.find(({ name }) => name === 'Sagittarius B2')!;
    const angle = Math.hypot(cloud.place[1], cloud.place[2]) / BLACK_HOLE.distance / DEG;
    expect(angle).toBeCloseTo(0.72, 1);
  });

  it('carries the clouds around and back', () => {
    for (const { place } of coreClouds) {
      const lap = TAU / RING_TURN;
      expect(distance(carried(place, lap), place)).toBeLessThan(1e-6 * length(place) + 1e-6);
      // They keep their distance from the ring.
      const later = carried(place, 0.3 * lap);
      expect(onRing(later).out).toBeCloseTo(onRing(place).out, 6);
      // From above the north pole the Galaxy turns clockwise, and so does the ring.
      const soon = carried(place, 1e-3);
      expect(place[0] * soon[1] - place[1] * soon[0]).toBeLessThan(0);
    }
  });

  it('has as much gas as was measured, thickest in the clouds', () => {
    const values = finish(drawCoreGas());
    const [around, across, high] = GAS_CELLS;
    expect(values).toHaveLength(around * across * high);
    let [mass, thickest] = [0, 0];
    values.forEach((value, i) => {
      const density = FULL_GAS * (value / 255) ** 2;
      const row = Math.floor(i / around) % across;
      const out = GAS_VOLUME.in + ((row + 0.5) / across) * (GAS_VOLUME.out - GAS_VOLUME.in);
      const area = (RING.long * RING.short * out * (GAS_VOLUME.out - GAS_VOLUME.in)) / across;
      mass += density * area * (TAU / around) * ((2 * GAS_VOLUME.over) / high);
      if (density > thickest) thickest = density;
    });
    // 30 to 50 million Suns, in units of 10,000.
    expect(mass).toBeGreaterThan(3000);
    expect(mass).toBeLessThan(5000);
    expect(thickest).toBeGreaterThan(0.1);
  });

  it('has the radio bubbles as large as they were measured', () => {
    // 430 by 140 pc, for a black hole 8.5 kpc away: Heywood et al. 2019.
    expect(((WIND_LOBES.north + WIND_LOBES.south) / BLACK_HOLE.distance) * 8500).toBeCloseTo(
      430,
      -1,
    );
    expect(2 * WIND_LOBES.radius).toBe(140);
  });

  it('knows how long the threads are', () => {
    expect(radioThreads.length).toBeGreaterThan(50);
    for (const { length: long, place } of radioThreads) {
      expect(long).toBeGreaterThan(0);
      expect(long).toBeLessThan(80);
      expect(place[0]).toBe(0);
    }
  });
});

describe('the Outer Arm', () => {
  const [norma, outer] = ['norma', 'outer'].map((id) => arms.find((arm) => arm.id === id)!);

  it('lies where its star-forming regions are', () => {
    // Reid et al. 2019, table 2: 12.24 kpc at 18 degrees, with the Sun at 8.15.
    expect(armRadius(outer, 18)).toBeCloseTo((12.24 * SUN_GALACTIC_RADIUS_KPC) / 8.15, 2);
    expect(armRadius(outer, 71)).toBeCloseTo((10.5 * SUN_GALACTIC_RADIUS_KPC) / 8.15, 1);
  });

  it('takes over from the Norma Arm after one lap', () => {
    const [from] = armSpan(norma);
    const [, to] = armSpan(outer);
    expect(to).toBeCloseTo(norma.from + 360, 0);
    for (let at = Math.ceil(from); at <= norma.from; at += 5) {
      expect(armRadius(outer, at + 360)).toBeCloseTo(armRadius(norma, at), 1);
    }
    expect(armWidth(outer, armRadius(outer, to))).toBeCloseTo(norma.width, 1);
  });
});

describe('the arms behind the centre', () => {
  const byId = (id: string) => arms.find((arm) => arm.id === id)!;

  it('pass the regions of young stars that were measured there', () => {
    const offs = published.farSide.points.map(([, id, l, b, away, error]) => {
      const [x, y] = scale([0, 0, 0], direction(l, b), away);
      const azimuth = Math.atan2(y, SUN_GALACTIC_RADIUS_KPC - x) / DEG;
      const radius = Math.hypot(x - SUN_GALACTIC_RADIUS_KPC, y);
      return Math.abs(armRadius(byId(id), azimuth) - radius) / error;
    });
    expect(Math.max(...offs)).toBeLessThan(1.25);
  });

  it('follow the long arm of gas beyond them', () => {
    // Sun et al. 2024, arXiv 2411.11220, table 1: 16.2 kpc at 47 degrees, with a pitch of 12.3 degrees.
    for (const azimuth of [80, 100, 120, 140, 155]) {
      const measured = 16.2 * Math.exp(-Math.tan(12.3 * DEG) * (azimuth - 47) * DEG);
      expect(Math.abs(armRadius(byId('scutum'), azimuth - 360) - measured)).toBeLessThan(0.5);
    }
  });
});

describe('the bubbles above and below', () => {
  /** Whether a line of sight from the Sun [kpc] meets a bubble. */
  const meets = ({ center, axis, long, wide }: GasBubble, l: number, b: number): boolean => {
    const ray: Vec3 = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
    const squeeze = (v: Readonly<Vec3>): Vec3 => {
      const along = dot(v, axis);
      return v.map((part, i) => (part - along * axis[i]) / wide + (along * axis[i]) / long) as Vec3;
    };
    const eye = squeeze(sub([0, 0, 0], [-SUN_GALACTIC_RADIUS_KPC, 0, 0], center));
    const way = squeeze(ray);
    const [a, half, c] = [dot(way, way), dot(eye, way), dot(eye, eye) - 1];
    return half * half > a * c;
  };

  it('have their edges where Fermi saw them', () => {
    const offs = published.fermiEdges.points.map(([l, b]) => {
      const bubble = fermiBubbles[b > 0 ? 0 : 1];
      // How far the edge of the model is from the measured one, along the same latitude.
      const side = Math.sign(l + 3.5);
      let edge = 0;
      for (let far = 0; far < 60; far += 0.25) {
        if (meets(bubble, (-3.5 + side * far) * DEG, b * DEG)) edge = far;
      }
      return Math.abs(Math.abs(l + 3.5) - edge) * Math.cos(b * DEG);
    });
    offs.sort((a, b) => a - b);
    expect(offs[Math.floor(offs.length / 2)]).toBeLessThan(3);
    expect(offs.at(-1)).toBeLessThan(5);
  });

  it('have a southern edge where eROSITA saw it', () => {
    const [l0, b0, radius] = published.southernEdge.circle;
    const middle = direction(l0, b0);
    const offs = [28, 33, 38, 43, 48].map((l) => {
      // The upper of the two places where the circle crosses this longitude.
      let b = 0;
      while (dot(direction(l, b), middle) < Math.cos(radius * DEG)) b -= 0.1;
      const seen = direction(l, b);
      const inside = meets(xRayBubbles[1], l * DEG, b * DEG);
      let nearest = 180;
      for (let x = l - 25; x <= l + 25; x += 0.5) {
        for (let y = b - 25; y <= Math.min(0, b + 25); y += 0.5) {
          if (meets(xRayBubbles[1], x * DEG, y * DEG) === inside) continue;
          nearest = Math.min(nearest, Math.acos(dot(direction(x, y), seen)) / DEG);
        }
      }
      return nearest;
    });
    expect(Math.hypot(...offs) / Math.sqrt(offs.length)).toBeLessThan(5.2);
  });

  it('hold the measured cold clouds', () => {
    const { center, axis, long, wide } = fermiBubbles[0];
    for (const cloud of coldClouds) {
      const off = sub([0, 0, 0], cloud, center);
      const along = dot(off, axis);
      const across = Math.sqrt(dot(off, off) - along * along);
      expect(Math.hypot(along / long, across / wide)).toBeLessThan(1);
      // They rise away from the centre.
      expect(length(risen(cloud, 1)) - length(cloud)).toBeCloseTo(0.337, 2);
    }
  });

  it('stand on the centre, the outer ones around the inner ones', () => {
    for (const [i, inner] of fermiBubbles.entries()) {
      const outer = xRayBubbles[i];
      expect(length(inner.center)).toBeCloseTo(inner.long, 9);
      expect(Math.abs(length(outer.center) - outer.long)).toBeLessThan(0.15);
      const top = scale([0, 0, 0], inner.axis, 2 * inner.long);
      expect(distance(top, outer.center)).toBeLessThan(outer.long);
    }
  });
});

describe('the streams of stars', () => {
  it('run through their measured places', () => {
    for (const [name, ra, dec, away] of published.streams.points) {
      const stream = starStreams.find((one) => one.name === name)!;
      const toward = applyTranspose([0, 0, 0], GALACTIC_TO_ICRF, direction(ra, dec));
      const place = scale([0, 0, 0], toward, away);
      place[0] -= SUN_GALACTIC_RADIUS_KPC;
      const off = Math.min(...evenPlaces(stream, 200).map((at) => distance(at, place)));
      expect(off, name).toBeLessThan(0.02 * away + 0.1);
    }
  });

  it('are long and thin, and move no faster than the Galaxy allows', () => {
    expect(new Set(starStreams.map(({ name }) => name)).size).toBe(starStreams.length);
    for (const stream of starStreams) {
      expect(streamLength(stream), stream.name).toBeGreaterThan(0.7);
      expect(stream.width, stream.name).toBeLessThan(streamLength(stream));
      expect(Math.abs(stream.speed), stream.name).toBeLessThan(0.62);
    }
    // The Sagittarius Dwarf is in the middle of its own stream.
    const dwarf: Vec3 = [17.9, 2.56, -6.56];
    const off = Math.min(...evenPlaces(starStreams[0], 400).map((at) => distance(at, dwarf)));
    expect(off).toBeLessThan(1);
  });

  it('have stars along all of them', () => {
    const { along, off, light } = streamStars();
    expect(along).toHaveLength(2 * light.length);
    expect(off).toHaveLength(3 * light.length);
    const rows = new Set(along.filter((_, i) => i % 2 === 1));
    expect(rows.size).toBe(starStreams.length);
    expect(off.every(Number.isFinite)).toBe(true);
  });
});

describe('the clouds around the Sun', () => {
  it('stand at their measured distances', () => {
    const away = (name: string) => length(nearClouds.find((cloud) => cloud.name === name)!.place);
    expect(away('Taurus')).toBeGreaterThan(135);
    expect(away('Taurus')).toBeLessThan(165);
    expect(away('Perseus')).toBeGreaterThan(265);
    expect(away('Perseus')).toBeLessThan(315);
    expect(nearClouds).toHaveLength(95);
  });

  it('follow a wave of 2.7 kiloparsecs that goes up and down', () => {
    let long = 0;
    for (let i = 1; i < radcliffeWave.length; i++) {
      long += distance(radcliffeWave[i - 1], radcliffeWave[i]);
    }
    expect(long).toBeGreaterThan(2400);
    expect(long).toBeLessThan(2800);
    const heights = radcliffeWave.map(([, , z]) => z);
    expect(Math.min(...heights)).toBeLessThan(-150);
    expect(Math.max(...heights)).toBeGreaterThan(50);
    // The formula of Konietzka et al. 2024, with a place along the wave in pc.
    const height = (s: number): number =>
      (-218.64 / (1 + ((s - 544.99) / 740.01) ** 2)) *
      Math.sin((TAU * s) / (4779.9 - 1.46 * s) - 0.15);
    radcliffeWave
      .slice(0, 25)
      .forEach(([, , z], i) => expect(Math.abs(z - height(100 * i)), `${i}`).toBeLessThan(3));
  });

  it('fill their volume', () => {
    const values = finish(drawNearGas());
    expect(values).toHaveLength(NEAR_CELLS[0] * NEAR_CELLS[1] * NEAR_CELLS[2] * 2);
    expect(values.some((value, i) => i % 2 === 0 && value > 120)).toBe(true);
    expect(values.some((value, i) => i % 2 === 1 && value > 60)).toBe(true);
  });
});
