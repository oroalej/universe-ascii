/** Evaluates c[0] + c[1] x + c[2] x^2 + ... */
function poly(x: number, c: readonly number[]): number {
  let sum = 0;
  for (let i = c.length - 1; i >= 0; i--) sum = sum * x + c[i];
  return sum;
}

interface Segment {
  /** First year the segment does not cover. */
  until: number;
  /** Year at which the polynomial argument is zero. */
  origin: number;
  coefficients: readonly number[];
}

/** Espenak & Meeus, "Polynomial Expressions for Delta T" (NASA eclipse web site), 1600 onwards. */
const SEGMENTS: readonly Segment[] = [
  { until: 1700, origin: 1600, coefficients: [120, -0.9808, -0.01532, 1 / 7129] },
  {
    until: 1800,
    origin: 1700,
    coefficients: [8.83, 0.1603, -0.0059285, 0.00013336, -1 / 1_174_000],
  },
  {
    until: 1860,
    origin: 1800,
    coefficients: [
      13.72, -0.332447, 0.0068612, 0.0041116, -0.00037436, 0.0000121272, -0.0000001699,
      0.000000000875,
    ],
  },
  {
    until: 1900,
    origin: 1860,
    coefficients: [7.62, 0.5737, -0.251754, 0.01680668, -0.0004473624, 1 / 233_174],
  },
  {
    until: 1920,
    origin: 1900,
    coefficients: [-2.79, 1.494119, -0.0598939, 0.0061966, -0.000197],
  },
  { until: 1941, origin: 1920, coefficients: [21.2, 0.84493, -0.0761, 0.0020936] },
  { until: 1961, origin: 1950, coefficients: [29.07, 0.407, -1 / 233, 1 / 2547] },
  { until: 1986, origin: 1975, coefficients: [45.45, 1.067, -1 / 260, -1 / 718] },
  {
    until: 2005,
    origin: 2000,
    coefficients: [63.86, 0.3345, -0.060374, 0.0017275, 0.000651814, 0.00002373599],
  },
  { until: 2050, origin: 2000, coefficients: [62.92, 0.32217, 0.005589] },
];

/**
 * Delta T = TT - UT1 in seconds for a decimal year.
 *
 * Values after 2005 are the authors' extrapolation. Outside 1600-2150 only
 * their long-term parabola is used, which is good to minutes at best.
 */
export function deltaT(year: number): number {
  const parabola = -20 + 32 * ((year - 1820) / 100) ** 2;
  if (year < 1600 || year >= 2150) return parabola;
  const segment = SEGMENTS.find((s) => year < s.until);
  if (!segment) return parabola - 0.5628 * (2150 - year);
  return poly(year - segment.origin, segment.coefficients);
}
