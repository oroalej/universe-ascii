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
    text: 'Two brown dwarfs that circle each other once in 26.6 years. Kevin Luhman found them in 2013. The light of one of them sometimes changes by more than 20%, perhaps because of patchy clouds.',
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
    text: 'Its dim companion was one of the first brown dwarfs to be found, confirmed in 1995, and the model for all those with methane in their air. In 2024 it turned out to be two, which circle each other in 12.1 days.',
    page: 'Gliese 229',
  },
  vega: {
    text: 'The first star after the Sun to be photographed, in 1850. It turns in 16.3 hours and bulges by 19%. Around 12,000 BC it was the pole star, and it will be again around the year 14,000.',
    page: 'Vega',
  },
  fomalhaut: {
    text: 'About 440 million years old, with a ring of dust 133 au from the star. A planet that was announced inside it is now thought to be a spreading cloud from a crash.',
    page: 'Fomalhaut',
  },
  'au-microscopii': {
    text: 'Only about 23 million years old. Flares go off on it, and wave-like features race outwards through the disc of dust around it.',
    page: 'AU Microscopii',
  },
  pollux: {
    text: 'The closest red giant. The planet that was announced in 2006 may be a trick of the star’s own magnetism.',
    page: 'Pollux (star)',
  },
  arcturus: {
    text: 'The fourth-brightest star of the night, and a red giant about as heavy as the Sun. In 1933 its light was used to switch on the lamps of the Chicago World’s Fair.',
    page: 'Arcturus',
  },
  capella: {
    text: 'Two yellow giants, closer together than the Earth and the Sun, that circle each other in 104 days. Two red dwarfs keep them company 10,000 au away.',
    page: 'Capella',
  },
  castor: {
    text: 'Six stars that look like one to the naked eye: three pairs. The third pair is believed to circle the other two.',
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
    text: 'A star hardly larger than Jupiter, with seven planets that move in step: while the innermost goes round eight times, the next does so five times, and so on through all seven.',
    page: 'TRAPPIST-1',
  },
  'trappist-1-b': {
    text: 'The Webb telescope measured the warmth of its day side: it has very little air, or none.',
    page: 'TRAPPIST-1',
  },
  'trappist-1-c': {
    text: 'The Webb telescope measured its warmth and ruled out air like that of Venus.',
    page: 'TRAPPIST-1',
  },
  'trappist-1-e': {
    text: 'The Webb telescope is searching for air here. In 2025 the answer was still open.',
    page: 'TRAPPIST-1',
  },
  'gj-1214-b': {
    text: 'A thick layer of clouds seems to hide most of its air. In newer measurements there are signs of carbon dioxide.',
    page: 'GJ 1214 b',
  },
  'lhs-1140-b': {
    text: 'Perhaps an ocean world: 9 to 19% of its mass may be water. The Webb telescope ruled out air that is rich in hydrogen.',
    page: 'LHS 1140 b',
  },
  'gj-367-b': {
    text: 'Probably denser than any planet of the Sun. About 50 to 70% of it is iron, much like Mercury. Its year lasts less than eight hours.',
    paper: 'arXiv 2606.18355 (2026)',
  },
  'gj-436-b': {
    text: 'Its star blows its hydrogen away. The gas trails behind the planet like the tail of a comet, for about 14 million km.',
    page: 'Gliese 436 b',
  },
  'lhs-3844-b': {
    text: 'Dark rock without thick air, probably basalt. Its surface seems to resemble that of the Moon or Mercury.',
    page: 'LHS 3844 b',
  },
  'wolf-359': {
    text: 'Flares go off on it all the time: the Hubble telescope counted 32 within two hours. Star Trek fans know it from a battle that was lost here.',
    page: 'Wolf 359',
  },
  'lalande-21185': {
    text: 'In 1858 it was the second-closest star that anybody knew. Planets were announced here in 1951 and in 1996, but neither claim held up. One that was proposed in 2019 was confirmed in 2020.',
    page: 'Lalande 21185',
  },
  'ross-154': {
    text: 'A red dwarf with a large flare about every two days. In about 157,000 years it will come within 6.4 light-years of the Sun.',
    page: 'Ross 154',
  },
  'ross-128': {
    text: 'In 2017 the Arecibo telescope picked up strange radio signals from this direction. They most likely came from satellites of our own. Later that year a planet about as large as the Earth was confirmed here.',
    page: 'Ross 128',
  },
  'lacaille-9352': {
    text: 'Only three stars are known to cross our sky faster. It was the first red dwarf whose width on the sky was measured: it is about half as wide as the Sun.',
    page: 'Lacaille 9352',
  },
  'ez-aquarii': {
    text: 'Three red dwarfs. Two of them circle each other in less than four days, and the third goes around both in a little over two years.',
    page: 'EZ Aquarii',
  },
  'struve-2398-a': {
    text: 'One of two red dwarfs that take many centuries to circle each other. In 2026 faint radio waves were found coming from this one. A planet close to it may cause them.',
    page: 'Struve 2398',
  },
  'struve-2398-b': {
    text: 'The smaller one of two red dwarfs that take many centuries to circle each other. Both of them have planets.',
    page: 'Struve 2398',
  },
  'groombridge-34': {
    text: 'Two red dwarfs that circle each other once in about 1,065 years. Number 34 in a catalogue of stars that Stephen Groombridge made. It was printed in 1838, after his death.',
    page: 'Groombridge 34',
  },
  'dx-cancri': {
    text: 'The closest star in the constellation Cancer, and far too dim for the naked eye. It can flare up to five times its usual brightness.',
    page: 'DX Cancri',
  },
  'epsilon-indi': {
    text: 'In 2024 a picture by the Webb telescope showed its giant planet. Far outside, two brown dwarfs circle each other and the star.',
    page: 'Epsilon Indi',
  },
  'gj-1061': {
    text: 'People thought it was 25 light-years away. A team measured it properly in 1997, and it moved to 12: one of our closest neighbours. No flares are known on it, so its planets have a better chance of keeping any air.',
    page: 'GJ 1061',
  },
  'yz-ceti': {
    text: 'The star Tau Ceti is only about 1.6 light-years away from it. Radio bursts from here may be a sign that its innermost planet has a magnetic field.',
    page: 'YZ Ceti',
  },
  'luytens-star': {
    text: 'In 2017 and 2018 an antenna in Norway sent signals here, with 33 short pieces of music among them. An answer could be here in 2042 at the earliest. Some 600 years ago the star passed Procyon at 1.1 light-years.',
    page: 'Luyten’s Star',
  },
  'eta-cassiopeiae': {
    text: 'A yellow star much like the Sun and a dimmer, orange one. William Herschel saw in 1779 that there are two. They take 472 years for one orbit.',
    page: 'Eta Cassiopeiae',
  },
  'delta-pavonis': {
    text: 'The closest star like the Sun that stands alone. In 2003 it was named the best of the 100 nearest of its type to listen to for signals from others. It will become a red giant relatively soon.',
    page: 'Delta Pavonis',
  },
  'beta-hydri': {
    text: 'What the Sun may look like in the far future: older, almost twice as wide and three times as bright. Around 150 BC it was the pole star of the south.',
    page: 'Beta Hydri',
  },
  'pi3-orionis': {
    text: 'The brightest star in the shield that Orion holds up. It is a little larger and hotter than the Sun. Its name, Tabit, is Arabic for “the one that endures”.',
    page: 'Pi3 Orionis',
  },
  'chi-draconis': {
    text: 'Two stars, one a little larger than the Sun and one smaller, that circle each other in 281 days. The larger one holds only a third as much iron as the Sun.',
    page: 'Chi Draconis',
  },
  'mu-herculis': {
    text: 'Four stars: an ageing yellow one with a red dwarf at its side, and two more that circle each other in 43 years. The main one is some 8 billion years old.',
    page: 'Mu Herculis',
  },
  'delta-eridani': {
    text: 'Its core has run out of hydrogen, and it is about to become a giant. Its name, Rana, is Latin for “frog”. It probably got it by mistake, from another star.',
    page: 'Delta Eridani',
  },
  denebola: {
    text: 'The tail of the Lion: that is what its Arabic name means. It is less than 400 million years old and spins so fast that it bulges in the middle. A disc of cold dust surrounds it.',
    page: 'Denebola',
  },
  muphrid: {
    text: 'Its closest neighbour is Arcturus, only 3.2 light-years away. From here Arcturus would shine brighter than Venus does in our sky.',
    page: 'Eta Boötis',
  },
  errai: {
    text: 'It will be our next pole star: closer to the pole than Polaris from about the year 3157, and closest around 4094. Signs of its planet were seen as early as 1988, and confirmed in 2002.',
    page: 'Gamma Cephei',
  },
  rasalhague: {
    text: 'It turns once in about 14.5 hours, at 88.5% of the speed at which it would fly apart. That makes it 20% wider than tall, and some 1,800 degrees hotter at the poles than at the equator.',
    page: 'Alpha Ophiuchi',
  },
  alderamin: {
    text: 'Around the year 7500 it will be the pole star. It turns once in 12 hours, while the Sun needs almost a month, and that has pressed it flat.',
    page: 'Alpha Cephei',
  },
  'gj-876': {
    text: 'Three of its planets keep time like the moons of Jupiter: while the outer one goes round once, the next does so twice and the inner one four times. Before that, only moons of Jupiter were known to do this.',
    page: 'Gliese 876',
  },
  'gj-581': {
    text: 'Two planets were announced where water could be liquid. One has been refuted and the other is heavily disputed: the signals seem to come from the star itself. A message that was sent here in 2008 arrives in 2029.',
    page: 'Gliese 581',
  },
  'gj-667': {
    text: 'A red dwarf with two brighter, orange stars in its sky, which circle each other in 42 years. Up to seven planets were once claimed here. Two are sure.',
    page: 'Gliese 667',
  },
  'gj-436': {
    text: 'A red dwarf less than half as wide as the Sun, too faint for the naked eye. The gas that its planet loses trails behind it like the tail of a comet.',
    page: 'Gliese 436',
  },
  '55-cancri': {
    text: 'The first star known to have four planets, in 2004, and the first with five, in 2007. Its official name is Copernicus. A radio message from the Earth, sent in 2003, arrives in 2044.',
    page: '55 Cancri',
  },
  'rho1-cancri-b': {
    text: 'The small companion of 55 Cancri, about 1,065 au from it. Both of them have planets.',
    page: '55 Cancri',
  },
  '51-pegasi': {
    text: 'The star that changed everything: its planet, announced in 1995, was the first one found around a star like the Sun. Its official name is Helvetios, after a people of ancient Switzerland.',
    page: '51 Pegasi',
  },
  'tau-bootis': {
    text: 'The first star after the Sun that was seen to swap its magnetic poles. Its activity rises and falls in 122 days, much faster than that of the Sun. Its planet has six times the mass of Jupiter.',
    page: 'Tau Boötis',
  },
  'upsilon-andromedae': {
    text: 'The first ordinary star that was found to have several planets, in 1999. You can see it with the naked eye. Its official name, Titawin, comes from the Berber name of the city of Tétouan in Morocco.',
    page: 'Upsilon Andromedae',
  },
  '47-ursae-majoris': {
    text: 'A star like the Sun, with giant planets on wide orbits. Two radio messages are on their way here. The first, the Teen Age Message of 2001, arrives in 2047.',
    page: '47 Ursae Majoris',
  },
  'coconuts-2': {
    text: 'Its planet is 7,500 au away, 250 times as far as Neptune is from the Sun, and takes about a million years for one orbit. It was first taken for a brown dwarf without a star.',
    page: 'COCONUTS-2b',
  },
  'hd-219134': {
    text: 'You can just see this star with the naked eye. It has at least five planets, and two of them, both rock, pass in front of it.',
    page: 'HD 219134',
  },
  '61-virginis': {
    text: 'Almost as wide as the Sun, but older. Three planets circle it closer in than Venus would, and there seem to be at least ten times as many comets here as in our Kuiper belt.',
    page: '61 Virginis',
  },
  'hd-69830': {
    text: 'A belt of asteroids may lie here, twenty times as heavy as ours. Its dust would make the glow in the night sky of a planet a thousand times brighter than the one we see.',
    page: 'HD 69830',
  },
  'mu-arae': {
    text: 'The star is called Cervantes, and its planets are Quijote, Dulcinea, Rocinante and Sancho. One of them, found in 2004, was the first “hot Neptune”: about as heavy as Uranus, with a year of less than ten days.',
    page: 'Mu Arae',
  },
  'l-98-59': {
    text: 'Five planets. The innermost has only half the mass of the Earth. The Webb telescope found signs of sulphur gases at two of them, which may come from volcanoes.',
    page: 'L 98-59',
  },
  'gj-1132': {
    text: 'Its inner planet is rock and only a little larger than the Earth, but gets 19 times as much light. Astronomers still argue about whether it has air.',
    page: 'Gliese 1132',
  },
  'lhs-475': {
    text: 'Its planet was the first one that the Webb telescope confirmed, in January 2023. It is 99% as wide as the Earth, and its year lasts two days.',
    page: 'LHS 475 b',
  },
  'gliese-12': {
    text: 'Its planet, found in 2024, is about as large as the Earth and Venus. If it had no air and reflected no light, it would be about 42 °C warm there. The Webb telescope may show whether it has kept its air.',
    page: 'Gliese 12',
  },
  'wolf-1061': {
    text: 'Max Wolf put it on a list of fast stars in 1919. Three planets were announced in 2015, from ten years of measurements. The middle one is close to where water could be liquid.',
    page: 'Wolf 1061',
  },
  'gj-86': {
    text: 'The companion of this star is a white dwarf, the rest of a star that was probably once hotter than this one. The giant planet here goes round once in less than 16 days.',
    page: 'Gliese 86',
  },
  'hd-40307': {
    text: 'Three planets heavier than the Earth were announced here at once, in 2008. More were claimed later, and some of them are still in doubt.',
    page: 'HD 40307',
  },
  '82-eridani': {
    text: 'About nine billion years old, twice the age of the Sun. The path of its outer planet is so stretched that it goes in and out of the zone where water could be liquid.',
    page: '82 G. Eridani',
  },
  'gj-1002': {
    text: 'Two planets about as heavy as the Earth circle this small star where water could be liquid. They were found in 2022.',
    page: 'Gliese 1002',
  },
  'ltt-1445': {
    text: 'Three red dwarfs bound to each other. Two planets of the main one are known to pass in front of it, once in 5.4 and once in 3.1 days.',
    page: 'LTT 1445',
  },
  'vhs-j1256-1257': {
    text: 'Two brown dwarfs, and around both a giant with clouds of silicates, the stuff that sand is made of. The Webb telescope saw them in 2022, together with water and methane.',
    page: 'VHS J1256–1257',
  },
  'gj-3512': {
    text: 'Its planet is too large for it: the star has only 250 times the mass of the planet. The Sun has about 1,000 times that of Jupiter. That does not fit the usual ideas of how planets form.',
    page: 'GJ 3512',
  },
  'lhs-3154': {
    text: 'A star with a ninth of the mass of the Sun, and a planet with 13 times that of the Earth. Such a small star should not be able to make one with more than about five.',
    page: 'LHS 3154 b',
  },
  'lhs-1140': {
    text: 'A red dwarf, more than five billion years old. One of its two planets may be covered by an ocean.',
    page: 'LHS 1140',
  },
  'gj-1214': {
    text: 'Its official name is Orkaria, the Maa word for red ochre, proposed by a team from Kenya. Its planet was the first super-Earth around which an atmosphere was found.',
    page: 'Gliese 1214',
  },
  'gj-367': {
    text: 'Named Añañuca, after a wildflower in Chile. Its innermost planet goes round it in less than eight hours, and its day side is about 1,500 °C hot.',
    page: 'GJ 367',
  },
  'lhs-3844': {
    text: 'Its planet was the first one confirmed to always show its star the same side. The names of both are from Costa Rica: the star is a hummingbird, and the planet a butterfly.',
    page: 'LHS 3844 b',
  },
  'gj-357': {
    text: 'A quiet star with few spots, and three planets. The outermost may be in the zone where water could be liquid.',
    page: 'GJ 357',
  },
  'gj-486': {
    text: 'The Webb telescope found water vapour here in 2023, but most likely on the star and not on its planet. Their names are Basque: Gar, the flame, and Su, the fire.',
    page: 'Gliese 486',
  },
  'gj-1151': {
    text: 'In 2020 radio waves gave away that something may stir up the magnetic field of this star. It could be a planet about the size of the Earth, but none has been confirmed there. The known one is much further out.',
    page: 'Gliese 1151',
  },
  'gj-832': {
    text: 'Its planet is like a small copy of Jupiter in the solar system: about as heavy, on a nearly round path, with a year of ten years. A second planet that was announced turned out to be the star’s own activity.',
    page: 'Gliese 832',
  },
  'ross-458': {
    text: 'Two red dwarfs that circle each other in 13.6 years. Far away from them drifts a companion with only eight times the mass of Jupiter, found in 2010.',
    page: 'Ross 458',
  },
  'nu2-lupi': {
    text: 'About 12 billion years old, more than twice the age of the Sun. All three of its planets pass in front of it.',
    page: 'Nu2 Lupi',
  },
  'lambda-serpentis': {
    text: 'You can see it with the naked eye, and it is on its way here: in about 166,000 years it will pass the Sun at 7.4 light-years.',
    page: 'Lambda Serpentis',
  },
  'gj-338': {
    text: 'Two stars almost alike, on an orbit that takes about 975 years. Friedrich Struve saw in 1821 that there are two.',
    page: 'Gliese 338',
  },
  'eq-pegasi': {
    text: 'Two red dwarfs that circle each other in 229 years. Both flare. The planet was found in 2022 with radio telescopes, by the way it makes the star sway.',
    page: 'EQ Pegasi',
  },
};
