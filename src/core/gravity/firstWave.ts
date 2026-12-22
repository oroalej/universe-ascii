import { DAYS_PER_JULIAN_YEAR, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import model from '@/core/gravity/firstWave.json';
import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { PARSEC_KM } from '@/core/stars/position.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * GW150914, the first gravitational wave ever detected: two black holes that became one.
 *
 * Masses in Suns, energy and distance: LIGO and Virgo Collaborations 2019, GWTC-1, Phys. Rev. X 9,
 * 031040, table III. Each is the middle of a range, which is about 10 percent wide each way for the
 * masses, and 40 percent for the distance.
 */
export const FIRST_WAVE = {
  masses: [35.6, 30.6],
  finalMass: 63.1,
  /** Of the most that a black hole can have. */
  finalSpin: 0.69,
  /** Turned into waves, in masses of the Sun. */
  radiated: 3.1,
  /** Watts. */
  peakPower: 3.6e49,
  /** From how faint the wave was, megaparsecs. */
  luminosityDistance: 440,
  /** Everything reaches us slowed down by this share, because space has grown on the way. */
  redshift: 0.09,
  /**
   * The most likely place on the sky, degrees: the GWTC-1 sky map. It may be off by tens of degrees,
   * along an arc of 180 square degrees.
   */
  ra: 113.7,
  dec: -72.8,
  /** The strongest moment at Hanford: Abbott et al. 2016, Phys. Rev. Lett. 116, 061102. */
  arrival: calendarToTdb(2015, 9, 14, 9, 50, 45.42),
  /** Strongest stretch at the detectors, as a share of any length: the same paper. */
  strain: 1e-21,
  /** How much earlier it came by at Livingston, seconds: the same paper. */
  headStart: 0.0069,
} as const;

/** Length of an arm of a LIGO detector, km. */
const ARM_KM = 4;
/** Width of a proton, metres: twice the CODATA 2018 charge radius. */
const PROTON_M = 2 * 8.414e-16;
/** Share of the width of a proton by which an arm changed. */
export const ARM_CHANGE = (FIRST_WAVE.strain * ARM_KM * 1000) / PROTON_M;

/** Mass of the Sun times the gravitational constant, km^3/s^2: IAU 2015 Resolution B3. */
const SUN_GM = 1.3271244e11;
const sunLength = SUN_GM / SPEED_OF_LIGHT_KMS ** 2;

export const TOTAL_MASS = FIRST_WAVE.masses[0] + FIRST_WAVE.masses[1];
/** G M / c^2 for both holes together, km. The unit of length of everything below. */
export const LENGTH_KM = sunLength * TOTAL_MASS;
/** G M / c^3 on arrival, seconds. The unit of time of everything below. */
export const TIME_SECONDS = (LENGTH_KM / SPEED_OF_LIGHT_KMS) * (1 + FIRST_WAVE.redshift);

/** Billions of years that the wave was on its way: Planck 2018 cosmology, A&A 641, A6. */
export const TRAVEL_GYR = (() => {
  const hubble = 67.66;
  const matter = 0.3111;
  const steps = 200;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const grown = 1 + (FIRST_WAVE.redshift * (i + 0.5)) / steps;
    sum += FIRST_WAVE.redshift / steps / (grown * Math.sqrt(matter * grown ** 3 + 1 - matter));
  }
  const secondsPerGyr = DAYS_PER_JULIAN_YEAR * 86_400 * 1e9;
  return ((PARSEC_KM * 1e6) / hubble / secondsPerGyr) * sum;
})();

/** Where it happened as far as is known, km from the Sun on ecliptic axes, at today's distance. */
export const FIRST_WAVE_POSITION: Readonly<Vec3> = (() => {
  const { ra, dec, luminosityDistance, redshift } = FIRST_WAVE;
  const far = (luminosityDistance / (1 + redshift)) * 1e6 * PARSEC_KM;
  return apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec)).map((v) => v * far) as Vec3;
})();

/** First moment of the model, and the one after which the new hole is quiet. */
export const FIRST = model.first;
export const LAST = model.first + model.distance.length - 1;
/** When the two become one: here the model of two separate holes ends. */
export const MERGER = 4.7;

export interface PairState {
  /** Between the centres. Once they are one hole, a measure of how far it still bulges. */
  distance: number;
  /** Direction from the lighter to the heavier hole in the plane of the orbit, radians. */
  angle: number;
  /**
   * Strength and phase of the wave as it leaves. In the plane of the orbit, the pattern of stretch and
   * squeeze is amplitude * cos(2 * longitude - phase).
   */
  amplitude: number;
  phase: number;
}

type Column = 'distance' | 'angle' | 'amplitude' | 'phase';

