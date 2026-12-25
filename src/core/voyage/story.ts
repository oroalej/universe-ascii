import { AU_KM } from '@/core/constants.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { type StageText, tellCourse } from '@/core/stories/course.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { indexAt } from '@/core/stories/stages.ts';

/**
 * The story of how the Milky Way, the Sun and the planets move through space at the same time. It runs from about
 * 450 million years ago until today, and from a view of a million light-years down to the solar system. Nothing in it
 * is drawn out of scale, so time has to slow down as the picture gets smaller: `pace` and `distance` belong together.
 */

export type VoyageStageId = 'galaxy' | 'neighbours' | 'sun' | 'stars' | 'planets' | 'together';

export interface VoyageStageText extends StageText {
  id: VoyageStageId;
}

const texts: readonly VoyageStageText[] = [
  {
    ...{ id: 'galaxy', name: 'The Milky Way flies', also: 'speed of the galaxy 565 km/s cosmic' },
    seconds: 18,
    text: 'The Milky Way does not hang still in space. It turns, and all of it flies on. Today that is 565 kilometres each second, or 2 million kilometres an hour. Its disc is tilted by 28 degrees to the way it goes. The blue line is the way of its middle, and the yellow line is the way of the Sun. The rings stay where the Sun’s circle was, one for every 25 million years.',
  },
  {
    ...{ id: 'neighbours', name: 'Its neighbours come along', also: 'local group Andromeda speed' },
    seconds: 14,
    text: 'Our whole group of galaxies goes the same way, at about 620 kilometres each second. Andromeda comes from behind, a little faster, and gets closer by 110 kilometres each second. The reason is that matter is spread unevenly. Regions with many galaxies pull, and the largest ones on this side lie towards Hydra and Centaurus. How much each of them pulls is still debated.',
  },
  {
    ...{ id: 'sun', name: 'The Sun goes around in it', also: 'galactic orbit wave corkscrew' },
    seconds: 20,
    text: 'While the Milky Way flies on, the Sun goes around in it at about 250 kilometres each second. Both ways together make a wave. On one side of the Milky Way the Sun runs along with it, and reaches about 800 kilometres each second. On the other side it runs against it. That is where it is today, so only 370 are left.',
  },
  {
    ...{ id: 'stars', name: 'Down to the Sun', also: 'nearby stars zoom scale' },
    seconds: 18,
    text: 'The wave is so large that the piece the Sun is on looks straight. The stars next to it go around the Milky Way almost as the Sun does, so the whole neighbourhood moves along. If the Milky Way were as wide as the Earth, the orbits of all the planets would fit on a saucer 12 centimetres wide.',
  },
  {
    ...{ id: 'planets', name: 'The planets come along', also: 'helix vortex earth path true' },
    seconds: 20,
    text: 'The planets circle the Sun and fly along with it. The Earth goes around at 30 kilometres each second, and the Sun covers 370 in the same time. So the real path of the Earth is a long, flat wave: until it has gone around once, all of it moves on by 78 times the distance from the Earth to the Sun.',
  },
  {
    ...{ id: 'together', name: 'All of it at once', also: 'solar system moving through space' },
    seconds: 18,
    text: 'All planets, up to today. None of them trails behind the Sun: each one is ahead of it for about half of its orbit, and behind it for the other half. The large rings stay where the orbit of Neptune was, one for each year. In five real seconds, all of it moves on by about 1,850 kilometres.',
  },
];

const S = Object.fromEntries(
  texts.map(({ id }, i) => [id, texts.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0)]),
) as Record<VoyageStageId, number>;
const END = texts.reduce((sum, { seconds }) => sum + seconds, 0);

type Point = readonly [second: number, value: number];
const alongLogs = (points: readonly Point[]) => {
  const way = wayThrough(points.map(([place, value]) => [place, Math.log(value)] as const));
  return (second: number): number => Math.exp(way(second));
};

/** From the camera to the point that it circles, km. */
export const distanceAt = alongLogs([
  [0, 66 * KPC_KM],
  [3, 72 * KPC_KM],
  [S.neighbours - 1, 165 * KPC_KM],
  [S.neighbours + 6, 1300 * KPC_KM],
  [S.sun - 3, 1240 * KPC_KM],
  [S.sun + 4, 118 * KPC_KM],
  [S.stars - 1, 84 * KPC_KM],
  [S.stars + 8, 55 * LIGHT_YEAR_KM],
  [S.stars + 11, 34 * LIGHT_YEAR_KM],
  [S.planets - 0.5, 360 * AU_KM],
  [S.planets + 7, 15 * AU_KM],
  [S.together - 3, 9.5 * AU_KM],
  [S.together + 7, 128 * AU_KM],
  [END, 150 * AU_KM],
]);

const DAY = 1 / 365.25;
/** Years that go by in a second. */
export const paceAt = alongLogs([
  [0, 9e6],
  [3, 15e6],
  [S.neighbours, 11e6],
  [S.neighbours + 5, 5e6],
  [S.sun, 5e6],
  [S.sun + 5, 6.4e6],
  [S.stars - 2, 6.4e6],
  [S.stars + 8, 9000],
  [S.stars + 11, 5200],
  [S.planets - 0.5, 0.85],
  [S.planets + 7, 42 * DAY],
  [S.together - 3, 26 * DAY],
  [S.together + 7, 95 * DAY],
  [END - 4, 80 * DAY],
  [END, 1.5 * DAY],
]);

const STEP = 1 / 32;
/** Years left until today at each step. Added up from the end, so that small ones stay exact. */
const left = (() => {
  const steps = Math.round(END / STEP);
  const list = new Float64Array(steps + 1);
  let after = paceAt(END);
  for (let i = steps - 1; i >= 0; i--) {
    const at = i * STEP;
    const before = paceAt(at);
    // Simpson's rule.
    const pace = (before + 4 * paceAt(at + STEP / 2) + after) / 6;
    after = before;
    list[i] = list[i + 1] + pace * STEP;
  }
  return list;
})();

/** Years from today at which the story is after some seconds. Never above 0. */
export function yearsAt(second: number): number {
  const place = Math.min(END, Math.max(0, second)) / STEP;
  const i = Math.min(left.length - 2, Math.floor(place));
  const t = place - i;
  const [from, to] = [left[i], left[i + 1]];
  const [into, out] = [-paceAt(i * STEP) * STEP, -paceAt((i + 1) * STEP) * STEP];
  const rise = to - from;
  return -(from + t * (into + t * (3 * rise - 2 * into - out + t * (into + out - 2 * rise)))) + 0;
}

const course = tellCourse(texts, yearsAt);
export type VoyageStage = (typeof course.stages)[number];

export const voyageStory = {
  ...course,
  /** Years from today at which it begins. */
  begins: yearsAt(0),
  startOf: (id: VoyageStageId): number => S[id],
  /** Which stage it is, and seconds since that began. */
  at(second: number): { stage: VoyageStage; since: number } {
    const i = indexAt(course.stageStarts, second);
    return { stage: course.stages[i], since: second - course.stageStarts[i] };
  },
};
