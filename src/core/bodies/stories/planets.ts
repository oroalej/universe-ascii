import type { BodyNotes } from '@/core/bodies/stories/types.ts';

const ALWAYS = 'Known since ancient times';

export const planetNotes: Readonly<Record<string, BodyNotes>> = {
  sun: {
    found: ALWAYS,
    named: 'From the Old English “sunne”',
    visits: [
      ['Parker Solar Probe', 'First flew through its outer atmosphere on 28 April 2021'],
      ['Solar Orbiter', 'First pictures of its south pole, March 2025'],
    ],
    stories: [
      [
        'Six hundred million tons a second',
        'That is how much hydrogen its core turns into helium every second, at about 15.7 million kelvin. It has done so for 4.6 billion years.',
      ],
      [
        'Old light',
        'Sunlight takes 8 minutes to reach the Earth. Before that, its energy needed far longer to get from the core to the surface: estimates range from 10,000 to 170,000 years.',
      ],
      [
        'Hotter further out',
        'The surface has 5,772 K, but the thin gas high above it has one to two million. Why it gets so hot is still being worked out.',
      ],
      [
        'Where helium was found',
        'In 1868 some lines in sunlight fitted no known element. Norman Lockyer put them down to a new one and named it helium, after the Greek word for the Sun.',
      ],
    ],
    pages: ['Sun', 'Parker Solar Probe', 'Solar Orbiter'],
  },
  mercury: {
    found: `${ALWAYS}. The oldest records are Assyrian, from about the 14th century BC`,
    named: 'After the fast messenger of the Roman gods',
    visits: [
      ['Mariner 10', 'First flyby in 1974, last one in March 1975'],
      ['MESSENGER', 'Orbited it until it crashed there on 30 April 2015'],
      ['BepiColombo', 'In orbit since 21 November 2026. Its two orbiters start work in April 2027'],
    ],
    stories: [
      [
        'A day longer than a year',
        'From one sunrise to the next takes 176 Earth days. In that time Mercury goes around the Sun twice.',
      ],
      [
        'Ice next to the Sun',
        'The ground can reach 427 °C and cool down to −173 °C. Yet there is ice, in craters at the poles that sunlight never reaches.',
      ],
      [
        'A clue for Einstein',
        'Its stretched orbit turns a little further than Newton’s laws allow, by 43 arcseconds per century. General relativity explained exactly that.',
      ],
      [
        'It shrinks',
        'As its huge iron core cooled, the planet lost 1 to 7 km of its radius. The crust wrinkled into cliffs up to 1,000 km long and 3 km high.',
      ],
    ],
    pages: ['Mercury (planet)'],
    others: ['Arrival of BepiColombo: Eos, 21 November 2026'],
  },
  venus: {
    found: ALWAYS,
    named: 'After the Roman goddess of love',
    visits: [
      ['Mariner 2', '14 December 1962, the first successful visit to another planet'],
      ['Venera 7', '15 December 1970, the first soft landing on another planet'],
      ['Magellan', 'Mapped it by radar in 1990 and 1991'],
      ['Akatsuki', 'Watched its weather from orbit, 2015 to 2024'],
    ],
    stories: [
      [
        'Crushing heat',
        'The air presses 93 times harder than on Earth, and the ground is at 464 °C, nearly the same by day and by night.',
      ],
      [
        'Clouds in a hurry',
        'Winds of about 300 km/h carry the cloud tops around the planet in four days. The ground below needs 243 days for one turn.',
      ],
      [
        'Phases like the Moon',
        'Galileo saw Venus change from a crescent to a full disc and back. That fits a planet that circles the Sun, and not one that circles the Earth.',
      ],
      [
        'Still active',
        'Most of the ground is only 300 to 600 million years old. In 2008 and 2009 the probe Venus Express found the first direct signs that volcanoes still erupt.',
      ],
      [
        'A rare sight',
        'Venus will next cross the face of the Sun, as seen from the Earth, in December 2117 and again in December 2125.',
      ],
    ],
    pages: ['Venus'],
  },
  earth: {
    stories: [
      [
        'The highest point depends on how you measure',
        'Mount Everest is 8,849 m above the sea. But the Earth bulges at the equator, so the summit of Chimborazo in Ecuador is 2 km further from its centre.',
      ],
      [
        'As hot inside as the Sun outside',
        'The centre of the Earth may reach 6,000 °C, a little more than the surface of the Sun.',
      ],
      [
        'Old rock, old life',
        'Crystals of zircon from Western Australia are 4.4 billion years old. Life has left clear traces for at least 3.5 billion years.',
      ],
      [
        'Days are getting longer',
        'The Moon raises tides, and they slow the Earth down. The day grows by about 23 millionths of a second every year.',
      ],
      [
        'The Blue Marble',
        'On 7 December 1972 the crew of Apollo 17 looked back from 29,400 km away and took one of the most reproduced pictures in history.',
      ],
    ],
    pages: ['Earth', 'Extremes on Earth', 'Earliest known life forms', 'The Blue Marble'],
  },
  mars: {
    found: ALWAYS,
    named: 'After the Roman god of war',
    visits: [
      ['Mariner 4', 'Closest on 15 July 1965, the first to get past Mars and report back'],
      ['Mariner 9', 'In orbit from 14 November 1971, the first around another planet'],
      ['Mars Pathfinder', '1997, with the first rover on another planet'],
      ['ESCAPADE', 'Launched on 13 November 2025, two small orbiters'],
    ],
    stories: [
      ['Why it is red', 'The dust and rocks are full of iron oxide: rust.'],
      [
        'Canals that never were',
        'Giovanni Schiaparelli drew long lines on his maps of 1877 and called them canali. Others took them for the work of Martians. They were an optical illusion.',
      ],
      [
        'Giants',
        'Olympus Mons rises 21.9 km, two and a half times as high as Mount Everest. The canyon Valles Marineris is 4,000 km long.',
      ],
      [
        'Frozen water',
        'If the ice of the south polar cap alone were to melt, it would cover most of the planet 11 metres deep. An ocean may once have filled the north, but that is disputed.',
      ],
      ['Never alone', 'Since 1997 there has always been at least one working probe at Mars.'],
    ],
    pages: ['Mars', 'Mariner 9', 'Martian canals', 'EscaPADE'],
  },
  jupiter: {
    found: ALWAYS,
    named: 'After the king of the Roman gods',
    visits: [
      ['Pioneer 10', '3 December 1973, the first flyby'],
      ['Galileo', 'In orbit from 7 December 1995, the first to stay'],
      ['Cassini', 'Passed in 2000 on its way to Saturn'],
      ['Juno', 'In orbit since July 2016, over both poles'],
      ['Europa Clipper', 'On its way, due in April 2030'],
      ['JUICE', 'On its way, due in July 2031'],
    ],
    stories: [
      [
        'Hit by a comet',
        'In July 1994 the pieces of comet Shoemaker-Levy 9 fell into Jupiter, one after the other. It was the first crash between two bodies of the solar system, away from the Earth, that was directly observed.',
      ],
      [
        'It is shrinking',
        'Jupiter gives off more heat than it gets from the Sun. It pays for that by shrinking about a millimetre a year.',
      ],
      [
        'A core without an edge',
        'The probe Juno found that the core is no solid ball. It is spread out and mixes with the layers above, up to a third or half of the way to the cloud tops.',
      ],
      [
        'Liquid metal',
        'Deep down, the pressure turns hydrogen into a liquid that conducts electricity like a metal. The magnetic field is made there.',
      ],
      [
        'Superbolts',
        'Its lightning can be up to a thousand times as powerful as that of the Earth. At least 115 moons circle the planet.',
      ],
    ],
    pages: ['Jupiter', 'Europa Clipper', 'Jupiter Icy Moons Explorer', 'Comet Shoemaker–Levy 9'],
  },
  saturn: {
    found: ALWAYS,
    named: 'After the Roman god of farming, the father of Jupiter',
    visits: [
      ['Pioneer 11', 'September 1979, the first flyby'],
      ['Cassini', 'In orbit from 1 July 2004 until it dived into the planet in 2017'],
    ],
    stories: [
      [
        'A planet with ears',
        'Galileo saw the rings in his small telescope and took them for two moons, one on each side. Christiaan Huygens recognised a ring in 1655.',
      ],
      [
        'Wide and very thin',
        'The main rings are 274,000 km across but on average only about 20 metres thick. They are almost all water ice, in pieces smaller than 10 metres.',
      ],
      [
        'How old are the rings?',
        'Nobody is sure. Some findings make them only 10 to 100 million years old. Ice rains from them onto the planet, and in 300 million years or less they may be gone.',
      ],
      [
        'It would float',
        'Saturn is about 30% less dense than water. Deep inside, drops of helium may rain down and warm it.',
      ],
      [
        'One great storm per year',
        'About once in a Saturn year, which is 30 of ours, a giant white storm breaks out.',
      ],
    ],
    pages: ['Saturn', 'Rings of Saturn'],
  },
  uranus: {
    found: 'By William Herschel on 13 March 1781. Others had seen it before and took it for a star',
    named: 'After the Greek god of the sky, an idea of Johann Bode',
    stories: [
      [
        'Almost called George',
        'Herschel wanted to name the first planet ever discovered “George’s Star”, after King George III. It did not catch on outside Britain.',
      ],
      [
        'Knocked over',
        'It lies on its side. The usual explanation is a crash with a body as big as the Earth while the planets were still forming.',
      ],
      [
        'Rings by accident',
        'On 10 March 1977 astronomers waited for Uranus to pass in front of a star. The star went out five times before and five times after: there had to be rings.',
      ],
      [
        'The coldest air',
        'No other planet has colder air. Its lowest temperature is 49 K, or −224 °C, although Neptune is much further from the Sun.',
      ],
      [
        'Diamond rain',
        'Under the enormous pressure deep inside, carbon may turn into diamonds that sink like hail.',
      ],
    ],
    pages: ['Uranus'],
  },
  neptune: {
    found: 'By Johann Galle on 23 September 1846, where Urbain Le Verrier had told him to look',
    named: 'After the Roman god of the sea, chosen by Le Verrier',
    stories: [
      [
        'Galileo saw it first',
        'His drawings of 1612 and 1613 show a dot where Neptune stood. He took it for a star.',
      ],
      ['One lap', 'On 11 July 2011 Neptune completed its first orbit since its discovery.'],
      [
        'The fastest winds',
        'They blow at nearly 600 metres per second. In 1989 Voyager 2 also saw a storm 13,000 km long, the Great Dark Spot.',
      ],
      [
        'Not that blue',
        'The famous deep blue came from pictures whose contrast was raised. To the eye it is a pale blue, only a little stronger than that of Uranus.',
      ],
      ['Its own heating', 'Neptune gives off 2.6 times as much energy as it gets from the Sun.'],
    ],
    pages: ['Neptune'],
  },
};
