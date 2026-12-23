import {
  BUBBLE_AGE,
  CLOUD_FALLS,
  DISC_GONE,
  HALF_GROWN,
  HEAVY_GROWS,
  OUT_OF_CLOUD,
} from '@/core/stars/birth.ts';
import heaviest from '@/core/stars/heaviestStar.json';
import heavy from '@/core/stars/heavyStar.json';
import { HEAVIEST_FUELS, LAST_FUELS } from '@/core/stars/inside.ts';
import dwarf from '@/core/stars/redDwarf.json';
import type { LifeId } from '@/core/stars/starLife.ts';
import sun from '@/core/stars/sunLife.json';
import { SHELL_LIT, swallowedAt } from '@/core/stars/sunLife.ts';

/** One step in the life of a star, with who found it out. */
export interface LifeEvent {
  /** Years, on the clock of that star. */
  age: number;
  title: string;
  text: string;
  source: string;
}

/** Something real in the sky that is at this point now. */
export interface Likeness {
  name: string;
  text: string;
  /** Where it is in this app, if it is. */
  place?: string;
}

const DAY = 1 / 365.25;
const HOUR = DAY / 24;
const TODAY = sun.today;

const SCHROEDER = 'Schröder & Smith 2008, MNRAS 386, 155';
const EVANS = 'Evans et al. 2009, ApJS 181, 321';
const LAUGHLIN = 'Laughlin, Bodenheimer & Adams 1997, ApJ 482, 420';
const WOOSLEY = 'Woosley & Janka 2005, Nature Physics 1, 147';
const BERSTEN = 'Bersten, Benvenuto & Hamuy 2011, ApJ 729, 61';
const HURLEY = 'Hurley, Pols & Tout 2000, MNRAS 315, 543';
const HIRSCHI = 'Hirschi, Meynet & Maeder 2004, A&A 425, 649';
const MOTTE = 'Motte, Bontemps & Louvet 2018, ARA&A 56, 41';

const HEAVY_BIRTH: readonly LifeEvent[] = [
  {
    age: -HEAVY_GROWS,
    title: 'Gas streams together',
    text: 'Clouds that make such stars are fed from outside while they fall in. The dense part in the middle is about 0.02 parsecs wide, 4,000 times the distance from the Earth to the Sun.',
    source: MOTTE,
  },
  {
    age: -0.6 * HEAVY_GROWS,
    title: 'It swells while it grows',
    text: 'In models, a star that is fed very quickly swells up for a while when it has 5 to 9 times the mass of the Sun. After that it shrinks, and hydrogen begins to burn while more gas still rains down.',
    source: 'Hosokawa, Yorke & Omukai 2010, ApJ 721, 478',
  },
  {
    age: 0,
    title: 'All its mass is there',
    text: 'About 300,000 years have gone by since the beginning. The Sun took longer to get far less.',
    source: MOTTE,
  },
  {
    age: BUBBLE_AGE,
    title: 'As old as RCW 120',
    text: 'This bubble of glowing gas is 4.5 parsecs wide, and was blown by one hot star in about 150,000 years. Its shell still moves outwards at 15 km/s, and new stars are forming in it.',
    source: 'Luisi et al. 2021, Science Advances 7, eabe9511',
  },
];

