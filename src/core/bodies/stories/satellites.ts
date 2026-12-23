import type { BodyNotes } from '@/core/bodies/stories/types.ts';

const GPS_PAGES = ['Global Positioning System'];

/** Satellites that look at the Earth, or serve it. */
export const satelliteNotes: Readonly<Record<string, BodyNotes>> = {
  terra: {
    named: 'Latin for “earth”',
    stories: [
      [
        'It has just retired',
        'It stopped collecting data on 1 December 2026, after almost 27 years. It had been built for six. In January 2027 it is to be switched off.',
      ],
      [
        'Always at the same hour',
        'It crossed the equator at half past ten in the morning, so that pictures from different days could be compared.',
      ],
    ],
    pages: ['Terra (satellite)'],
    others: ['End of the mission: NASA Science, 17 November 2026'],
  },
  aqua: {
    named: 'Latin for “water”',
    stories: [
      [
        'Four times as long as planned',
        'It was planned for six years and has lasted about 24. The end of the mission is planned for 2026 or 2027.',
      ],
      [
        'In a train',
        'For most of its first 20 years it flew in a row with other satellites, the A-Train. In January 2022 it had to leave because its fuel ran low.',
      ],
    ],
    pages: ['Aqua (satellite)'],
  },
  aura: {
    named: 'Latin for “air”',
    stories: [
      [
        'Half of its eyes are left',
        'Two of its four instruments still work. One got stuck in 2008, and another was switched off in 2018.',
      ],
      ['What becomes of it', 'It is expected to fall back into the air around 2048.'],
    ],
    pages: ['Aura (satellite)'],
  },
  'jason-3': {
    named: 'After the hero who sailed for the Golden Fleece',
    stories: [
      [
        'All seas in ten days',
        'It measures the same spots every 9.9 days, to less than 4 cm. That helps to show how fast the sea rises.',
      ],
      [
        'A landing that nearly worked',
        'The first stage of its rocket came down gently on a ship. Then a leg gave way, and it fell over.',
      ],
    ],
    pages: ['Jason-3'],
    others: ['Name: AVISO, “A new voyage for Jason”'],
  },
  nisar: {
    named: 'Short for NASA-ISRO Synthetic Aperture Radar',
    stories: [
      [
        'A net that unfolds',
        'Its antenna is a mesh 12 metres wide that was unfolded in space. It works with two kinds of radar waves.',
      ],
      [
        'A costly eye',
        'At about 1.5 billion dollars it is probably the most expensive satellite that looks at the Earth. It started from India.',
      ],
    ],
    pages: ['NISAR (satellite)'],
  },
  'lageos-1': {
    named: 'Short for Laser Geodynamics Satellite',
    stories: [
      [
        'A letter to the far future',
        'It carries a plaque designed by Carl Sagan, to tell the people of the future when it was launched. It is expected to fall back in 8.4 million years.',
      ],
      [
        'Watching continents move',
        'Lasers on the ground hit its 426 reflectors. The time until the light is back shows how the ground shifts.',
      ],
    ],
    pages: ['LAGEOS'],
  },
  'goes-19': {
    named: 'Short for Geostationary Operational Environmental Satellite',
    stories: [
      [
        'It also watches the Sun',
        'One of its cameras has a disc that covers the Sun, to keep watch on the solar wind. By July 2025 it had found 70 comets as well.',
      ],
      [
        'A visitor from another star',
        'From 18 to 24 October 2025 it could see comet 3I/ATLAS, which came from outside the solar system.',
      ],
    ],
    pages: ['GOES-19'],
  },
  'goes-18': {
    named: 'Short for Geostationary Operational Environmental Satellite',
    stories: [
      [
        'Learning from a mistake',
        'The cooling of its predecessor GOES-17 failed, and its camera was blind to heat for half of the day. So the cooling was redesigned for this one, which took over in January 2023.',
      ],
    ],
    pages: ['GOES-18', 'GOES-17'],
  },
  'goes-16': {
    named: 'Short for Geostationary Operational Environmental Satellite',
    stories: [
      [
        'Counting lightning',
        'It carries the first lightning mapper in regular use that stays above one place on Earth. It works by day and night.',
      ],
      [
        'Sixteen colours',
        'Its camera sees the whole side of the Earth in 16 bands, every 10 to 15 minutes. Today it is a backup.',
      ],
    ],
    pages: ['GOES-16'],
  },
  'meteosat-11': {
    stories: [
      [
        'A hundred turns a minute',
        'It spins all the time. Because of that, its instruments look at the Earth for less than 5% of each turn.',
      ],
      [
        'A long line',
        'The first Meteosat went up on 23 November 1977. Its successors of the third generation no longer spin.',
      ],
    ],
    pages: ['Meteosat'],
    others: ['Spinning: ESA, “Introducing MTG” and “MSG flight model in spin test”'],
  },
  'himawari-9': {
    named: 'Japanese for “sunflower”',
    stories: [
      [
        'Six years on the bench',
        'It was launched in 2016 as a spare for its twin Himawari 8, and took over in December 2022.',
      ],
    ],
    pages: ['Himawari 9', 'Himawari (satellite)'],
  },
  'navstar-48': {
    stories: [
      [
        'Einstein in your pocket',
        'High up, clocks run faster than on the ground, by 38 millionths of a second a day. GPS has to allow for that, or it would soon be off by kilometres.',
      ],
      [
        'Four to find you',
        'Three satellites would do for the place. The fourth is needed because the clock in your phone is not exact.',
      ],
    ],
    pages: GPS_PAGES,
    others: [
      'Error without the correction: Ohio State University, R. Pogge, “Real-World Relativity”',
    ],
  },
  'navstar-67': {
    stories: [
      [
        'Blurred on purpose',
        'Until May 2000 the signal for everyone else was made worse than that for the army. Then President Clinton had this switched off. After that, GPS was accurate to about 5 metres.',
      ],
    ],
    pages: GPS_PAGES,
  },
  'navstar-68': {
    stories: [
      [
        'Why it is free for all',
        'In 1983 a Korean airliner with 269 people strayed off course and was shot down. The USA then promised GPS to everyone. The project had begun in 1973, and the first satellite flew in 1978.',
      ],
    ],
    pages: GPS_PAGES,
  },
  'beidou-m3': {
    named: 'After the Big Dipper',
    stories: [
      [
        'From one region to the world',
        'The first two satellites flew in 2000. Those of the second kind, like this one, serve Asia and the Pacific since 2012. The third kind has covered the whole world since 2020.',
      ],
      ['It takes messages too', 'New BeiDou satellites can pass on short texts.'],
    ],
    pages: ['BeiDou'],
  },
  'directv-15': {
    stories: [
      [
        'Sharper pictures',
        'It was sent up to bring television in 4K. It carries 28 transmitters in one band and 25 in another.',
      ],
    ],
    pages: [],
    others: ['Advanced Television, 26 May 2015'],
  },
};
