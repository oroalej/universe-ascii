import type { ReactNode } from 'react';
import { arrivals, CLOSEST } from '@/core/collisions/comet.ts';
import type { CollisionId } from '@/core/collisions/story.ts';
import { Chapter } from '@/ui/Card.tsx';
import { FactList } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

interface Notes {
  kind: string;
  /** Chapters of its own. */
  more: ReactNode;
  real: ReactNode;
  sources: readonly string[];
}

/** What is known about each collision, and what is computed, a sketch or chosen in its story. */
export const COLLISION_NOTES: Readonly<Record<CollisionId, Notes>> = {
  comet: {
    kind: 'Shoemaker-Levy 9, July 1994',
    more: (
      <>
        <Chapter title="What was measured">
          <FactList
            facts={[
              ['Found', '24 March 1993, Palomar'],
              ['Closest pass', '7 July 1992, about 25,000 km above the clouds'],
              ['Speed then', `${format.rough(CLOSEST.speed)} km/s, calculated`],
              ['Pieces that arrived', `${arrivals.length}, from 16 to 22 July 1994`],
              ['Speed at the impacts', 'about 60 km/s'],
              ['Place', 'about 44° south'],
              ['Flash of piece G', '7800 K, about 7500 °C'],
              ['Height of the plumes', 'about 3000 km'],
              ['Dark dust of piece G', 'up to about 13,000 km from the impact'],
              ['Pace of the dark ring', '450 metres per second'],
            ]}
          />
          <p>
            All pieces hit the night side, just behind the edge of Jupiter as seen from the Earth.
            Only the spacecraft Galileo, on its way to Jupiter, looked straight at the places. It
            timed the flashes and measured how hot they were.
          </p>
          <p>
            Telescopes on the Earth saw the plumes rise over the edge. The brightest moment came 10
            to 15 minutes after an impact, in infrared light: the gas fell back and heated the air.
          </p>
          <p>
            Hubble found dark dust, probably rich in sulfur and nitrogen. Telescopes also found
            carbon monoxide, hydrogen cyanide and sulfur. After piece K struck in the south, auroras
            shone in the north, at the other end of the lines of the magnetic field.
          </p>
        </Chapter>
        <Chapter title="How large it was">
          <p>
            No telescope could make out the solid bodies inside the dust. The length of the train
            and the number of pieces fit a loose pile of rubble about 1.5 km wide, with half the
            density of water, that did not turn. Another study argued for 10 km.
          </p>
          <p>
            A pile that is lighter does not gather into clumps, and a denser one leaves one or two
            large pieces. So the string of pearls showed how loosely a comet can be built.
          </p>
        </Chapter>
        <Chapter title="It happened again">
          <p>
            <strong>19 July 2009:</strong> Anthony Wesley, an amateur astronomer in Australia, found
            a new dark mark on Jupiter at 55° south, 4800 km long. The body was probably 0.5 to 1 km
            wide. Whether it was a comet or an asteroid is not settled.
          </p>
          <p>
            <strong>Small flashes:</strong> amateurs have filmed 13 of them on Jupiter from 2010 to
            December 2023, from bodies 5 to 35 metres wide.
          </p>
        </Chapter>
      </>
    ),
    real: (
      <>
        <p>
          Measured: the ways of the pieces, from JPL Horizons. Five of them follow it from October
          1992, all of them from May 1994. Earlier places of the others are worked out from those
          five. The orbit before the break-up follows from them, too. Also measured: when most of
          the pieces hit, the heat and size of the first fireball, the height of the plumes, the
          size and shape of the largest marks, and the pace of the dark ring. The places of the
          impacts were calculated from the orbits (Chodas &amp; Yeomans 1996).
        </p>
        <p>
          Computed for this app: the break-up, as 7407 pieces of rubble that pull on each other and
          collide, on their way past Jupiter. The comet starts 1.5 km wide, with 0.55 times the
          density of water, and nothing glues it together. It breaks into a row of clumps, as it did
          in published computations. Which clump became which piece is not known. After two days the
          view changes to the pieces. Q sheds P late in 1992 and splits in April 1993, as worked out
          by Sekanina 1996.
        </p>
        <p>
          Also computed: the fireball of piece G, as gas that moves in all three directions through
          the air of Jupiter. It gets 2 × 10²⁰ joules, and estimates go from 10¹⁹ to 10²¹. It cools
          about as fast as Galileo measured, and it rises about as high as Hubble saw. The other
          pieces borrow the same fireball. After two and a half minutes the gas only flies and
          falls.
        </p>
        <p>
          An example: the clouds around the place where G hits. No camera saw them from close by.
          They are folded like the clouds that the spacecraft Juno photographs near the poles, with
          towers up to about 50 km high.
        </p>
        <p>
          A sketch: the shape of the comet before it broke, its first tail, the rubble of piece G
          and its glowing trail, the fine streaks in the plumes, how each mark looks in detail, and
          how the winds drew the marks out into a belt. The smaller marks have the measured class of
          size, not their own shape.
        </p>
        <p>
          Chosen: the clouds of dust around the pieces are drawn brighter and, from afar, larger
          than they were, or they would be too faint to see. The heated air is drawn in orange: it
          shone in infrared light, which eyes cannot see. The view gets used to dark and bright, as
          eyes do: the clouds of the night side would be black next to the flash. In the stage with
          six days of strikes the plumes rise slower than the clock runs, or they would last a
          blink. Only strikes that left a mark are shown there.
        </p>
        <p>
          Dates are those at Jupiter. On the Earth everything was seen about 43 minutes later, the
          time that light takes.
        </p>
      </>
    ),
    sources: [
      'Orbit, capture, times and places: Chodas & Yeomans 1996, IAU Colloquium 156, 1',
      'Ways of the pieces: JPL Horizons, D/1993 F2-A to F2-W',
      'Discovery: IAU Circulars 5725 and 5730, March 1993',
      'Loose pile of rubble: Asphaug & Benz 1996, Icarus 121, 225; Movshovitz et al. 2012, ApJ 759, 93',
      'A larger comet: Sekanina 1996, IAU Colloquium 156, 55',
      'Shape of comets, dust of the pieces: NASA, Hubble pictures of the “gang of four”, 1994',
      'Fireball: Chapman 1996, IAU Colloquium 156, 121; Carlson et al. 1997, Icarus 128, 251',
      'Computations of the fireball: Boslough et al. 1995, GRL 22, 1821; Crawford 1996, IAU Colloquium 156; Palotai et al. 2011, ApJ 731, 3',
      'Clouds from close by: NASA, JunoCam pictures, 25 May 2017',
      'Plumes and marks: Hammel 1996, IAU Colloquium 156; Hammel et al. 1995, Science 267, 1288',
      'Falling gas and the crescent: Harrington et al. 2004, in Jupiter, Cambridge University Press; Deming & Harrington 2001, ApJ 561, 468',
      'Infrared light: Nicholson 1996, IAU Colloquium 156',
      'Dark ring: Ingersoll & Kanamori 1995, Nature 374, 706',
      'Gases: Lellouch 1996, IAU Colloquium 156; auroras: Ip 1996, IAU Colloquium 156',
      'Belt and winds: Beebe et al. 1996, IAU Colloquium 156; Sánchez-Lavega et al. 1998, Icarus 131, 341',
      'Water: Cavalié et al. 2013, A&A 553, A21',
      'Search for asteroids: US House of Representatives, Committee on Science, hearing on the threat of near-Earth asteroids, 2002',
      'Impact of 2009: Sánchez-Lavega et al. 2010, ApJL 715, L155; flashes: EPSC2024-202',
    ],
  },
  dart: {
    kind: 'Dimorphos, 26 September 2022',
    more: (
      <>
        <Chapter title="What was measured">
          <FactList
            facts={[
              ['Impact', '26 September 2022, 23:14:24 UTC'],
              ['DART', '579 kg at 6.14 km/s'],
              ['Energy', '11 billion joules, 2.6 tonnes of TNT'],
              ['Dimorphos', 'about 150 metres wide'],
              ['Orbit before', '11 h 55 min 17 s'],
              ['Orbit after', '11 h 22 min 3 s'],
              ['Change of speed', '2.6 mm per second'],
              ['Thrown out', '6 to 64 million kg, by different studies'],
            ]}
          />
          <p>
            <strong>The push:</strong> Dimorphos is about 5 to 7 million times as heavy as DART. But
            the debris that flew off backwards pushed too. Together they pushed 3.6 times as hard as
            DART alone if the asteroid is as dense as was first assumed, and 2.1 times with the
            lower density that was worked out in 2026.
          </p>
          <p>
            <strong>Around the Sun:</strong> even the way of the pair around the Sun has changed. It
            goes slower by 11.7 thousandths of a millimetre per second. That was found in 2026 from
            stars that the asteroids covered.
          </p>
          <p>
            <strong>Danger:</strong> neither asteroid was a threat to the Earth before the test, and
            neither is one after it.
          </p>
        </Chapter>
        <Chapter title="The spacecraft">
          <p>
            <strong>DART:</strong> a box of 1.2 by 1.3 by 1.3 metres. The flat round plate on its
            side is the antenna. The telescope in front, DRACO, has an opening of 21 cm. The ion
            engine at the back was tested for two hours and then not used again.
          </p>
          <p>
            <strong>LICIACube:</strong> built in Italy, 10 by 20 by 30 cm without its solar wings.
            It took 426 pictures as it flew past.
          </p>
          <p>
            <strong>Hera:</strong> ESA’s spacecraft, a cube 1.6 metres wide. Its solar arrays span
            11.5 metres.
          </p>
        </Chapter>
        <Chapter title="What Hera has seen so far">
          <p>
            As of 23 December 2026. Hera arrived in early November. At first it flew 25 to 30 km
            from the pair, and since the middle of December 13 to 25 km. Pictures published on 25
            November showed that the side hit by DART has become a flat crater, “the size of a
            sports stadium”. One text of ESA says that it spans the whole width of the asteroid, one
            of its scientists about 80 percent.
          </p>
          <p>
            In the middle lies a long lump, which may be a boulder. The rest of the ground looks as
            it did in 2022. Hundreds of boulders move around the pair, a few centimetres per second
            fast. Whether they come from the impact is not certain.
          </p>
          <p>
            <strong>Next:</strong> Hera plans to release two small spacecraft, Juventas on 16
            January 2027 and Milani on 30 January. Juventas is meant to land on Dimorphos.
          </p>
        </Chapter>
      </>
    ),
    real: (
      <>
        <p>
          Measured: the ways of DART, LICIACube, Hera and both asteroids, from JPL Horizons, and the
          speed, time and place of the impact. Also the orbit of Dimorphos before and after it, the
          sizes of both asteroids, how many boulders of each size they have, and the direction and
          width of the cone. After 1 November 2026 the way of Hera is the one that was planned.
        </p>
        <p>
          Drawn for this app: the shapes of both asteroids. They have the measured length, width and
          height, the ridge of Didymos, and boulders of the measured numbers and sizes. The hills
          and small craters are made up, and so are the places of most boulders. Atabaque and
          Bodhran next to the impact, and a few others with a name, are where they really are.
          NASA’s own shape models are not used.
        </p>
        <p>
          Computed: how the solar arrays meet the two boulders, from the size of the craft and the
          places of the boulders. How fast the hole opens in the first seconds, and how fast the
          rubble leaves it, follow laws from impacts in laboratories, with numbers for loose rubble
          that were chosen for this impact. The dust of the tail is computed from the push of
          sunlight on grains of different sizes. A short second tail, seen in October 2022, is left
          out: what caused it is still open.
        </p>
        <p>
          A sketch: the first seconds after the impact. No camera was close enough. The light and
          the shape of the vapour, the splinters of the craft, and the streams and clumps of dust
          are examples that fit the measured speeds and the cone. The spacecraft Lucy watched from
          far away and saw no flash, so the real glow may have been much fainter. How the first hole
          became the wide, flat crater is drawn as a smooth change.
        </p>
        <p>
          Not known yet: how deep the crater is, what the lump in it is, and how Dimorphos tumbles.
          Its turning after the impact is an example, and the crater is drawn after the first
          pictures and the words of the team. The boulders around the pair stand at random places.
        </p>
        <p>
          Chosen: the colours of the spacecraft where no picture shows them, and where LICIACube sat
          on DART. From far away the dust is drawn brighter, or it would be too thin to see. The
          last pictures of DART are imitated by the camera. The impact is shown up to 7000 times
          slower than it was. The card says how much. Points of light mark the craft when they are
          too small to see.
        </p>
      </>
    ),
    sources: [
      'Impact, place, boulders and craft: Daly et al. 2023, Nature 616, 443',
      'Push: Cheng et al. 2023, Nature 616, 457; Makadia et al. 2026, Science Advances 12, eaea4259',
      'Orbit before and after: Thomas et al. 2023, Nature 616, 448; Naidu et al. 2024, PSJ 5, 74',
      'Craft and mission: Chabot et al. 2024, PSJ 5, 49; Rivkin et al. 2021, PSJ 2, 173; DART Final Technical Report, NTRS 20230015804',
      'Last hours: Chen et al. 2023, SMART Nav, performance in flight',
      'LICIACube: Dotto et al. 2021, Planet. Space Sci. 199, 105185; Dotto et al. 2024, Nature 627, 505',
      'Cone of debris: Hirabayashi et al. 2025, Nature Communications; Deshapriya et al. 2026, PSJ 7, 4',
      'Hole and speed of the rubble: Housen & Holsapple 2011, Icarus 211, 856, with the numbers of Cheng et al. 2024, PSJ 5, 118',
      'Thrown boulders: Farnham et al. 2025, PSJ; Jewitt et al. 2023, ApJL 952, L12',
      'Hubble and the tail: Li et al. 2023, Nature 616, 452; Moreno et al. 2023, PSJ 4, 138; NOIRLab release 2223',
      'Brightening: Graykowski et al. 2023, Nature 616, 461; Weaver et al. 2024, PSJ 5, 43',
      'Sizes and shapes: Daly et al. 2024, PSJ 5, 24; Richardson et al. 2024, PSJ 5, 182; Barnouin et al. 2024, Nature Communications 15, 6202',
      'Boulders on the ground: Pajola et al. 2024, Nature Communications 15, 6205',
      'Hera: ESA, “The Hera spacecraft”, 25 November, 3, 17 and 21 December 2026; DLR, 25 November 2026; Hera media kit, November 2026',
      'Ways of all of them: JPL Horizons, targets -135, -210, -91, 920065803 and 120065803',
    ],
  },
};
