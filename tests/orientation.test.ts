import { describe, expect, it } from 'vitest';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import type { IauRotation, RotationModel } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import {
  identity,
  multiply,
  rotationX,
  rotationZ,
  transpose,
  type Mat3,
} from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { earthBodyToIcrf } from '@/core/orientation/earth.ts';
import {
  bodyToIcrf,
  greenwichApparentSiderealTime,
  greenwichMeanSiderealTime,
  planetographicLatitude,
  poleAndMeridian,
  subPoint,
  subsolarPoint,
} from '@/core/orientation/index.ts';
import { calendarToTdb, jdToTdb } from '@/core/time/index.ts';

// Direction fixtures were computed from JPL DE440 with jplephem, corrected for
// light time (and aberration for the Sun seen from Earth). Unit vectors, ICRF.

function rotationOf(id: string): RotationModel {
  const rotation = bodyById(id)?.rotation;
  if (!rotation) throw new Error(`${id} has no rotation model`);
  return rotation;
}

const maxDifference = (a: readonly number[], b: readonly number[]): number =>
  Math.max(...a.map((value, i) => Math.abs(value - b[i])));

describe('IAU rotation model', () => {
  it('equals Rz(90 + ra) Rx(90 - dec) Rz(W)', () => {
    const model: IauRotation = { model: 'iau', poleRa: [37, 0], poleDec: [-21, 0], w: [123, 0, 0] };
    const expected = multiply(
      multiply(rotationZ(127 * DEG), rotationX(111 * DEG)),
      rotationZ(123 * DEG),
    );
    expect(maxDifference(bodyToIcrf(model, 0, identity()), expected)).toBeLessThan(1e-14);
  });

  it('gives a proper rotation for every body in the catalogue', () => {
    for (const { id, rotation } of bodies) {
      if (!rotation) continue;
      const m = bodyToIcrf(rotation, 9852.3, identity());
      expect(maxDifference(multiply(m, transpose(m)), identity()), id).toBeLessThan(1e-12);
      const determinant =
        m[0] * (m[4] * m[8] - m[5] * m[7]) -
        m[1] * (m[3] * m[8] - m[5] * m[6]) +
        m[2] * (m[3] * m[7] - m[4] * m[6]);
      expect(determinant, id).toBeCloseTo(1, 12);
    }
  });
});

describe('Earth', () => {
  const earth = rotationOf('earth');

  it('matches the sidereal times of Meeus, Astronomical Algorithms, example 12.a', () => {
    // 1987 April 10, 0h UT: mean 13h10m46.3668s, apparent 13h10m46.1351s.
    const ut1 = jdToTdb(2446895.5);
    const tdb = ut1 + 55.7 / 86400;
    const seconds = (angle: number): number => (angle / DEG) * 240;
    const mean = 13 * 3600 + 10 * 60 + 46.3668;
    expect(Math.abs(seconds(greenwichMeanSiderealTime(ut1, tdb)) - mean)).toBeLessThan(0.01);
    const apparent = seconds(greenwichApparentSiderealTime(ut1, tdb));
    expect(Math.abs(apparent - (mean - 0.2317))).toBeLessThan(0.01);
  });

  // Reference matrices: transpose(pnm06a) * Rz(gst06a) from ERFA (the SOFA
  // library), with UT1 = TT - 0.0007 days.
  it.each<[number, Mat3]>([
    [
      -60000.25,
      [
        -0.0562395012, -0.9982892014, -0.0159934018, 0.9984171079, -0.0562423848, -0.0002697795,
        -0.0006301891, -0.0159832582, 0.999872061,
      ],
    ],
    [
      0,
      [
        0.1772209394, 0.9841710918, -0.0000269464, -0.9841710919, 0.1772209387, -0.0000280047,
        -0.000022786, 0.0000314829, 0.9999999992,
      ],
    ],
    [
      9853.125,
      [
        0.7262003764, 0.6874780291, 0.0026406106, -0.6874804721, 0.7262028641, 0.0000241792,
        -0.0019009963, -0.0018329272, 0.9999965133,
      ],
    ],
    [
      70000.75,
      [
        0.4413188522, -0.897157566, 0.0186003347, 0.8973156642, 0.4413892528, -0.0003554392,
        -0.0078911028, 0.0168472337, 0.9998269356,
      ],
    ],
  ])('agrees with ERFA to 0.05 arcseconds at day %d', (tdb, expected) => {
    const m = earthBodyToIcrf(tdb, identity(), tdb - 0.0007);
    expect(maxDifference(m, expected)).toBeLessThan((0.05 / 3600) * DEG);
  });

  it('puts the Sun over the equator at the March 2024 equinox and the tropic at the June solstice', () => {
    const equinox = subsolarPoint(
      earth,
      calendarToTdb(2024, 3, 20, 3, 6),
      [0.999982667, -0.005400776, -0.002344492],
    );
    expect(Math.abs(equinox.lat)).toBeLessThan(0.005);
    const solstice = subsolarPoint(
      earth,
      calendarToTdb(2024, 6, 20, 20, 51),
      [0.00594854, 0.917489136, 0.397716357],
    );
    expect(solstice.lat).toBeCloseTo(23.436, 2);
  });

  it('reproduces the equation of time of Meeus, example 28.b', () => {
    // 1992 October 13, 0h TD: equation of time +13m42.6s, declination -7.78507 degrees.
    const tdb = jdToTdb(2448908.5);
    const { lat, lon } = subsolarPoint(earth, tdb, [-0.939678249, -0.313832218, -0.136066626]);
    // Mean solar noon is at longitude 180 plus the 59.184 s by which UTC lags TT.
    const meanSunLongitude = 180 + 59.184 / 240;
    expect(((meanSunLongitude - lon + 540) % 360) - 180).toBeCloseTo((13 * 60 + 42.6) / 240, 2);
    expect(lat).toBeCloseTo(-7.785, 2);
  });
});

