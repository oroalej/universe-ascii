import { spiralOf } from '@/core/gravity/inspiral.ts';
import { DAYS_PER_JULIAN_YEAR, TAU } from '@/core/constants.ts';
import { EVENT } from '@/core/kilonova/event.ts';
import { angleAt, apartAt, FILM, strengthAt } from '@/core/kilonova/film.ts';
import { indexAt, type PacedStage, ramp, tellStages } from '@/core/stories/stages.ts';

/** Times are in seconds after the crash, which is when the waves are strongest. */
export const DAY = 86_400;
const YEAR = DAY * DAYS_PER_JULIAN_YEAR;

/** From here on the crash was computed. */
export const FILM_START = FILM.start / 1000;
export const FILM_END = FILM.end / 1000;

/** What this pair weighs for whoever measures the wave here, stretched on its way. */
const spiral = spiralOf(EVENT.masses, EVENT.heardFrom);
/** Added to times in the story, this gives times in that table. */
const JOINS = spiral.whenApart(apartAt(FILM.start)) - FILM_START;
/** The two stars at this moment, as computed until they touch. */
const BEGINS = -JOINS;

export type KilonovaStageId =
  'spiral' | 'crash' | 'remnant' | 'jet' | 'blue' | 'red' | 'afterglow' | 'years';

export interface KilonovaStage extends PacedStage {
  id: KilonovaStageId;
}

const STAGES: readonly Omit<KilonovaStage, 'start'>[] = [
  {
    id: 'spiral',
    name: 'Last 100 seconds',
    also: 'inspiral neutron stars circle',
    text: 'Two neutron stars, each heavier than the Sun and only 24 km wide, have circled each other for billions of years. Gravitational waves carry away their energy, so they come closer and go faster: 12 laps per second when LIGO begins to hear them, hundreds at the end.',
    end: FILM_START,
    seconds: 17,
    dense: { at: 'end', floor: 0.001 },
  },
  {
    id: 'crash',
    name: 'The crash',
    also: 'neutron star merger collision touch',
    text: 'They hit each other at about a third of the speed of light. Where they rub, the matter heats up to hundreds of billions of degrees. A long arm of cold matter is torn out of the lighter one and wraps around what is left. All of this takes about a hundredth of a second.',
    end: 0.005,
    seconds: 20,
  },
  {
    id: 'remnant',
    name: 'One star too heavy',
    also: 'hypermassive neutron star remnant collapse black hole',
    text: 'For a moment there is one star that is too heavy to last. Only its spin and its heat hold it up. A thick disc circles it, and a wind of hot matter blows off. After about a second it most likely fell in and became a black hole.',
    end: EVENT.collapse,
    seconds: 11,
    dense: { at: 'start', floor: 0.0015 },
  },
  {
    id: 'jet',
    name: 'Jet and gamma rays',
    also: 'gamma ray burst grb 170817a fermi',
    text: 'Matter that falls into the black hole drives two narrow jets, at almost the speed of light. They drill through the cloud that was thrown out before. When they break through, a flash of gamma rays escapes. Fermi saw it 1.7 seconds after the crash.',
    end: 10,
    seconds: 14,
    dense: { at: 'start', floor: 0.08 },
  },
  {
    id: 'blue',
    name: 'Blue glow',
    also: 'kilonova at2017gfo swope strontium',
    text: 'The cloud grows at up to a third of the speed of light. In its first second, its neutrons built atoms heavier than iron. Many of them are radioactive and keep the cloud hot. After 11 hours a telescope in Chile found the new blue light.',
    end: 1.1 * DAY,
    seconds: 13,
    dense: { at: 'start', floor: 3 },
  },
  {
    id: 'red',
    name: 'Red glow',
    also: 'kilonova lanthanides gold platinum heavy elements',
    text: 'Within days the light turns from blue to deep red. That is the mark of the heaviest elements, the family of neodymium and europium: they hold back blue light. Strontium showed itself as well. Atoms for several Earths of gold fly away in this cloud.',
    end: 14 * DAY,
    seconds: 14,
    dense: { at: 'start', floor: DAY },
  },
  {
    id: 'afterglow',
    name: 'Afterglow of the jet',
    also: 'superluminal faster than light radio vlbi',
    text: 'The jet ploughs into the thin gas between the stars and makes it shine in X-rays and radio waves. Radio telescopes all over the Earth saw its end move, seemingly faster than light, because it comes almost straight towards us. The glow was brightest after five months.',
    end: 400 * DAY,
    seconds: 14,
    dense: { at: 'start', floor: 15 * DAY },
  },
  {
    id: 'years',
    name: 'Years later',
    also: 'heavy elements spread gold future',
    text: 'The jet slows down, spreads out and fades. Telescopes followed it for years. The gold, the platinum and the uranium drift into the galaxy. In time such atoms end up in new stars and planets. Some of the gold in our own rings likely came from such crashes.',
    end: 9.35 * YEAR,
    seconds: 9,
  },
];

