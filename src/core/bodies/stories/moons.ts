import type { BodyNotes } from '@/core/bodies/stories/types.ts';

export const moonNotes: Readonly<Record<string, BodyNotes>> = {
  moon: {
    named: 'From the Old English “mōna”',
    visits: [
      ['Luna 2', '1959, the first thing made by people to reach it'],
      ['Luna 3', '1959, the first pictures of the far side'],
      ['Apollo 8', '24 December 1968, the first people in orbit around it'],
      ['Artemis II', 'Four people flew around it on 6 April 2026'],
    ],
    stories: [
      [
        'Born in a crash',
        'Most likely a body as large as Mars hit the young Earth, and the Moon formed from the splinters. Its oldest rocks are about 4.35 billion years old.',
      ],
      [
        'The far side is not dark',
        'It gets as much sunlight as the side we see. We just never see it from here.',
      ],
      [
        'As dark as an old road',
        'It looks bright only against the black sky. The ground reflects 12% of the light that hits it.',
      ],
      [
        'A lucky fit',
        'The Sun is 400 times as wide as the Moon and about 400 times as far away, so the two look the same size. That is why the Moon can just cover the Sun.',
      ],
      [
        'Further out than anyone',
        'On Artemis II, Reid Wiseman, Victor Glover, Christina Koch and Jeremy Hansen got 406,771 km away from the Earth, a record.',
      ],
    ],
    pages: ['Moon', 'Artemis II'],
  },
  phobos: {
    found: 'By Asaph Hall in Washington on 18 August 1877',
    named: 'After the Greek god of fear, son of the god of war',
    visits: [
      ['Mariner 7', '1969, the first close pictures'],
      ['Phobos 2', 'Arrived in January 1989 and fell silent soon after'],
      ['MMX', 'On its way since 20 October 2026, to bring samples home in 2031'],
    ],
    stories: [
      [
        'It will become a ring',
        'Phobos sinks by about 2 metres per century. In 30 to 50 million years Mars will pull it apart, and its rubble will spread into a ring.',
      ],
      [
        'Backwards through the sky',
        'It goes around faster than Mars turns. From the ground it rises in the west and sets in the east, about twice a day.',
      ],
      [
        'Not a space station',
        'Its odd motion once led to the idea that it was hollow and made of thin metal. Pictures by the Viking probes showed plain rock, with a crater 9 km wide.',
      ],
    ],
    pages: ['Phobos (moon)'],
    others: ['Launch of MMX: JAXA, 20 October and 16 December 2026'],
  },
  deimos: {
    found: 'By Asaph Hall in Washington on 12 August 1877',
    named: 'After the Greek god of dread, twin of Phobos',
    visits: [
      ['Hope', 'First close pictures of the whole moon, released in April 2023'],
      ['Hera', 'Passed at 300 km in March 2025, on its way to an asteroid'],
    ],
    stories: [
      [
        'Imagined before it was seen',
        'Jonathan Swift and Voltaire both wrote of two moons of Mars more than a century before anyone found them. Two craters carry their names.',
      ],
      [
        'You could throw a ball into space',
        'The escape speed is only 5.6 metres per second, or 20 km/h.',
      ],
      [
        'Drifting away',
        'Phobos sinks, but Deimos slowly climbs and will leave Mars one day. Where the two came from is still disputed.',
      ],
    ],
    pages: ['Deimos (moon)'],
  },
  io: {
    found: 'By Galileo Galilei in January 1610',
    named: 'After a priestess whom Zeus loved',
    visits: [
      ['Galileo', 'Passed close by six times between 1999 and 2002'],
      ['Juno', 'Two passes at 1,500 km, on 30 December 2023 and in February 2024'],
    ],
    stories: [
      [
        'An engineer’s find',
        'In March 1979 Linda Morabito worked on a picture by Voyager 1 to steer the probe. She noticed a cloud above the edge of Io: the first eruption seen beyond the Earth.',
      ],
      [
        'Four hundred volcanoes',
        'Some blow sulfur up to 500 km high. Their lava can reach 1,600 K, hotter than most on Earth.',
      ],
      [
        'Ground that breathes',
        'Jupiter’s pull lifts and lowers the solid ground by up to 100 metres. That kneading heats Io from inside.',
      ],
      [
        'A clock for light',
        'In 1676 Ole Rømer saw that Io’s eclipses came late when Jupiter was far from us. The light had further to go. It was the first measurement of its speed.',
      ],
      [
        'No craters',
        'Fresh lava covers every scar, in yellow, red, white, black and green. Some mountains are higher than Everest.',
      ],
    ],
    pages: ['Io (moon)'],
  },
  europa: {
    found: 'By Galileo Galilei and Simon Marius in January 1610',
    named: 'After a princess whom Zeus carried off',
    visits: [
      ['Galileo', 'Gave us most of what we know, 1995 to 2003'],
      ['Juno', 'Passed at 352 km in September 2022'],
      ['Europa Clipper', 'Due at Jupiter in April 2030, to fly past here 49 times'],
    ],
    stories: [
      [
        'More water than the Earth',
        'The ocean under the ice may be 100 km deep. That makes two to three times as much water as in all our seas.',
      ],
      [
        'Smooth and young',
        'No other solid body is as smooth. The ice is only 20 to 180 million years old, so something keeps renewing it.',
      ],
      [
        'Deadly outside',
        'Jupiter’s radiation gives 5.4 sieverts a day on the surface. One day of that could kill you. The ice above the ocean, 10 to 30 km thick, keeps it out.',
      ],
    ],
    pages: ['Europa (moon)', 'Europa Clipper'],
  },
  ganymede: {
    found: 'By Galileo Galilei and Simon Marius in January 1610',
    named: 'After a Trojan prince whom Zeus made cupbearer of the gods',
    visits: [
      ['Galileo', 'Six passes between 1996 and 2000'],
      ['Juno', 'Passed at 1,038 km in June 2021'],
      ['JUICE', 'To go into orbit here in 2032, the first around another planet’s moon'],
    ],
    stories: [
      [
        'Seen without a telescope?',
        'The Chinese astronomer Gan De noted a small star next to Jupiter in the 4th century BC. It may have been Ganymede.',
      ],
      [
        'Auroras gave away an ocean',
        'Its own magnetic field makes auroras. The Hubble telescope saw them sway less than they should: salty water deep below holds them back. There may be more of it than in all our seas.',
      ],
      [
        'Two kinds of ground',
        'A third is dark and 4 billion years old. The rest is brighter, younger and full of grooves. A huge asteroid probably hit it early on.',
      ],
    ],
    pages: ['Ganymede (moon)'],
  },
  callisto: {
    found: 'By Galileo Galilei and Simon Marius in January 1610',
    named: 'After a nymph whom Zeus loved',
    visits: [['Galileo', 'Eight close passes between 1996 and 2001']],
    stories: [
      [
        'A target 3,600 km wide',
        'The rings around the crater Valhalla reach 1,800 km out from its centre.',
      ],
      [
        'A place for a base',
        'It lies outside the worst of Jupiter’s radiation. A NASA study of 2003 looked at sending people here, and at making fuel from the ice.',
      ],
      [
        'Never quite finished',
        'Ice and rock are only partly separated inside. It seems that it never got warm enough. There may still be an ocean far below.',
      ],
    ],
    pages: ['Callisto (moon)'],
  },
  mimas: {
    found: 'By William Herschel on 17 September 1789',
    named: 'After a giant of Greek myth, an idea of Herschel’s son John',
    visits: [['Cassini', 'Passed at 9,500 km on 13 February 2010']],
    stories: [
      [
        'The Death Star',
        'With its huge crater it looks like the battle station in Star Wars. The film came out three years before anyone saw the crater.',
      ],
      [
        'An ocean where none was expected',
        'It looks frozen solid. But the way it wobbles points to an ocean under the ice, less than 25 million years old.',
      ],
      [
        'A gap in the rings',
        'Its pull has swept the wide gap in Saturn’s rings, the Cassini Division.',
      ],
      [
        'As small as a ball gets',
        'No smaller body is known that its own gravity made round. On a heat map of 2010 its warm side looks like Pac-Man.',
      ],
    ],
    pages: ['Mimas'],
  },
  enceladus: {
    found: 'By William Herschel on 28 August 1789',
    named: 'After a giant of Greek myth',
    visits: [['Cassini', 'Passed many times from 2005 on, and flew through the geysers']],
    stories: [
      [
        'The brightest body',
        'Fresh ice falls back like snow and makes it reflect more light than anything else in the solar system. That is also why it is so cold: −198 °C at noon.',
      ],
      [
        'An ocean that leaks',
        'About 200 kg of water a second shoot out of four long cracks, the tiger stripes. The ocean below spans the whole moon and is 26 to 31 km deep.',
      ],
      [
        'Everything life needs?',
        'Cassini found salt, organic matter and, in 2023, phosphorus. In 2024 Europe’s space agency made a visit its top priority.',
      ],
    ],
    pages: ['Enceladus'],
  },
  tethys: {
    found: 'By Giovanni Domenico Cassini on 11 March 1684',
    named: 'After a Titan of Greek myth',
    visits: [['Cassini', 'Passed at 1,503 km on 24 September 2005']],
    stories: [
      [
        'A crater two fifths as wide as the moon',
        'Odysseus is over 400 km across. The soft ice has sunk back since, so the crater is quite flat today.',
      ],
      ['Lighter than water', 'Its density is 0.98 g/cm³, so there can’t be much rock in it.'],
      [
        'It shares its orbit',
        'Two tiny moons go around on the same path: Telesto runs ahead and Calypso follows behind.',
      ],
    ],
    pages: ['Tethys (moon)'],
  },
  dione: {
    found: 'By Giovanni Domenico Cassini in 1684',
    named: 'After a Titan of Greek myth',
    visits: [['Cassini', 'Passed many times, last at 474 km on 17 August 2015']],
    stories: [
      [
        'The heater of Enceladus',
        'Enceladus goes around twice while Dione does so once. The steady tug keeps Enceladus warm enough for its geysers.',
      ],
      [
        'It may have been turned around',
        'Most craters are on the side that trails behind, not in front as expected. A crash may have spun it.',
      ],
      [
        'A breath of oxygen',
        'Cassini found a layer of oxygen so thin that it hardly counts as air. Deep below there may be an ocean.',
      ],
    ],
    pages: ['Dione (moon)'],
  },
  rhea: {
    found: 'By Giovanni Domenico Cassini on 23 December 1672',
    named: 'After the mother of the first Greek gods',
    visits: [['Cassini', 'Passed at 500 km on 26 November 2005, for the last time in March 2013']],
    stories: [
      [
        'The rings that were not there',
        'In 2008 it seemed that Rhea had rings of its own. Cassini then searched for them and found nothing.',
      ],
      [
        'The Splat',
        'That is the nickname of Inktomi, a young crater 48 km wide with bright rays all around it.',
      ],
      [
        'Air of oxygen',
        'Its very thin air is oxygen and carbon dioxide, about five to two. The moon itself is three quarters ice.',
      ],
    ],
    pages: ['Rhea (moon)'],
  },
  titan: {
    found: 'By Christiaan Huygens on 25 March 1655',
    named: 'After the Titans of Greek myth',
    visits: [
      ['Cassini', 'Mapped it by radar through the haze, 2004 to 2017'],
      ['Dragonfly', 'A drone the size of a car, to be launched in July 2028'],
    ],
    stories: [
      [
        'The furthest landing',
        'On 14 January 2005 the probe Huygens came down on a parachute. Nothing has ever landed further from the Earth.',
      ],
      [
        'Rain of natural gas',
        'Methane falls as rain, runs in rivers and fills seas. The three largest cover 691,000 km² near the north pole, more than all of France.',
      ],
      [
        'You could fly',
        'The air presses 1.45 times harder than ours, and you would weigh a seventh. With wings strapped to your arms you could take off.',
      ],
      [
        'Dunes of soot',
        'Around the equator lie dunes about 100 metres high. Their sand is not rock but organic matter that fell from the orange haze.',
      ],
      [
        'Larger than a planet',
        'Titan is 6% wider than Mercury. Below its ice there seems to be an ocean of water.',
      ],
    ],
    pages: ['Titan (moon)'],
    others: [
      'Flying with wings, and the size of Dragonfly: The Planetary Society, planetary.org/dragonfly',
    ],
  },
  hyperion: {
    found: 'In September 1848 by William and George Bond, and by William Lassell two days later',
    named: 'After a Titan of Greek myth',
    visits: [['Cassini', 'Passed at about 500 km in September 2005']],
    stories: [
      [
        'A sponge in space',
        'About 40% of it is empty space. Stones that hit it press the ground in instead of throwing it out, which leaves deep holes with sharp edges.',
      ],
      [
        'Impossible to predict',
        'Other large moons turn the same face to their planet. Hyperion tumbles, and nobody can say which way up it will be a few months ahead.',
      ],
      [
        'Electric ground',
        'Its surface carries a static charge, the first one found on any body but the Moon.',
      ],
    ],
    pages: ['Hyperion (moon)'],
  },
  iapetus: {
    found: 'By Giovanni Domenico Cassini in October 1671',
    named: 'After a Titan of Greek myth',
    visits: [['Cassini', 'Passed at 1,227 km on 10 September 2007']],
    stories: [
      [
        'The moon that vanished',
        'Cassini could only see it on one side of Saturn. He guessed why: one half is much darker. It took him until 1705 to spot it on the other side.',
      ],
      [
        'A ridge like a walnut',
        'A chain of mountains runs along the equator for 1,300 km, up to 20 km high. How it got there is not settled.',
      ],
      [
        'A thin coat of dust',
        'The dark layer is only some tens of centimetres thick. Dark ground warms up, its ice moves to the bright side, and the contrast grows.',
      ],
      [
        'The best view of the rings',
        'The other large moons circle in the plane of the rings and see them edge-on. The orbit of Iapetus is tilted.',
      ],
    ],
    pages: ['Iapetus (moon)'],
  },
  miranda: {
    found: 'By Gerard Kuiper on 16 February 1948',
    named: 'After the heroine of Shakespeare’s “The Tempest”',
    stories: [
      [
        'Perhaps the highest cliff of all',
        'Verona Rupes may rise up to 20 km, though some say 5 to 10. In the weak gravity, a fall from the top would take 6 to 12 minutes.',
      ],
      [
        'A patchwork',
        'Three huge patches with ridges lie among old craters, as if put together from pieces. The likely cause is heat from tides, long ago.',
      ],
      ['A lost ocean', 'Under the ice there may once have been an ocean about 100 km deep.'],
    ],
    pages: ['Miranda (moon)'],
  },
  ariel: {
    found: 'By William Lassell on 24 October 1851',
    named: 'After a spirit in Pope’s “The Rape of the Lock” and Shakespeare’s “The Tempest”',
    stories: [
      [
        'Cut by canyons',
        'The longest, Kachina Chasma, runs for over 620 km, more than half the width of the moon.',
      ],
      [
        'Dry ice',
        'Frozen carbon dioxide lies on the side that trails behind. An ocean below may once have been 170 km deep.',
      ],
      [
        'Two thirds unknown',
        'Voyager 2 photographed only 35% of it well enough for a map. No other probe has been here.',
      ],
    ],
    pages: ['Ariel (moon)'],
  },
  umbriel: {
    found: 'By William Lassell on 24 October 1851, in the same night as Ariel',
    named: 'After a dark spirit in Pope’s “The Rape of the Lock”',
    stories: [
      [
        'Dark spirits',
        'It reflects less than half as much light as Ariel. Its craters are named after evil spirits from myths of many peoples.',
      ],
      [
        'A bright ring',
        'The floor of the crater Wunda, 131 km wide, holds a bright ring. It may be dry ice that gathered in this cold place from all over the moon.',
      ],
      [
        'Seen once',
        'Only a fifth of the surface was photographed well enough for a map, by Voyager 2 in January 1986.',
      ],
    ],
    pages: ['Umbriel'],
  },
  titania: {
    found: 'By William Herschel on 11 January 1787',
    named: 'After the queen of the fairies in “A Midsummer Night’s Dream”',
    stories: [
      [
        'A canyon almost from equator to pole',
        'Messina Chasma runs for about 1,500 km, nearly as long as the moon is wide.',
      ],
      [
        'A star put out',
        'On 8 September 2001 Titania passed in front of a star. The light went out at once, so there is no air to speak of.',
      ],
      ['Seasons of a lifetime', 'Its poles have 42 years of night and then 42 years of day.'],
    ],
    pages: ['Titania (moon)'],
  },
  oberon: {
    found: 'By William Herschel on 11 January 1787, in the same night as Titania',
    named: 'After the king of the fairies in “A Midsummer Night’s Dream”',
    stories: [
      [
        'A mountain at the edge',
        'Voyager 2 saw a peak about 11 km high stand out from the edge of the moon, higher than Everest.',
      ],
      [
        'Kings and tragedies',
        'Its largest craters are called Hamlet, Othello and Macbeth. Something very dark covers their floors.',
      ],
      [
        'In and out',
        'It is the only large moon of Uranus that spends part of its orbit outside the planet’s magnetic field.',
      ],
    ],
    pages: ['Oberon (moon)'],
  },
  triton: {
    found: 'By William Lassell on 10 October 1846, 17 days after Neptune itself',
    named: 'After the son of the Greek god of the sea',
    stories: [
      [
        'A stolen world',
        'It is the only large moon that goes around its planet backwards. It was probably a dwarf planet like Pluto until Neptune caught it.',
      ],
      [
        'Skin of a melon',
        'Part of the ground is so wrinkled that it is called the cantaloupe terrain. It is less than 100 million years old, so the moon was active not long ago.',
      ],
      [
        'A slow fall',
        'Triton comes closer and closer. The end was once put at 3.6 billion years from now, but a study of 2025 says 28 billion.',
      ],
      [
        'Almost alone',
        'It holds more than 99.5% of all the mass that circles Neptune. When it arrived, it probably threw out most of the older moons.',
      ],
    ],
    pages: ['Triton (moon)'],
  },
  nereid: {
    found: 'By Gerard Kuiper on 1 May 1949',
    named: 'After the sea nymphs who served the god of the sea',
    visits: [
      ['Voyager 2', 'August 1989, from 4.7 million km away. Its 83 pictures show no details'],
    ],
    stories: [
      [
        'Home-grown after all',
        'Its wild orbit made it look like a captured body. In 2026 the Webb telescope showed that it is unlike the small worlds further out, so it seems to have formed at Neptune.',
      ],
      [
        'A long way round',
        'Only one known moon of the solar system has a more stretched orbit. Water ice lies on its surface.',
      ],
    ],
    pages: ['Nereid (moon)'],
  },
  proteus: {
    found: 'By Stephen Synnott and Bradford Smith in June 1989, on pictures by Voyager 2',
    named: 'After a sea god who could change his shape',
    stories: [
      [
        'Hidden by the glare',
        'It is larger than Nereid but was found 40 years later. It is dark, and too close to bright Neptune.',
      ],
      [
        'Mother of a moon',
        'A great crash, perhaps the one that made the crater Pharos, 255 km wide, seems to have knocked off the tiny moon Hippocamp.',
      ],
    ],
    pages: ['Proteus (moon)'],
  },
  charon: {
    found: 'By James Christy on 22 June 1978, as a bump on blurred pictures of Pluto',
    named: 'After the ferryman of the dead, and Christy’s wife Charlene, called “Char”',
    stories: [
      [
        'Partners, not planet and moon',
        'Pluto and Charon circle a point in empty space between them.',
      ],
      [
        'A red cap',
        'The dark red spot at the north pole was nicknamed Mordor. Gas that escapes from Pluto seems to freeze there and turn red in the light.',
      ],
      [
        'Torn open',
        'A belt of cliffs and canyons runs along the equator for over 1,000 km. An ocean inside may have frozen, swelled and split the crust.',
      ],
      [
        'Born in a crash',
        'Like our Moon, it probably goes back to a collision, about 4.5 billion years ago.',
      ],
    ],
    pages: ['Charon (moon)'],
  },
};
