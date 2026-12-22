import type { BodyNotes } from '@/core/bodies/stories/types.ts';

export const dwarfPlanetNotes: Readonly<Record<string, BodyNotes>> = {
  pluto: {
    found: 'By Clyde Tombaugh on 18 February 1930, after nearly a year of comparing pictures',
    named: 'After the Roman god of the underworld',
    stories: [
      [
        'Named by a schoolgirl',
        'Venetia Burney from Oxford was eleven years old when she suggested “Pluto”. A dust counter on New Horizons is named after her.',
      ],
      [
        'No longer a planet',
        'It counted as the ninth planet for 76 years. In 2006 astronomers agreed on a definition of a planet that Pluto does not meet.',
      ],
      [
        'Mountains of ice',
        'It is so cold that water ice is as hard as rock and forms mountains. The western half of its bright heart is a basin 3 km deep, filled with frozen nitrogen.',
      ],
      [
        'Safe from Neptune',
        'Pluto comes closer to the Sun than Neptune at times, but they never meet: it goes around twice while Neptune does so three times.',
      ],
      [
        'Thin air, many layers',
        'The air presses 100,000 times less than on Earth. New Horizons still counted about 20 layers of haze in it. An ocean may hide under the ice.',
      ],
    ],
    pages: ['Pluto', 'New Horizons'],
  },
  ceres: {
    found: 'By Giuseppe Piazzi in Palermo on 1 January 1801',
    named: 'After the Roman goddess of farming',
    visits: [
      ['Dawn', 'In orbit from 6 March 2015. It ran out of fuel in 2018 and is still up there'],
    ],
    stories: [
      [
        'Lost and found',
        'Piazzi fell ill after 24 observations, and Ceres vanished behind the Sun. The young Carl Friedrich Gauss worked out within weeks where it would come back.',
      ],
      [
        'Once a planet',
        'It was listed among the planets in books for decades, until many more like it had turned up.',
      ],
      [
        'A wet world',
        'About half of its volume is water, mostly ice. Salty water still comes up through the ground and leaves bright spots.',
      ],
      [
        'A lonely mountain',
        'Ahuna Mons seems to be a volcano that brought up salty mud and ice where others bring lava. Ceres holds 40% of the mass of the whole asteroid belt.',
      ],
    ],
    pages: ['Ceres (dwarf planet)'],
  },
  eris: {
    found: 'By a team of Mike Brown in January 2005',
    named: 'After the Greek goddess of strife',
    stories: [
      [
        'A fitting name',
        'It was first nicknamed Xena. It seemed to be larger than Pluto, so either there was a tenth planet or Pluto was none. The quarrel ended with Pluto’s loss, and Eris got the name of the goddess of quarrels.',
      ],
      [
        'Smaller but heavier',
        'Pluto turned out to be slightly larger, but Eris has 27% more mass.',
      ],
      [
        'White as snow',
        'It reflects 96% of the light that falls on it. One orbit takes 558 years, and a probe would need almost 25 years to get there.',
      ],
    ],
    pages: ['Eris (dwarf planet)'],
  },
  haumea: {
    found: 'Announced in 2005. Two teams, one in California and one in Spain, claim it',
    named: 'After the Hawaiian goddess of birth',
    stories: [
      [
        'Spun out of shape',
        'No other large body turns this fast. If it were much faster, it would stretch into a dumbbell and split in two.',
      ],
      ['A ring far out', 'In 2017 it became the first body beyond Neptune known to have a ring.'],
      [
        'A family of ice',
        'Two moons, Hiʻiaka and Namaka, circle it, and a whole group of icy bodies shares its orbit. They are thought to be splinters of one old crash.',
      ],
      [
        'Santa',
        'That was its nickname among the discoverers in California, until it had a real name.',
      ],
    ],
    pages: ['Haumea'],
  },
  makemake: {
    found: 'By Mike Brown, Chad Trujillo and David Rabinowitz on 31 March 2005',
    named: 'After the creator of humanity in the myths of Easter Island',
    stories: [
      [
        'Easterbunny',
        'It was found just after Easter, and that was its nickname. The real name keeps the link to Easter Island.',
      ],
      [
        'Bright but far',
        'Seen from the Earth, only Pluto is brighter among all bodies beyond Neptune. One orbit takes 307 years.',
      ],
      [
        'A trace of gas',
        'In 2025 the Webb telescope found methane gas there. Whether it is a thin atmosphere or plumes from the ground is not clear yet.',
      ],
    ],
    pages: ['Makemake'],
  },
  quaoar: {
    found: 'By Chad Trujillo and Mike Brown on 4 June 2002',
    named: 'After the creator god of the Tongva, the first people of Los Angeles',
    stories: [
      [
        'Rings in the wrong place',
        'The outer one lies 4,057 km from the centre. So far out, its dust should have clumped into a moon long ago.',
      ],
      [
        'Crystals of ice',
        'Its surface holds water ice in crystals. In such cold that can be a sign that something warmed it, perhaps volcanoes of ice.',
      ],
      [
        'Seen from the side',
        'New Horizons photographed it from 14 au away, from a direction that no telescope on Earth can look from. The moon Weywot circles it every 12.4 days.',
      ],
    ],
    pages: ['Quaoar'],
  },
  sedna: {
    found: 'By a team of Mike Brown on 14 November 2003',
    named: 'After the Inuit goddess of the sea',
    stories: [
      [
        'An orbit nobody can explain',
        'It takes about 11,400 years and leads out to 937 au. Even at its closest it stays too far from Neptune to have been thrown there by it. A passing star or an unknown planet may have done it.',
      ],
      [
        'Coming closer',
        'It will be closest to the Sun around 2076. The time before that was just after the last ice age. A probe launched in 2033 could meet it, but none is planned for sure.',
      ],
      ['Red and cold', 'It is nearly as red as Mars, and it never gets warmer than −240 °C.'],
    ],
    pages: ['Sedna (dwarf planet)'],
  },
  gonggong: {
    found: 'By Megan Schwamb, Mike Brown and David Rabinowitz on 17 July 2007',
    named: 'After a Chinese water god, by a public vote',
    stories: [
      [
        'Named by 280,000 votes',
        'Twelve years after the discovery its finders let the public choose between three names. Gonggong won with 46%.',
      ],
      [
        'In step with Neptune',
        'It goes around the Sun three times while Neptune does so ten times, on a stretched path from 33 to 101 au.',
      ],
      [
        'A slow turner',
        'It takes about 22 hours for one turn, twice as long as most of its kind. Its moon Xiangliu may have slowed it down.',
      ],
    ],
    pages: ['Gonggong (dwarf planet)'],
  },
};