describe('Moon', () => {
  const moon = rotationOf('moon');

  it('matches the libration of Meeus, example 53.a', () => {
    // 1992 April 12, 0h TD: longitude -1.23, latitude +4.20 degrees.
    const { lat, lon } = subPoint(moon, -2820.5, [0.684377542, -0.689367187, -0.237487393]);
    expect(Math.abs(lon + 1.23)).toBeLessThan(0.05);
    expect(Math.abs(lat - 4.2)).toBeLessThan(0.05);
  });

  it.each<[number, Vec3]>([
    [-60000, [0.967551419, 0.25017245, 0.035468254]],
    [-34000, [-0.442344238, -0.850658455, -0.284098167]],
    [-8000, [-0.293758109, 0.908186014, 0.298168303]],
    [18000, [0.849408521, -0.512398613, -0.126304497]],
    [44000, [-0.90719216, -0.343936587, -0.242301484]],
    [70000, [0.558254077, 0.735406205, 0.384096471]],
  ])('keeps Earth within the libration limits at day %i', (tdb, toEarth) => {
    const { lat, lon } = subPoint(moon, tdb, toEarth);
    expect(Math.abs(lon)).toBeLessThan(8);
    expect(Math.abs(lat)).toBeLessThan(8);
  });
});

describe('other planets', () => {
  it('matches the worked example of the NASA GISS Mars24 algorithm', () => {
    // 2000 January 6, 00:00 UTC: subsolar longitude 174.726 W, solar declination -25.228.
    const { lat, lon } = subsolarPoint(
      rotationOf('mars'),
      calendarToTdb(2000, 1, 6),
      [-0.998941223, -0.045599174, 0.006094983],
    );
    expect(Math.abs(-lon - 174.726)).toBeLessThan(0.05);
    // Mars24 quotes the planetographic latitude of the point below the Sun.
    const graphic = planetographicLatitude(lat, { equatorial: 3396.19, polar: 3376.2 });
    expect(Math.abs(graphic + 25.228)).toBeLessThan(0.05);
  });

  it('matches the Jupiter ephemeris of Meeus, example 43.a', () => {
    // 1992 December 16, 0h UT: DE -2.48, DS -2.20, System II central meridian 72.74 W.
    const seen = -2572.49932 - 0.032696156;
    const jupiter = rotationOf('jupiter') as IauRotation;
    const systemTwo: IauRotation = { ...jupiter, w: [43.3, 870.27, 0] };
    const earth = subPoint(systemTwo, seen, [0.978269219, 0.19780505, 0.062148988]);
    expect(Math.abs(earth.lat + 2.48)).toBeLessThan(0.02);
    // Meeus gives the meridian of the illuminated disk, shifted from the geometric
    // one by 57.3 sin^2(phase / 2) degrees; the phase angle here is 9.92 degrees.
    const phaseShift = 57.2958 * Math.sin(4.961 * DEG) ** 2;
    expect(Math.abs(-earth.lon + phaseShift - 72.74)).toBeLessThan(0.1);
    const sun = subsolarPoint(jupiter, seen, [0.999150675, 0.04061826, -0.00693438]);
    expect(Math.abs(sun.lat + 2.2)).toBeLessThan(0.02);
  });

  it('applies the precession term of the pole of Neptune', () => {
    // At J2000.0 N = 357.85 degrees.
    const { ra, dec, w } = poleAndMeridian(rotationOf('neptune') as IauRotation, 0);
    expect(ra).toBeCloseTo(299.36 + 0.7 * Math.sin(357.85 * DEG), 10);
    expect(dec).toBeCloseTo(43.46 - 0.51 * Math.cos(357.85 * DEG), 10);
    expect(w).toBeCloseTo(249.978 - 0.48 * Math.sin(357.85 * DEG), 10);
  });
});

it('converts planetocentric to planetographic latitude', () => {
  const earthRadius = { equatorial: 6378.1366, polar: 6356.7519 };
  expect(planetographicLatitude(45, earthRadius)).toBeCloseTo(45.1924, 3);
  expect(planetographicLatitude(-90, earthRadius)).toBeCloseTo(-90, 9);
  expect(planetographicLatitude(0, earthRadius)).toBe(0);
});
