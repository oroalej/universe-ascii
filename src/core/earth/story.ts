import {
  FIRST_DAYS,
  IMPACT,
  inSeconds,
  inYears,
  placeAfterImpact,
  sinceImpactAt,
} from '@/core/earth/impact.ts';
import { indexAt, type PacedStage, tellStages } from '@/core/stories/stages.ts';

/**
 * The Earth from its birth to today, in stages. Moments are years from today, so nearly all are negative. Borders
 * between the ages follow the chart of the International Commission on Stratigraphy, December 2024.
 */

const MILLION = 1e6;

/** A stretch of a stage in which time runs evenly, or ever faster or slower with `dense`. */
interface Stretch extends Pick<PacedStage, 'seconds' | 'dense'> {
  /** Years from today. */
  to: number;
}

interface Chapter {
  id: string;
  name: string;
  /** Other words that find it. */
  also?: string;
  text: string;
  stretches: readonly Stretch[];
}

export type EarthStage = Omit<Chapter, 'stretches'> & {
  start: number;
  end: number;
  seconds: number;
};

const FIRST = -4567 * MILLION;

const chapters: readonly Chapter[] = [
  {
    id: 'rubble',
    name: 'Rubble',
    also: 'formation of the earth accretion planetesimals birth',
    text: 'Dust around the young Sun has clumped into rocks, and rocks into bodies many kilometres wide. They crash into each other, and the Earth grows out of the winners. Each crash heats it, until it glows. By the time the Moon formed, 70 to 120 million years after the first solid grains, the Earth had more than 98% of its mass.',
    stretches: [{ to: -4480 * MILLION, seconds: 17 }],
  },
  {
    id: 'magma',
    name: 'Magma ocean',
    also: 'hadean lava molten steam atmosphere',
    text: 'After the last giant crash, the Earth is covered by an ocean of molten rock. Dark crust forms on it, breaks and sinks again. The rock gives off steam, and that thick air keeps the heat in. In a model with steam the surface stays molten for about a million years. Then it rains, and the rain becomes the first ocean.',
    stretches: [{ to: -4400 * MILLION, seconds: 18, dense: { at: 'start', floor: 20_000 } }],
  },
  {
    id: 'oceans',
    name: 'First oceans',
    also: 'hadean zircon heavy bombardment water',
    text: 'Tiny crystals from Australia, up to 4.4 billion years old, tell of a crust and of water. No map of this Earth exists: nothing is left of its surface but such grains. Now and then something hits it that is hundreds of kilometres wide, and boils a part of the sea away or all of it.',
    stretches: [{ to: -4031 * MILLION, seconds: 15 }],
  },
  {
    id: 'first-life',
    name: 'First life',
    also: 'archean stromatolites microbes green ocean methane haze',
    text: 'Microbes build layered mounds in shallow water. There is hardly any oxygen, and the sea holds dissolved iron, which may have made it look green. Near the end an orange haze of methane, like the one on Titan, comes and goes. The first large pieces of continent rise out of the sea.',
    stretches: [
      { to: -3265 * MILLION, seconds: 8 },
      { to: -3240 * MILLION, seconds: 4 },
      { to: -2720 * MILLION, seconds: 7 },
      { to: -2500 * MILLION, seconds: 10 },
    ],
  },
  {
    id: 'oxygen',
    name: 'Oxygen',
    also: 'great oxidation event cyanobacteria huronian vredefort',
    text: 'Microbes that live on sunlight give off oxygen, and it begins to stay in the air. The haze is gone, the sky turns blue, and iron rusts out of the sea. The first ice age that we know of on a global scale falls into the same time.',
    stretches: [
      { to: -2470 * MILLION, seconds: 3 },
      { to: -2415 * MILLION, seconds: 9 },
      { to: -2040 * MILLION, seconds: 5 },
      { to: -2005 * MILLION, seconds: 3 },
      { to: -1800 * MILLION, seconds: 3 },
    ],
  },
  {
    id: 'old-continents',
    name: 'Old continents',
    also: 'nuna columbia rodinia supercontinent boring billion',
    text: 'From here on there is a published model of how the continents drifted. They gather into Nuna, part again, and gather into Rodinia. The land is bare rock and dust. A day lasts about 19 and a half hours.',
    stretches: [{ to: -721 * MILLION, seconds: 27 }],
  },
  {
    id: 'snowball',
    name: 'Snowball Earth',
    also: 'cryogenian sturtian marinoan frozen ice glaciation',
    text: 'Lava floods the north of what is now Canada, near the equator. As it weathers it takes carbon dioxide out of the air, and that may be what tips the climate. Twice, ice grows from the poles until it meets at the equator. White ice throws the sunlight back, so the frozen Earth stays cold. The first time lasts 57 million years. Volcanoes break through and fill the air with carbon dioxide until it is warm enough. Then the ice melts within a few thousand years.',
    stretches: [
      { to: -717.9 * MILLION, seconds: 6 },
      { to: -716.6 * MILLION, seconds: 7 },
      { to: -659.6 * MILLION, seconds: 7 },
      { to: -658.7 * MILLION, seconds: 6 },
      { to: -645.4 * MILLION, seconds: 4 },
      { to: -644.4 * MILLION, seconds: 5 },
      { to: -635.6 * MILLION, seconds: 4 },
      { to: -634.8 * MILLION, seconds: 6 },
    ],
  },
  {
    id: 'animals',
    name: 'First animals',
    also: 'ediacaran dickinsonia gaskiers',
    text: 'The thaw leaves a warm Earth. In its seas live the first large animals, flat and soft, such as Dickinsonia. One more ice age, the Gaskiers, is over within 250,000 years.',
    stretches: [
      { to: -581.5 * MILLION, seconds: 5 },
      { to: -578 * MILLION, seconds: 5 },
      { to: -538.8 * MILLION, seconds: 5 },
    ],
  },
  {
    id: 'cambrian',
    name: 'Cambrian seas',
    also: 'cambrian explosion ordovician trilobites hirnantian',
    text: 'Within some 20 million years, most of the large groups of animals appear in the sea. From here on, maps show the height of the ground every five million years. Gondwana covers the south. The land is still brown. At the end, ice on the south pole and falling seas bring the first of the five great extinctions.',
    stretches: [
      { to: -450 * MILLION, seconds: 13 },
      { to: -443.1 * MILLION, seconds: 5 },
    ],
  },
  {
    id: 'green-land',
    name: 'Plants on land',
    also: 'silurian devonian forests plants fish carboniferous',
    text: 'Plants spread from the shores over the land, and the first forests grow. Animals follow them out of the water. Oxygen rises. The second great extinction empties the reefs of the Devonian seas.',
    stretches: [
      { to: -375 * MILLION, seconds: 9 },
      { to: -368 * MILLION, seconds: 3 },
      { to: -323 * MILLION, seconds: 5 },
    ],
  },
  {
    id: 'pangaea',
    name: 'Pangaea',
    also: 'pangea supercontinent coal permian gondwana ice',
    text: 'The continents collide one after the other and become a single one that reaches from pole to pole. Swamp forests along the equator turn into coal. Ice sheets come and go on its southern end. When they are gone, much of the inland turns to desert.',
    stretches: [{ to: -253 * MILLION, seconds: 17 }],
  },
  {
    id: 'great-dying',
    name: 'Great dying',
    also: 'permian triassic mass extinction siberian traps',
    text: 'Lava pours out over Siberia, about 4 million cubic kilometres of molten rock in all. Its gases heat the Earth and take the oxygen from the sea. In at most 61,000 years, give or take 48,000, the worst extinction of all is over: four out of five kinds of sea animals are gone, or more.',
    stretches: [
      { to: -252.2 * MILLION, seconds: 3 },
      { to: -251.4 * MILLION, seconds: 8 },
      { to: -250 * MILLION, seconds: 3 },
    ],
  },
  {
    id: 'dinosaurs',
    name: 'Dinosaurs',
    also: 'triassic jurassic cretaceous atlantic opens breakup of pangaea',
    text: 'Dinosaurs appear on Pangaea, which then breaks apart. Another flood of lava marks the place where the Atlantic opens, and the fourth great extinction. In the warm Cretaceous there is hardly any ice. Shallow seas cover the middle of North America and much of Europe, and India sets off to the north.',
    stretches: [
      { to: -202 * MILLION, seconds: 8 },
      { to: -200.6 * MILLION, seconds: 4 },
      { to: -66.6 * MILLION, seconds: 21 },
      { to: IMPACT - inYears(FIRST_DAYS.approach), seconds: 8 },
    ],
  },
  {
    id: 'impact',
    name: 'The impact',
    also: 'chicxulub asteroid k-pg cretaceous paleogene tsunami end of the dinosaurs',
    text: 'An asteroid 12 to 14 kilometres wide falls into the shallow sea where Mexico is today. Within minutes a hole 80 to 100 kilometres wide opens and falls in again. A wave runs through the oceans. Beads of molten rock fall back into the air all around the Earth and heat it until the sky glows.',
    stretches: [{ to: IMPACT + inYears(FIRST_DAYS.until), seconds: FIRST_DAYS.takes }],
  },
  {
    id: 'dark-years',
    name: 'Dark years',
    also: 'impact winter soot dust cretaceous extinction',
    text: 'Dust, soot and sulphur keep the sunlight out. Plants stop growing for almost two years. It freezes on much of the land, for years. Three out of four kinds of living things die out, among them all dinosaurs except birds.',
    stretches: [{ to: IMPACT + 1000, seconds: 13, dense: { at: 'start', floor: 0.03 } }],
  },
  {
    id: 'new-world',
    name: 'A new world',
    also: 'cenozoic petm eocene himalaya messinian mediterranean panama mammals',
    text: 'Mammals and birds take over. After a sudden hot spell the Earth slowly cools. India runs into Asia and pushes up the Himalaya, ice covers Antarctica, the Mediterranean nearly dries out, and North and South America join.',
    stretches: [
      { to: -65.5 * MILLION, seconds: 2, dense: { at: 'start', floor: 2000 } },
      { to: -56.1 * MILLION, seconds: 4 },
      { to: -55.8 * MILLION, seconds: 3 },
      { to: -34.3 * MILLION, seconds: 7 },
      { to: -33.4 * MILLION, seconds: 3 },
      { to: -6.1 * MILLION, seconds: 5 },
      { to: -5.2 * MILLION, seconds: 5 },
      { to: -2.58 * MILLION, seconds: 6 },
    ],
  },
  {
    id: 'ice-ages',
    name: 'Ice ages',
    also: 'pleistocene last glacial maximum laurentide glaciers',
    text: 'Ice sheets grow and melt over and over, first about every 41,000 years, then about every 100,000. The last ones are mapped here as they were computed: at their largest, 20,000 years ago, the sea stood 116 metres lower. Asia and America were joined, and so were Britain and Europe.',
    stretches: [
      { to: -795_000, seconds: 4 },
      { to: -80_000, seconds: 13 },
      { to: -30_000, seconds: 8 },
      { to: -11_700, seconds: 10 },
    ],
  },
  {
    id: 'humans',
    name: 'Human world',
    also: 'holocene green sahara city lights today anthropocene',
    text: 'The ice is gone from the north, except from Greenland. For some thousand years the Sahara is green. Then people build cities, and in the last blink of this story the night side lights up. The brightening Sun decides what comes next: that is told in “Life of a star”.',
    stretches: [
      { to: -4500, seconds: 6 },
      { to: -250, seconds: 4 },
      { to: 0, seconds: 7 },
    ],
  },
];