export const kilonovaStory = {
  title: 'Two neutron stars collide',
  ...tellStages<KilonovaStage>(STAGES, BEGINS),
};

/** Where in the story a stage begins, in seconds of the story. */
export const startOf = (id: KilonovaStageId): number =>
  kilonovaStory.stageStarts[kilonovaStory.stages.findIndex((stage) => stage.id === id)];

/** What was seen and when, for the line above the time bar and the card. Seconds after the crash. */
export interface KilonovaStep {
  time: number;
  title: string;
  /** Whether telescopes or detectors saw this. If not, it follows from computations. */
  seen: boolean;
}

export const kilonovaSteps: readonly KilonovaStep[] = [
  { time: BEGINS, title: 'LIGO starts to hear the waves, as a deep hum', seen: true },
  { time: FILM_START, title: 'The stars bulge towards each other', seen: false },
  { time: 0, title: 'The waves are strongest', seen: false },
  { time: 0.002, title: 'Matter from the crash flies off into space', seen: false },
  { time: 0.05, title: 'A wind of hot matter blows off the disc', seen: false },
  { time: EVENT.collapse, title: 'The star most likely falls in: a black hole', seen: false },
  { time: 1.05, title: 'Two jets start. Neutrons are building heavy atoms', seen: false },
  { time: EVENT.flash.delay, title: 'Fermi catches two seconds of gamma rays', seen: true },
  { time: 5, title: 'The cloud is wider than the orbit of our Moon', seen: false },
  { time: 27 * 60 + 12, title: 'LIGO and Virgo alert astronomers', seen: true },
  { time: EVENT.found * DAY, title: 'The Swope telescope in Chile finds the light', seen: true },
  { time: 15.3 * 3600, title: 'The Swift satellite sees it shine in ultraviolet', seen: true },
  { time: 1.43 * DAY, title: 'Strontium shows in its light', seen: true },
  { time: 2 * DAY, title: 'The ultraviolet light is gone', seen: true },
  { time: 3.5 * DAY, title: 'Yttrium shows in its light', seen: true },
  { time: EVENT.xrays * DAY, title: 'Chandra finds X-rays from the jet', seen: true },
  { time: EVENT.radio * DAY, title: 'The VLA finds radio waves', seen: true },
  { time: 75 * DAY, title: 'Radio telescopes see where the end of the jet is', seen: true },
  { time: 150.5 * DAY, title: 'The afterglow is brightest', seen: true },
  { time: 230 * DAY, title: 'The end of the jet has moved on', seen: true },
  { time: 2000 * DAY, title: 'Still seen in radio waves and X-rays', seen: true },
];

const STEP_TIMES = kilonovaSteps.map(({ time }) => time);
export const stepAt = (time: number): KilonovaStep => kilonovaSteps[indexAt(STEP_TIMES, time)];

export interface Pair {
  /** Between the middles of the stars, km. */
  distance: number;
  /** Laps so far as they really went, radians. */
  angle: number;
  /** Radians per second. */
  pace: number;
}

