/**
 * Fits the moons without a published compact theory (Neptune's and Pluto's), and the
 * longitude correction of Mimas, to JPL Horizons positions.
 *
 *   node tools/satellites/fit-ellipses.mjs
 *
 * Prints the elements to paste into src/core/ephemeris/satellites/ellipses.ts and
 * theories.ts. The samples are in horizons-samples.json.
 *
 * Mind the aliasing. The samples lie 1826.25 days apart, so mean motions that differ by
 * 360/1826.25 = 0.197 deg/day fit equally well. The start values below select the true
 * one: IAU synchronous rotation rates for Triton, Proteus and Charon, and JPL's mean
 * periods for the rest.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { leastSquares } from './fit.mjs';

const src = new URL('../../src/', import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith('@/') ? src + specifier.slice(2) : specifier, context),
});
const satellites = `${src}core/ephemeris/satellites/`;
const { PrecessingEllipse } = await import(`${satellites}PrecessingEllipse.ts`);
const { EquinoctialTheory } = await import(`${satellites}EquinoctialTheory.ts`);
const { TASS17_MOONS } = await import(`${satellites}data/tass17Tables.ts`);
const { correctLongitude } = await import(`${satellites}correctLongitude.ts`);
const { TASS17_FRAME, TASS17_EPOCH_OFFSET } = await import(`${satellites}theories.ts`);

const samples = JSON.parse(readFileSync(new URL('./horizons-samples.json', import.meta.url)));
const rowsOf = (name) =>
  samples.moons[name].rows.map(([jd, ...position]) => ({ tdb: jd - 2451545, position }));

const state = { position: [0, 0, 0], velocity: [0, 0, 0] };

/** Fits `count` numbers that `build` turns into a TrajectorySource. */
function fit(name, build, start, steps, offset = () => [0, 0, 0]) {
  const data = rowsOf(name);
  const residualsOn = (rows) => (x) => {
    const source = build(x);
    return rows.flatMap(({ tdb, position }) => {
      const extra = offset(tdb);
      source.stateAt(tdb, state);
      return position.map((p, i) => state.position[i] + extra[i] - p);
    });
  };
  const lengths = (r) =>
    Array.from({ length: r.length / 3 }, (_, i) => Math.hypot(...r.slice(3 * i, 3 * i + 3)));
  const best = leastSquares(residualsOn(data), start, steps);
  const errors = lengths(residualsOn(data)(best.x));
  // Leave-one-out: refit without each sample and predict it. Exposes overfitting.
  const predicted = data.map((row) => {
    const others = data.filter((r) => r !== row);
    return lengths(residualsOn([row])(leastSquares(residualsOn(others), best.x, steps).x))[0];
  });
  const rms = (e) => Math.sqrt(e.reduce((s, q) => s + q * q, 0) / e.length).toFixed(1);
  console.log(
    `\n${name}: fit rms ${rms(errors)} km, max ${Math.max(...errors).toFixed(1)} km; ` +
      `leave-one-out rms ${rms(predicted)} km, max ${Math.max(...predicted).toFixed(1)} km`,
  );
  return best.x;
}

const STEP = {
  poleRa: 1e-4,
  poleDec: 1e-4,
  semiMajorAxisKm: 1,
  eccentricity: 1e-6,
  inclination: 1e-4,
  node: 1e-4,
  nodeRate: 1e-8,
  pericentreLongitude: 1e-3,
  pericentreLongitudeRate: 1e-8,
  meanLongitude: 1e-4,
  meanLongitudeRate: 1e-8,
};

/** Fits the `free` elements of a precessing ellipse, plus optional long-period terms. */
function fitEllipse(name, start, free, { offset, harmonics = [] } = {}) {
  const channels = ['lambda', 'k', 'h', 'q', 'p'];
  const build = (x) => {
    const elements = { ...start };
    free.forEach((key, i) => (elements[key] = x[i]));
    if (harmonics.length) {
      elements.longPeriod = harmonics.map(({ phase, rate }, n) => {
        const at = free.length + n * 10;
        const pairs = channels.map((c, j) => [c, [x[at + 2 * j], x[at + 2 * j + 1]]]);
        return { phase, rate, ...Object.fromEntries(pairs) };
      });
    }
    return elements;
  };
  const x0 = [...free.map((k) => start[k]), ...harmonics.flatMap(() => Array(10).fill(0))];
  const steps = [
    ...free.map((k) => STEP[k]),
    ...harmonics.flatMap(() => [1e-4, 1e-4, ...Array(8).fill(1e-6)]),
  ];
  const x = fit(name, (v) => new PrecessingEllipse(build(v)), x0, steps, offset);
  const elements = build(x);
  for (const key of ['node', 'pericentreLongitude', 'meanLongitude']) {
    elements[key] = ((elements[key] % 360) + 360) % 360;
  }
  console.log(
    JSON.stringify(elements, (_, v) => (typeof v === 'number' ? +v.toPrecision(12) : v), 1),
  );
  return elements;
}

