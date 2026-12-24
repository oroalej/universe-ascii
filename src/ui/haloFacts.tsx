import {
  CLOUDS_LAST,
  coldClouds,
  fermiBubbles,
  starStreams,
  streamLength,
  xRayBubbles,
} from '@/core/galaxy/halo.ts';
import { Chapter } from '@/ui/Card.tsx';
import { FactList, Sources } from '@/ui/Facts.tsx';

const top = ({ center, long }: (typeof fermiBubbles)[number]): number =>
  Math.hypot(...center) + long;
/** Kpc as light-years, rounded to thousands. */
const about = (kpc: number): string =>
  `${(Math.round(kpc * 3.26156) * 1000).toLocaleString('en-US')} light-years`;

const BUBBLE_SOURCES = [
  'Gamma rays: Su, Slatyer & Finkbeiner 2010, ApJ 724, 1044; shape from Miller & Bregman 2016, ApJ 829, 9',
  'X-rays: Predehl et al. 2020, Nature 588, 227; edge of the southern one: Churazov et al. 2026, arXiv 2603.20740; how high they reach: Ghosh & Keshet 2026, arXiv 2602.00226',
  'How near the brightest arc is: Panopoulou et al. 2021, arXiv 2106.14267, against Predehl et al. 2020',
  'Cold clouds: Bordoloi, Fox & Lockman 2025, arXiv 2504.21091; their speed: Di Teodoro et al. 2018, ApJ 855, 33',
];

/** The bubbles above and below the Galaxy. */
export function GasBubbles() {
  return (
    <>
      <p>
        Two pairs of bubbles stand above and below the centre. No eye can see them: the inner pair
        (pink) shines in gamma rays, the outer pair (blue) in X-rays.
      </p>
      <FactList
        facts={[
          ['Inner, up to', about(top(fermiBubbles[0]))],
          ['Outer, up to', about(top(xRayBubbles[0]))],
          ['Found', '2010 and 2020'],
        ]}
      />
      <Chapter title="Where they come from">
        <p>
          Something set free a huge amount of energy at the centre some million years ago: an
          outburst of the black hole, or many stars that exploded within a short time. Which of the
          two is still debated, and whether one event made both pairs. Estimates of their age go
          from 3 to more than 20 million years.
        </p>
        <p>They are named after the space telescopes that found them, Fermi and eROSITA.</p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          The edges of the bubbles are measured on our sky. Their depth is a model: ellipsoids that
          fit those edges to about 5 degrees. The X-ray pair is the least certain. It may reach
          twice as high, and the brightest arc of the northern one may partly be much closer to us.
        </p>
        <p>
          The {coldClouds.length} small green clouds in the northern inner bubble are real. How they
          fly away and fade within {CLOUDS_LAST} million years is an example; “Now” brings them
          back. The threads in the gas are examples too, and rise as fast as such clouds were
          measured. The bubbles keep today’s size while time passes, because how they grew is not
          known well.
        </p>
        <Sources sources={BUBBLE_SOURCES} />
      </Chapter>
    </>
  );
}

const STREAM_SOURCES = [
  'Paths of the streams: galstreams, Mateu 2023, MNRAS 520, 5225, with the papers listed there; many from Ibata et al. 2021, ApJ 914, 123',
  'Where they come from: Li et al. 2022, ApJ 928, 30, and Malhan et al. 2021, arXiv 2104.09523',
  'Sagittarius stream: Hernitschek et al. 2017, ApJ 850, 96, and Ramos et al. 2020, A&A 638, A104',
];

/** The streams of stars around the Galaxy. */
export function StarStreams() {
  const longest = Math.max(...starStreams.map(streamLength));
  return (
    <>
      <p>
        Small galaxies and star clusters that came too close were pulled apart. Their stars still
        follow each other around the Milky Way, in streams.
      </p>
      <FactList
        facts={[
          ['Streams shown', String(starStreams.length)],
          ['Longest', `${(longest * 3.26156e-3).toFixed(1)} million light-years`],
          ['Blue', 'from a small galaxy'],
          ['Gold', 'from a star cluster'],
          ['Violet', 'not known'],
        ]}
      />
      <Chapter title="The Sagittarius stream">
        <p>
          The largest one wraps around the whole Galaxy. It comes from the Sagittarius Dwarf, a
          small galaxy that is being torn apart right now.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: the path of every stream in three dimensions, and which way its stars move.
          Streams with a distance for only one place are left out: more than 140 are known.
        </p>
        <p>
          Their origins are the likely ones: stars of a small galaxy differ in how much iron they
          hold, and those of a cluster hardly do.
        </p>
        <p>
          Every single star is an example. The stars move along their stream at its average speed,
          but the streams keep today’s shape. In truth they slowly turn, stretch and fade.
        </p>
        <Sources sources={STREAM_SOURCES} />
      </Chapter>
    </>
  );
}
