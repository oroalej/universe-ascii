/** Provenance and measured accuracy of each moon's trajectory, for display in the UI. */
export interface SatelliteModel {
  readonly model: string;
  readonly reference: string;
  /**
   * RMS distance from JPL Horizons. For the published theories it is taken over the epochs
   * in tests/fixtures/horizons-satellites.json, or from the rms velocity error divided by
   * the mean motion where that is larger: a few epochs may happen to fall where an
   * oscillating error is small in one, but not in both. For the orbits fitted here it is
   * the leave-one-out error printed by tools/satellites/fit-ellipses.mjs.
   */
  readonly typicalErrorKm: number;
  /**
   * Calendar years between which the error was checked or fitted. `stateAt` still answers
   * outside them, with errors that grow mostly along the orbit.
   */
  readonly validFrom: number;
  readonly validTo: number;
}

const CHECKED_YEARS = { validFrom: 1950, validTo: 2050 } as const;

const theory = (model: string, reference: string) => (typicalErrorKm: number) => ({
  model,
  reference,
  typicalErrorKm,
  ...CHECKED_YEARS,
});

const marsSat = theory('MarsSat 1.0', 'Lainey, Dehant & Pätzold 2007, A&A 465, 1075');
const l12 = theory('L1.2 (main terms)', 'Lainey, Duriez & Vienne 2006, A&A 456, 783');
const tass17 = theory('TASS 1.7', 'Vienne & Duriez 1995, A&A 297, 588');
const mimas = theory(
  'TASS 1.7, longitude refitted to JPL SAT441',
  'Vienne & Duriez 1995, A&A 297, 588; JPL Horizons',
);
const hyperion = theory('TASS 1.7', 'Duriez & Vienne 1997, A&A 324, 366');
const gust86 = theory('GUST86', 'Laskar & Jacobson 1987, A&A 188, 212');
const neptune = theory('Precessing ellipse fitted to JPL NEP098', 'JPL Horizons');
const nereid = theory('Ellipse with solar terms fitted to JPL NEP098', 'JPL Horizons');
const pluto = theory('Kepler ellipse fitted to JPL PLU060', 'JPL Horizons');
const plutoOuter = theory('Precessing ellipse fitted to JPL PLU060', 'JPL Horizons');

export const satelliteModels: Readonly<Record<string, SatelliteModel>> = {
  phobos: marsSat(3),
  deimos: marsSat(5),
  io: l12(130),
  europa: l12(100),
  ganymede: l12(180),
  callisto: l12(370),
  mimas: mimas(500),
  enceladus: tass17(480),
  tethys: tass17(170),
  dione: tass17(190),
  rhea: tass17(160),
  titan: tass17(140),
  hyperion: hyperion(3500),
  iapetus: tass17(770),
  miranda: gust86(310),
  ariel: gust86(300),
  umbriel: gust86(840),
  titania: gust86(900),
  oberon: gust86(910),
  triton: neptune(80),
  nereid: nereid(750),
  proteus: neptune(60),
  charon: pluto(1),
  nix: plutoOuter(100),
  hydra: plutoOuter(230),
};