const START_ANGLE = spiral.lapAt(FILM_START + JOINS).angle - angleAt(FILM.start);
/** The two stars at a time, and later the direction of what they became. */
export function pairAt(time: number): Pair {
  if (time < FILM_START) {
    const lap = spiral.lapAt(time + JOINS);
    return { ...lap, angle: lap.angle - START_ANGLE };
  }
  const ms = Math.min(FILM.end, time * 1000);
  const [from, to] = [Math.max(FILM.start, ms - 0.05), Math.min(FILM.end, ms + 0.05)];
  return {
    distance: apartAt(ms),
    angle: angleAt(ms),
    pace: ((angleAt(to) - angleAt(from)) / (to - from)) * 1000,
  };
}

/** Waves per second. */
export const wavesPerSecond = (time: number): number => pairAt(time).pace / Math.PI;

/** Strength of the waves, 1 at the crash. Before it, they grow as the stars come closer. */
export function waveAt(time: number): number {
  if (time >= FILM_START) return time > FILM_END ? 0 : strengthAt(time * 1000);
  const first = strengthAt(FILM.start);
  return (first * pairAt(FILM_START).distance) / pairAt(time).distance;
}

/**
 * Laps per second of the story that are still shown. Faster ones would only be a blur, so until shortly before the
 * crash they are shown slower than they are.
 */
const shownPace = (seconds: number): number => {
  const share = ramp(seconds, 0, startOf('crash'));
  return 0.22 + 0.55 * share ** 3;
};

/** Angles of the pair at each step of the story until the film takes over, counted back from there. */
const SHOWN = (() => {
  const per = 0.05;
  const count = Math.round(startOf('crash') / per);
  const angles = [angleAt(FILM.start)];
  for (let i = count - 1; i >= 0; i--) {
    const at = (i + 0.5) * per;
    const real = (pairAt(kilonovaStory.momentAt(at)).pace / TAU) * kilonovaStory.perSecond(at);
    const most = shownPace(at);
    // The slower of both, without a sudden change.
    const pace = (real ** -6 + most ** -6) ** (-1 / 6);
    angles.unshift(angles[0] - pace * per * TAU);
  }
  return { per, angles };
})();

/** The direction from the lighter to the heavier star as it is shown, by the second of the story. */
export function shownAngle(seconds: number): number {
  const { per, angles } = SHOWN;
  const at = seconds / per;
  if (at >= angles.length - 1) return pairAt(kilonovaStory.momentAt(seconds)).angle;
  const i = Math.floor(at);
  return angles[i] + (angles[i + 1] - angles[i]) * (at - i);
}

/** Times slower than it was that the stars are shown to circle, 1 if they are not. */
export function slowedBy(seconds: number): number {
  const step = 0.05;
  if (seconds > startOf('crash') - 2 * step) return 1;
  const shown = (shownAngle(seconds + step) - shownAngle(seconds)) / step;
  const { momentAt, perSecond } = kilonovaStory;
  return Math.max(1, (pairAt(momentAt(seconds)).pace * perSecond(seconds)) / shown);
}

/** The jet breaks through the front of the cloud, by the speeds in Gill et al. 2019. */
export const BREAKOUT = 1.55;
/** Speed of the end of the jet inside the cloud, and that of the front of the cloud: the same paper. */
const DRILL = 0.7;

/** How far the end of the jet has come there, light-seconds. Zero before it starts. */
export function jetHead(time: number): number {
  const start = EVENT.collapse;
  const inside = DRILL * Math.max(0, Math.min(time, BREAKOUT) - start);
  return inside + 0.999 * Math.max(0, time - BREAKOUT);
}

/** Light of the gamma rays, 0 to 1: one pulse of two seconds. The shape is an example. */
export function flashAt(time: number): number {
  const { delay, lasts } = EVENT.flash;
  const after = time - delay + 0.06;
  return after < 0 ? 0 : ramp(after, 0, 0.12) * Math.exp(-((after / (0.55 * lasts)) ** 1.6));
}
