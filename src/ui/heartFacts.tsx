import { DISC_TURN, armPaths, GAS_DISC, SHELL, YOUNG } from '@/core/galaxy/miniSpiral.ts';
import { coreClouds, radioThreads, RING, RING_TURN, WIND_LOBES } from '@/core/galaxy/core.ts';
import { TAU } from '@/core/constants.ts';
import { Chapter } from '@/ui/Card.tsx';
import { FactList, Sources } from '@/ui/Facts.tsx';

const LIGHT_YEARS = 3.26156;
/** Parsecs as light-years, with two digits. */
const wide = (pc: number): string => {
  const value = pc * LIGHT_YEARS;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1);
  return (Math.round(value / step) * step).toLocaleString('en-US');
};
const thousands = (years: number): string =>
  (Math.round(years / 1000) * 1000).toLocaleString('en-US');

const CORE_SOURCES = [
  'Shape and speed of the ring: Walker et al. 2025, arXiv 2410.17320',
  'Clouds, their masses and sizes: Battersby et al. 2025, arXiv 2410.17332; which side they are on: Lipman et al. 2026, arXiv 2603.23327',
  'Radio threads: Yusef-Zadeh et al. 2022, ApJL 925, L18; Nord et al. 2004, AJ 128, 1646; Law et al. 2008, ApJS 177, 255',
  'Radio bubbles: Heywood et al. 2019, Nature 573, 235',
  'Old stars: Feldmeier-Krause et al. 2025',
];

/** The ring of gas around the centre, with what is in and around it. */
export function CentralGas() {
  return (
    <>
      <p>
        Dust hides all of this from our eyes, but radio waves and infrared light get through. The
        colours are made up: red is cold gas, violet is hot gas, and light blue are threads that
        shine in radio waves.
      </p>
      <FactList
        facts={[
          ['Ring of gas', `${wide(2 * RING.long)} × ${wide(2 * RING.short)} light-years`],
          ['One lap', `${(TAU / RING_TURN).toFixed(1)} million years`],
          ['Radio bubbles', `${wide(WIND_LOBES.north + WIND_LOBES.south)} light-years tall`],
        ]}
      />
      <Chapter title="What there is to see">
        <p>
          The ring is the thickest gas of the whole Galaxy, and still few stars form in it.
          Sagittarius B2 is its heaviest cloud, and a busy place for new stars. The Brick next to it
          is as dark as its name: 100,000 Suns of gas with hardly a star.
        </p>
        <p>
          The Arches and the Quintuplet are clusters of hot young stars. The light blue threads
          follow the magnetic field, where electrons race almost as fast as light. How they came to
          be is not known.
        </p>
        <p>
          The two bubbles of hot gas were found with the MeerKAT telescopes in 2019. Something
          violent blew them up a few million years ago.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: {coreClouds.length} clouds with their mass and size, and {radioThreads.length}{' '}
          groups of threads, each where it stands on our sky.
        </p>
        <p>
          A model: how far each cloud is in front of the black hole or behind it, and so the shape
          of the ring. Studies still disagree about it. The threads are all put at the distance of
          the black hole, and where a length was not published it is an example. So are the wisps
          within the clouds and all single stars.
        </p>
        <p>
          The ring turns at its measured speed. In truth the clouds are torn apart and formed again
          within one or two laps, and what moves here keeps its shape.
        </p>
        <Sources sources={CORE_SOURCES} />
      </Chapter>
    </>
  );
}

const SPIRAL_SOURCES = [
  'Orbits of the three arms: Zhao et al. 2009, ApJ 699, 186',
  'Disc of gas: Lau et al. 2013, ApJ 775, 37; how it lies: Tanaka et al. 2026',
  'Sagittarius A East: Zhao et al. 2016, ApJ 817, 171',
  'Disc of young stars: Paumard et al. 2006, ApJ 643, 1011',
];

/** The gas that streams past the black hole. */
export function MiniSpiralGas() {
  const laps = armPaths.map(({ period }) => period);
  return (
    <>
      <p>
        Three streams of hot gas swing around the black hole: the mini spiral. Around them turns a
        disc of cooler gas and dust, with a sharp inner edge.
      </p>
      <FactList
        facts={[
          [
            'One lap of a stream',
            `${thousands(Math.min(...laps))} to ${thousands(Math.max(...laps))} years`,
          ],
          ['Disc starts', `${(GAS_DISC.inner * LIGHT_YEARS).toFixed(1)} light-years out`],
          ['One lap of the disc', `${thousands(TAU / DISC_TURN)} years`],
          ['Young stars', `up to ${(YOUNG.outer * LIGHT_YEARS).toFixed(1)} light-years out`],
        ]}
      />
      <Chapter title="What there is to see">
        <p>
          The arms are not like those of the whole Galaxy. Each is a stream of gas on a long orbit,
          pulled apart by the black hole and lit up by about a hundred massive young stars next to
          it.
        </p>
        <p>
          The pale blue shell is Sagittarius A East, what is left of a star that exploded. It is
          about {Math.round(2 * SHELL.long * LIGHT_YEARS)} light-years long, and most of it lies
          behind the black hole.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: the orbits of the three arms, from the speed of their gas and its motion across
          the sky; how the disc lies, its inner edge and its speed; the size and place of the shell
          on our sky.
        </p>
        <p>
          Examples: the wisps in all of it, how thick the disc is, and each single star. How far the
          shell is behind the black hole is a model. All gas is drawn as it is seen in radio waves
          and infrared light, with made-up colours.
        </p>
        <Sources sources={SPIRAL_SOURCES} />
      </Chapter>
    </>
  );
}
