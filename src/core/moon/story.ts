import birth from '@/core/moon/birth.json';
import { BORN_AGO } from '@/core/moon/drift.ts';
import { type PacedStage, tellStages } from '@/core/stories/stages.ts';

/** The computed collision: tools/moon. Lengths in km, times in hours, masses in Moons. */
export { birth };

const DAY = 24;
const YEAR = 365.25;
const MILLION = 1e6 * YEAR;
/** Days from the collision to a number of years before today. */
export const daysAt = (ago: number): number => (BORN_AGO - ago) * YEAR;
/** Years before today at a moment of the story, negative for the future. */
export const agoAt = (days: number): number => BORN_AGO - days / YEAR;

export const TODAY = daysAt(0);
/** Total eclipses then begin to fail: Meeus, as told by Sky & Telescope, says 620 million years. */
export const ECLIPSES_FAIL = 620e6;

const theia = Math.round(birth.fromTheia * 100);

/** Time is in days since the two planets touched. */
export const moonStory = tellStages<PacedStage>(
  [
    {
      id: 'two-planets',
      name: 'Two planets',
      also: 'theia proto-earth',
      text: 'The young Earth has company. A smaller planet named Theia, about as heavy as Mars, comes towards it. It probably formed in the inner solar system too. How both of them looked is not known: this is an example.',
      end: -0.02 / DAY,
      seconds: 11,
    },
    {
      id: 'collision',
      name: 'The collision',
      also: 'giant impact',
      text: 'Theia strikes at an angle, at about 9 km/s. Rock melts, and some of it turns to vapour. The side of Theia that missed the Earth flies on and is drawn out into a long arm.',
      end: 1.6 / DAY,
      seconds: 15,
    },
    {
      id: 'second-blow',
      name: 'A second blow',
      also: 'arm clump',
      text: 'The arm draws together into clumps. The largest falls back and hits the Earth again about six hours after the first time. Its iron sinks to the core of the Earth. What misses is swung into orbit.',
      end: 9 / DAY,
      seconds: 17,
    },
    {
      id: 'disc',
      name: 'Hot ring',
      also: 'protolunar disc debris',
      text: `What is left in orbit weighs ${birth.orbiting.toFixed(1)} Moons here, and ${theia}% of it was Theia. Yet Moon rocks are strikingly like those of the Earth, which is still a riddle. The Earth now turns once in about ${Math.round(birth.earthDay)} hours.`,
      end: birth.end / DAY,
      seconds: 9,
    },
    {
      id: 'gathering',
      name: 'The Moon gathers',
      also: 'accretion roche limit',
      text: 'Close to the Earth, its tides tear every clump apart. Further out, clumps bump and stick until one Moon is left. Solid rubble needs months, as shown. Hot vapour may have made it 100 years. Or the Moon formed whole, within hours.',
      end: birth.gathered / DAY,
      seconds: 17,
      dense: { at: 'start', floor: 1 },
    },
    {
      id: 'molten',
      name: 'Molten worlds',
      also: 'magma ocean rock vapour',
      text: 'For about a thousand years hot rock vapour hides the Earth. After some two million years its sea of magma has a crust. The Moon glows as well. It fills a wide part of the sky, and strong tides quickly push it away.',
      end: 2 * MILLION,
      seconds: 14,
      dense: { at: 'start', floor: 60 },
    },
    {
      id: 'crust',
      name: 'A pale crust',
      also: 'lunar magma ocean anorthosite',
      text: 'The magma of the Moon is about 1000 km deep. As it cools, light crystals float up and become the pale crust that still makes the Moon bright. It takes 150 to 200 million years to turn solid.',
      end: daysAt(4.33e9),
      seconds: 13,
      dense: { at: 'start', floor: 6 * MILLION },
    },
    {
      id: 'basins',
      name: 'Heavy impacts',
      also: 'late heavy bombardment south pole aitken imbrium orientale basins',
      text: 'Huge rocks strike the Moon. The largest scar known, on the far side, is about 2400 km wide and some 4.25 billion years old. Imbrium and Orientale are the last large ones. Their order is known, but few of their dates.',
      end: daysAt(3.78e9),
      seconds: 27,
      dense: { at: 'end', floor: 120 * MILLION },
    },
    {
      id: 'lava',
      name: 'Seas of lava',
      also: 'maria mare basalt volcanoes',
      text: 'Rock deep in the Moon melts, and dark lava floods the low basins, mostly on the side that faces us. Most of it came out 3.8 to 3.6 billion years ago, and some until about 1.2 billion. These are the dark seas that we see.',
      end: daysAt(3.2e9),
      seconds: 14,
    },
    {
      id: 'drifting',
      name: 'Drifting away',
      also: 'tides day length recession slowing rotation',
      text: 'Tides push the Moon outward and slow the Earth down. Old rocks have kept count: layers of mud from the tides, and bands of iron from slow swings of the climate, tell how far the Moon was and how long a day lasted.',
      end: daysAt(0.2e9),
      seconds: 23,
    },
    {
      id: 'today',
      name: 'Today',
      also: 'now tycho copernicus tidal bulge',
      text: 'The crater Tycho is thought to be 108 million years old. The seas still bulge towards the Moon. The Earth turns faster and carries the bulge ahead. It pulls the Moon onward, which leaves us by 3.83 cm a year, as lasers measure.',
      end: TODAY,
      seconds: 22.5,
    },
    {
      id: 'last-eclipses',
      name: 'Last total eclipses',
      also: 'future shadow umbra',
      text: 'Today the tip of the Moon’s shadow can just reach the Earth. In about 620 million years it begins to fall short, and total solar eclipses become rare. The last of all may come in some 1.2 billion years.',
      end: TODAY + 1250 * MILLION,
      seconds: 18,
    },
  ],
  -1 / DAY,
);

export type StageId = (typeof moonStory.stages)[number]['id'];
export const startOf = (id: string): number =>
  moonStory.stageStarts[moonStory.stages.findIndex((stage) => stage.id === id)];
