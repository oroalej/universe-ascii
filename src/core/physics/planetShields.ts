import { DEG, TAU } from '@/core/constants.ts';
import {
  BOW_SHOCK_NOSE,
  bowShockAt,
  calmness,
  type Magnetopause,
  MAGNETOPAUSE_FLARE,
  MAGNETOPAUSE_NOSE,
  QUIET_WIND,
  shieldAt,
  type Waves,
  WAVES,
} from '@/core/physics/magnetosphere.ts';
import type { BarePlanet, MagneticPlanet } from '@/core/physics/planetFields.ts';
import { solarState } from '@/core/physics/solarField.ts';
import { type Wind, windAtEarth, windAtPlanet, type WindPlace } from '@/core/physics/solarWind.ts';

/**
 * How the magnetic edge and the bow shock of each planet answer to the solar wind. Lengths are in
 * equatorial radii of the planet, pressures in nPa.
 */
export type ShieldedPlanet = MagneticPlanet | BarePlanet;

export interface Surroundings extends WindPlace {
  /** Between the planet's magnetic axis and the wind, radians. */
  attack: number;
}

export interface PlanetShield {
  wind: Wind;
  /** Edge of the magnetic field; Venus and Mars have none. */
  edge: Magnetopause | null;
  /** Distance to the front of the bow shock. */
  shock: number;
  /** Height of the waves on the edge. */
  waves: number;
}

/** How much further out the shock stands at the Earth, used where no other value was found. */
const SHOCK_RATIO = BOW_SHOCK_NOSE / MAGNETOPAUSE_NOSE;

/** Average distances from the Sun, au. */
const ORBITS: Record<ShieldedPlanet, number> = {
  ...{ mercury: 0.387, venus: 0.723, earth: 1, mars: 1.524 },
  ...{ jupiter: 5.203, saturn: 9.537, uranus: 19.19, neptune: 30.07 },
};

/**
 * Hours that the wind needs to pass the front of the largest shields, which cannot follow anything
 * faster. The others take less than half an hour.
 */
const PASSING: Partial<Record<ShieldedPlanet, number>> = { jupiter: 3, saturn: 1 };

/** The wind that a shield feels: the average over the time that it needs to pass. */
function windFelt(id: ShieldedPlanet, tdb: number, place: WindPlace): Wind {
  if (id === 'earth') return windAtEarth(tdb);
  const wind = windAtPlanet(tdb, place);
  const hours = PASSING[id];
  if (!hours) return wind;
  let sum = 0;
  const samples = 4 * hours;
  for (let i = 0; i < samples; i++) sum += windAtPlanet(tdb - i / 96, place).pressure;
  return { ...wind, pressure: sum / samples };
}

type Answer = (
  pressure: number,
  around: Surroundings & { tdb: number },
) => Pick<PlanetShield, 'edge' | 'shock'>;

/** Winslow et al. 2013, JGR 118, 2213, as written out in A&A 668, A113. */
export const mercuryNose = (pressure: number): number => 2.15 * pressure ** (-1 / 6.75);

/**
 * Mercury's shock hardly depends on its distance from the Sun, unlike the edge: Nevsky et al. 2024,
 * Universe 10, 40. Gusts push both.
 */
const mercury: Answer = (pressure, { au }) => {
  const gust = mercuryNose((pressure * au ** 2) / QUIET_WIND.pressure) / mercuryNose(1);
  return {
    edge: { nose: mercuryNose(pressure), flare: 0.5 },
    shock: 1.96 * (au / ORBITS.mercury) ** 0.06 * gust,
  };
};

/**
 * Size: Huddleston et al. 1998, JGR 103, 20075, as given by Nichols et al. 2006. The flare and the shock:
 * averages of the model of Joy et al. 2002 for the wind that Ulysses met, Ebert et al. 2014.
 */
const JOY = { nose: 86.2, side: 119.1, shock: 110.6, shockSide: 190.4 };
const jupiter: Answer = (pressure) => {
  const nose = 35.5 * pressure ** -0.22;
  return {
    edge: { nose, flare: Math.log2(JOY.side / JOY.nose) },
    shock: (nose * JOY.shock) / JOY.nose,
  };
};