const circular = {
  eccentricity: 0,
  inclination: 0,
  node: 0,
  nodeRate: 0,
  pericentreLongitude: 0,
  pericentreLongitudeRate: 0,
};
const POLE = ['poleRa', 'poleDec'];
const MEAN = ['semiMajorAxisKm', 'meanLongitude', 'meanLongitudeRate'];
const NODE = ['inclination', 'node', 'nodeRate'];
const APSE = ['eccentricity', 'pericentreLongitude'];

// Mean longitude rate = sidereal rate about the orbit normal (IAU 61.2572637) + node rate.
const triton = fitEllipse(
  'triton',
  {
    ...circular,
    poleRa: 299.407,
    poleDec: 43.334,
    semiMajorAxisKm: 354761,
    inclination: 156.953,
    node: 177.742,
    nodeRate: 0.00144174,
    meanLongitude: 236.238,
    meanLongitudeRate: 61.2587,
  },
  [...POLE, ...MEAN, ...NODE],
);

// Neptune's equator, which carries Proteus, precesses about the same pole as Triton's orbit.
fitEllipse(
  'proteus',
  {
    ...circular,
    poleRa: triton.poleRa,
    poleDec: triton.poleDec,
    semiMajorAxisKm: 117647,
    eccentricity: 0.00049,
    inclination: 0.918,
    node: 357.767,
    nodeRate: 0.0015031,
    pericentreLongitude: 17.18,
    pericentreLongitudeRate: 0.07707,
    meanLongitude: 274.081,
    meanLongitudeRate: 320.76564,
  },
  [...MEAN, ...NODE, ...APSE, 'pericentreLongitudeRate'],
);

// The Sun forces Nereid's wide, eccentric orbit at once and twice Neptune's orbital rate.
const neptune = { longitude: 304.88, rate: 0.005981 };
fitEllipse(
  'nereid',
  {
    ...circular,
    poleRa: 270,
    poleDec: 90 - 84381.448 / 3600,
    semiMajorAxisKm: 5514300,
    eccentricity: 0.7507,
    inclination: 5.05,
    node: 320.47,
    pericentreLongitude: 256.12,
    meanLongitude: 112.88,
    meanLongitudeRate: 0.9996107,
  },
  [...MEAN, ...NODE, ...APSE, 'pericentreLongitudeRate'],
  {
    harmonics: [1, 2].map((n) => ({ phase: n * neptune.longitude, rate: n * neptune.rate })),
  },
);

const charon = fitEllipse(
  'charon',
  {
    ...circular,
    poleRa: 133.007,
    poleDec: -6.2447,
    semiMajorAxisKm: 19595.7,
    eccentricity: 1.46e-4,
    pericentreLongitude: 152.8,
    meanLongitude: 304.125,
    meanLongitudeRate: 56.36253,
  },
  [...POLE, ...MEAN, ...APSE],
);

// Nix and Hydra circle the barycentre, but are wanted relative to Pluto itself.
const PLUTO_OFFSET = 0.10877; // Charon's share of the mass of the pair (GM 106.1 of 975.4)
const charonSource = new PrecessingEllipse(charon);
const plutoToBarycentre = (tdb) => {
  charonSource.stateAt(tdb, state);
  return state.position.map((p) => p * PLUTO_OFFSET);
};
for (const [name, start] of Object.entries({
  nix: { a: 48694, e: 0.002, w: 151.7, wRate: 0.18989, l: 92.098, n: 14.484169 },
  hydra: { a: 64738, e: 0.0056, w: 258.27, wRate: 0.07, l: 232.98, n: 360 / 38.2018 },
})) {
  let elements = {
    ...circular,
    poleRa: charon.poleRa,
    poleDec: charon.poleDec,
    semiMajorAxisKm: start.a,
    eccentricity: start.e,
    pericentreLongitude: start.w,
    pericentreLongitudeRate: start.wRate,
    meanLongitude: start.l,
    meanLongitudeRate: start.n,
  };
  fitEllipse(name, elements, [...POLE, ...MEAN, ...APSE, 'pericentreLongitudeRate'], {
    offset: plutoToBarycentre,
  });
}

// Mimas: TASS 1.7 predates Cassini, and its longitude drifts by up to 2500 km against
// SAT441. Refit the mean longitude (offset and rate) and the 43 degree libration of the
// Mimas-Tethys resonance (amplitude, phase and frequency), keeping everything else.
const mimas = TASS17_MOONS[0];
const longPeriodTerms = mimas.series[1][0].terms;
let at = 0;
for (let i = 0; i < longPeriodTerms.length; i += 3) {
  if (longPeriodTerms[i] > longPeriodTerms[at]) at = i;
}
const libration = longPeriodTerms.slice(at, at + 3);
const buildMimas = ([offset, rate, ...refitted]) =>
  new EquinoctialTheory({
    moons: [
      correctLongitude(mimas, { offset, rate, libration, refitted }),
      ...TASS17_MOONS.slice(1),
    ],
    epochOffset: TASS17_EPOCH_OFFSET,
    frame: TASS17_FRAME,
    coupledMoons: 7,
  }).sources().mimas;
const correction = fit('mimas', buildMimas, [0, 0, ...libration], [1e-5, 1e-9, 1e-5, 1e-5, 1e-9]);
console.log('libration term in TASS 1.7:', libration);
console.log(
  'offset, rate, refitted term:',
  correction.map((v) => +v.toPrecision(10)),
);
