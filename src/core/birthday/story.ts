import { turnsIn } from '@/core/birthday/journeys.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { ramp } from '@/core/stories/stages.ts';

export type BirthdayStageId =
  'earth' | 'moon' | 'planets' | 'turning' | 'orbit' | 'galaxy' | 'background' | 'straight';

export interface BirthdayStage {
  id: BirthdayStageId;
  name: string;
  /** Other words that find it. */
  also: string;
  /** Real seconds that the story spends on it. */
  seconds: number;
}

/** Slow at both ends, with no jolt. */
export const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** Shares of the time in which the years speed up, so that the first one can be watched, and slow down. */
const UP = 0.3;
const DOWN = 0.14;
/** Share of all years that has gone by after a share of the time. */
function pace(share: number): number {
  const top = 1 / (1 - (UP + DOWN) / 2);
  if (share < UP) return (top * share ** 2) / (2 * UP);
  if (share > 1 - DOWN) return 1 - (top * (1 - share) ** 2) / (2 * DOWN);
  return top * (share - UP / 2);
}

const MINUTE = 1 / 1440;
/** Days per second of the story on the birthday itself, next to the Earth, the Moon and the planets. */
const FLOW = { earth: 12 * MINUTE, moon: 40 * MINUTE, planets: 0.8 } as const;
/** How often the Earth turns while it is watched, and seconds for the first bit of a stage. */
const TURNS = 3;
/** Seconds within the stages about the Milky Way and the background. */
export const BEATS = {
  galaxy: { stretch: 4, back: 3.2, hold: 1.4 },
  background: { swing: 3.5, dive: 2.5, run: 10, out: 3 },
  straight: { stretch: 6.5, bar: 2.6 },
} as const;

/** The story of one life, from a moment of birth to today. All moments are TDB days since J2000. */
export function tellBirthday(born: number, today: number) {
  const days = Math.max(1e-3, today - born);
  const years = days / DAYS_PER_JULIAN_YEAR;
  const { galaxy, background, straight } = BEATS;
  const regrow = Math.min(17, 10 + years * 0.15);
  const stages: readonly BirthdayStage[] = [
    {
      ...{ id: 'earth', name: 'The day', seconds: 10 },
      also: 'born birth place earth',
    },
    {
      ...{ id: 'moon', name: 'Your Moon', seconds: 9 },
      also: 'moon phase when i was born',
    },
    {
      ...{ id: 'planets', name: 'The planets', seconds: 17 },
      also: 'where were the planets when i was born position constellation',
    },
    {
      ...{ id: 'turning', name: 'Turning', seconds: 14 },
      also: 'rotation of the earth distance travelled turns',
    },
    {
      ...{ id: 'orbit', name: 'Around the Sun', seconds: Math.min(28, 9 + years * 0.5) },
      also: 'orbit laps distance travelled traveled since birth age',
    },
    {
      ...{ id: 'galaxy', name: 'Around the Milky Way' },
      seconds: galaxy.stretch + galaxy.back + regrow + galaxy.hold,
      also: 'galactic distance travelled traveled since birth',
    },
    {
      ...{ id: 'background', name: 'Against the oldest light' },
      seconds: background.swing + background.dive + background.run + background.out + 1,
      also: 'cosmic microwave background cmb distance travelled',
    },
    {
      ...{ id: 'straight', name: 'Laid out straight' },
      seconds: straight.stretch + 3 * straight.bar + 5,
      also: 'compare total distance travelled light',
    },
  ];
  const stageStarts = stages.map((_, i) =>
    stages.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
  );
  const seconds = stages.reduce((sum, stage) => sum + stage.seconds, 0);
  const startOf = (id: BirthdayStageId): number =>
    stageStarts[stages.findIndex((stage) => stage.id === id)];

  /** Which stage it is, and seconds since that began. */
  function at(place: number): { stage: BirthdayStage; since: number } {
    let i = stages.length - 1;
    while (i > 0 && stageStarts[i] > place) i--;
    return { stage: stages[i], since: Math.max(0, place - stageStarts[i]) };
  }

  const planetsFrom = stages[0].seconds * FLOW.earth + stages[1].seconds * FLOW.moon;
  /** After a whole number of turns the ground is back where it was. */
  const turned = TURNS / turnsIn(1);

  function daysAt(place: number): number {
    const { stage, since } = at(place);
    const share = ramp(since, 0, stage.seconds);
    switch (stage.id) {
      case 'earth':
        return since * FLOW.earth;
      case 'moon':
        return stages[0].seconds * FLOW.earth + since * FLOW.moon;
      case 'planets':
        return planetsFrom + since * FLOW.planets;
      case 'turning':
        return turned * share;
      case 'orbit':
        return turned + (days - turned) * pace(share);
      case 'galaxy': {
        const again = since - galaxy.stretch - galaxy.back;
        if (again > 0) return days * pace(ramp(again, 0, regrow));
        return days * (1 - smooth(ramp(since, galaxy.stretch, galaxy.stretch + galaxy.back)));
      }
      default:
        return days;
    }
  }

  return {
    ...{ born, today, days, years },
    ...{ stages, stageStarts, seconds, startOf, at },
    /** What the clock shows at a place in the story. Nobody is taken past today. */
    dateAt: (place: number): number => born + Math.min(days, Math.max(0, daysAt(place))),
  };
}
export type BirthdayStory = ReturnType<typeof tellBirthday>;