const pieces = chapters.flatMap(({ id, name, text, stretches }) =>
  stretches.map(({ to, seconds, dense }) => ({ id, name, text, end: to, seconds, dense })),
);
const told = tellStages<PacedStage>(pieces, FIRST, true);

export const stages: readonly EarthStage[] = chapters.map(({ stretches, ...stage }, i) => ({
  ...stage,
  start: i === 0 ? FIRST : (chapters[i - 1].stretches.at(-1)?.to ?? 0),
  end: stretches[stretches.length - 1].to,
  seconds: stretches.reduce((sum, { seconds }) => sum + seconds, 0),
}));

/** Real seconds from the start of the story to each stage. */
export const stageStarts: readonly number[] = stages.map((_, i) =>
  stages.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
);

/** Seconds of the story at which a stage begins. */
export const startOf = (id: string): number => {
  const at = stages.findIndex((stage) => stage.id === id);
  if (at < 0) throw new Error(`No stage ${id}`);
  return stageStarts[at];
};

const { seconds: LENGTH } = told;
/** Seconds of the story at which the asteroid comes into view. */
export const APPROACH = startOf('impact');

/** While these are told, time is counted in seconds from the impact: years from today are too coarse. */
const inFirstDays = (seconds: number): boolean =>
  seconds >= APPROACH && seconds < APPROACH + FIRST_DAYS.takes;

