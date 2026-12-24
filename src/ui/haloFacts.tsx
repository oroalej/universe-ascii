import { fermiBubbles, starStreams, streamLength, xRayBubbles } from '@/core/galaxy/halo.ts';
import { lightYears } from '@/scene/galaxyMarks.ts';
import { Chapter } from '@/ui/Card.tsx';
import { FactList, Sources } from '@/ui/Facts.tsx';

const top = ({ center, long }: (typeof fermiBubbles)[number]): number =>
  Math.hypot(...center) + long;
/** Kpc as light-years, rounded to thousands. */
const about = (kpc: number): string =>
  `${(Math.round(kpc * 3.26156) * 1000).toLocaleString('en-US')} light-years`;

const BUBBLE_SOURCES = [
  'Gamma rays: Su, Slatyer & Finkbeiner 2010, ApJ 724, 1044; shape from Miller & Bregman 2016, ApJ 829, 9',
  'X-rays: Predehl et al. 2020, Nature 588, 227; the southern one: Churazov et al. 2026',
  'Speed of the clouds in them: Di Teodoro et al. 2018, ApJ 855, 33',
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
          ['Inner pair reaches', about(top(fermiBubbles[0]))],
          ['Outer pair reaches', about(top(xRayBubbles[0]))],
          ['Found', '2010 and 2020'],
        ]}
      />
      <Chapter title="Where they come from">
        <p>
          Something set free a huge amount of energy at the centre some million years ago: an
          outburst of the black hole, or many stars that exploded within a short time. Which of the
          two is still debated.
        </p>
        <p>They are named after the space telescopes that found them, Fermi and eROSITA.</p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          The edges of the bubbles are measured on our sky. Their depth is a model: ellipsoids that
          fit those edges to a few degrees. The northern X-ray bubble fits worst, and a part of its
          light may come from an old explosion much closer to us.
        </p>
        <p>
          The threads in the gas are examples. They rise as fast as cold clouds that were measured
          there. The bubbles keep today’s size while time passes, because how they grew is not known
          well.
        </p>
        <Sources sources={BUBBLE_SOURCES} />
      </Chapter>
    </>
  );
}

const STREAM_SOURCES = [
  'Paths of the streams: galstreams, Mateu 2023, MNRAS 520, 5225, with the papers listed there; many from Ibata et al. 2021, ApJ 914, 123',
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
          ['The longest', `${lightYears(longest)} light-years`],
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
          Streams with a distance for only one place are left out, so there are many more than
          these.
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
