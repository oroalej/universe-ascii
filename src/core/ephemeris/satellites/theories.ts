/**
 * The published semi-analytic theories, one instance per planet.
 *
 * Each theory is defined in the mean equator (or a fixed plane) of its planet. The
 * matrices below lead straight to the J2000 equator, which agrees with ICRF to about
 * 0.02 arcsec: 0.2 km at Iapetus, far below the errors of the theories.
 */
import { DAYS_PER_JULIAN_CENTURY, DEG } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { correctLongitude } from './correctLongitude.ts';
import { GUST86_MOONS } from './data/gust86Tables.ts';
import { L12_MOONS } from './data/l12Tables.ts';
import { MARS_SAT_MOONS } from './data/marsSatTables.ts';
import { TASS17_MOONS } from './data/tass17Tables.ts';
import { EquinoctialTheory } from './EquinoctialTheory.ts';

/** Days from the epoch of MarsSat (JD 2445053.5) to J2000.0. */
const MARS_SAT_EPOCH_OFFSET = 6491.5;

/** The equator of Mars precesses: node and inclination on the J2000 equator vary linearly. */
function marsEquatorToIcrf(t: number, out: Mat3): void {
  const centuries = (t - MARS_SAT_EPOCH_OFFSET) / DAYS_PER_JULIAN_CENTURY;
  const node = (47.68143 - 0.1061 * centuries) * DEG;
  const inclination = (37.1135 + 0.0609 * centuries) * DEG;
  const cn = Math.cos(node);
  const sn = Math.sin(node);
  const ci = Math.cos(inclination);
  const si = Math.sin(inclination);
  out[0] = cn;
  out[1] = -ci * sn;
  out[2] = si * sn;
  out[3] = sn;
  out[4] = ci * cn;
  out[5] = -si * cn;
  out[6] = 0;
  out[7] = si;
  out[8] = ci;
}

/** Phobos and Deimos: V. Lainey, MarsSat 1.0 (Lainey, Dehant & Pätzold 2007). */
export const marsSat = new EquinoctialTheory({
  moons: MARS_SAT_MOONS,
  epochOffset: MARS_SAT_EPOCH_OFFSET,
  frame: marsEquatorToIcrf,
});

/** Galilean moons: Lainey, Duriez & Vienne, L1.2, epoch 1950-01-01.0, main terms only. */
export const l12 = new EquinoctialTheory({
  moons: L12_MOONS,
  epochOffset: 18262.5,
  // prettier-ignore
  frame: [
    0.999432765338654, 0.0303959428906285, -0.0144994559663353,
    -0.0336771074697641, 0.902057912352809, -0.430299169409101,
    0, 0.430543388542295, 0.902569881273754,
  ],
});

// prettier-ignore
export const TASS17_FRAME: Mat3 = [
  -0.9833472564628459, -0.16038763130132483, 0.08546333092352679,
  0.1667401119524148, -0.9832783769705407, 0.07322136606398094,
  0.07229044385733252, 0.08625219479949252, 0.9936471459321866,
];
export const TASS17_EPOCH_OFFSET = 7305;

/**
 * TASS 1.7 predates Cassini. Against JPL's SAT441 the longitude of Mimas is off by up to
 * 2500 km between 1950 and 2050. This correction, fitted by
 * tools/satellites/fit-ellipses.mjs, changes the amplitude, phase and period of the
 * resonance with Tethys by a few parts in a thousand and leaves about 400 km.
 */
const [mimas, ...otherSaturnianMoons] = TASS17_MOONS;
const correctedMimas = correctLongitude(mimas, {
  offset: 0.003244024468,
  rate: -1.071567613e-7,
  libration: [0.7574073228630605, 0.6863463000141887, 0.0002437929552050393],
  refitted: [0.7586412533, 0.6798235921, 0.0002433295421],
});

/** Saturnian moons: Vienne & Duriez, TASS 1.7, with Hyperion (Duriez & Vienne 1997), epoch 1980-01-01.5. */
export const tass17 = new EquinoctialTheory({
  moons: [correctedMimas, ...otherSaturnianMoons],
  epochOffset: TASS17_EPOCH_OFFSET,
  coupledMoons: 7,
  frame: TASS17_FRAME,
});

/** Uranian moons: Laskar & Jacobson 1987, GUST86, epoch 1980-01-01.0. */
export const gust86 = new EquinoctialTheory({
  moons: GUST86_MOONS,
  epochOffset: 7305.5,
  // prettier-ignore
  frame: [
    0.9753205572598291, 0.061944378106761074, 0.2119261772583629,
    -0.22074285478455186, 0.2529905336992995, 0.9419492459363773,
    0.004733143558215849, -0.9654836528287313, 0.2604206471702025,
  ],
});