/**
 * Kanani et al. 2010, JGR 115, A06207. On top of that, Saturn pushes its edge out and lets it fall back
 * once per turn, by a tenth of its distance: Clarke et al. 2006, GRL 33, L23104.
 * When in each turn is an example.
 */
export const SATURN_BEAT = { hours: 10.75, share: 0.05 };
const saturn: Answer = (pressure, { tdb }) => {
  const beat = 1 + SATURN_BEAT.share * Math.sin((TAU * tdb * 24) / SATURN_BEAT.hours);
  const nose = 10.3 * pressure ** (-1 / 5) * beat;
  return { edge: { nose, flare: 0.73 + 0.4 * pressure }, shock: nose * SHOCK_RATIO };
};

/**
 * Jasinski et al. 2025, Nature Astronomy 9, 66: 17.3 radii at 0.0184 nPa, when Voyager 2 came past. The
 * sides open and close between these two flares as the tilted field turns (Cao & Paty 2021, GRL 48,
 * e2020GL091273). That they are widest with a magnetic pole towards the wind is taken over from a
 * model of Neptune (Mejnertsen et al. 2016, JGR 121, 7497).
 */
export const URANUS_FLARE = { across: 0.45, poleOn: 0.75 };
const uranus: Answer = (pressure, { attack }) => {
  const nose = 17.3 * (pressure / 0.0184) ** (-1 / 5.7);
  const { across, poleOn } = URANUS_FLARE;
  return {
    edge: { nose, flare: across + (poleOn - across) * Math.cos(attack) ** 2 },
    shock: (nose * 23.5) / 18,
  };
};

/**
 * Voyager 2 found the edge at 26 radii and the shock at 34.9 (Treumann & Jaroschek 2008), in a wind of
 * 0.0046 protons per cm³ at 400 km/s (Szabo & Lepping 1995). While it watched, the shock moved in from
 * 38.5 to 34.5 radii in a steady wind, as a magnetic pole turned towards the Sun: Cairns et al. 1991.
 */
export const NEPTUNE_DIP = 1 - 34.5 / 38.5;
const NEPTUNE_VISIT = 0.00123;
const neptune: Answer = (pressure, { attack }) => {
  const turned = 1 - NEPTUNE_DIP * Math.cos(attack) ** 2;
  const nose = 26 * (pressure / NEPTUNE_VISIT) ** (-1 / 6) * turned;
  return { edge: { nose, flare: MAGNETOPAUSE_FLARE }, shock: (nose * 34.9) / 26 };
};

/** A shock as a conic section around a focus on the axis of the wind. */
interface Conic {
  focus: number;
  width: number;
  eccentricity: number;
}
const conicNose = ({ focus, width, eccentricity }: Conic): number =>
  focus + width / (1 + eccentricity);

const CONICS: Partial<Record<ShieldedPlanet, Conic>> = {
  // Winslow et al. 2013, as written out in A&A 668, A113.
  mercury: { focus: 0.5, width: 2.75 * 1.04, eccentricity: 1.04 },
  // Through 1.32 radii in front and 2.14 on the side (Zhang et al. 2008, PSS 56, 785), as open towards
  // the tail as Martinecz et al. 2008, PSS 56, 780 found.
  venus: { focus: 0.5129, width: 1.6594, eccentricity: 1.056 },
  // Hall et al. 2016, JGR 121, 11474, as listed by Hall et al. 2019.
  mars: { focus: 0.74, width: 1.82, eccentricity: 1.01 },
};

/**
 * Only the ultraviolet light of the Sun matters much, not the gusts: 2.14 radii on the side in quiet
 * years and 2.40 in active ones, always of the same shape (Russell et al. 1988, JGR 93, 5461).
 */
const venus: Answer = (_, { tdb }) => ({
  edge: null,
  shock: conicNose(CONICS.venus!) * (1 + (2.4 / 2.14 - 1) * solarState(tdb).activity),
});

/**
 * The shock of Mars on its side, km from the centre of the planet: furthest when Mars is closest to the
 * Sun (Hall et al. 2016). The Sun's cycle adds 7% from quiet to active years (Hall et al. 2019, JGR
 * 124, 4761). Gusts matter less.
 */
