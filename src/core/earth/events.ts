import { DAY, HOUR, IMPACT, inYears } from '@/core/earth/impact.ts';

/** Something that happened on the Earth, with who found it out. */
export interface EarthEvent {
  /** Years from today. */
  at: number;
  title: string;
  text: string;
  source: string;
}

const M = 1e6;
const after = (seconds: number): number => IMPACT + inYears(seconds);
const YEARS = 365.25 * DAY;

const LEBRUN = 'Lebrun et al. 2013, JGR Planets 118, 1155';
const HALLIDAY = 'Halliday & Canup 2023, Nature Reviews Earth & Environment 4, 19';
const POULTON = 'Poulton et al. 2021, Nature 592, 232';
const CAO = 'Cao et al. 2024, Geoscience Frontiers 15, 101922';
const LI = 'Li et al. 2008, Precambrian Research 160, 179';
const HOFFMAN = 'Hoffman et al. 2017, Science Advances 3, e1600983';
const BURGESS = 'Burgess & Bowring 2015, Science Advances 1, e1500470';
const BARNOSKY = 'Barnosky et al. 2011, Nature 471, 51';
const MILLS = 'Mills et al. 2023, Annual Review of Earth and Planetary Sciences 51, 253';
const MORGAN = 'Morgan et al. 2022, Nature Reviews Earth & Environment 3, 338';
const RANGE = 'Range et al. 2022, AGU Advances 3, e2021AV000627';
const ZHU =
  'Zhu et al. 2022, Earth and Planetary Science Letters 580, 117391; Australian National University';
const CRATERS = 'Earth Impact Database';
const GOWAN = 'Gowan et al. 2021, Nature Communications 12, 1199';
const LISIECKI = 'Lisiecki & Raymo 2005, Paleoceanography 20, PA1003';

