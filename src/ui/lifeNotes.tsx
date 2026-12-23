import type { ReactNode } from 'react';
import type { LifeId } from '@/core/stars/starLife.ts';

/** What is measured, modelled and made up in the story of each star, and who worked it out. */
interface LifeNotes {
  text: ReactNode;
  sources: readonly string[];
}

const TRACKS =
  'Size, light and mass: Hurley, Pols & Tout 2000, MNRAS 315, 543, computed with COSMIC. Warmth of supergiants not below that of type M5: Levesque et al. 2005, ApJ 628, 973';
const NO_STAR =
  'The star is an example, not one in the sky. It is drawn where the Sun is, with the stars of today behind it. The orbits of our planets are only there to show how large it gets.';

/** For every star: what is made up about the plasma around it. */
export const PLASMA_NOTE =
  'The plasma above the surface is a sketch that follows from the age of the star. The story runs far too fast to show single flares, arcs and clouds, so those you see are examples. How many there are and how far they reach follows the published activity of stars of that age and size. Winds are far too thin to be seen like this, and move faster here than in reality.';
const PLASMA_SOURCES = {
  corona:
    'Where a hot corona gives way to a cool wind: Suzuki 2007, ApJ 659, 1592; Linsky & Haisch 1979, ApJL 229, L27. Coronae and flares of all kinds of stars: Güdel 2004, A&A Review 12, 71',
  hot: 'Speed of the wind of hot stars: Vink et al. 2001, A&A 369, 574. X-rays from its clumps: Güdel 2004, A&A Review 12, 71',
  giants:
    'Wind and clouds of red supergiants: Georgy et al. 2013, A&A 559, A69; Dupree et al. 2022, ApJ 936, 18; Humphreys & Jones 2022, AJ 163, 103; no corona: Posson-Brown et al. 2006, arXiv astro-ph/0606387',
};

