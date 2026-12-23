import type { BodyNotes } from '@/core/bodies/stories/types.ts';

/** Space stations, space telescopes and probes. */
export const craftNotes: Readonly<Record<string, BodyNotes>> = {
  iss: {
    named: 'For the partners who built it: the USA, Russia, Europe, Japan and Canada',
    stories: [
      [
        'Built in the air',
        'The first module, Zarya, went up in November 1998. By June 2011 astronauts had gone outside more than 159 times to add parts to it.',
      ],
      [
        'Fifteen laps a day',
        'One lap takes about 93 minutes, which makes 15.5 a day. So the Sun comes up 15 or 16 times in 24 hours.',
      ],
      [
        'A full guest book',
        'By August 2025, 290 people from 26 countries had been on board. Someone has been there without a break since 2 November 2000.',
      ],
      [
        'How it will end',
        'It is to be used until the end of 2030. A special spacecraft will then push it down into the ocean.',
      ],
    ],
    pages: ['International Space Station'],
  },
  tiangong: {
    named: '“Heavenly Palace” in Chinese',
    stories: [
      [
        'Three modules with poetic names',
        'Harmony of the Heavens is the core. Quest for the Heavens and Dreaming of the Heavens are the laboratories. The first crew came on 17 June 2021.',
      ],
      [
        'Home on another ship',
        'In November 2025 debris seems to have hit a ship docked there. Its crew came home later than planned, on 14 November, in the ship of the next crew.',
      ],
      [
        'A telescope as a neighbour',
        'Xuntian, planned for 2027, will fly on the same orbit and dock now and then for repairs. The station itself is to grow to six modules.',
      ],
    ],
    pages: ['Tiangong space station', 'Shenzhou 20'],
  },
  hubble: {
    named: 'After the astronomer Edwin Hubble',
    stories: [
      [
        'Two thousandths of a millimetre',
        'By that much the edge of its mirror was too flat, and the first pictures were blurred. In December 1993 astronauts put in optics that made up for it.',
      ],
      [
        'Ten days at one small spot',
        'In December 1995 it looked for ten days at one 24-millionth of the sky, away from the dust of the Milky Way. The picture showed about 3,000 galaxies.',
      ],
      [
        'The universe speeds up',
        'Its pictures of far-off exploding stars helped to show that space grows faster and faster.',
      ],
      [
        'Five visits',
        'Astronauts repaired and improved it five times, the last time in May 2009. It may last until the 2030s. More than 22,000 papers use its data.',
      ],
    ],
    pages: ['Hubble Space Telescope', 'Hubble Deep Field'],
  },
  chandra: {
    named: 'After the astrophysicist Subrahmanyan Chandrasekhar',
    stories: [
      ['A heavy load', 'Nothing heavier was ever launched by a space shuttle.'],
      [
        'A note 57 octaves below middle C',
        'In 2003 it showed ripples in the gas of the Perseus Cluster: sound waves from a giant black hole.',
      ],
      [
        'Its first catch',
        'Its first pictures showed a dot in the middle of the exploded star Cassiopeia A, probably the neutron star that was left.',
      ],
      [
        'Matter you can’t see',
        'In 2006 it watched two clusters of galaxies that had run through each other. The hot gas was slowed down, but the dark matter flew on. That was direct evidence that dark matter exists.',
      ],
    ],
    pages: ['Chandra X-ray Observatory'],
    others: [
      'Pitch of the black hole in Perseus: NASA, 9 September 2003',
      'Dark matter: Chandra X-ray Center, 21 August 2006',
    ],
  },
  'xmm-newton': {
    named: 'After Isaac Newton, as the man who invented spectroscopy',
    stories: [
      [
        'Mirrors like an onion',
        'Each of its three telescopes has 58 mirrors shaped like cylinders, one nested inside the other.',
      ],
      [
        'Lost for a few days',
        'In October 2008 it fell silent. A switch for its radio seemed to have failed. With a large NASA antenna, controllers got it to switch back, and four days later it was in contact again.',
      ],
      ['Old but busy', 'It was paid for two years at first, and is still at work after 27.'],
    ],
    pages: ['XMM-Newton'],
  },
  nustar: {
    named: 'Short for Nuclear Spectroscopic Telescope Array',
    stories: [
      [
        'Dropped from a plane',
        'Its rocket did not start from the ground. An aircraft carried it up and let it go.',
      ],
      [
        'Folded like a tent',
        'Its mast of 10 metres was folded up for the launch and unfolded nine days later. Each of its two sets of mirrors has 133 shells.',
      ],
      [
        'How fast black holes spin',
        'Together with XMM-Newton it measured the spin of a giant black hole. It also mapped radioactive titanium in the exploded star Cassiopeia A, which sits in clumps near the centre.',
      ],
    ],
    pages: ['NuSTAR'],
  },
  spherex: {
    named: 'Short for a long title about the history of the universe, its first light, and ices',
    stories: [
      [
        'All of the sky, four times',
        'In 25 months it is to map everything four times over, with a spectrum of about 450 million galaxies.',
      ],
      [
        'Looking for water',
        'It searches space for ices. One of its aims is to find out where the water of planets comes from.',
      ],
    ],
    pages: ['SPHEREx'],
  },
  sdo: {
    named: 'For what it watches: how the Sun changes',
    stories: [
      [
        'It put out a sundog',
        'On its way up in February 2010 the rocket flew through a thin cloud whose ice crystals made a sundog, a bright spot next to the Sun. That shook the crystals out of line, and the spot was gone.',
      ],
      [
        'A picture every 12 seconds',
        'Each has 4,096 by 4,096 points. That adds up to 1.5 terabytes a day.',
      ],
      ['Its mascot', 'Camilla, a rubber chicken, speaks for the mission.'],
    ],
    pages: ['Solar Dynamics Observatory'],
  },
  integral: {
    named: 'Short for International Gamma-Ray Astrophysics Laboratory',
    stories: [
      [
        'Two seconds that made history',
        'On 17 August 2017 it caught a flash of gamma rays 1.7 seconds after gravitational waves from two colliding neutron stars. It was the first time that such waves were matched with any kind of light.',
      ],
      [
        'A twin body',
        'Its body is a copy of that of the X-ray telescope XMM-Newton. Its science work ended on 28 February 2025.',
      ],
    ],
    pages: ['INTEGRAL', 'GW170817'],
  },
  jwst: {
    named: 'After James Webb, who led NASA from 1961 to 1968',
    stories: [
      [
        '344 ways to fail',
        'It had to be folded up for the launch. A review counted 344 points at which a single failure had no backup. The unfolding was completed on 8 January 2022.',
      ],
      [
        'A golden mirror',
        'It is made of 18 pieces of beryllium with a thin coat of gold, which reflects infrared light.',
      ],
      [
        'Cold enough to see warmth',
        'Five layers of film, each about a tenth of a millimetre thick, keep it in the shade below 50 K. One camera is cooled down to 6 K.',
      ],
      [
        'Close to the beginning',
        'It found the galaxy MoM-z14, whose light left 280 million years after the Big Bang. The launch was so precise that its fuel may last 20 years instead of 10.',
      ],
    ],
    pages: ['James Webb Space Telescope'],
    others: [
      'Unfolding: NASA and ESA, 8 January 2022',
      'MoM-z14: Naidu et al. 2026, OJAp 9, arXiv 2505.11263',
    ],
  },
  roman: {
    named: 'After Nancy Grace Roman, NASA’s first chief of astronomy',
    stories: [
      [
        'A gift from the spies',
        'In 2012 the agency that runs America’s spy satellites gave NASA two telescopes that it no longer needed. Their mirrors are as large and as good as Hubble’s.',
      ],
      [
        'What it is for',
        'It will measure dark energy in three different ways, and find planets whose gravity bends the light of stars behind them.',
      ],
      [
        'Just getting started',
        'The first raw pictures came on 7 December 2026. The first for science are expected in early 2027.',
      ],
    ],
    pages: ['Nancy Grace Roman Space Telescope'],
  },
  euclid: {
    named: 'After the ancient Greek mathematician Euclid',
    stories: [
      [
        'A ring of light',
        'It found that the galaxy NGC 6505 bends the light of another one far behind it into a ring.',
      ],
      [
        'A map in three dimensions',
        'It is to show where up to two billion galaxies are. The first part of its data went online on 12 November 2026.',
      ],
    ],
    pages: ['Euclid (spacecraft)'],
  },
  tess: {
    named: 'Short for Transiting Exoplanet Survey Satellite',
    stories: [
      [
        'Eight thousand candidates',
        'By October 2026 it had found 8,148 possible planets, and 1,008 of them were confirmed. Each made its star a little dimmer when it passed in front.',
      ],
      [
        'An Earth in the right place',
        'TOI-700 d was its first planet about as large as the Earth where water could be liquid.',
      ],
      [
        'Strip by strip',
        'Four cameras watch a strip of 24 by 96 degrees for about a month, then the next one.',
      ],
    ],
    pages: ['Transiting Exoplanet Survey Satellite'],
  },
  soho: {
    named: 'Short for Solar and Heliospheric Observatory',
    stories: [
      [
        'The best comet hunter',
        'It has a disc that covers the Sun, so comets next to it show up. More than 5,000 were found on its pictures, about half of all that are known.',
      ],
      [
        'Lost and saved',
        'In June 1998 wrong commands sent it spinning, and contact was lost. It took until September to bring it back under control. In December its last gyroscope broke, and since February 1999 it can fly without any.',
      ],
      ['Built for two years', 'It has been at work for over 30.'],
    ],
    pages: ['Solar and Heliospheric Observatory'],
  },
  gaia: {
    named: 'First short for a technical name, which was dropped. The name stayed',
    stories: [
      [
        'Black holes that sleep',
        'It finds them because they make a star sway. The three known before were joined by 23 more in the data of December 2026.',
      ],
      [
        'A galaxy that was swallowed',
        'The motions of the stars showed that the Milky Way took in another galaxy about 10 billion years ago.',
      ],
      [
        'Nearly a billion pixels',
        'Its camera had 938 million. It was a hundred times as exact as Hipparcos, which did the same job before. Many distances of stars in this app come from it.',
      ],
    ],
    pages: ['Gaia (spacecraft)'],
    others: [
      'Black holes: ESA, “Gaia’s new data release reveals 23 dormant black holes”, 2 December 2026',
    ],
  },
  kepler: {
    named: 'After Johannes Kepler, who found the laws of the planets’ orbits',
    stories: [
      [
        'Staring at one patch',
        'It watched the brightness of about 150,000 stars without a break, to catch planets passing in front of them.',
      ],
      [
        'At least 50 billion planets',
        'That is how many its team estimated for the Milky Way in 2011. By June 2023, 2,778 planets found by Kepler were confirmed.',
      ],
      [
        'Balanced by sunlight',
        'Two of the four wheels that held it steady broke. Engineers used the pressure of sunlight as a third leg, and it worked on until 2018.',
      ],
      [
        'Goodnight',
        'It ran out of fuel in October 2018. The last command that was sent to it was called “goodnight”.',
      ],
    ],
    pages: ['Kepler space telescope'],
    others: [
      'Help from sunlight: NASA JPL, “NASA’s K2 mission: the Kepler space telescope’s second chance to shine”',
    ],
  },
  spitzer: {
    named: 'After the astronomer Lyman Spitzer, by a public contest',
    stories: [
      ['Seven sisters', 'It found five of the seven planets of TRAPPIST-1.'],
      [
        'First light from other worlds',
        'In 2005 it was one of the first telescopes to catch light from planets of other stars.',
      ],
      [
        'A ring nobody had seen',
        'It discovered a huge, thin ring around Saturn that begins at 128 times the radius of the planet.',
      ],
      [
        'A second life',
        'Its helium ran out in 2009. Two of its cameras worked without it, for more than ten years.',
      ],
    ],
    pages: ['Spitzer Space Telescope'],
  },
  herschel: {
    named: 'After William Herschel, who discovered infrared light',
    stories: [
      [
        'A mirror like a grindstone',
        'It was not glass but silicon carbide. With 3.5 metres it was the largest in space until James Webb.',
      ],
      [
        'Water like ours',
        'It found that the water of comet Hartley 2 has the same share of heavy water as our seas. So comets may have brought much of the Earth’s water.',
      ],
      [
        'Oxygen in space',
        'In 2011 it confirmed that there are molecules of oxygen in space, the kind that we breathe.',
      ],
      [
        'Living on helium',
        'It took along 2,300 litres of liquid helium. When that had boiled away in 2013, the mission was over.',
      ],
    ],
    pages: ['Herschel Space Observatory', '103P/Hartley'],
  },
  planck: {
    named: 'After the physicist Max Planck',
    stories: [
      [
        'Colder than space',
        'Its detectors were cooled to a tenth of a degree above absolute zero. Space itself has 2.7.',
      ],
      [
        'What everything is made of',
        'From the oldest light it worked out the recipe: 68.5% dark energy, 26.6% dark matter, and 4.9% of what we know. The distances in this app rest on it.',
      ],
      ['How old everything is', '13.8 billion years, give or take 40 million.'],
    ],
    pages: ['Planck (spacecraft)', 'Cosmic microwave background'],
  },
  'solar-orbiter': {
    named: 'For what it does: it circles the Sun',
    stories: [
      [
        'The first look at a pole',
        'In March 2025 it took pictures of the Sun’s south pole. They are the first of a solar pole from outside the plane in which the Earth goes around.',
      ],
      [
        'Little fires',
        'Its very first pictures showed tiny flares all over the Sun. They were named campfires.',
      ],
      [
        'Through the tails of two comets',
        'It crossed that of comet ATLAS in 2020 and that of comet Leonard in 2021.',
      ],
    ],
    pages: ['Solar Orbiter'],
    others: ['Campfires: ESA, 16 July 2020'],
  },
  parker: {
    named: 'After Eugene Parker, who predicted the solar wind and saw the launch himself',
    stories: [
      [
        'It touched the Sun',
        'On 28 April 2021 it was the first craft to fly through the corona, the Sun’s outer atmosphere.',
      ],
      [
        'A thin shield',
        'Only 11.4 cm of carbon foam and fibre keep off a heat of about 1,370 °C. In its shade the instruments stay at 29 °C.',
      ],
      [
        'A million names',
        'It carries a memory card with the names of over 1.1 million people. Its mission now runs until 2029.',
      ],
    ],
    pages: ['Parker Solar Probe', 'Eugene Parker'],
  },
  'voyager-1': {
    stories: [
      [
        'The Pale Blue Dot',
        'On 14 February 1990 it turned around for one last picture of the Earth, an idea of Carl Sagan. From 40 au away, our whole world covers less than one pixel.',
      ],
      [
        'A golden record',
        'It carries sounds of surf, thunder and animals, music, 115 pictures, and greetings in 55 languages, for anyone who may find it.',
      ],
      [
        'Repaired from almost a light-day away',
        'In 2023 a memory chip broke, and it sent nothing but nonsense. Engineers moved the program to other places in a computer from the 1970s, and it worked again.',
      ],
      [
        'What is left',
        'In 2026 two of its instruments still worked. Its power may last for simple signals until 2036. In 40,000 years it will pass the star Gliese 445.',
      ],
    ],
    pages: ['Voyager 1', 'Pale Blue Dot', 'Voyager Golden Record'],
  },
  'voyager-2': {
    stories: [
      [
        'Four planets on one trip',
        'It is the only craft that visited all four giant planets. They stand in the right places for that once in about 175 years. It started 16 days before Voyager 1.',
      ],
      [
        'A shout across the solar system',
        'In July 2023 a wrong command turned its antenna away from us. NASA sent a very strong signal, a “shout”, and the probe heard it and turned back.',
      ],
      ['New moons', 'It found ten moons of Uranus and six of Neptune.'],
      [
        'Still listening',
        'Three instruments are still on. In about 42,000 years it will pass the star Ross 248.',
      ],
    ],
    pages: ['Voyager 2'],
    others: ['Line-up of the planets, visits and number of moons: NASA, Voyager pages'],
  },
  'new-horizons': {
    stories: [
      [
        'Its passenger',
        'About 30 grams of the ashes of Clyde Tombaugh are on board. He discovered Pluto in 1930.',
      ],
      [
        'The fastest start',
        'When it was launched in 2006, no craft had ever left the Earth at such a speed. It passed the orbit of the Moon after nine hours.',
      ],
      [
        'Slower than an old modem',
        'From Pluto it could send about 2,000 bits per second. It took 15 months until everything had arrived.',
      ],
      [
        'A snowman',
        'On New Year’s Day 2019 it passed Arrokoth, two balls of ice that touch. No body visited by a probe is further out.',
      ],
    ],
    pages: ['New Horizons', '486958 Arrokoth'],
  },
  ace: {
    named: 'Advanced Composition Explorer',
    stories: [
      [
        'An early warning',
        'A storm in the solar wind reaches it first. What it measures is on the ground within five minutes, up to an hour before the storm gets to us.',
      ],
      [
        'Five years became decades',
        'It was built for five years. In August 2026 it had been at work for 29.',
      ],
      [
        'A compass on each side',
        'The two sensors for the magnetic field sit at the ends of solar panels, 4.2 metres from the middle, away from the electronics.',
      ],
    ],
    pages: ['Advanced Composition Explorer'],
  },
  wind: {
    named: 'After the solar wind, which it measures',
    stories: [
      [
        'Late to its own place',
        'It was meant for L1 from the start, but SOHO and ACE got the place first. Wind took other paths near the Earth and has stayed at L1 since 2004.',
      ],
      [
        'Long arms',
        'Its longest antenna is a pair of wires that measure 100 metres from tip to tip.',
      ],
      [
        'More than 8,500 papers',
        'By the end of 2025 its data had been used in that many publications. On the way it also counted over 100,000 hits by grains of dust.',
      ],
    ],
    pages: ['Wind (spacecraft)'],
  },
  dscovr: {
    named:
      'Deep Space Climate Observatory. At first it was called Triana, after the sailor on Columbus’s ship who saw land first',
    stories: [
      [
        'Years in a box',
        'Vice President Al Gore proposed it in 1998. In 2001 it was put into storage instead of a space shuttle, and only flew in 2015.',
      ],
      [
        'The Earth, all of it',
        'Its camera took a picture of the full sunlit Earth about every two hours, in ten colours.',
      ],
      [
        'Lost and heard again',
        'It fell silent on 16 July 2025. In October 2025 amateurs with the radio telescope of Dwingeloo picked up its signal, and others even received pictures.',
      ],
    ],
    pages: ['Deep Space Climate Observatory'],
  },
  imap: {
    named: 'Interstellar Mapping and Acceleration Probe',
    stories: [
      [
        'Pictures without light',
        'Its three cameras catch atoms. Where the solar wind meets the gas between the stars, fast particles turn into atoms, and some of them fly all the way back to us.',
      ],
      [
        'Always on the air',
        'Between its two weekly calls to Earth it keeps sending the state of the solar wind, about 500 bits a second.',
      ],
      [
        'Three on one rocket',
        'It went up together with the Carruthers observatory and SOLAR-1, a new watch post for solar storms. All three went to L1.',
      ],
    ],
    pages: ['Interstellar Mapping and Acceleration Probe', 'Space Weather Follow On-Lagrange 1'],
  },
  carruthers: {
    named: 'After George Carruthers, a pioneer of ultraviolet astronomy',
    stories: [
      [
        'A camera on the Moon',
        'Carruthers built the ultraviolet camera that the crew of Apollo 16 set up on the Moon in 1972. Among other things it photographed the glow around the Earth.',
      ],
      [
        'A halo of hydrogen',
        'The outermost air is thin hydrogen that glows in the ultraviolet light of the Sun. This glow is the geocorona.',
      ],
    ],
    pages: ['Carruthers Geocorona Observatory', 'Far Ultraviolet Camera/Spectrograph'],
  },
  lucy: {
    named: 'After the fossil Lucy, which was named after a song of the Beatles',
    visits: [
      ['Dinkinesh', '1 November 2023. Its small moon turned out to be two bodies that touch'],
      ['Donaldjohanson', '20 April 2025, 960 km away. It is 8 km long and has two lobes'],
    ],
    stories: [
      [
        'One panel never clicked',
        'Its two round solar panels are 7.3 metres wide. One of them opened to at least 353 of 360 degrees but did not lock. It works well enough like that.',
      ],
      [
        'Home three times',
        'It uses the Earth to change its orbit, in 2022, 2024 and 2030. No other spacecraft comes back to us from the Trojans.',
      ],
      [
        'A message to those who find it',
        'After its work it will go on circling between the two camps of Trojans. It carries a plaque with 20 texts and the places of the planets on the day of its launch.',
      ],
    ],
    pages: ['Lucy (spacecraft)'],
  },
};