export const earthEvents: readonly EarthEvent[] = [
  {
    at: -4567 * M,
    title: 'The first solid grains',
    text: 'The clock of the solar system starts with the oldest grains in meteorites, 4,567 million years old.',
    source: 'International Commission on Stratigraphy, chart of December 2024',
  },
  {
    at: -4535 * M,
    title: 'A planet out of crashes',
    text: 'The Earth collects smaller bodies. Iron sinks to its middle and becomes the core, lighter rock stays above.',
    source: HALLIDAY,
  },
  {
    at: -4495 * M,
    title: 'The crash that made the Moon',
    text: 'Another planet hits the Earth, 70 to 120 million years after the first grains. The Moon forms from what is thrown out. The Earth now has more than 98% of its mass.',
    source: HALLIDAY,
  },
  {
    at: -4479.9 * M,
    title: 'Steam keeps it molten',
    text: 'Without air, the surface would harden within a few thousand years. With an atmosphere of steam it takes about a million, in a computer model.',
    source: LEBRUN,
  },
  {
    at: -4478.5 * M,
    title: 'It rains for the first time',
    text: 'About 1.5 million years after the start of the same model, the steam falls as rain and an ocean of water forms.',
    source: LEBRUN,
  },
  {
    at: -4404 * M,
    title: 'The oldest crystal',
    text: 'A zircon from the Jack Hills in Australia is about 4.4 billion years old, the oldest known piece of the Earth. It grew in a crust that was there by then.',
    source: 'Valley et al. 2014, Nature Geoscience 7, 219',
  },
  {
    at: -4300 * M,
    title: 'Water, and hits that boil it',
    text: 'There is liquid water by about now. In a model based on craters of the Moon, three to seven bodies more than 500 km wide hit the Earth in this age, each able to boil the oceans away.',
    source: 'Marchi et al. 2014, Nature 511, 578',
  },
  {
    at: -4031 * M,
    title: 'The oldest rocks',
    text: 'The Hadean ends here because this is where whole rocks begin. Of everything before, only grains are left.',
    source: 'International Commission on Stratigraphy, chart of December 2024',
  },
  {
    at: -3480 * M,
    title: 'Mounds built by microbes',
    text: 'Stromatolites in the Pilbara in Australia, about 3.5 billion years old, still hold remains of the microbes that built them.',
    source: 'Baumgartner et al. 2019, Geology 47, 1039',
  },
  {
    at: -3260 * M,
    title: 'A giant impact',
    text: 'A body up to 200 times larger than the one that ended the dinosaurs hits. A tsunami runs around the Earth, the top of the ocean boils off, and dust turns the days dark. Microbes come back quickly.',
    source: 'Drabon et al. 2024, PNAS 121, e2408721121',
  },
  {
    at: -3200 * M,
    title: 'Land above the sea',
    text: 'Old river and beach sands show that a piece of what is now India stood above the water between 3.3 and 3.2 billion years ago.',
    source: 'Chowdhury et al. 2021, PNAS 118, e2105746118',
  },
  {
    at: -2900 * M,
    title: 'The sea may be green',
    text: 'Iron from hot springs is dissolved in the sea. Where it rusts, it swallows blue and red light and lets the green through. That is a hypothesis, tested on waters of today.',
    source: 'Matsuo et al. 2025, Nature Ecology & Evolution 9, 599',
  },
  {
    at: -2690 * M,
    title: 'An orange haze',
    text: 'Three to five times, methane from microbes forms a haze that hides much of the ground, for less than a million years each time. It cools the Earth by about 20 degrees. This story shows it once.',
    source: 'Arney et al. 2016, Astrobiology 16, 873',
  },
  {
    at: -2460 * M,
    title: 'Ice on a global scale',
    text: 'The first glaciation of this kind falls between 2,460 and 2,426 million years ago. A day lasts about 17 hours, and the Moon is 321,800 km away, 84% of today.',
    source: 'Gumsley et al. 2017, PNAS 114, 1811; Lantink et al. 2022, PNAS 119, e2117146119',
  },
  {
    at: -2425 * M,
    title: 'Oxygen in the air',
    text: 'It first rises above a hundred-thousandth of what there is today, then falls and rises again for 200 million years. From about 2,220 million years ago it stays.',
    source: POULTON,
  },
  {
    at: -2020 * M,
    title: 'The largest crater that is left',
    text: 'A body 20 to 25 km wide hits what is now South Africa. The Vredefort crater was 250 to 280 km across.',
    source: 'Allen et al. 2022, JGR Planets 127, e2022JE007186',
  },
  {
    at: -1849 * M,
    title: 'The crater of Sudbury',
    text: 'Another hit, in what is now Canada, leaves a crater at least 200 km across.',
    source: 'NASA Earth Observatory, Sudbury Impact Structure',
  },
  {
    at: -1795 * M,
    title: 'Mountains of a lost world',
    text: 'Grains worn from their roots tell of mountains at least as high as the Himalaya, in ranges up to 8,000 km long. They rose between 2,000 and 1,800 million years ago, while Nuna came together. Where they stood in this story is made up.',
    source: ZHU,
  },
  {
    at: -1600 * M,
    title: 'Nuna is complete',
    text: 'In the model that is shown here, this supercontinent exists from 1,600 to 1,460 million years ago. Where the land was is known roughly from the magnetism of old rocks, but not where its coasts were.',
    source: CAO,
  },
  {
    at: -1400 * M,
    title: 'The day stops growing',
    text: 'Tides in the sea slow the Earth down, and tides that the Sun raises in the warm air speed it up. For more than a billion years the two may have held a day at 19.5 hours.',
    source: 'Wu et al. 2023, Science Advances 9, eadd2499',
  },
  {
    at: -1105 * M,
    title: 'North America nearly splits',
    text: 'A rift opens through what is now its middle, and fills with some 2 million cubic kilometres of lava. After 25 million years it stops. From 1,090 million years ago on, continents collide along its east and push up the Grenville mountains.',
    source: 'Swanson-Hysell et al. 2022, GSA Memoir, Laurentia: Evolution of a Continent',
  },
  {
    at: -900 * M,
    title: 'Rodinia is complete',
    text: 'It came together between 1,300 and 900 million years ago, around what is now North America.',
    source: LI,
  },
  {
    at: -750 * M,
    title: 'Rodinia breaks up',
    text: 'Hot rock wells up from below. Rifts open between 825 and 740 million years ago, and the pieces drift apart.',
    source: LI,
  },
  {
    at: -719.4 * M,
    title: 'Lava before the ice',
    text: 'The Franklin eruptions cover more than 5 million square kilometres of North America within about 1.3 million years. About a million years later the ice comes. Fresh lava that weathers in warm rain takes carbon dioxide out of the air.',
    source: 'Pu et al. 2022, Science Advances 8, eadc9430',
  },
  {
    at: -717 * M,
    title: 'The Earth freezes over',
    text: 'The Sturtian ice age begins. Once ice comes close enough to the equator, it throws so much sunlight back that nothing stops it. In a model it takes the last step within about 150 years.',
    source: HOFFMAN,
  },
  {
    at: -716 * M,
    title: 'Ice for 57 million years',
    text: 'Sea ice several hundred metres thick flows from the poles to the equator, where it is a little thinner. Life goes on below it and in meltwater on top.',
    source: HOFFMAN,
  },
  {
    at: -659.2 * M,
    title: 'The great thaw',
    text: 'Carbon dioxide from volcanoes has built up to 1 to 10% of the air. When the ice gives way, it is gone within some 2,000 years.',
    source: HOFFMAN,
  },
  {
    at: -645 * M,
    title: 'It freezes a second time',
    text: 'The Marinoan ice age begins between 650 and 639 million years ago. The exact year in this story is an example.',
    source: HOFFMAN,
  },
  {
    at: -635.2 * M,
    title: 'And thaws again',
    text: 'The second snowball ends between 636 and 634.7 million years ago.',
    source: HOFFMAN,
  },
  {
    at: -625 * M,
    title: 'Mountains across Gondwana',
    text: 'Between 650 and 500 million years ago, the pieces of Gondwana collide. A second generation of giant mountains, at least as high as the Himalaya, is worn down into the sea, and may have fed life there.',
    source: ZHU,
  },
  {
    at: -579.9 * M,
    title: 'A short ice age',
    text: 'The Gaskiers glaciation takes no more than 250,000 years, and did not cover the whole Earth. How far its ice reached is a guess here.',
    source: 'Pu et al. 2016, Geology 44, 955',
  },
  {
    at: -558 * M,
    title: 'An animal, by its fat',
    text: 'Dickinsonia, up to 1.4 m long, left traces of cholesterol in rocks at the White Sea. That makes it one of the oldest animals that are known.',
    source: 'Bobrovskiy et al. 2018, Science 361, 1246',
  },
  {
    at: -538.8 * M,
    title: 'Animals everywhere',
    text: 'The Cambrian begins. In about 20 million years most of the main groups of animals appear. Oxygen makes up 5 to 10% of the air, today 21%.',
    source: `Paterson et al. 2019, PNAS 116, 4394; ${MILLS}`,
  },
  {
    at: -521 * M,
    title: 'Trilobites',
    text: 'They turn up in the rocks quite suddenly, on several continents at once. By then the great burst of new forms is nearly over.',
    source: 'Paterson et al. 2019, PNAS 116, 4394',
  },
  {
    at: -500 * M,
    title: 'Plants move ashore',
    text: 'Comparing the genes of plants puts the first land plants into the Cambrian. The oldest spores in rocks are younger.',
    source: 'Morris et al. 2018, PNAS 115, E2274',
  },
  {
    at: -445.2 * M,
    title: 'First great extinction',
    text: 'Ice spreads over the south pole, where Africa lies, and the sea falls. About 86% of all species are lost, most of them in shallow seas.',
    source: BARNOSKY,
  },
  {
    at: -430 * M,
    title: 'Green shores',
    text: 'Plants with vessels for water, the ancestors of trees and grass, appear between 450 and 420 million years ago.',
    source: 'Morris et al. 2018, PNAS 115, E2274',
  },
  {
    at: -425 * M,
    title: 'Laurentia hits Baltica',
    text: 'The Iapetus Ocean has closed. Where Norway, Scotland and Greenland meet, the Caledonian mountains rise, about as large as the Himalaya. Their worn stumps are still there.',
    source:
      'Labrousse et al. 2010, Tectonics 29; Corfu et al. 2014, Geological Society Special Publication 390, 9',
  },
  {
    at: -390 * M,
    title: 'The oldest forest',
    text: 'In Somerset in England stand trees 2 to 4 m tall, like palms in shape. They hold the banks of rivers, and litter covers the ground.',
    source: 'Davies et al. 2024, Journal of the Geological Society 181, jgs2023-204',
  },
  {
    at: -375 * M,
    title: 'A fish with elbows',
    text: 'Tiktaalik, from the north of Canada, has scales and gills, and fins with strong bones that can prop it up in shallow water.',
    source: 'Daeschler, Shubin & Jenkins 2006, Nature 440, 757',
  },
  {
    at: -372.2 * M,
    title: 'Second great extinction',
    text: 'Large parts of the sea lose their oxygen, and the reefs die. About 75% of all species are lost over a long time.',
    source: BARNOSKY,
  },
  {
    at: -355 * M,
    title: 'Claws on the ground',
    text: 'Footprints with claws on a slab of sandstone from Australia are the oldest sign of the animals that lay eggs on dry land.',
    source: 'Long et al. 2025, Nature 641, 1193',
  },
  {
    at: -320 * M,
    title: 'Forests become coal',
    text: 'Swamp forests cover the land along the equator. Dead wood sinks into the mud and takes its carbon with it. The oxygen in the air rises above 25%.',
    source: MILLS,
  },
  {
    at: -300 * M,
    title: 'Ice on Gondwana',
    text: 'Several ice sheets lie on the southern continents. In the south of Brazil they were gone 298 million years ago. In eastern Australia ice may have stayed far into the Permian.',
    source: 'Griffis et al. 2018, GSA Bulletin 130, 848',
  },
  {
    at: -298 * M,
    title: 'Mountains along the equator',
    text: 'Where the continents ran into each other, a range crosses Pangaea. The Appalachians, the Atlas and the Massif Central are what is left of it. Old rain, locked up in rocks of France, shows that it was about as high there as the Alps are today.',
    source:
      'Dusséaux et al. 2019, Terra Nova, doi 10.1111/ter.12392; Wikipedia, Central Pangean Mountains',
  },
  {
    at: -275 * M,
    title: 'One continent, one ocean',
    text: 'Nearly all land is part of Pangaea now. Winds from the sea bring little rain to its inside. The rain and the warmth on these maps come from a climate model.',
    source: 'Scotese & Wright 2018, PaleoDEM Resource',
  },
  {
    at: -260 * M,
    title: 'Lava in the south of China',
    text: 'The Emeishan eruptions begin 260.55 million years ago. Most of the lava flows within 1.5 million years, over some 300,000 square kilometres. A wave of extinctions falls into the same time.',
    source: 'Huang et al. 2022, Geology 50, 1083; Shellnutt 2015, Geoscience Canada 42, 169',
  },
  {
    at: -257 * M,
    title: 'A sea breaks in',
    text: 'A dry basin in the middle of Europe lies well below the level of the sea. Water breaks in, probably all at once, and makes the Zechstein Sea. It dries out and fills again, over and over, and leaves up to 1.5 km of lime and salt.',
    source: 'Journal of Palaeogeography 2020, doi 10.1186/s42501-020-00066-w',
  },
  {
    at: -252 * M,
    title: 'Siberia opens',
    text: 'Magma rises through layers of coal, salt and lime, and sets their gases free. Lava had begun to flow before the extinction, and went on for at least 500,000 years after it.',
    source: BURGESS,
  },
  {
    at: -251.94 * M,
    title: 'Third great extinction',
    text: 'It starts 251.941 million years ago and is over after at most 61,000 years, give or take 48,000. Estimates of the loss in the sea go from 81% to 96% of all species.',
    source: `${BURGESS}; Stanley 2016, PNAS 113, E6325; ${BARNOSKY}`,
  },
  {
    at: -250.5 * M,
    title: 'A hot, empty world',
    text: 'In the maps of temperature used here, the Earth is hotter now than at any other time since the first animals.',
    source: 'Scotese et al. 2021, Earth-Science Reviews 215, 103503',
  },
  {
    at: -235 * M,
    title: 'The first dinosaurs',
    text: 'The oldest known ones lived in what is now Argentina, Brazil and Zimbabwe, along one belt of Pangaea with a mild climate.',
    source: 'Griffin et al. 2022, Nature 609, 313',
  },
  {
    at: -233 * M,
    title: 'It rains and rains',
    text: 'In four spells within some 1.5 million years, much more rain falls. A third of all genera in the sea are lost. Afterwards dinosaurs, crocodiles, turtles and mammals spread. Lava in what is now the west of Canada may be the cause.',
    source: 'Dal Corso et al. 2020, Science Advances 6, eaba0099',
  },
  {
    at: -214 * M,
    title: 'The ring of Manicouagan',
    text: 'An asteroid leaves a crater 85 km across in what is now Quebec. A lake in the shape of a ring still shows it from space.',
    source: CRATERS,
  },
  {
    at: -201.6 * M,
    title: 'Fourth great extinction',
    text: 'Lava covers about 10 million square kilometres where North America, Africa and South America meet. About 80% of all species are lost. Dinosaurs come through.',
    source: `Davies et al. 2017, Nature Communications 8, 15596; ${BARNOSKY}`,
  },
  {
    at: -183 * M,
    title: 'Lava in southern Africa',
    text: 'The Karoo eruptions push sheets of magma through more than half a million square kilometres of rock, within some 330,000 years. Soon after, the sea warms and loses oxygen.',
    source: 'Gaynor et al. 2022, Earth and Planetary Science Letters, 117371',
  },
  {
    at: -175 * M,
    title: 'An ocean opens',
    text: 'New sea floor forms along the rift, and the North Atlantic grows. Pangaea is history.',
    source: 'National Park Service, Supercontinent Pangea',
  },
  {
    at: -149 * M,
    title: 'Archaeopteryx',
    text: 'It has feathers, wings, teeth and a long tail of bones, and lives on islands in what is now Germany.',
    source: 'Natural History Museum, London',
  },
  {
    at: -134 * M,
    title: 'Africa and South America part',
    text: 'Where the South Atlantic will open, the Paraná and Etendeka eruptions leave lava that still covers some 917,000 square kilometres in Brazil and Namibia.',
    source: 'Rocha et al. 2023, Results in Geochemistry 10, 100023',
  },
  {
    at: -130 * M,
    title: 'Flowering plants',
    text: 'Montsechia, a water plant from Spain, is one of the oldest known plants with seeds in a fruit.',
    source: 'Gomez et al. 2015, PNAS 112, 10985',
  },
  {
    at: -120 * M,
    title: 'India sets off',
    text: 'It breaks off from the southern continents and drifts north, at first by about 5 cm a year, from 80 million years ago on by 15.',
    source: 'Jagoutz et al. 2015, Nature Geoscience 8, 475',
  },
  {
    at: -101 * M,
    title: 'Giants',
    text: 'Patagotitan, in what is now Argentina, is about 37 m long and weighs some 57 tonnes. Other estimates go from 42 to 71 tonnes.',
    source: 'Natural History Museum, London',
  },
  {
    at: -90 * M,
    title: 'Forest near the south pole',
    text: 'Roots and pollen under the sea floor tell of a rainforest less than 900 km from the pole, with 12 degrees in the mean of the year.',
    source: 'Klages et al. 2020, Nature 580, 81',
  },
  {
    at: -80 * M,
    title: 'A sea across America',
    text: 'The Western Interior Seaway was up to 5,000 km long and 1,500 to 2,000 km wide, and splits North America in two.',
    source: 'The Canadian Encyclopedia, Western Interior Seaway',
  },
  {
    at: -66.4 * M,
    title: 'Lava in India',
    text: 'The Deccan Traps erupt in pulses over some hundred thousand years, before the impact and after it. How much they had to do with the extinction is still debated.',
    source: 'Schoene et al. 2019, Science 363, 862',
  },
  {
    at: after(-280),
    title: 'It comes from beyond Jupiter',
    text: 'Traces of ruthenium in the clay it left behind show an asteroid of a kind that formed in the outer solar system.',
    source: 'Fischer-Gödde et al. 2024, Science 385, 752',
  },
  {
    at: after(0),
    title: 'Impact',
    text: 'About 14 km wide, it falls at a steep angle from the northeast into a shallow sea. In this computation it does so at 12 km/s; others find about 18.',
    source: `${RANGE}; Collins et al. 2020, Nature Communications 11, 1480`,
  },
  {
    at: after(150),
    title: 'A wave 4.5 km high',
    text: 'After two and a half minutes, rock that rains down from the rim pushes up a wall of water 4.5 km high. In the middle of the crater, mountains rise and fall over again.',
    source: `${RANGE}; Collins et al. 2020, Nature Communications 11, 1480`,
  },
  {
    at: after(600),
    title: 'The wave leaves the crater',
    text: 'Ten minutes after the impact it is 220 km away and still 1.5 km high.',
    source: RANGE,
  },
  {
    at: after(1 * HOUR),
    title: 'Beyond the Gulf',
    text: 'The wave runs into the North Atlantic. High above it, a cloud of dust and beads of rock has spread over more than 8,000 km.',
    source: `${RANGE}; ${MORGAN}`,
  },
  {
    at: after(2.5 * HOUR),
    title: 'The sky glows',
    text: 'All around, beads of rock fall back into the air and heat it until it shines red, for hours. How hot it got on the ground, and how much of the land burned, is debated.',
    source: 'Robertson et al. 2013, JGR Biogeosciences 118, 329',
  },
  {
    at: after(4 * HOUR),
    title: 'Dust around the Earth',
    text: 'The cloud closes after four to five hours. The wave reaches the Pacific, through the gap between North and South America.',
    source: `${MORGAN}; ${RANGE}`,
  },
  {
    at: after(24 * HOUR),
    title: 'Across all oceans',
    text: 'After a day the wave has crossed most of the Pacific and the Atlantic, and enters the Indian Ocean from both sides. After two days it has been at most coasts.',
    source: RANGE,
  },
  {
    at: after(4 * DAY),
    title: 'Darkness',
    text: 'If fires threw up as much soot as in one computation, less than a millionth of the usual sunlight gets through for weeks, and less than a hundredth for most of two years.',
    source: 'Bardeen et al. 2017, PNAS 114, E7415',
  },
  {
    at: after(1 * YEARS),
    title: 'No plants grow',
    text: 'Fine dust alone stays in the air for up to 15 years, cools the Earth by as much as 15 degrees, and stops plants and plankton from growing for almost two.',
    source: 'Senel et al. 2023, Nature Geoscience 16, 1033',
  },
  {
    at: after(7 * YEARS),
    title: 'Fifth great extinction',
    text: 'About 76% of all species are lost. Of the dinosaurs, only birds are left.',
    source: BARNOSKY,
  },
  {
    at: after(30 * YEARS),
    title: 'The Sun is back',
    text: 'It takes 10 to 30 years until the climate has recovered from sulphur and dust.',
    source: MORGAN,
  },
  {
    at: -65.9 * M,
    title: 'Life starts over',
    text: 'Fossils from Colorado show how: within 100,000 years there are twice as many kinds of mammals, and after 300,000 years the largest weigh three times as much as at first.',
    source: 'Lyson et al. 2019, Science 366, 977; University of Washington',
  },
  {
    at: -56 * M,
    title: 'A sudden hot spell',
    text: 'Carbon enters the air within less than 20,000 years. The Earth warms by 5 to 8 degrees, and stays warm for about 200,000 years. The eruptions that open the North Atlantic peak at the same time.',
    source:
      'McInerney & Wing 2011, Annual Review of Earth and Planetary Sciences 39, 489; Jones et al. 2023, Climate of the Past 19, 1623',
  },
  {
    at: -50 * M,
    title: 'India meets Asia',
    text: 'Over 6,000 km of sea are behind it. The Himalaya begins to rise, and does so to this day, by more than a centimetre a year.',
    source: 'U.S. Geological Survey, This Dynamic Earth',
  },
  {
    at: -49 * M,
    title: 'Ferns on the Arctic Ocean',
    text: 'The Arctic Ocean is almost closed and at times fresh at its surface. The water fern Azolla grows on it again and again for about 800,000 years. The water has 10 degrees.',
    source: 'Brinkhuis et al. 2006, Nature 441, 606',
  },
  {
    at: -35.6 * M,
    title: 'Two hits at almost the same time',
    text: 'One leaves the crater Popigai in Siberia, 90 km across, the other a crater of at least 40 km below Chesapeake Bay in North America. Their dates are 200,000 years apart, less than the error of each.',
    source: CRATERS,
  },
  {
    at: -33.9 * M,
    title: 'Antarctica freezes',
    text: 'Ice sheets of 70 to 110% of the size of today form on the south pole, within less than a million years. The sea falls by about 70 m.',
    source: 'Hutchinson et al. 2021, Climate of the Past 17, 269',
  },
  {
    at: -30 * M,
    title: 'Lava in Ethiopia',
    text: 'Within a million years or less, lava floods the highlands of Ethiopia and Yemen, about 600,000 square kilometres. Later Arabia breaks away from Africa there.',
    source:
      'Hofmann et al. 1997, Nature 389, 838; Ukstins et al. 2002, Earth and Planetary Science Letters 198, 289',
  },
  {
    at: -20 * M,
    title: 'Colder and drier',
    text: 'Coasts and continents begin to look like those of today.',
    source: 'Scotese & Wright 2018, PaleoDEM Resource',
  },
  {
    at: -16 * M,
    title: 'Lava in North America',
    text: 'The Columbia River basalts flood parts of Washington, Oregon and Idaho. More than 95% of them flow between 16.7 and 15.9 million years ago, in a time that is warmer than those before and after.',
    source: 'Kasbohm & Schoene 2018, Science Advances 4, eaat8223',
  },
  {
    at: -11 * M,
    title: 'The largest lake',
    text: 'A sea north of the Tethys has lost its way to the ocean. The Paratethys is now a lake of 2.8 million square kilometres, more than the Mediterranean. It shrinks several times, once by 70%. The Black Sea is one of the few parts that are left.',
    source: 'Palcu et al. 2021, Scientific Reports 11, 11471',
  },
  {
    at: -7.5 * M,
    title: 'Grass takes over',
    text: 'Between 8 and 3 million years ago, grasses that stand heat and drought spread in the warm parts of the Earth. Savannas take the place of woods.',
    source: 'Edwards et al. 2010, Science 328, 587',
  },
  {
    at: -5.97 * M,
    title: 'The Mediterranean dries out',
    text: 'It is cut off from the Atlantic. In its east the water falls by 1.7 to 2.1 km, in its west by about 850 m, and thick salt is left behind.',
    source: 'Aloisi et al. 2024, Nature Communications 15, 9771',
  },
  {
    at: -5.33 * M,
    title: 'The Mediterranean fills again',
    text: 'The Atlantic breaks through at Gibraltar.',
    source: 'Aloisi et al. 2024, Nature Communications 15, 9771',
  },
  {
    at: -2.8 * M,
    title: 'A bridge between two Americas',
    text: 'The Isthmus of Panama closes. Large mammals walk both ways, and the Atlantic and the Pacific part.',
    source: 'O’Dea et al. 2016, Science Advances 2, e1600883',
  },
  {
    at: -2.58 * M,
    title: 'Ice in the north',
    text: 'The ice ages begin, about one every 41,000 years. They would only flicker here, so the story shows a mean of them.',
    source: LISIECKI,
  },
  {
    at: -795_000,
    title: 'Longer and colder',
    text: 'Each ice age now takes about 100,000 years. Bubbles in the ice of Antarctica show 172 to 300 parts of carbon dioxide in a million, the least when it is coldest.',
    source: `${LISIECKI}; Lüthi et al. 2008, Nature 453, 379`,
  },
  {
    at: -300_000,
    title: 'Our own kind',
    text: 'Fossils from Jebel Irhoud in Morocco, about 300,000 years old, are the oldest known of Homo sapiens.',
    source: 'Hublin et al. 2017, Nature 546, 289',
  },
  {
    at: -129_000,
    title: 'As warm as today, for once',
    text: 'Between two ice ages the sea stands higher than now, very likely by more than 6.6 m.',
    source: 'Kopp et al. 2009, Nature 462, 863',
  },
  {
    at: -80_000,
    title: 'Ice that was mapped',
    text: 'From here on the ice on land follows a reconstruction with a map every 2,500 years.',
    source: GOWAN,
  },
  {
    at: -26_500,
    title: 'As much ice as it gets',
    text: 'Nearly all ice sheets reach their largest size. The Earth is about 6 degrees colder than in the last century, and the Arctic 14.',
    source: 'Clark et al. 2009, Science 325, 710; Tierney et al. 2020, Nature 584, 569',
  },
  {
    at: -20_000,
    title: 'The sea at its lowest',
    text: 'It stands 116 m lower than today. 42 million cubic kilometres of water more than now are locked up in ice on land.',
    source: GOWAN,
  },
  {
    at: -11_700,
    title: 'The ice age ends',
    text: 'The Holocene begins. Around 11,000 years ago the sea covers the land bridge between Asia and America, and people begin to farm.',
    source: 'Jakobsson et al. 2017, Climate of the Past 13, 991; National Geographic Society',
  },
  {
    at: -10_000,
    title: 'Lakes at the edge of the ice',
    text: 'Meltwater collects along the ice of North America. Lake Agassiz covers up to 440,000 square kilometres, more than all Great Lakes of today, and runs out for good around 8,200 years ago. The lakes here are computed from the shape of the ground and the ice.',
    source: 'Fisher et al. 2002, Quaternary Science Reviews 21, 873',
  },
  {
    at: -9000,
    title: 'A green Sahara',
    text: 'More summer rain falls. Grass and lakes cover most of the desert until about 5,000 years ago, and Lake Chad is as large as the Caspian Sea.',
    source: 'deMenocal & Tierney 2012, Nature Education Knowledge 3, 12',
  },
  {
    at: -4500,
    title: 'Desert again',
    text: 'The rains have moved south, and the Sahara has dried out.',
    source: 'deMenocal & Tierney 2012, Nature Education Knowledge 3, 12',
  },
  {
    at: -140,
    title: 'Lights in the night',
    text: 'The first public power stations for electric light open in 1882: one in January in London, for street lamps, and one in September in New York.',
    source:
      'Engineering and Technology History Wiki, Pearl Street Station; Wikipedia, Holborn Viaduct power station',
  },
  {
    at: -2,
    title: 'Today',
    text: 'Burning coal, oil and gas has raised the carbon dioxide to 420 parts in a million, one and a half times as much as in 1750. The year 2024 was about 1.55 degrees warmer than the late 19th century.',
    source: 'World Meteorological Organization, State of the Global Climate 2024',
  },
];

/** The step that the story has got to. Moments in the first days are too fine for years: they come in seconds. */
export function earthEventAt(moment: number): EarthEvent {
  let found = earthEvents[0];
  for (const event of earthEvents) {
    if (event.at > moment + 1e-9) break;
    found = event;
  }
  return found;
}

/** The five great extinctions: share of species that were lost, by Barnosky et al. 2011. */
export const extinctions = [
  { at: -445.2 * M, name: 'End of the Ordovician', lost: 0.86, why: 'ice, a falling sea' },
  { at: -372.2 * M, name: 'Late Devonian', lost: 0.75, why: 'seas without oxygen' },
  { at: -251.94 * M, name: 'End of the Permian', lost: 0.96, why: 'lava in Siberia' },
  { at: -201.6 * M, name: 'End of the Triassic', lost: 0.8, why: 'lava along the Atlantic' },
  { at: IMPACT, name: 'End of the Cretaceous', lost: 0.76, why: 'an asteroid' },
] as const;