export const MARS_SHOCK = {
  nearest: { au: 1.381, km: 8984 },
  furthest: { au: 1.666, km: 8102 },
  cycle: 0.07,
};
const mars: Answer = (_, { au, tdb }) => {
  const { nearest, furthest, cycle } = MARS_SHOCK;
  const part = (au - nearest.au) / (furthest.au - nearest.au);
  const km = nearest.km + (furthest.km - nearest.km) * part;
  const usual = (nearest.km + furthest.km) / 2;
  const season = (km / usual) * (1 + cycle * (solarState(tdb).activity - 0.5));
  return { edge: null, shock: conicNose(CONICS.mars!) * season };
};

const answers: Record<Exclude<ShieldedPlanet, 'earth'>, Answer> = {
  ...{ mercury, venus, mars, jupiter, saturn, uranus, neptune },
};

/** Waves on the edge, where spacecraft measured them. */
export const planetWaves: Partial<Record<ShieldedPlanet, Waves>> = {
  earth: WAVES,
  /**
   * One every 10 to 40 s, only on the evening side (Sundberg et al. 2012, JGR 117, A04216), and once
   * 2800 km long. The height is an estimate: gas got a quarter of a radius deep.
   */
  mercury: {
    ...{ periodSeconds: 20, height: 0.12, morning: 0 },
    start: { run: 0.8, length: 2800 / 2439.7 },
    measured: { run: 2, length: 2800 / 2439.7 },
  },
  /** Masters et al. 2012, PSS 65, 109: every five hours at dawn and three at dusk. */
  saturn: {
    ...{ periodSeconds: 4 * 3600, height: 0.9, morning: 0.6 / 0.9 },
    start: { run: 12, length: 10 },
    measured: { run: 30, length: 10 },
  },
};

export function shieldOf(id: ShieldedPlanet, tdb: number, around: Surroundings): PlanetShield {
  const wind = windFelt(id, tdb, around);
  if (id === 'earth') {
    const { nose, flare, size, waves } = shieldAt(tdb);
    return { wind, edge: { nose, flare }, shock: BOW_SHOCK_NOSE * size, waves };
  }
  const height = planetWaves[id]?.height ?? 0;
  return {
    wind,
    ...answers[id](wind.pressure, { ...around, tdb }),
    waves: height * (id === 'mercury' ? calmness(wind) : 1),
  };
}

/** Sizes in a wind of ordinary strength, for everything that has to stand still. */
export interface UsualShield {
  edge: Magnetopause | null;
  shock: number;
}

/** Halfway between a quiet and an active Sun, and through a beat of Saturn. */
const ORDINARY_DAY =
  (Math.round((17.4 * 365.25 * 24) / SATURN_BEAT.hours) * SATURN_BEAT.hours) / 24;

export const usualShields = Object.fromEntries(
  (Object.keys(ORBITS) as ShieldedPlanet[]).map((id): [ShieldedPlanet, UsualShield] => {
    if (id === 'earth') {
      const edge = { nose: MAGNETOPAUSE_NOSE, flare: MAGNETOPAUSE_FLARE };
      return [id, { edge, shock: BOW_SHOCK_NOSE }];
    }
    const au = ORBITS[id];
    // With the field at the angle that lies in the middle.
    const around = { au, ahead: 0, attack: 45 * DEG, tdb: ORDINARY_DAY };
    const usual = answers[id](QUIET_WIND.pressure / au ** 2, around);
    return [id, usual];
  }),
) as Record<ShieldedPlanet, UsualShield>;

/** The shock on the side of Jupiter is closer in than the Earth's would be if it were as large. */
const SLIMNESS: Partial<Record<ShieldedPlanet, number>> = {
  jupiter: JOY.shockSide / JOY.shock / (bowShockAt(0) / BOW_SHOCK_NOSE),
};

/** Distance of the usual bow shock from the axis of the wind, at `x` along it towards the Sun. */
export function shockAt(id: ShieldedPlanet, x: number): number {
  const conic = CONICS[id];
  const { shock } = usualShields[id];
  if (!conic) {
    const size = shock / BOW_SHOCK_NOSE;
    return bowShockAt(x / size) * size * (SLIMNESS[id] ?? 1);
  }
  const size = shock / conicNose(conic);
  const along = x / size - conic.focus;
  const r = conic.width - conic.eccentricity * along;
  return size * Math.sqrt(Math.max(0, r * r - along * along));
}