export const earthStory = {
  title: 'Earth through time',
  stages,
  stageStarts,
  /** How long the whole story takes at the usual pace. */
  seconds: LENGTH,

  /** Years from today. */
  momentAt: (seconds: number): number =>
    inFirstDays(seconds)
      ? IMPACT + inYears(sinceImpactAt(seconds - APPROACH))
      : told.momentAt(seconds),

  /** Seconds since the impact, exact in the first days after it. */
  sinceImpact: (seconds: number): number =>
    inFirstDays(seconds)
      ? sinceImpactAt(seconds - APPROACH)
      : inSeconds(told.momentAt(seconds) - IMPACT),

  /** Where in the story a moment comes. */
  secondsAt(moment: number): number {
    const since = inSeconds(moment - IMPACT);
    return since >= -FIRST_DAYS.approach && since <= FIRST_DAYS.until
      ? APPROACH + placeAfterImpact(since)
      : told.secondsAt(moment);
  },

  /** Where in the story a time after the impact comes. For the first days only. */
  secondsAfterImpact: (since: number): number => APPROACH + placeAfterImpact(since),

  stageAt: (seconds: number): EarthStage => stages[indexAt(stageStarts, seconds)],

  /** How many years go by per second of the story. */
  perSecond(seconds: number): number {
    if (!inFirstDays(seconds)) return told.perSecond(seconds);
    const place = seconds - APPROACH;
    return inYears(sinceImpactAt(place + 0.05) - sinceImpactAt(place)) / 0.05;
  },
};
export type EarthStory = typeof earthStory;
