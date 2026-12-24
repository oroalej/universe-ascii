import {
  DISC_TURN,
  armPaths,
  GAS_DISC,
  SHELL,
  YOUNG,
  youngDisc,
} from '@/core/galaxy/miniSpiral.ts';
import { coreClouds, radioThreads, RING, RING_TURN, WIND_LOBES } from '@/core/galaxy/core.ts';
import { TAU } from '@/core/constants.ts';
import { Chapter } from '@/ui/Card.tsx';
import { FactList, Sources } from '@/ui/Facts.tsx';

const LIGHT_YEARS = 3.26156;
/** How many of the young stars have a measured orbit, or have none. */
const ofYoung = (measured: boolean): number =>
  youngDisc.filter((star) => star.measured === measured).length;
/** Parsecs as light-years, with two digits. */
const wide = (pc: number): string => {
  const value = pc * LIGHT_YEARS;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1);
  return (Math.round(value / step) * step).toLocaleString('en-US');
};
const thousands = (years: number): string =>
  (Math.round(years / 1000) * 1000).toLocaleString('en-US');

const CORE_SOURCES = [
  'Ring and clouds: Walker et al. 2025, ApJ 984, 158; how far each cloud is: Lipman et al. 2026, arXiv 2603.23327; its nearer end: Sawada et al. 2004, arXiv astro-ph/0401286; other shapes of the ring: Kruijssen et al. 2015, arXiv 1412.0664',
  'Radio threads: Yusef-Zadeh et al. 2022, MNRAS 515, 3059; Nord et al. 2004, AJ 128, 1646; Law et al. 2008, ApJS 177, 515',
  'Radio bubbles: Heywood et al. 2019, Nature 573, 235; the northern one as a near cloud: Anderson et al. 2024, arXiv 2405.11054, and Kreckel et al. 2026, A&A 710, A205',
  'How few stars form: Henshaw et al. 2023, arXiv 2203.11223; Sagittarius B2: arXiv 2509.11771',
  'Young clusters: Hosek et al. 2022, ApJ 939, 68; old stars: Feldmeier-Krause et al. 2025, arXiv 2506.06014',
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
          ['Radio bubbles', `${wide(WIND_LOBES.north + WIND_LOBES.south)} light-years`],
        ]}
      />
      <Chapter title="What there is to see">
        <p>
          The ring holds some of the densest and heaviest clouds of the Galaxy, but makes far fewer
          stars than so much gas should. Almost half of them are born in one cloud, Sagittarius B2,
          with 1.1 million Suns of gas. The Brick has 100,000 Suns of gas, and hardly any new stars.
        </p>
        <p>
          The Arches and the Quintuplet are clusters of hot young stars, only a few million years
          old. The light blue threads follow the magnetic field, where electrons race almost as fast
          as light. How they came to be is not known.
        </p>
        <p>
          The two bubbles were found in radio waves with the MeerKAT telescopes in 2019. An outburst
          of the black hole or many young stars may have blown them up a few million years ago.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: {coreClouds.length} clouds with their mass and size, and {radioThreads.length}{' '}
          groups of threads, each where it stands on our sky.
        </p>
        <p>
          A model: how far each cloud is in front of the black hole or behind it, and so the shape
          of the ring and which end of it is nearer to us. Studies still disagree about it. The
          threads and the hot cloud Sagittarius B1, next to B2, are put at the distance of the black
          hole, because theirs is not known. Where the length of a thread was not published it is an
          example. So are the wisps within the clouds and all single stars.
        </p>
        <p>
          The northern bubble is disputed: studies since 2024 say that the bright lobe seen there is
          a cloud much closer to us, 6,500 light-years away.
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
  'Disc of gas: Lau et al. 2013, ApJ 775, 37; how it lies and turns: Tanaka et al. 2026, arXiv 2602.09251',
  'Sagittarius A East: Zhao et al. 2016, ApJ 817, 171; in front: Mills et al. 2026, arXiv 2603.02211',
  'Young stars: orbits from von Fellenberg et al. 2022, ApJL 932, L6; places from arXiv 2606.05521; their disc: Paumard et al. 2006, ApJ 643, 1011',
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
            'Lap of the gas',
            `${thousands(Math.min(...laps))}–${thousands(Math.max(...laps))} years`,
          ],
          ['Lap of the disc', `${thousands(TAU / DISC_TURN)} years`],
          ['Disc, from', `${(GAS_DISC.inner * LIGHT_YEARS).toFixed(1)} light-years out`],
          ['Young stars, to', `${(YOUNG.outer * LIGHT_YEARS).toFixed(1)} light-years`],
        ]}
      />
      <Chapter title="What there is to see">
        <p>
          The arms are not like those of the whole Galaxy. Each is a stream of gas on a long orbit,
          pulled apart by the black hole and lit up by the massive young stars next to it.
        </p>
        <p>
          The pale blue shell is Sagittarius A East, what is left of a star that exploded. It is
          about {Math.round(2 * SHELL.long * LIGHT_YEARS)} light-years long.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: the orbits of the three arms, from the speed of their gas and its motion across
          the sky; how the disc lies, its inner edge and its speed; the size and place of the shell
          on our sky.
        </p>
        <p>
          The young stars are real: {ofYoung(true)} on their measured orbits, and {ofYoung(false)}{' '}
          Wolf-Rayet stars where they are on our sky. How deep those lie is not known, so they are
          put on the disc in which many of the young stars go around.
        </p>
        <p>
          Not known: whether the shell is behind the black hole, as here and in older studies, or in
          front of it, as one of 2026 says. Examples: the wisps in all of it and how thick the disc
          is. All gas is drawn as it is seen in radio waves and infrared light, with made-up
          colours.
        </p>
        <Sources sources={SPIRAL_SOURCES} />
      </Chapter>
    </>
  );
}
