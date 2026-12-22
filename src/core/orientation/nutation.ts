import { DEG } from '@/core/constants.ts';

const ARCSEC = DEG / 3600;
/** The published coefficients are in units of 0.1 microarcsecond. */
const UNIT = ARCSEC * 1e-7;

/**
 * Largest luni-solar terms of the IAU 2000B nutation series (McCarthy & Luzum
 * 2003). Columns: multiples of l, l', F, D, Omega; longitude sine, its rate per
 * century, longitude cosine; obliquity cosine, its rate per century, obliquity sine.
 * Every term above 0.01" is kept. Against the full IAU 2006/2000A series the error
 * stays below 0.05" in longitude and 0.02" in obliquity from 1800 to 2200.
 */
const TERMS: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 1, -172064161, -174666, 33386, 92052331, 9086, 15377],
  [0, 0, 2, -2, 2, -13170906, -1675, -13696, 5730336, -3015, -4587],
  [0, 0, 2, 0, 2, -2276413, -234, 2796, 978459, -485, 1374],
  [0, 0, 0, 0, 2, 2074554, 207, -698, -897492, 470, -291],
  [0, 1, 0, 0, 0, 1475877, -3633, 11817, 73871, -184, -1924],
  [0, 1, 2, -2, 2, -516821, 1226, -524, 224386, -677, -174],
  [1, 0, 0, 0, 0, 711159, 73, -872, -6750, 0, 358],
  [0, 0, 2, 0, 1, -387298, -367, 380, 200728, 18, 318],
  [1, 0, 2, 0, 2, -301461, -36, 816, 129025, -63, 367],
  [0, -1, 2, -2, 2, 215829, -494, 111, -95929, 299, 132],
  [0, 0, 2, -2, 1, 128227, 137, 181, -68982, -9, 39],
  [-1, 0, 2, 0, 2, 123457, 11, 19, -53311, 32, -4],
  [-1, 0, 0, 2, 0, 156994, 10, -168, -1235, 0, 82],
];

export interface Nutation {
  /** Nutation in longitude and obliquity, radians. */
  dpsi: number;
  deps: number;
  /** Mean longitude of the Moon's ascending node, radians. */
  node: number;
}

/** `t` is Julian centuries of TDB (or TT, the difference is irrelevant) since J2000.0. */
export function nutation(t: number): Nutation {
  // Delaunay arguments of the 2000B model, linear by design.
  const l = (485868.249036 + 1717915923.2178 * t) * ARCSEC;
  const lp = (1287104.79305 + 129596581.0481 * t) * ARCSEC;
  const f = (335779.526232 + 1739527262.8478 * t) * ARCSEC;
  const d = (1072260.70369 + 1602961601.209 * t) * ARCSEC;
  const node = (450160.398036 - 6962890.5431 * t) * ARCSEC;

  let dpsi = 0;
  let deps = 0;
  for (const c of TERMS) {
    const argument = c[0] * l + c[1] * lp + c[2] * f + c[3] * d + c[4] * node;
    const sin = Math.sin(argument);
    const cos = Math.cos(argument);
    dpsi += (c[5] + c[6] * t) * sin + c[7] * cos;
    deps += (c[8] + c[9] * t) * cos + c[10] * sin;
  }
  return { dpsi: dpsi * UNIT, deps: deps * UNIT, node };
}
