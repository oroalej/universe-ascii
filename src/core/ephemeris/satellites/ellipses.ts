/**
 * Moons of Neptune and Pluto, for which no compact published theory exists.
 *
 * The elements were fitted by tools/satellites/fit-ellipses.mjs to JPL Horizons
 * positions between 1950 and 2050 (NEP098 for Neptune, PLU060 for Pluto). They are not
 * JPL's published mean elements, whose periods have too few digits: four decimals of a
 * day leave the position of Proteus unknown by more than a revolution after a century.
 */
import type { TrajectorySource } from '@/core/ephemeris/types.ts';
import { OffsetTrajectory } from './OffsetTrajectory.ts';
import { PrecessingEllipse } from './PrecessingEllipse.ts';

/** Retrograde and circular. The pole is that of the plane the orbit precesses about. */
const triton = new PrecessingEllipse({
  poleRa: 299.407248669,
  poleDec: 43.3341680626,
  semiMajorAxisKm: 354761.381009,
  eccentricity: 0,
  inclination: 156.953229082,
  node: 177.742267836,
  nodeRate: 0.00144174036846,
  pericentreLongitude: 0,
  pericentreLongitudeRate: 0,
  meanLongitude: 236.238391346,
  meanLongitudeRate: 61.2601444783,
});

/**
 * Proteus moves in the equator of Neptune, which Triton's pull makes precess in step
 * with Triton's own orbit. Hence the same pole and nearly the same node rate.
 */
const proteus = new PrecessingEllipse({
  poleRa: 299.407248669,
  poleDec: 43.3341680626,
  semiMajorAxisKm: 117647.407351,
  eccentricity: 0.00049084829895,
  inclination: 0.918332832173,
  node: 357.766903101,
  nodeRate: 0.0015031058128,
  pericentreLongitude: 17.1759323123,
  pericentreLongitudeRate: 0.077074820626,
  meanLongitude: 274.081362732,
  meanLongitudeRate: 320.765634603,
});

/**
 * Referred to the J2000 ecliptic. Nereid's orbit is so wide and eccentric that the Sun
 * disturbs it by up to 100,000 km; the long-period terms follow Neptune's mean longitude
 * and twice that.
 */
const nereid = new PrecessingEllipse({
  poleRa: 270,
  poleDec: 66.5607088889,
  semiMajorAxisKm: 5514024.33786,
  eccentricity: 0.750886038752,
  inclination: 5.04134455828,
  node: 319.999369792,
  nodeRate: -0.000120445306873,
  pericentreLongitude: 256.125958194,
  pericentreLongitudeRate: 2.27648150786e-5,
  meanLongitude: 112.877868116,
  meanLongitudeRate: 0.999622133249,
  longPeriod: [
    {
      phase: 304.88,
      rate: 0.005981,
      lambda: [0.0931122840284, 0.0579991996738],
      k: [-0.000777870622095, -0.000681412923154],
      h: [0.000493142350964, 5.69932860074e-6],
      q: [0.000124133556318, 0.000106126792945],
      p: [-0.000343629738961, -0.000352583095953],
    },
    {
      phase: 609.76,
      rate: 0.011962,
      lambda: [0.234104012014, 0.527075947893],
      k: [-0.000933320195924, -0.00548168701525],
      h: [0.00541259209339, -0.00111313827589],
      q: [0.000147690905997, 2.4856557932e-5],
      p: [0.00062874420217, 0.000365185310324],
    },
  ],
});

/** Relative to the centre of Pluto, not to the barycentre of the pair. */
const charon = new PrecessingEllipse({
  poleRa: 133.007379802,
  poleDec: -6.24470075533,
  semiMajorAxisKm: 19595.7312801,
  eccentricity: 0.000146142956232,
  inclination: 0,
  node: 0,
  nodeRate: 0,
  pericentreLongitude: 152.762659667,
  pericentreLongitudeRate: 0,
  meanLongitude: 304.12500753,
  meanLongitudeRate: 56.3625302753,
});

/**
 * Charon's share of the mass of the Pluto-Charon pair. Nix and Hydra orbit the
 * barycentre of the pair, which lies outside Pluto, in the direction of Charon.
 */
const CHARON_MASS_FRACTION = 0.10877;

const nix = new PrecessingEllipse({
  poleRa: 132.987916092,
  poleDec: -6.24765746389,
  semiMajorAxisKm: 48693.7900493,
  eccentricity: 0.00197980770571,
  inclination: 0,
  node: 0,
  nodeRate: 0,
  pericentreLongitude: 151.703465802,
  pericentreLongitudeRate: 0.189880299532,
  meanLongitude: 92.0984530452,
  meanLongitudeRate: 14.4841692392,
});

const hydra = new PrecessingEllipse({
  poleRa: 133.009281599,
  poleDec: -6.13884019395,
  semiMajorAxisKm: 64719.2293512,
  eccentricity: 0.0055833268347,
  inclination: 0,
  node: 0,
  nodeRate: 0,
  pericentreLongitude: 258.273184001,
  pericentreLongitudeRate: 0.0702938704305,
  meanLongitude: 232.980268505,
  meanLongitudeRate: 9.42358380039,
});

export const neptunePlutoSources: Readonly<Record<string, TrajectorySource>> = {
  triton,
  nereid,
  proteus,
  charon,
  nix: new OffsetTrajectory(nix, charon, CHARON_MASS_FRACTION),
  hydra: new OffsetTrajectory(hydra, charon, CHARON_MASS_FRACTION),
};
