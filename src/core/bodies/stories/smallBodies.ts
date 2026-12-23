import type { BodyNotes } from '@/core/bodies/stories/types.ts';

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
      ['OSIRIS-APEX', 'Due in April 2029, a few days after it passes the Earth'],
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
};