export const lifeEvents: Readonly<Record<LifeId, readonly LifeEvent[]>> = {
  sun: [
    {
      age: sun.birth - CLOUD_FALLS,
      title: 'A cloud gives way',
      text: 'The densest clouds of this kind hold some 100,000 molecules of hydrogen in a cubic centimetre. If nothing held one up, its own weight would pull it together in about 100,000 years.',
      source: 'Bergin & Tafalla 2007, ARA&A 45, 339',
    },
    {
      age: sun.birth - 1500,
      title: 'A first ball of gas',
      text: 'The middle has become too dense to let its warmth out, and stops falling. In models this ball reaches out to about 7 au, further than Jupiter is from the Sun today. It lasts for a few hundred to a few thousand years.',
      source: 'Bhandare 2023, arXiv 2312.03039',
    },
    {
      age: sun.birth,
      title: 'The star is there',
      text: 'At about 2,000 K, molecules of hydrogen break up. That takes so much heat that the ball falls in once more. A star of a few times the width of the Sun is left, with far less than a hundredth of its mass.',
      source: 'Larson 1969, MNRAS 145, 271; Bhandare 2023, arXiv 2312.03039',
    },
    {
      age: sun.birth + 3000,
      title: 'Jets shoot out',
      text: 'About a tenth of the gas that falls in is thrown out again along the axis. The Webb telescope saw such jets on HH 211, a star of 8% of the Sun’s mass that is a few tens of thousands of years old at most. They run into the gas around it at 80 to 100 km/s.',
      source: 'Frank et al. 2014, Protostars and Planets VI; NASA, 14 September 2023',
    },
    {
      age: sun.birth + HALF_GROWN,
      title: 'Half of it is there',
      text: 'From counts of young stars nearby, it takes about 160,000 years until more of the gas is in the star than in the cloud around it.',
      source: EVANS,
    },
    {
      age: sun.birth + OUT_OF_CLOUD,
      title: 'Out of the cloud',
      text: 'After another 540,000 years or so, the last of the cloud has come down or been blown away. For the first time the star can be seen from outside. What stays is the disc.',
      source: EVANS,
    },
    {
      age: sun.birth + 1e6,
      title: 'Rings in the disc',
      text: 'HL Tauri is a young star like the Sun was. It is no more than a million years old, and its disc already has dark rings. They are almost certainly the work of young planets that sweep up gas and dust.',
      source: 'ESO press release 1436, 2014; ALMA Partnership 2015, ApJL 808, L3',
    },
    {
      age: sun.birth + 2e6,
      title: 'Ice outside, bare rock inside',
      text: 'Far from the star water is ice, and there is up to four times as much solid matter to build planets from. In the disc of the Sun this began at about 2.7 au, as asteroids still show. Within about 0.1 au it is so hot that even dust evaporates, and only thin gas is left.',
      source: 'Lecar et al. 2006, ApJ 640, 1115; Dullemond & Monnier 2010, ARA&A 48, 205',
    },
    {
      age: sun.birth + 3.5e6,
      title: 'Jupiter gets heavy',
      text: 'Meteorites come in two kinds that were kept apart for some two to three million years. The likely reason is Jupiter: it had about 20 times the mass of the Earth within the first million years, and 50 times after three to four.',
      source: 'Kruijer et al. 2017, PNAS 114, 6712',
    },
    {
      age: sun.birth + DISC_GONE,
      title: 'The gas is gone',
      text: 'Old meteorites that formed by now have no trace of the magnetic field that the gas around the Sun had carried. So by about 3.8 million years that gas was most likely gone, and no more giant planets could form.',
      source: 'Wang et al. 2017, Science 355, 623',
    },
    {
      age: sun.birth + 49e6,
      title: 'Earth and Moon',
      text: 'The rocky planets went on growing by crashes. The last great one made the Moon. Crystals in rocks from the Apollo missions say that this happened within the first 60 million years or so.',
      source: 'Barboni et al. 2017, Science Advances 3, e1602365',
    },
    {
      age: 0,
      title: 'Hydrogen takes over',
      text: 'The Sun has shrunk for some 50 million years, and that has heated its core. From now on, burning hydrogen makes up for all the light that is lost. The shrinking stops.',
      source: 'Bahcall, Pinsonneault & Basu 2001, ApJ 555, 990',
    },
    {
      age: TODAY,
      title: 'Today',
      text: 'Every second, the core turns some 600 million tonnes of hydrogen into helium. In the very middle, about half of the hydrogen has been used up. It shines almost half as brightly again as when it began to burn steadily.',
      source: 'Bahcall, Pinsonneault & Basu 2001, ApJ 555, 990; Wikipedia, Solar core',
    },
    {
      age: TODAY + 1e9,
      title: 'The Earth dries up',
      text: 'With 10% more light, the oceans begin to evaporate, and the zone where water can be liquid leaves the Earth behind. Other models of the climate give the Earth at least another half a billion years.',
      source: `${SCHROEDER}; Wolf & Toon 2015, JGR Atmospheres 120, 5775`,
    },
    {
      age: 10e9,
      title: 'The core runs out',
      text: 'No hydrogen is left in the middle. About a tenth of the Sun is helium ash now, and the fire moves into a shell around it.',
      source: HURLEY,
    },
    {
      age: swallowedAt('mercury'),
      title: 'Mercury falls in',
      text: 'The giant reaches the orbit of Mercury and slows the planet down until it spirals in. In 2020 a star 12,000 light-years away was seen to swallow a planet: it brightened, and left a cloud of dust and a ring of hot gas.',
      source: `${SCHROEDER}; NASA, 10 April 2025`,
    },
    {
      age: swallowedAt('venus'),
      title: 'Venus falls in',
      text: 'The Sun has lost mass by now, so the orbits of the planets have become wider. For Venus that is not enough.',
      source: SCHROEDER,
    },
    {
      age: swallowedAt('earth'),
      title: 'The Earth, most likely',
      text: 'The Earth is nearly far enough out. But it raises tides on the giant, and they drag it back. In this model it goes in half a million years before the Sun is at its largest. In others it just escapes.',
      source: `${SCHROEDER}; arXiv 2304.07808`,
    },
    {
      age: sun.tip,
      title: 'Largest, and a flash inside',
      text: 'The Sun is 256 times as wide as today. Water could be liquid between 49 and 71 au, out beyond Pluto. Then the helium in the core lights all at once. For a short time that gives billions of times the light of the Sun, but all of it stays inside.',
      source: `${SCHROEDER}; Mocák et al. 2009, A&A 501, 659`,
    },
    {
      age: sun.helium,
      title: 'Small again',
      text: 'The flash has loosened up the core, and the Sun shrinks to some ten times its size of today. It now burns helium into carbon and oxygen.',
      source: HURLEY,
    },
    {
      age: sun.helium + 1.9e6,
      title: 'The core settles',
      text: 'The first flash was only the beginning. In one model five follow each other within some two million years, each deeper inside, until helium burns in the very middle. After the first one, the width of the star hardly changes any more.',
      source: 'Bildsten et al. 2012, ApJL 744, L6',
    },
    {
      age: sun.secondClimb,
      title: 'A giant once more',
      text: 'The helium in the middle has run out too. The core of carbon and oxygen shrinks, two shells burn around it, and the outside swells for the second time.',
      source: HURLEY,
    },
    {
      age: sun.pulses,
      title: 'The first pulse',
      text: 'The helium shell lights in a flash, again and again. The giant R Sculptoris did that some 1,800 years ago: for about 200 years it lost gas thirty times faster than usual, and a shell of it still moves outwards at 14 km/s.',
      source: 'Maercker et al. 2012, Nature 490, 232',
    },
    {
      age: sun.bare,
      title: 'The outside is gone',
      text: 'Nearly half of the Sun has blown away as a slow, dusty wind. Within a few thousand years only the hot core is left, as heavy as half a Sun of today.',
      source: 'Miller Bertolami 2016, A&A 588, A25',
    },
    {
      age: sun.bare + SHELL_LIT,
      title: 'The gas lights up',
      text: 'The core is hot enough for its ultraviolet light to make the gas glow. Whether that happens in time for the Sun is not settled: in some models the gas has thinned out before.',
      source: `Gesicki, Zijlstra & Miller Bertolami 2018, Nature Astronomy 2, 580; ${SCHROEDER}`,
    },
    {
      age: sun.dwarf,
      title: 'The fire goes out',
      text: 'Nothing burns any more. The white dwarf can only cool, first quickly and then ever more slowly.',
      source: 'Renedo et al. 2010, ApJ 717, 183',
    },
    {
      age: sun.dwarf + 3e8,
      title: 'Crumbs of planets',
      text: 'A quarter to a half of all white dwarfs have the dust of broken planets or asteroids on their surface, and around some of them a disc of it is seen. Whether the Sun will get one, nobody can say. This is an example.',
      source: 'Malamud 2024, arXiv 2403.07427',
    },
    {
      age: TODAY + 10e9,
      title: 'A crystal',
      text: 'When a white dwarf has cooled to some 10 million degrees inside, its carbon and oxygen turn solid. For the Sun that should be done about five billion years after it became a white dwarf.',
      source: 'ESA, 9 January 2019; Tremblay et al. 2019, Nature 565, 202',
    },
  ],
  'red-dwarf': [
    {
      age: 1e6,
      title: 'Young and wide',
      text: 'The star is seven times as wide as it will be, and over a hundred times as bright. It shines only because it shrinks.',
      source: 'Worked back from David et al. 2016, ApJ 816, 21',
    },
    {
      age: 10.8e6,
      title: 'As old as a measured pair',
      text: 'In the constellation Scorpius, two stars of this mass pass in front of each other, so they could be measured. They are about 11 million years old, and still three times as wide as this star will be in the end.',
      source: 'David et al. 2016, ApJ 816, 21',
    },
    {
      age: 1e9,
      title: 'Planets dry out',
      text: 'While the star fades, the zone where water can be liquid moves inwards. Planets that end up in it were far too hot before. The two innermost planets of TRAPPIST-1 may have lost up to 15 times the water of the Earth’s oceans.',
      source: 'Bolmont et al. 2017, MNRAS 464, 3728',
    },
    {
      age: 2e9,
      title: 'Hydrogen takes over',
      text: 'After two billion years the burning in the core makes up for the light that is lost. The Sun got there forty times faster.',
      source: LAUGHLIN,
    },
    {
      age: 4.4e9,
      title: 'It calms down',
      text: 'Up to about this age, stars this light still turn fast and flare a lot. Then they slow down within a short time.',
      source: 'Pass et al. 2025, arXiv 2504.01182',
    },
    {
      age: 13.787e9,
      title: 'The universe today',
      text: 'No red dwarf is older than this. All that follows comes from models.',
      source: 'Planck Collaboration 2020, A&A 641, A6',
    },
    {
      age: 1e11,
      title: 'Other galaxies are out of sight',
      text: 'Space goes on expanding, faster and faster. In about 100 billion years, all galaxies outside our own group will have gone from view, and no telescope could tell that there ever was a Big Bang.',
      source: 'Krauss & Scherrer 2007, General Relativity and Gravitation 39, 1545',
    },
    {
      age: 1.38e12,
      title: 'Most helium-3',
      text: 'Helium-3, a step on the way from hydrogen to ordinary helium, has piled up to almost a tenth of the star. From now on it is used up faster than it is made.',
      source: LAUGHLIN,
    },
    {
      age: dwarf.core,
      title: 'The middle comes to rest',
      text: 'After 5.74 trillion years only 16% of the star is hydrogen. For the first time its middle is not stirred any more, and a core of helium can form.',
      source: LAUGHLIN,
    },
    {
      age: dwarf.hottest,
      title: 'Hottest',
      text: 'The star has never been so hot at its surface, but it is about to run out of hydrogen. It never became a giant.',
      source: LAUGHLIN,
    },
  ],
  heavy: [
    ...HEAVY_BIRTH,
    {
      age: heavy.giant,
      title: 'The core runs out',
      text: 'The hydrogen in the middle is gone after 12 million years. Within some 25,000 years the star swells to a red supergiant.',
      source: HURLEY,
    },
    {
      age: heavy.giant + 6e5,
      title: 'Like Betelgeuse now',
      text: 'In 2019 Betelgeuse threw out a huge cloud, which cooled into dust and hid part of the star. By February 2020 it had lost two thirds of its light. It is thought to burn helium, and will most likely explode within 100,000 years.',
      source:
        'Dupree et al. 2022, ApJ 936, 18; Joyce et al. 2020, ApJ 902, 63; Wikipedia, Betelgeuse',
    },
    {
      age: heavy.collapse - LAST_FUELS.carbon,
      title: 'Carbon lights',
      text: 'At 810 million K, carbon burns into neon and magnesium. It lasts for 2,000 years.',
      source: WOOSLEY,
    },
    {
      age: heavy.collapse - LAST_FUELS.neon,
      title: 'Neon lights',
      text: 'At 1.6 billion K, neon breaks up and turns into oxygen and magnesium, for 8 months.',
      source: WOOSLEY,
    },
    {
      age: heavy.collapse - LAST_FUELS.oxygen,
      title: 'Oxygen lights',
      text: 'At 1.9 billion K, oxygen burns into silicon, sulphur, argon and calcium, for 2.6 years.',
      source: WOOSLEY,
    },
    {
      age: heavy.collapse - LAST_FUELS.silicon,
      title: 'Silicon lights',
      text: 'At 3.3 billion K, silicon turns into iron and nickel. That takes 18 days, and gives the core its last fuel.',
      source: WOOSLEY,
    },
    {
      age: heavy.collapse,
      title: 'The core falls in',
      text: 'Iron gives no energy. An iron core as large as the Earth falls in within about a second, at up to a quarter of the speed of light. Nearly all of the energy leaves as neutrinos.',
      source: WOOSLEY,
    },
    {
      age: heavy.collapse + 3 * HOUR,
      title: 'Neutrinos are already on their way',
      text: 'From outside there is nothing to see yet. In 1987, 25 neutrinos from such a collapse were caught on Earth, two to three hours before the light of the explosion came. That star was a smaller, blue one, so its blast got out sooner.',
      source: 'Wikipedia, SN 1987A',
    },
    {
      age: heavy.breakout,
      title: 'The blast breaks through',
      text: 'After a day and a half the blast wave reaches the surface. There is a flash of ultraviolet light, which falls to a thirtieth within seven hours.',
      source: BERSTEN,
    },
    {
      age: heavy.collapse + 18 * DAY,
      title: 'The ball turns clear from outside',
      text: 'The outermost gas has cooled enough for electrons and atoms to join up, and light gets out. This edge eats its way inwards for about 100 days. That is why the light stays so even.',
      source: BERSTEN,
    },
    {
      age: heavy.collapse + 130 * DAY,
      title: 'Glowing by radioactivity',
      text: 'The blast has made nickel-56. It decays to cobalt and then to iron, and that keeps the wreckage glowing. Here it was about a twentieth of the Sun’s mass.',
      source: BERSTEN,
    },
    {
      age: heavy.collapse + 350,
      title: 'As old as Cassiopeia A',
      text: 'The light of that explosion came past the Earth in about the 1660s. Its cloud is some 10 light-years wide. Silicon, sulphur and iron fly apart in it at thousands of kilometres per second.',
      source: 'DeLaney et al. 2010, ApJ 725, 2038; Wikipedia, Cassiopeia A',
    },
    {
      age: heavy.collapse + 972,
      title: 'As old as the Crab Nebula',
      text: 'People in China and elsewhere saw this explosion in the year 1054. Now the cloud is 11 light-years wide, and its neutron star turns 30 times per second. It slows down by 38 billionths of a second each day.',
      source: 'Wikipedia, Crab Nebula',
    },
    {
      age: heavy.collapse + 20_000,
      title: 'The cloud fades',
      text: 'Wreckage like this can be seen for some 20,000 to 80,000 years. Then it has mixed with the gas between the stars, from which new ones form.',
      source: 'Sarbadhicary et al. 2017, MNRAS 464, 2326',
    },
  ],
  heaviest: [
    ...HEAVY_BIRTH,
    {
      age: heaviest.giant,
      title: 'The core runs out',
      text: 'Its hydrogen has lasted for less than five million years. In this model the star swells and loses half of its mass within 260,000 years.',
      source: HURLEY,
    },
    {
      age: heaviest.bare,
      title: 'The core lies open',
      text: 'What was deep inside is now the surface. The Webb telescope has shown such a star, WR 124: it has 30 times the mass of the Sun, and has already shed ten times that mass of gas and dust.',
      source: 'NASA, 14 March 2023',
    },
    {
      age: heaviest.bare + 40_000,
      title: 'A fast wind catches up',
      text: 'The wind of the bare core runs into gas that the giant had lost, and sweeps it up. Around the star WR 136 this has made the Crescent Nebula, 7.6 by 5 parsecs wide. It grows at about 70 km/s.',
      source: 'Moore, Hester & Scowen 2000, AJ 119, 2991',
    },
    {
      age: heaviest.collapse - HEAVIEST_FUELS.carbon,
      title: 'Carbon lights',
      text: 'It lasts for 42 years. In a star of 15 Suns it would be 2,000.',
      source: HIRSCHI,
    },
    {
      age: heaviest.collapse - HEAVIEST_FUELS.neon,
      title: 'Neon, then oxygen',
      text: 'Neon lasts for 16 days, and oxygen for 22.',
      source: HIRSCHI,
    },
    {
      age: heaviest.collapse - HEAVIEST_FUELS.silicon,
      title: 'Silicon lights',
      text: 'The last fuel is used up in 17 hours. In the middle, an iron core grows until it cannot hold itself up.',
      source: HIRSCHI,
    },
    {
      age: heaviest.collapse,
      title: 'Everything falls in',
      text: 'Most likely no blast gets going, or it is too weak. The black hole Cygnus X-1 has about 21 times the mass of the Sun and still circles another star. A strong explosion would probably have thrown it out, so it may have formed quietly.',
      source: 'Sukhbold et al. 2016, ApJ 821, 38; Wikipedia, Cygnus X-1',
    },
    {
      age: heaviest.gone,
      title: 'Dark',
      text: 'Ten minutes later the surface of the star has reached the hole too. In the galaxy NGC 6946, a star that had brightened a little in 2009 was gone by 2015. It may have been such a case.',
      source: 'Adams et al. 2017, MNRAS 468, 4968',
    },
  ],
};