export const lifeNotes: Readonly<Record<LifeId, LifeNotes>> = {
  sun: {
    text: (
      <>
        <p>
          The future comes from computer models that were fitted to the Sun, and checked against
          stars of every age. Size, light, warmth and mass follow them, and all sizes on screen are
          to scale. Time slows down where a lot happens; the time bar says how fast it goes.
        </p>
        <p>
          Models disagree about how large the first giant gets, from 166 to 256 times the Sun today,
          because nobody knows exactly how much mass it loses. In some of them the Earth just
          escapes. Here it does not, as in the model for the largest giant.
        </p>
        <p>
          Not known: the pattern on the surface, the shape of the last pulses and of the shell of
          gas. They are sketches. Where a planet will be on its orbit cannot be worked out so far
          ahead, so only the orbits are drawn, as today and widened. The stars in the background are
          those of today.
        </p>
      </>
    ),
    sources: [
      'The Sun as a giant, its mass, and the end of the planets: Schröder & Smith 2008, MNRAS 386, 155',
      'Up to 8 billion years: Bahcall, Pinsonneault & Basu 2001, ApJ 555, 990',
      'First swelling and the end of the helium: Sackmann, Boothroyd & Kraemer 1993, ApJ 418, 457, as quoted by R. Pogge, Ohio State University',
      'Course between those points: Hurley, Pols & Tout 2000, MNRAS 315, 543, computed with COSMIC',
      'Length of the late stages: Miller Bertolami 2016, A&A 588, A25',
      'Cooling of the white dwarf: Renedo et al. 2010, ApJ 717, 183',
      'Young Sun: D’Antona & Mazzitelli 1994, as quoted by Wuchterl & Tscharnuter 2003, A&A 398, 1081',
      'Shell of gas: Gesicki, Zijlstra & Miller Bertolami 2018, Nature Astronomy 2, 580',
      'Doubts about the Earth: arXiv 2304.07808. Planets on new orbits: Laskar & Gastineau 2009, Nature 459, 817',
      'Cells on a giant star: Paladini et al. 2018, Nature 553, 310',
      'How X-rays and ultraviolet light fall with age: Ribas et al. 2005, ApJ 622, 680',
      'Flares of young stars: Namekata et al. 2024, ApJ 961, 23; Favata et al. 2005, ApJS 160, 469',
      PLASMA_SOURCES.corona,
      'Solar wind: Vidotto 2021, Living Reviews in Solar Physics 18, 3',
      'Dusty wind of the last giant: Höfner & Olofsson 2018, A&A Review 26, 1',
      'Wind of the bare core: Krtička, Kubát & Krtičková 2020, A&A 635, A173',
      'White dwarfs without a corona: Weisskopf et al. 2007, ApJ 657, 1026',
    ],
  },
  'red-dwarf': {
    text: (
      <>
        <p>
          All of this comes from one computer model, because the universe is far too young for any
          red dwarf to have grown old. Its five published moments are joined up here, and the last
          stage cools by the usual law for white dwarfs. When exactly the star is hottest was worked
          out from the hydrogen it has left.
        </p>
        <p>
          Not known: the pattern on its surface. How red dwarfs calm down after their first four
          billion years is not known either; here they do so like the Sun.{' '}
          {NO_STAR.split(' The orbits')[0]}
        </p>
      </>
    ),
    sources: [
      'The whole life: Laughlin, Bodenheimer & Adams 1997, ApJ 482, 420, for 0.1 solar masses',
      'Cooling at the end: Mestel 1952, MNRAS 112, 583',
      'Age of the universe: Planck Collaboration 2020, A&A 641, A6',
      'Flares of Proxima: Davenport et al. 2016, ApJL 829, L31',
      'How long red dwarfs stay wild: Pass et al. 2025, arXiv 2504.01182',
      PLASMA_SOURCES.corona,
      'White dwarfs without a corona: Weisskopf et al. 2007, ApJ 657, 1026',
    ],
  },
  heavy: {
    text: (
      <>
        <p>
          The life comes from computer models, and the explosion from a real supernova, SN 1999em,
          whose light was followed for months. Sizes are to scale, and time slows down where a lot
          happens. In models, stars from 9 to 15 Suns explode. Between 15 and 22 Suns some do not,
          and leave a black hole instead.
        </p>
        <p>
          Sketched: the pattern on the star, the first hours after the blast breaks through, and the
          threads in the wreckage, which look like those of the Crab Nebula. How far the wreckage
          gets depends on the gas around it. Neutron stars also get a kick and fly off; this one
          stays.
        </p>
        <p>
          The beams are radio waves, which no eye could see, and they turn over a hundred times
          slower here than those of the pulsar in the Crab Nebula. Phobos, a moon of Mars, stands
          next to the neutron star for size.
        </p>
        <p>{NO_STAR}</p>
      </>
    ),
    sources: [
      TRACKS,
      'Mass that is left before the explosion: Ekström et al. 2012, A&A 537, A146',
      'Length of the last fuels: Woosley & Janka 2005, Nature Physics 1, 147',
      'Which stars explode: Sukhbold et al. 2016, ApJ 821, 38',
      'The explosion: Bersten, Benvenuto & Hamuy 2011, ApJ 729, 61; Dessart & Hillier 2006, A&A 447, 691',
      'How long wreckage can be seen: Sarbadhicary et al. 2017, MNRAS 464, 2326',
      'Size of a neutron star: Raaijmakers et al. 2021, ApJL 918, L29',
      PLASMA_SOURCES.hot,
      PLASMA_SOURCES.giants,
      'Ring and jets around the neutron star, after the Crab Nebula: Weisskopf et al. 2000, ApJL 536, L81; Chandra X-ray Center 2002',
      'How it cools: Potekhin et al. 2020, MNRAS 496, 5052; Potekhin 2010, Physics-Uspekhi 53, 1235',
    ],
  },
  heaviest: {
    text: (
      <>
        <p>
          The life comes from computer models. How much gas such a star blows away is uncertain, and
          with it the mass of the black hole: other models leave 12 to 14 Suns instead of 11. Some
          stars this heavy may explode after all. It is also uncertain that they become red
          supergiants: in the Magellanic Clouds, next to our galaxy, hardly any shine brighter than
          about 300,000 Suns.
        </p>
        <p>
          That a star can vanish without a bright explosion is a fair guess, not a certainty. Two
          were seen to fade away, in the galaxies NGC 6946 and Andromeda, but both may have been
          pairs of stars that merged.
        </p>
        <p>
          The black hole gives no light and has nothing around it. The stars and the Milky Way
          behind it are the real sky, made brighter here, and moved by the usual formula for bent
          light, which is only rough right next to the dark disc. That disc looks 2.6 times as wide
          as the hole itself. Phobos, a moon of Mars, stands next to it for size.
        </p>
        <p>{NO_STAR}</p>
      </>
    ),
    sources: [
      TRACKS,
      'Length of the last fuels, and the mass left in another model: Hirschi, Meynet & Maeder 2004, A&A 425, 649',
      'Which stars collapse: Sukhbold et al. 2016, ApJ 821, 38',
      'Stars that vanished: Adams et al. 2017, MNRAS 468, 4968; De et al., arXiv 2410.14778. Doubts: arXiv 2601.05317',
      'How bright red supergiants get: Davies, Crowther & Beasor 2018, MNRAS 478, 3138',
      PLASMA_SOURCES.hot,
      PLASMA_SOURCES.giants,
      'Wind of a bare core: Gräfener et al. 2017, A&A 608, A34',
      'Size of the dark disc: Synge 1966, MNRAS 131, 463',
    ],
  },
};
