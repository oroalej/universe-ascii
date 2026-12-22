/** What a star or a planet of another star is known for. For the solar system see `core/bodies/stories`. */
export interface Story {
  text: string;
  /** The article in the English Wikipedia that it comes from. */
  page?: string;
  /** Or the paper. */
  paper?: string;
}

export const stories: Readonly<Record<string, Story>> = {
  'alpha-centauri': {
    text: 'To the eye it is one star, the third-brightest of the night. Jean Richaud saw in 1689 that there are two. In 2024 the Webb telescope found a dot next to the main star that may be a giant planet. It is not confirmed, so it is not shown here.',
    page: 'Alpha Centauri',
  },
  'proxima-centauri': {
    text: 'The closest star to the Sun, found by Robert Innes in 1915. It circles Alpha Centauri once in about 550,000 years. Sudden flares make it brighter again and again.',
    page: 'Proxima Centauri',
  },
  'barnards-star': {
    text: 'No other star crosses our sky as fast. E. E. Barnard measured that in 1916.',
    page: 'Barnard’s Star',
  },
  'luhman-16': {
    text: 'Two brown dwarfs that circle each other once in 26.6 years. Kevin Luhman found them in 2013. Patchy clouds make their light change by more than 20%.',
    page: 'Luhman 16',
  },
  'wise-0855-0714': {
    text: 'The coldest object of its kind that is known: about 276 K, close to the freezing point of water. It weighs 3 to 10 times as much as Jupiter and circles no star.',
    page: 'WISE 0855−0714',
  },
  sirius: {
    text: 'The brightest star of the night. Alvan Graham Clark first saw its partner on 31 January 1862: a white dwarf as small as the Earth and as heavy as the Sun.',
    page: 'Sirius',
  },
  procyon: {
    text: 'Its core is running out of hydrogen, and it has begun to swell. Friedrich Bessel worked out in 1844 that it has a partner. Nobody saw that white dwarf until 1896.',
    page: 'Procyon',
  },
  'luyten-726-8': {
    text: 'Two red dwarfs. In 1952 one of them, UV Ceti, became 75 times brighter within 20 seconds. Stars that flare like this are named after it.',
    page: 'Luyten 726-8',
  },
  'ross-248': {
    text: 'In about 36,000 years this will be the closest star to the Sun. The probe Voyager 2 will pass it at 1.7 light-years a few thousand years later.',
    page: 'Ross 248',
  },
  'g-254-29': {
    text: 'The probe Voyager 1 is on its way in this direction. In about 40,000 years it will pass within 1.6 light-years of this star.',
    page: 'Gliese 445',
  },
  'scholzs-star': {
    text: 'It flew past the Sun some 80,000 years ago, through the cloud of the outermost comets. It is a red dwarf with a brown dwarf at its side.',
    page: 'Scholz’s Star',
  },
  'epsilon-eridani': {
    text: 'A young star with belts of dust. In 1960 Frank Drake pointed a radio telescope at it and at Tau Ceti to listen for signals from others: Project Ozma. He heard none.',
    page: 'Epsilon Eridani',
  },
  'tau-ceti': {
    text: 'It resembles the Sun, but more than ten times as much dust and comets surround it. It was one of the two stars that Project Ozma listened to in 1960.',
    page: 'Tau Ceti',
  },
  '61-cygni': {
    text: 'The first star with a reliably measured distance: Friedrich Bessel, 1838. It is a pair that takes about seven centuries for one orbit.',
    page: '61 Cygni',
  },
  'kapteyns-star': {
    text: 'About 11.5 billion years old, and a visitor: it belongs to the halo of the Milky Way and circles its centre against the traffic.',
    page: 'Kapteyn’s Star',
  },
  'teegardens-star': {
    text: 'So dim that it stayed hidden until 2003, when a team looked through old pictures that had been taken to find asteroids.',
    page: 'Teegarden’s Star',
  },
  'van-maanens-star': {
    text: 'The closest white dwarf without a partner. A spectrum from 1917 shows metals that fell in from wrecked planets, the first trace of planets beyond the Sun. Nobody understood it at the time.',
    page: 'Van Maanen 2',
  },
  '40-eridani': {
    text: 'Three stars. One of them was the first white dwarf to be recognised, in 1910. In Star Trek, the planet Vulcan is here. A planet that was announced here was most likely the star’s own activity.',
    page: '40 Eridani',
  },
  altair: {
    text: 'It turns once in 7.8 hours, so fast that it is more than 20% wider than tall. It was the first star apart from the Sun, not counting giants, whose surface was pictured.',
    page: 'Altair',
  },
  'gj-229': {
    text: 'Its dim companion was one of the first brown dwarfs to be found, in 1995, and the model for all those with methane in their air. In 2024 it turned out to be two, which circle each other in 12.1 days.',
    page: 'Gliese 229',
  },
  vega: {
    text: 'The first star after the Sun to be photographed, in 1850. It turns in 16.3 hours and bulges by 19%. About 12,000 years ago it stood over the north pole, and it will again around the year 14,000.',
    page: 'Vega',
  },
  fomalhaut: {
    text: 'About 440 million years old, with a ring of dust 133 au from the star. A planet that was announced inside it is now thought to be a spreading cloud from a crash.',
    page: 'Fomalhaut',
  },
  'au-microscopii': {
    text: 'Only about 23 million years old. Strong flares go off on it, and clumps race outwards through the disc of dust around it.',
    page: 'AU Microscopii',
  },
  pollux: {
    text: 'The closest red giant. The planet that was announced in 2006 may be a trick of the star’s own magnetism.',
    page: 'Pollux (star)',
  },
  arcturus: {
    text: 'The fourth-brightest star of the night, and a red giant: the likely future of the Sun. In 1933 its light was used to switch on the lamps of the Chicago World’s Fair.',
    page: 'Arcturus',
  },
  capella: {
    text: 'Two yellow giants, closer together than the Earth and the Sun, that circle each other in 104 days. Two red dwarfs keep them company 10,000 au away.',
    page: 'Capella',
  },
  castor: {
    text: 'Six stars that look like one: three pairs, all bound together.',
    page: 'Castor (star)',
  },
  '51-pegasi-b': {
    text: 'The first planet found around a star like the Sun. Michel Mayor and Didier Queloz announced it on 6 October 1995 and received the Nobel Prize for it in 2019.',
    page: '51 Pegasi b',
  },
  '55-cancri-e': {
    text: 'Its day side is hot enough to melt iron, and in 2024 the Webb telescope found signs of air made of carbon monoxide or carbon dioxide.',
    page: '55 Cancri e',
  },
  'trappist-1': {
    text: 'A star hardly larger than Jupiter, with seven rocky planets in step: while one goes round eight times, the next does so five times, and so on through all seven.',
    page: 'TRAPPIST-1',
  },
  'trappist-1-b': {
    text: 'The Webb telescope measured the warmth of its day side: it has very little air, or none.',
    page: 'TRAPPIST-1',
  },
  'trappist-1-c': {
    text: 'The Webb telescope measured its warmth and ruled out thick air like that of Venus.',
    page: 'TRAPPIST-1',
  },
  'trappist-1-e': {
    text: 'The Webb telescope is searching for air here. In 2025 the answer was still open.',
    page: 'TRAPPIST-1',
  },
  'gj-1214-b': {
    text: 'Wrapped in thick haze, which hid its air from telescopes for years.',
    page: 'GJ 1214 b',
  },
  'lhs-1140-b': {
    text: 'Perhaps an ocean world: 9 to 19% of its mass may be water. It has no thick coat of hydrogen.',
    page: 'LHS 1140 b',
  },
  'gj-367-b': {
    text: 'Denser than any planet of the Sun. Like Mercury it is mostly iron, by one half to two thirds. Its year lasts less than eight hours.',
    paper: 'arXiv 2606.18355 (2026)',
  },
  'gj-436-b': {
    text: 'Its star blows its hydrogen away. The gas trails behind the planet like the tail of a comet, for about 14 million km.',
    page: 'Gliese 436 b',
  },
  'lhs-3844-b': {
    text: 'Bare, dark rock without thick air, probably like the lava plains of the Moon.',
    page: 'LHS 3844 b',
  },
};