/** The step that a star has last passed. */
export const eventAt = (id: LifeId, age: number): LifeEvent | undefined =>
  // Jumps land just past a step.
  lifeEvents[id].findLast((event) => event.age <= age);

/** Real things that are at a stage now. */
export const likenesses: Readonly<Partial<Record<string, readonly Likeness[]>>> = {
  cloud: [
    {
      name: 'Barnard 68',
      text: 'A dark cloud 410 light-years away with about twice the mass of the Sun. It is on the verge of falling in.',
    },
    { name: 'Horsehead Nebula', text: 'A much larger dark cloud.', place: 'horsehead' },
  ],
  protostar: [
    {
      name: 'HH 211',
      text: 'Its jets were still hidden in dust until infrared telescopes saw them. It has 8% of the mass of the Sun so far.',
    },
    {
      name: 'Orion Nebula',
      text: 'A nursery where stars like the Sun are being born.',
      place: 'orion',
    },
  ],
  planets: [
    { name: 'HL Tauri', text: 'About 450 light-years away. Its disc has dark rings.' },
    {
      name: 'PDS 70',
      text: 'About five million years old. Two young planets have been seen in the gap of its disc.',
    },
  ],
  steady: [
    {
      name: 'Alpha Centauri A',
      text: 'The nearest star that is much like the Sun.',
      place: 'alpha-centauri',
    },
  ],
  swelling: [
    { name: 'Procyon', text: 'It has nearly used up the hydrogen in its core.', place: 'procyon' },
  ],
  giant: [
    {
      name: 'Arcturus',
      text: 'As heavy as the Sun, but some 25 times as wide. It is 6 to 8.5 billion years old.',
      place: 'arcturus',
    },
    {
      name: 'Aldebaran',
      text: 'In the line-up of sizes, next to the Sun.',
      place: 'size-aldebaran',
    },
  ],
  'second-giant': [
    {
      name: 'R Doradus',
      text: 'About as heavy as the Sun, but some 350 times as wide. In 2023 bubbles of hot gas were seen on it, each 75 times as wide as the Sun. They rise, cool and sink again within about a month.',
    },
  ],
  pulses: [{ name: 'R Sculptoris', text: 'A shell from its last pulse is still moving outwards.' }],
  shell: [
    {
      name: 'Helix Nebula',
      text: 'Thousands of dense knots with tails point away from its star.',
      place: 'helix',
    },
    {
      name: 'Ring Nebula',
      text: 'The Webb telescope found about 20,000 dense knots in it.',
      place: 'ring',
    },
  ],
  dwarf: [
    {
      name: 'Sirius B',
      text: 'The nearest white dwarf circles the brightest star in our sky.',
      place: 'sirius',
    },
    {
      name: '40 Eridani B',
      text: 'The first white dwarf that was found. It has 0.56 times the mass of the Sun, close to what the Sun will have.',
      place: '40-eridani',
    },
  ],
  dim: [
    {
      name: 'TRAPPIST-1',
      text: 'Even lighter than this star, with seven planets.',
      place: 'trappist-1',
    },
    {
      name: 'Proxima Centauri',
      text: 'The nearest star of all, and a bit heavier.',
      place: 'proxima-centauri',
    },
  ],
  bubble: [
    { name: 'Bubble Nebula', text: 'Blown by the wind of one hot star.', place: 'bubble' },
    {
      name: 'Rosette Nebula',
      text: 'A whole cluster of hot stars has hollowed it out.',
      place: 'rosette',
    },
  ],
  'heaviest-bubble': [
    {
      name: 'Carina Nebula',
      text: 'Lit by some of the heaviest stars that are known.',
      place: 'carina',
    },
  ],
  'blue-star': [
    {
      name: 'Rigel',
      text: 'It has already left this stage, but is still blue.',
      place: 'size-rigel',
    },
  ],
  supergiant: [
    { name: 'Betelgeuse', text: 'In the line-up of sizes.', place: 'size-betelgeuse' },
    { name: 'Antares', text: 'The other bright red supergiant in our sky.', place: 'size-antares' },
  ],
  wreckage: [
    { name: 'Crab Nebula', text: 'Seen to explode in 1054.', place: 'crab' },
    { name: 'Cassiopeia A', text: 'About 350 years old as we see it.', place: 'cassiopeia-a' },
    { name: 'Veil Nebula', text: 'Older wreckage that has cooled into threads.', place: 'veil' },
  ],
  'neutron-star': [
    { name: 'The Crab Pulsar', text: 'In the middle of the Crab Nebula.', place: 'crab' },
    {
      name: 'PSR J0030+0451',
      text: 'The first map of a neutron star shows two or three hot spots, all of them in its southern half.',
    },
  ],
  'losing-layers': [
    { name: 'VY Canis Majoris', text: 'In the line-up of sizes.', place: 'size-vy-canis-majoris' },
  ],
  'bare-core': [
    { name: 'Thor’s Helmet', text: 'The bubble around such a star.', place: 'thors-helmet' },
    { name: 'WR 124', text: 'It sheds clouds of gas and dust, 15,000 light-years away.' },
  ],
  'black-hole': [
    {
      name: 'Gaia BH3',
      text: 'A quiet black hole with a star around it, in the line-up of sizes.',
      place: 'size-gaia-bh3',
    },
    {
      name: 'Cygnus X-1',
      text: 'About 21 times as heavy as the Sun. It pulls gas off another star, and that gas shines in X-rays.',
    },
  ],
};
