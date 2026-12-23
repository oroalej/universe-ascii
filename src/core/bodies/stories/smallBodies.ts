import type { BodyNotes } from '@/core/bodies/stories/types.ts';
import { visitorSources } from '@/core/visitors/sources.ts';

export const smallBodyNotes: Readonly<Record<string, BodyNotes>> = {
  vesta: {
    found: 'By Heinrich Olbers on 29 March 1807',
    named: 'After the Roman goddess of the hearth, chosen by Gauss',
    visits: [['Dawn', 'In orbit from July 2011 to September 2012, then it flew on to Ceres']],
    stories: [
      [
        'Pieces of it lie on Earth',
        'About one in 16 meteorites came from Vesta, knocked off by crashes.',
      ],
      [
        'A crater nearly as wide as itself',
        'Rheasilvia is 505 km across, 90% of the width of Vesta. The mountain in its middle is about 20 km high, one of the tallest known in the solar system.',
      ],
      [
        'Visible without a telescope',
        'It is the brightest asteroid. When it is close, a trained eye can just see it in a dark sky.',
      ],
    ],
    pages: ['4 Vesta', 'Rheasilvia'],
  },
  pallas: {
    found: 'By Heinrich Olbers on 28 March 1802',
    named: 'After the Greek goddess Pallas Athena',
    visits: [['No one yet', 'The small probe Athena was proposed, but not paid for']],
    stories: [
      [
        'An element carries its name',
        'Palladium was discovered soon after the asteroid, and named after it.',
      ],
      [
        'Out of line',
        'Its path is tilted by 34.8 degrees, far more than those of other large asteroids. That makes it hard to reach for a probe.',
      ],
      [
        'Full of craters',
        'There is hardly room for another one. Like Ceres, it was counted among the planets at first.',
      ],
    ],
    pages: ['2 Pallas'],
  },
  hygiea: {
    found: 'By Annibale de Gasparis in Naples on 12 April 1849',
    named: 'After the Greek goddess of health',
    stories: [
      [
        'Perhaps a dwarf planet',
        'It is almost a ball, which is one of the conditions. The astronomers’ union has not decided.',
      ],
      [
        'Broken and rebuilt',
        'Two to three billion years ago a giant crash made a family of over 7,000 asteroids that still travel with it.',
      ],
      [
        'Large but overlooked',
        'It is dark and far out, so six smaller asteroids were seen before it. It holds about 3% of the mass of the belt.',
      ],
    ],
    pages: ['10 Hygiea'],
  },
  psyche: {
    found: 'By Annibale de Gasparis on 17 March 1852',
    named: 'After the Greek goddess Psyche',
    visits: [['Psyche', 'Passed Mars on 15 May 2026, due in orbit here in August 2029']],
    stories: [
      [
        'The heart of a planet?',
        'It was long thought to be the bare iron core of a small planet that lost its crust. Observations reported in 2020 cast doubt on that. It may also be a mix of metal and rock.',
      ],
      [
        'A cat video from deep space',
        'On its way there, the probe Psyche tested a laser link. In December 2023 it sent a video of a cat over 31 million km.',
      ],
    ],
    pages: ['16 Psyche', 'Psyche (spacecraft)'],
  },
  eros: {
    found: 'By Carl Gustav Witt in Berlin on 13 August 1898',
    named: 'After the Greek god of love, the first asteroid with a man’s name',
    visits: [['NEAR Shoemaker', 'In orbit from 14 February 2000, landed on 12 February 2001']],
    stories: [
      [
        'A ruler for the solar system',
        'It comes close to the Earth. By measuring it from many places at once, astronomers worked out how far away the Sun is.',
      ],
      [
        'Boulders from one blow',
        'Most of the large rocks on it were thrown out of a single crater.',
      ],
      [
        'Uneven weight',
        'It has the shape of a peanut, so your weight would change a lot from place to place.',
      ],
    ],
    pages: ['433 Eros'],
  },
  apophis: {
    found: 'By Roy Tucker, David Tholen and Fabrizio Bernardi on 19 June 2004',
    named: 'After Apep, the enemy of the Egyptian sun god',
    visits: [
      ['Ramses', 'To be launched in spring 2028, to arrive in February 2029'],
      ['OSIRIS-APEX', 'To arrive in June 2029, after its own flyby of the Earth'],
    ],
    stories: [
      [
        'The scare of Christmas 2004',
        'On 27 December the chance that it would hit us in 2029 was put at 1 in 37. No other object was ever rated as high as level 4 on the scale of danger. More measurements ruled it out, and it can’t hit us for at least 100 years.',
      ],
      [
        'Bright enough to see',
        'On 13 April 2029 it will be as bright as a middling star and move across the sky without a telescope.',
      ],
    ],
    pages: ['99942 Apophis'],
  },
  halley: {
    found: 'Recorded for certain since 240 BC',
    named: 'After Edmond Halley, who predicted its return',
    visits: [
      ['Vega 1', '6 March 1986, within 8,890 km'],
      ['Vega 2', '9 March 1986, within 8,030 km'],
      ['Giotto', '14 March 1986, the closest pass of all'],
    ],
    stories: [
      [
        'The first comet that kept an appointment',
        'Halley saw that the comets of earlier centuries were one and the same, and said when it would be back. It was seen again on 25 December 1758, after his death.',
      ],
      [
        'In a tapestry',
        'It appeared in 1066, before the Normans conquered England, and is stitched into the Bayeux Tapestry.',
      ],
      [
        'Mark Twain’s comet',
        'He was born in 1835, when it came, and said he expected to go out with it. He died on 21 April 1910, a day after it had passed the Sun.',
      ],
      [
        'Anti-comet pills',
        'In 1910 a poisonous gas was found in its tail. People bought gas masks and quack pills. Nothing happened.',
      ],
      [
        'Twice a year',
        'Its dust makes two meteor showers: the Eta Aquariids in May and the Orionids in October. It turned back towards us in December 2023.',
      ],
    ],
    pages: ['Halley’s Comet'],
  },
  encke: {
    found: 'By Pierre Méchain on 17 January 1786',
    named: 'After Johann Encke, who worked out its orbit',
    stories: [
      [
        'Not named after its finder',
        'As with Halley’s Comet, the honour went to the one who did the sums. Encke himself kept calling it Pons’s comet.',
      ],
      [
        'It lost its tail',
        'On 20 April 2007 the space telescope STEREO-A watched how a storm from the Sun tore the tail off.',
      ],
      [
        'Dust for two planets',
        'The Taurid meteors in autumn come from it, and Mercury may get showers from it too.',
      ],
    ],
    pages: ['Comet Encke'],
  },
  'churyumov-gerasimenko': {
    found:
      'By Klim Churyumov in 1969, on a plate that Svetlana Gerasimenko had taken on 11 September',
    named: 'After its two discoverers',
    visits: [
      ['Rosetta', 'Arrived on 6 August 2014 and set down on it on 30 September 2016'],
      ['Philae', '12 November 2014, the first landing on a comet'],
    ],
    stories: [
      [
        'Two that became one',
        'Its two lobes were separate bodies that bumped into each other gently and stuck.',
      ],
      [
        'Building blocks of life',
        'Rosetta found the amino acid glycine there, and phosphorus. It also found oxygen gas, which nobody had expected.',
      ],
      [
        'Not our water',
        'Its water holds three times as much heavy hydrogen as the water on Earth. So ours is unlikely to have come from comets like this one.',
      ],
      [
        'Moved by Jupiter',
        'In February 1959 it passed Jupiter, whose pull cut its closest distance from the Sun in half. It will be there next in April 2028.',
      ],
    ],
    pages: ['67P/Churyumov–Gerasimenko'],
  },
  'hale-bopp': {
    found: 'By Alan Hale and Thomas Bopp on 23 July 1995, independently of each other',
    named: 'After its two discoverers',
    stories: [
      [
        'A record',
        'It stayed visible to the naked eye for 18 months. By April 1997, 69% of all Americans had seen it.',
      ],
      ['A giant', 'Its nucleus is about 60 km across, about six times the size of Halley’s Comet.'],
      [
        'A third tail',
        'Next to the tails of gas and dust, astronomers found one of sodium, about 50 million km long.',
      ],
      [
        'Back in the year 4385',
        'The last time it came, around 2215 BC, the Great Pyramid of Giza was already standing. Jupiter has shortened its orbit since.',
      ],
    ],
    pages: ['Comet Hale–Bopp', 'Great Pyramid of Giza'],
  },
  achilles: {
    found: 'By Max Wolf in Heidelberg on 22 February 1906',
    named: 'After the hero of the Iliad, as Johann Palisa proposed',
    stories: [
      [
        'A prediction comes true',
        'Joseph-Louis Lagrange worked out in 1772 that a small body could share the orbit of a large one. Nobody had seen that happen until this asteroid turned up 134 years later.',
      ],
      [
        'The start of a war',
        'Its name began a custom. Asteroids ahead of Jupiter are named after Greeks of the Trojan War, and those behind it after Trojans.',
      ],
      [
        'A dark ball',
        'Its brightness changes only a little while it turns once in 7.3 hours, so it is probably nearly round. It throws back 4% of the light that falls on it.',
      ],
    ],
    pages: ['588 Achilles', 'Jupiter trojan', 'Lagrange point'],
  },
  hektor: {
    found: 'By August Kopff in Heidelberg on 10 February 1907',
    named: 'After the prince of Troy in the Iliad',
    stories: [
      [
        'A spy in the Greek camp',
        'It was named before anybody sorted the camps. So the greatest hero of Troy runs ahead of Jupiter among the Greeks.',
      ],
      [
        'Two times as long as wide',
        'It is about 403 km long and 201 km wide, and turns once in 6.9 hours.',
      ],
      [
        'A moon of its own',
        'Skamandrios was discovered in 2006. It is about 12 km wide and goes around Hektor once in three days, only 624 km from its middle.',
      ],
    ],
    pages: ['624 Hektor'],
  },
  patroclus: {
    found: 'By August Kopff in Heidelberg on 17 October 1906',
    named: 'After the friend of Achilles',
    stories: [
      [
        'A pair',
        'Its companion Menoetius is 104 km wide and Patroclus 113 km. They circle the point between them every 4.3 days, about 670 km apart. Only Patroclus is drawn here.',
      ],
      [
        'A Greek among Trojans',
        'These two are the only ones behind Jupiter with names from the Greek side. The rule for names came later.',
      ],
      [
        'Lighter than water',
        'Its density is about 0.9 grams per cubic centimetre, so there must be ice or empty space inside.',
      ],
      ['The last stop of Lucy', 'The spacecraft is to fly past the pair in March 2033.'],
    ],
    pages: ['617 Patroclus', 'Lucy (spacecraft)'],
  },
  eurybates: {
    found: 'By Ingrid and Cornelis van Houten and Tom Gehrels on 19 September 1973',
    named: 'After a herald of the Greek army in the Trojan War',
    stories: [
      [
        'What is left of a crash',
        'More than 200 smaller asteroids move on similar orbits. All of them are thought to be pieces of the same body, and this is the largest.',
      ],
      [
        'A tiny moon',
        'Hubble pictures from 2018 show a moon about 1.2 km wide. It is called Queta and takes 82 days for a lap.',
      ],
      [
        'First Trojan to be visited',
        'Lucy is to fly past in August 2027, about 1,000 km away and at 5.8 km/s.',
      ],
    ],
    pages: ['3548 Eurybates', 'Lucy (spacecraft)'],
  },
  eureka: {
    found: 'By David Levy and Henry Holt at Palomar on 20 June 1990',
    stories: [
      [
        'Head of a family',
        'Most of the other asteroids around L5 of Mars seem to be pieces of it. Sunlight may have spun it up until parts came off.',
      ],
      [
        'Perhaps a piece of Mars',
        'It and two of its neighbours are rich in olivine, which is rare among asteroids. They may be debris of a large impact on Mars.',
      ],
      [
        'A moon next door',
        'In 2011 a moon about 460 metres wide was found, only 2.1 km from Eureka.',
      ],
    ],
    pages: ['5261 Eureka', 'Mars trojan'],
  },
  '2010-tk7': {
    found: 'In October 2010, in pictures of the space telescope WISE',
    named: 'After the goddess of the dawn in the Vedas, in November 2026',
    stories: [
      [
        'A loop of 395 years',
        'It swings back and forth along the orbit of the Earth. One lap around L4 takes that long.',
      ],
      [
        'Never close',
        'It stays at least 20 million km away from us, more than 50 times as far as the Moon.',
      ],
      [
        'It may have changed sides',
        'Its path is chaotic. Before the year 500 it may have circled L5, and then jumped over to L4 by way of L3.',
      ],
    ],
    pages: ['706765 Ushas', 'Earth trojan'],
  },
  '2020-xl5': {
    found: 'By the telescope Pan-STARRS 1 in Hawaii on 12 December 2020',
    stories: [
      [
        'Hard to see',
        'From the Earth it is only ever low in the twilight, near the Sun. It was the second Trojan of the Earth to be found, ten years after the first.',
      ],
      [
        'Not here for ever',
        'It should stay for about 4,000 years. Then the pull of Venus will send it off past L3.',
      ],
      [
        'Between Venus and Mars',
        'Its orbit is so oval that it comes nearly as close to the Sun as Venus, and reaches more than a third further out than the Earth.',
      ],
    ],
    pages: ['(614689) 2020 XL5'],
  },
  oumuamua: {
    found: 'By Robert Weryk with Pan-STARRS 1 in Hawaii on 19 October 2017',
    named:
      'Hawaiian for a messenger from afar who arrives first. The 1I stands for the first interstellar object',
    stories: [
      [
        'What is it?',
        'Nobody knows. Ideas are a comet without dust that gives off hydrogen, a piece of nitrogen ice from a world like Pluto, or a very light clump of dust. Each of them has been disputed.',
      ],
      [
        'Not a spaceship, as far as anyone can tell',
        'A radio telescope at Green Bank searched for the narrow signals of a transmitter in December 2017 and found none. In 2019 a team of 14 researchers found no compelling evidence for an alien explanation.',
      ],
      [
        'Where from?',
        'From the direction of Vega. But stars move too, and Vega was somewhere else when it came through there. Which star it left is not known.',
      ],
      [
        'First a comet, then an asteroid',
        'It was C/2017 U1, then A/2017 U1 when no tail showed up. Then a new letter was made for it: I, for interstellar.',
      ],
      [
        'One look by a warm eye',
        'The Spitzer telescope searched for its heat for 30 hours in November 2017 and saw nothing. So it cannot be large: at most 100 to 440 metres on average, depending on how its surface gives off heat.',
      ],
      [
        'Could we catch it?',
        'On paper, yes. In one study a probe starts in 2033, swings by Jupiter, fires its engine very close to the Sun and flies past ’Oumuamua in 2048.',
      ],
    ],
    pages: ['1I/ʻOumuamua'],
    others: visitorSources.oumuamua,
  },
  borisov: {
    found: 'By Gennadiy Borisov in Nauchnyi, Crimea, on 30 August 2019',
    named: 'After the man who found it. The 2I stands for the second interstellar object',
    stories: [
      [
        'Bathtubs of water',
        'At its peak it lost about 30 litres of water every second, enough to fill a bathtub in about ten seconds. By the count of the Swift telescope it lost nearly 230 million litres while it was watched.',
      ],
      [
        'Perhaps never warmed before',
        'The light of its dust is polarised unlike that of other comets, except for Hale-Bopp. It may never have been close to any star before the Sun.',
      ],
      [
        'Metal in the cold',
        'Vapour of nickel was found around it, more than twice as far from the Sun as the Earth. At about −93 °C it is far too cold there for metal to turn into vapour.',
      ],
      [
        'Where from?',
        'Its star is not known. A study of 2020 found that it probably came within a quarter of a light-year of the red dwarf Ross 573, 910,000 years ago. But that is unlikely to be its home.',
      ],
    ],
    pages: ['2I/Borisov'],
    others: visitorSources.borisov,
  },
  'atlas-3i': {
    found: 'By a telescope of ATLAS at Río Hurtado in Chile on 1 July 2025',
    named: 'After the telescopes that found it. The 3I stands for the third interstellar object',
    stories: [
      [
        'Seen from Mars and by Juice',
        'Orbiters of NASA, ESA and China at Mars looked up at it in October 2025, from about 30 million km. In November Juice watched it on its way to Jupiter, from about 60 million km.',
      ],
      [
        'Older than the Sun?',
        'Its speed and its gas both hint at that. Estimates go from 3 to 12 billion years. The Sun is 4.6 billion years old.',
      ],
      [
        'Heavy water',
        'Its water has about 30 times more heavy hydrogen than that of comets of the Sun. That points to a very cold birthplace.',
      ],
      [
        'Not a spaceship',
        'It was in the news as one. Radio telescopes found no signal, and NASA saw no signs of technology. It behaves like a comet.',
      ],
      [
        'Dust that goes the wrong way',
        'Tails of comets point away from the Sun. In July 2025 its dust was on the other side: ice turned to gas on the warm side and took grains along that are too large for sunlight to push back quickly.',
      ],
      [
        'It smells of alcohol',
        'The telescopes of ALMA found 70 times as much methanol as hydrogen cyanide around it on one day, and 120 times as much on another. Few comets have more.',
      ],
    ],
    pages: ['3I/ATLAS'],
    others: visitorSources['atlas-3i'],
  },
};
