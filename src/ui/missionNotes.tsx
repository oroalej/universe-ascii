import type { ReactNode } from 'react';
import type { MissionId } from '@/core/missions/index.ts';
import type { Fact } from '@/ui/Facts.tsx';
import { starshipNotes } from '@/ui/starshipNotes.tsx';

export interface MissionNotes {
  craft: readonly { name: string; text: string; facts: readonly Fact[] }[];
  /** What was measured, what was worked out and what was made up. */
  real: ReactNode;
  sources: readonly string[];
}

const GROUND =
  'Small craters, rocks and stains on the ground are made up where nothing is said about them, because the maps in this app show nothing that small.';
const WEATHER =
  'Clouds, waves and the wind that carries the smoke are made up as well. Smoke, steam and splashes are drawn after pictures and films: how each billow rolls and each drop flies is not a record. The light of the sky is worked out.';
const FLAMES =
  'Flames are brighter than they were, and some fuels burn with hardly any light at all.';

/** For the replay of each mission: its craft, and how close the film is to what happened. */
export const missionNotes: Readonly<Record<MissionId, MissionNotes>> = {
  'apollo-11': {
    craft: [
      {
        name: 'Saturn V',
        text: 'Three stages on top of each other. Each one falls away when it is empty, and only the tip comes back.',
        facts: [
          ['Height', '111 m'],
          ['Diameter', '10 m'],
          ['Mass', 'about 2.8 to 3 million kg'],
          ['Push of the first stage', '33 million N'],
        ],
      },
      {
        name: 'Columbia',
        text: 'The ship in which the crew flies to the Moon and back. Only the cone in front, 3.5 m high, returns to the Earth.',
        facts: [
          ['Length', '11 m'],
          ['Diameter', '3.9 m'],
          ['Mass', 'up to 28,800 kg'],
        ],
      },
      {
        name: 'Eagle',
        text: 'The lander for two. Its lower half stays on the Moon and is the launch pad for the upper half.',
        facts: [
          ['Width across the legs', '9.4 m'],
          ['Mass', 'about 15,200 kg'],
        ],
      },
      {
        name: 'Left on the Moon',
        text: 'The solar wind foil went home with the crew. The seismometer, the mirror and the TV camera are still there. Aldrin reported that the blast of the upper half blew the flag over, and pictures from orbit show no flag.',
        facts: [
          ['Mirror', '100 prisms, in a square of 45 cm'],
          ['From Eagle to the mirror', '22 m'],
          ['From Eagle to the seismometer', '28 m'],
          ['From Eagle to the flag', '8.2 m'],
        ],
      },
    ],
    real: (
      <>
        <p>
          <strong>Measured:</strong> the positions and speeds that NASA wrote down for the climb,
          the orbits, the burns and the return, and the heights that Buzz Aldrin read out loud in
          the last two minutes of the landing. On the Moon, the places of Eagle, the seismometer and
          the mirror, and the times at which each thing was done.
        </p>
        <p>
          <strong>Worked out:</strong> everything in between, with the pull of the Earth, the Moon
          and the Sun. To meet the next measured point, the path needed a push of up to 57 m/s that
          the ship did not make. The moment and the place of each landmark are those of NASA. The
          way through the air follows from the weight, the drag and the lift of the capsule.
        </p>
        <p>
          <strong>Made up:</strong> which way the ships were turned at each moment, how the empty
          stages tumble away, and how Columbia turns around to fetch Eagle. They follow what the
          crew did, but not a record of it. So is how dense the dust under Eagle looks, and each
          step and reach of the two men in between. {FLAMES}
        </p>
        <p>
          <strong>Estimated:</strong> the ways that Armstrong and Aldrin walked, their footprints,
          the cable, the side of Eagle on which the flag and the foil stood, and the moment at which
          the flag fell. The TV camera is where its distances from Eagle and the mirror meet. In the
          Pacific, the steps of the recovery have their real times, and where swimmers, rafts and
          helicopters were in between is estimated.
        </p>
        <p>
          The coast, the launch pad and what stands around it are real, and what grows there is a
          sketch. West, Little West and Double crater next to Eagle have their measured places and
          sizes. {GROUND} {WEATHER}
        </p>
      </>
    ),
    sources: [
      'Times, positions and speeds: NASA SP-4029, Orloff, “Apollo by the Numbers”',
      'Last minutes of the landing: NASA, Apollo 11 Lunar Surface Journal, “The First Lunar Landing”',
      'Places on the Moon: LROC, “Coordinates of Lunar Anthropogenic Targets”, 2016; Wagner et al., “Revised coordinates for Apollo hardware”; TV camera: Apollo 11 Lunar Surface Journal, “Apollo 11 Photogrammetry”',
      'Flag, mirror and foil: Wikipedia, “Lunar Flag Assembly”, “Laser Ranging Retroreflector” and “Solar Wind Composition Experiment”',
      'Shape of Eagle: NASA, Apollo News Reference, “Lunar Module”; its legs: NASA TN D-6850; suits: Apollo 11 Lunar Surface Journal, “Buzz Aldrin’s Apollo 11 suit” and “Portable Life Support System”; Wikipedia, “Primary life support system”',
      'Dust under Eagle: what Armstrong and Aldrin said, in the Lunar Surface Journal; its angle of 2.6 degrees: Immer et al., “Apollo video photogrammetry estimation of plume impingement effects”',
      'Orbits of the third stage and of Eagle: Adamo, “Apollo 11 trajectory”; Meador 2021, Planetary and Space Science 205',
      'Events: NASA, “Apollo 11 Mission Overview”; docking and landing: NASA TN D-6846',
      'Sizes: Wikipedia, “Saturn V”, “Apollo command and service module”, “Apollo Lunar Module” and “Mobile launcher platform”; launch platform: apollomaniacs.com',
      'Launch site: NASA SP-4204, “Moonport”; NASA, “Launch Complex 39, Pads A and B”; apollomaniacs.com. Coast: Natural Earth, 1:10 million',
      'Way through the air: its lift, its hardest braking and its times: NASA SP-4029; parachutes: Apollo 11 Lunar Surface Journal, “Earth Landing Subsystem”; air: U.S. Standard Atmosphere 1976',
      'Pickup: Naval History and Heritage Command, “Apollo 11: The Navy’s Role in the Recovery Operation”; NASA TN D-7081; Wikipedia, “Helicopter 66” and “Sikorsky SH-3 Sea King”',
      'Craters and boulders next to Eagle: NASA SP-214, chapter 3; Wikipedia, “West (lunar crater)”; Apollo 11 Lunar Surface Journal, “Apollo 11 Photogrammetry”',
      'Light of the sky: Bruneton and Neyret 2008, “Precomputed Atmospheric Scattering”',
    ],
  },
  cassini: {
    craft: [
      {
        name: 'Cassini',
        text: 'The dish in front talks to the Earth, and is the shield when Cassini flies through dust.',
        facts: [
          ['Height', 'about 6.8 m'],
          ['Width', '4 m'],
          ['Mass at launch', '5,712 kg, with Huygens'],
          ['Main engine', '490 N, and a spare one'],
        ],
      },
      {
        name: 'Huygens',
        text: 'The lander of the European Space Agency, behind a heat shield 2.7 m wide.',
        facts: [
          ['Main parachute', '8.3 m wide'],
          ['Way down', '2 h 28 min'],
        ],
      },
    ],
    real: (
      <>
        <p>
          <strong>Measured:</strong> the path of Cassini, from JPL Horizons. Positions that were
          left out as a test are met to 30 km between the planets and 16 km around Saturn. The path
          begins 1.3 hours after the launch, because nothing is published from before that.
        </p>
        <p>
          <strong>Worked out:</strong> the way of Huygens, from the moment it was let go to the
          place and the time of its landing. Its fall goes through the published heights and times,
          straight down, without the wind.
        </p>
        <p>
          <strong>Predicted:</strong> how Cassini burned up. Its last signal came from about 1,900
          km above the clouds, and nobody saw what happened then. The heights at which the dish, the
          frame and the tanks give way are those that its thermal engineer had worked out before.
          How each piece tumbles, drifts and glows is made up, and so is the way after the last
          signal, on which nothing slows it down here.
        </p>
        <p>
          <strong>Made up:</strong> which way Cassini was turned at each moment. It points its dish
          at the Earth, or ahead through the plane of the rings, as it mostly did. The hills and
          rivers on Titan have the size and the shape of those on the pictures of Huygens, but not
          their exact places. The pebbles are as large as on its own picture, and where they and the
          parachute lie is made up, like the small streaks in the clouds of Saturn. {FLAMES}{' '}
          {GROUND}
        </p>
      </>
    ),
    sources: [
      'Path: NASA/JPL Horizons, target -82',
      'Events: NASA/JPL, “Cassini quick facts”, “Saturn arrival: a guide”, “Cassini: by the numbers” and the press releases on Jupiter, Enceladus, the Grand Finale and the end of the mission',
      'Huygens leaves: ESA, “Huygens Probe Separation and Coast Phase”',
      'Fall to Titan: Lebreton et al. 2005, Nature 438, 758; planned height of the last parachute, and its size: Kazeminejad 2005, thesis, TU Wien',
      'First flight between Saturn and its rings: NASA/JPL, “NASA spacecraft dives between Saturn and its rings”, 27 April 2017',
      'Last minutes: NASA/JPL, “Reconstructing Cassini’s plunge into Saturn”, 2017. Break-up: B. Lieberman, “Cassini’s last moments, in gory detail”, Air & Space Magazine, 2017, with the model of Brett Pugh',
      'Pebbles: ESA, “First colour view of Titan’s surface”. Hills and rivers: Soderblom et al. 2007, Planetary and Space Science 55, 2015; ESA, “Revealing Titan’s rugged surface”. Haze: Tomasko et al. 2005, Nature 438, 765',
      'Sizes and first pass of Titan: Wikipedia, “Cassini–Huygens” and “GPHS-RTG”; ESA, “Cassini spacecraft”',
    ],
  },
  rosetta: {
    craft: [
      {
        name: 'Rosetta',
        text: 'The first mission beyond the main asteroid belt to rely only on solar cells, which takes very long wings.',
        facts: [
          ['Body', '2.8 × 2.1 × 2 m'],
          ['Wings', '32 m from tip to tip, 64 m²'],
          ['Mass at launch', 'about 3,000 kg, with Philae'],
        ],
      },
      {
        name: 'Philae',
        text: 'The lander, on three legs and covered with solar cells.',
        facts: [['Mass', '100 kg']],
      },
      {
        name: 'Šteins and Lutetia',
        text: 'Two asteroids that Rosetta passed on its way. No craft had been close to one of the kind of Šteins before, and it may be a loose heap of rubble. The craters of Šteins are named after gemstones, and those of Lutetia after cities of its time, when it was the Roman name of Paris.',
        facts: [
          ['Šteins', '6.7 × 5.8 × 4.5 km, turns in 6 h'],
          ['Lutetia', '121 × 101 × 75 km, turns in 8.2 h'],
        ],
      },
    ],
    real: (
      <>
        <p>
          <strong>Measured:</strong> the path of Rosetta, from JPL Horizons. Positions that were
          left out as a test are met to 131 km between the planets, and to 0.4 km at the comet. The
          path begins 2.2 hours after the launch. The shape of the comet was measured by Rosetta
          itself.
        </p>
        <p>
          <strong>The two asteroids:</strong> their sizes, their spin and the places of their
          craters with names were measured, and so were time, distance and speed of each pass. You
          look at them from the same side as Rosetta, only from much closer. Their flat sides, hills
          and small craters are drawn after its pictures.
        </p>
        <p>
          <strong>Worked out:</strong> the way of Philae down to its first landing. Nobody knows all
          of the way from there: it touched the ground two more times, and here it makes one long
          leap to the place where it was found.
        </p>
        <p>
          <strong>Made up:</strong> which way the craft were turned at each moment. Rosetta points
          its cameras at the comet and its wings at the Sun, as it mostly did. Jets of dust did rise
          from the day side of the comet, but from which places, and how bright, is made up. The
          rocks around Philae and at Sais are sketches after pictures. {GROUND}
        </p>
      </>
    ),
    sources: [
      'Path: NASA/JPL Horizons, target -226',
      'Events: ESA, “Rosetta successfully swings by Mars”, “Rosetta triumphs at asteroid Lutetia”, “Sleeping beauty wakes up”, “Rosetta arrives at comet destination”, “Three touchdowns”, “Rosetta’s big day in the Sun”, “Philae found” and “Mission complete”',
      'Philae: Boehnhardt et al. 2017, Phil. Trans. R. Soc. A 375, 20160248; ESA, “Landing on a comet” and “Reconstructing Philae’s trajectory”',
      'Šteins: Lamy et al. 2010, EPSC2010-204; ESA, “Encounter of a different kind”, “OSIRIS unveils asteroid Šteins”, “Gemstones on diamond-like Šteins” and Rosetta status report 104',
      'Lutetia: Sierks et al. 2011, Science 334, 487, as quoted by Wikipedia, “21 Lutetia”; ESA, “Map of Lutetia”',
      'Spin and craters of both: IAU Working Group on Cartographic Coordinates and Rotational Elements, report of 2015; IAU Gazetteer of Planetary Nomenclature',
      'Rocks of the comet: Pajola et al. 2015, Astronomy & Astrophysics 583, A37; Lucchetti et al. 2016, Astronomy & Astrophysics 585, L1; ESA, “Philae found!”',
      'Jets and the speed of their dust: Max Planck Institute for Solar System Research, 20 April 2015',
      'Sizes, and what is on which side: ESA, “Rosetta factsheet” and “The Rosetta orbiter”; NASA Planetary Data System, description of the Rosetta orbiter; Wikipedia, “Rosetta (spacecraft)”',
    ],
  },
  'artemis-2': {
    craft: [
      {
        name: 'Space Launch System',
        text: 'An orange core stage with four engines that had flown on Space Shuttles, and two boosters with solid fuel. The boosters give three quarters of the push at the start.',
        facts: [
          ['Height', '98 m'],
          ['Core stage', '8.4 m wide, 65 m high'],
          ['Mass', 'about 2.6 million kg'],
          ['Push at the start', '39 million N'],
        ],
      },
      {
        name: 'Orion, called Integrity',
        text: 'A capsule for four from the USA, and behind it the service module of the European Space Agency with engine, air, water and four solar wings. Only the capsule comes back.',
        facts: [
          ['Capsule', '5 m wide, 3.3 m high'],
          ['Wings', '19 m from tip to tip'],
          ['Main engine', '26.7 kN'],
          ['Parachutes', 'two of 7 m, and three of 35 m'],
        ],
      },
    ],
    real: (
      <>
        <p>
          <strong>Measured:</strong> the path from three and a half hours after the launch until
          shortly before the air of the Earth, from JPL Horizons. The app has 82 of its positions,
          and works out the way in between with the pull of the Earth, the Moon and the Sun. The
          Earth sets behind the Moon, and rises again, within a minute of the times that NASA wrote
          down.
        </p>
        <p>
          <strong>Worked out:</strong> the climb and the first orbits, from heights, speeds and
          times that NASA published, and the way back through the air, from the weight, the drag and
          the lift of the capsule. How far the upper stage is from Orion while the crew flies by
          hand follows the plan for that flight, and the moments in between are estimated.
        </p>
        <p>
          <strong>Made up:</strong> which way the ships were turned at each moment, how boosters,
          covers and stages tumble away, and where boats, divers and helicopters were. The launch
          tower, the pad and the ship are sketches with their real sizes. The glow around the dark
          Moon during the eclipse is real, but brighter here than it was. {FLAMES}
        </p>
        <p>
          The coast around the launch pad is real, and what grows on it is a sketch. {GROUND}{' '}
          {WEATHER}
        </p>
      </>
    ),
    sources: [
      'Path: NASA/JPL Horizons, target -1024',
      'Launch and climb: NASA, IAC-26-111000 (NTRS 20260008921); NASA, “SLS Reference Guide for Artemis II”, 2025, and “Artemis I Reference Guide”, 2022',
      'Plan of the flight: NASA, “Artemis II Press Kit”, 2026. Flying by hand: NASA, “Key test drive of Orion on Artemis II”; Astronomy magazine',
      'Behind the Moon, eclipse and course corrections: NASA, Artemis blog, April 2026; Scientific American; Wikipedia, “Artemis II”',
      'Return: Astronomy magazine, “As it happened: Artemis 2 splashes down”; NASA, “Splashdown 101” and “Tests ensure Orion spacecraft is upright”; lift of the capsule: NTRS 20160011319; air: U.S. Standard Atmosphere 1976',
      'Orion: NASA, “Orion components”; Wikipedia, “Orion (spacecraft)” and “European Service Module”',
      'Launch pad 39B: NASA, “Launch Complex 39B”, “Mobile Launcher 1” and “Mobile launcher umbilicals”; Wikipedia, “Launch Complex 39B”',
      'Glow during the eclipse: The Planetary Society, “Solar eclipse from Orion”',
      'Light of the sky: Bruneton and Neyret 2008, “Precomputed Atmospheric Scattering”. Coast: Natural Earth, 1:10 million',
      'Ships and helicopters: Wikipedia, “USS John P. Murtha” and “Sikorsky SH-60 Seahawk”',
    ],
  },
  ...starshipNotes,
};