function sample(column: Column, time: number): number {
  const rows = model[column];
  const at = Math.min(rows.length - 1, Math.max(0, time - FIRST));
  const i = Math.min(rows.length - 2, Math.floor(at));
  return rows[i] + (rows[i + 1] - rows[i]) * (at - i);
}

/** The two holes at a time from `FIRST` to `LAST`; outside of that they stand still. */
export const pairAt = (time: number): PairState => ({
  distance: sample('distance', time),
  angle: sample('angle', time),
  amplitude: sample('amplitude', time),
  phase: sample('phase', time),
});

export interface Hole {
  /** Relative to the middle, in the plane of the orbit. */
  place: Vec3;
  /** Share of the mass of both together. */
  mass: number;
}

/** The heavier hole and the lighter one. The mass that turned into waves goes missing by and by. */
export function holesAt(time: number): [heavier: Hole, lighter: Hole] {
  const { distance, angle } = pairAt(time);
  const [heavier, lighter] = FIRST_WAVE.masses.map((mass) => mass / TOTAL_MASS);
  const kept = 1 - (radiatedUntil(time) - radiatedUntil(FIRST)) / TOTAL_MASS;
  const at = (reach: number): Vec3 => [reach * Math.cos(angle), reach * Math.sin(angle), 0];
  return [
    { place: at(distance * lighter), mass: heavier * kept },
    { place: at(-distance * heavier), mass: lighter * kept },
  ];
}

/** All rows in one list, for the graphics card: distance, angle, amplitude and phase. */
export function modelRows(): Float32Array {
  return Float32Array.from(
    model.distance.flatMap((distance, i) => [
      distance,
      model.angle[i],
      model.amplitude[i],
      model.phase[i],
    ]),
  );
}

/** Laps around each other per unit of time. */
export const lapRate = (time: number): number =>
  (sample('angle', time + 0.5) - sample('angle', time - 0.5)) / TAU;

/** Waves per second at the detectors. */
export const waveHertz = (time: number): number =>
  (sample('phase', time + 0.5) - sample('phase', time - 0.5)) / TAU / TIME_SECONDS;

/**
 * Speed of one hole as seen from the other, as a share of the speed of light, from the pace of the wave
 * as in figure 2 of Abbott et al. 2016.
 */
export const speedAt = (time: number): number =>
  Math.cbrt(Math.PI * waveHertz(time) * TIME_SECONDS);

/** Power in the waves as a share of c^5 / G: the quadrupole part, which carries nearly all of it. */
export function powerAt(time: number): number {
  const change = sample('amplitude', time + 0.5) - sample('amplitude', time - 0.5);
  const turning = sample('phase', time + 0.5) - sample('phase', time - 0.5);
  return (change ** 2 + (sample('amplitude', time) * turning) ** 2) / (8 * Math.PI);
}

/** c^5 / G in Suns per unit of time is the total mass; in watts it is this. */
export const PLANCK_POWER = 3.628e52;

/** Energy that had left before the model starts, from the strength of the pull at that distance. */
const LEFT_BEFORE =
  (FIRST_WAVE.masses[0] * FIRST_WAVE.masses[1]) / TOTAL_MASS / (2 * model.distance[0]);

const lost = (() => {
  const sums = [LEFT_BEFORE];
  for (let time = FIRST; time < LAST; time++) {
    sums.push(sums[sums.length - 1] + powerAt(time + 0.5) * TOTAL_MASS);
  }
  return sums;
})();

/** Mass turned into waves until then, in Suns. */
export const radiatedUntil = (time: number): number =>
  lost[Math.round(Math.min(LAST, Math.max(FIRST, time)) - FIRST)];

/** The wave as a detector feels it, between -1 and 1 at its strongest. */
export function signalAt(time: number): number {
  const { amplitude, phase } = pairAt(time);
  return (amplitude * Math.cos(phase - PEAK_PHASE)) / PEAK;
}
const PEAK_PHASE = sample('phase', 0);
const PEAK = sample('amplitude', 0);

/** The wave as sound at its real pace, from -1 to 1. `raisedBy` makes every note higher by so many hertz. */
export function soundOf(sampleRate: number, raisedBy = 0): Float32Array {
  const samples = new Float32Array(Math.ceil((LAST - FIRST) * TIME_SECONDS * sampleRate));
  const fadeIn = 0.08 * sampleRate;
  for (let i = 0; i < samples.length; i++) {
    const { amplitude, phase } = pairAt(FIRST + i / sampleRate / TIME_SECONDS);
    const turned = phase + (TAU * raisedBy * i) / sampleRate;
    samples[i] = Math.min(1, i / fadeIn) * (amplitude / PEAK) * Math.cos(turned);
  }
  return samples;
}
