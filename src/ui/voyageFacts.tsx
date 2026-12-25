import { followPaths } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { length } from '@/core/math/vec3.ts';
import { sidewaysOnly } from '@/core/stars/drift.ts';
import {
  GALAXY_VELOCITY,
  GROUP_VELOCITY,
  movedBy,
  SUN_AROUND,
  SUN_VELOCITY,
  sunMovedAround,
  sunMovedBy,
  velocityAt,
} from '@/core/voyage/space.ts';
import { voyageStory } from '@/core/voyage/story.ts';
import { whenShown } from '@/scene/voyageWords.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';

/** What the time bar shows. */
export const voyageMoment = whenShown;

/** Rounded so that the last digits do not flicker. */
const about = (value: number): string => `${Math.round(value / 5) * 5} km/s`;
const today = (velocity: Parameters<typeof length>[0]): string =>
  `${Math.round(length(velocity))} km/s`;

function liveFacts(simulation: Simulation): Fact[] {
  const { voyage } = simulation;
  const { myr } = voyage;
  const { stage } = voyage.place;
  const galaxy = length(velocityAt((t) => movedBy('milky-way', t), myr));
  const sun = length(velocityAt(sunMovedBy, myr));
  const around = length(velocityAt(sunMovedAround, myr));
  switch (stage.id) {
    case 'galaxy':
      return [
        ['Speed then, by our model', about(galaxy)],
        ['Speed today, measured', '565 km/s'],
        ['Heads for', 'Hydra'],
        ['Moved since the start', travelled(simulation)],
      ];
    case 'neighbours':
      return [
        ['Milky Way', about(galaxy)],
        ['Andromeda', about(length(velocityAt((t) => movedBy('andromeda', t), myr)))],
        ['Triangulum', about(length(velocityAt((t) => movedBy('triangulum', t), myr)))],
        ['Whole group', `about ${today(GROUP_VELOCITY)}`],
      ];
    case 'sun':
      return [
        ['Milky Way', about(galaxy)],
        ['Sun around in it', about(around)],
        ['Sun, both together', about(sun)],
      ];
    case 'stars':
      return [
        ['Sun', about(sun)],
        ['Moves on by a light-year in', '810 years'],
        ['Nearest star today', '4.2 light-years'],
      ];
    default:
      return [
        ['Sun', today(SUN_VELOCITY)],
        ['Earth around the Sun', '30 km/s'],
        ['Heads for', 'Crater, next to Leo'],
        ['In one year', '78 Earth-Sun distances'],
      ];
  }
}

/** How far the Milky Way has come since the story began. */
function travelled({ voyage }: Simulation): string {
  const [from, to] = [voyageStory.begins / 1e6, voyage.myr].map((myr) => movedBy('milky-way', myr));
  const kpc = Math.hypot(...to.map((v, i) => v - from[i]));
  return `${(Math.round((kpc * 3261.56) / 1e4) * 1e4).toLocaleString('en-US')} light-years`;
}

/** The card of the story of how we move through space. */
export function VoyageInspector() {
  const simulation = useLive();
  const { stage } = simulation.voyage.place;
  return (
    <Card title="Moving through space" kind={stage.name}>
      <p>{stage.text}</p>
      <FactList facts={liveFacts(simulation)} />
      <Chapter title="How fast is all this?">
        <FactList
          facts={[
            ['Ground at the equator', '0.465 km/s, with the turning Earth'],
            ['Earth around the Sun', '30 km/s'],
            ['Sun around the Milky Way', `${today(SUN_AROUND)}`],
            ['Milky Way', `${today(GALAXY_VELOCITY)}, towards Hydra`],
            ['Our group of galaxies', 'about 620 km/s, towards Hydra'],
            ['Sun, all together', `${today(SUN_VELOCITY)}, towards Crater`],
          ]}
        />
        <p>
          These do not simply add up, because each has its own direction. Today the Sun goes around
          the Milky Way almost against the way that the Milky Way flies. Over a year, the Earth gets
          between 341 and 400 km/s out of all of them.
        </p>
      </Chapter>
      <Chapter title="Compared with what?">
        <p>
          There is no fixed point in space. A speed only means something next to something else.
          Here that is the oldest light, the afterglow of the Big Bang, which fills the whole sky.
          It is a little warmer in the direction that we fly to, and a little cooler behind us. The
          satellite Planck measured that, and got 369.82 km/s for the Sun.
        </p>
        <p>
          Counts of far galaxies with active black holes give roughly the same direction, but a
          speed two to four times higher. Nobody knows yet why, and some find that the difference is
          not certain.
        </p>
      </Chapter>
      <Chapter title="How large is all this?">
        <FactList
          facts={[
            ['Width of the Milky Way', 'about 100,000 light-years'],
            ['Shrunk to the size of', 'the Earth'],
            ['The orbit of Neptune is', '12 cm wide'],
            ['The orbit of the Earth is', '4 mm wide'],
            ['The next star is', '540 m away'],
            ['The Sun moves on by', '16 cm a year'],
          ]}
        />
        <p>
          The Milky Way has no sharp edge, so its width is a round number. That is why the planets
          and the Milky Way never fit into one picture. The story zooms in by 28 billion times
          instead, and time slows down with it. The second line at the top says how large the
          picture is.
        </p>
      </Chapter>
      <Chapter title="Do planets trail the Sun?">
        <p>
          No. Popular videos show the Sun as a comet with the planets spiralling behind it. The
          planets do draw spirals, but they circle right around the Sun, not behind it. Their orbits
          are tilted by about 60 degrees to the disc of the Milky Way. The Sun flies only 11 degrees
          off the plane of the orbits, so in space each planet draws a flat wave.
        </p>
        <button type="button" className="button" onClick={() => followPaths(simulation, 'planets')}>
          See the paths drawn shorter
        </button>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          True to scale: every size, distance, speed and direction. Nothing is shortened. Suns and
          planets have a smallest size on the screen, so that you can find them. The planets are
          where JPL has them on that date.
        </p>
        <p>
          A model: the past. The Sun’s way around the Milky Way and the ways of the four large
          galaxies are worked out backwards from their speeds of today and how they pull on each
          other. The further back, the less certain it is, so the story starts{' '}
          {format.longTime(-voyageStory.begins)} ago. By then, the Sun may have been an eighth of a
          lap or more ahead of or behind the place shown here, and the Large Magellanic Cloud a
          tenth closer or further. How fast Andromeda and Triangulum move sideways is still
          disputed. Published measurements put Andromeda at 620 to 670 km/s and Triangulum at 570 to
          680. The values used here are from a study that other scientists have not reviewed yet.
        </p>
        <p>
          Simplified: the pull from outside our group of galaxies is left out, so the whole group
          keeps its speed of today. Small galaxies go along with the large one next to them.
          Galaxies out to about 23 million light-years go along with our group, because they move
          almost as it does. Those further out stand still here, although they move as well. The
          growth of the universe is left out too: distances between far galaxies grew by 3 per cent
          in that time. The arms of the Milky Way keep their shape as they turn. The nearby stars
          move on straight lines, for the last 100,000 years. For {sidewaysOnly} dim ones our list
          has no speed towards or away from us, so that part is left out.
        </p>
        <p>
          Only there to help: lines, rings, arrows, names, and the small crosses. Those stand still
          in space, so that you can see how fast you pass them. The arrows are longer the faster
          something is.
        </p>
        <Sources
          sources={[
            'Speeds of the Sun, the Milky Way and our group against the oldest light: Planck Collaboration 2020, A&A 641, A1, table 3',
            'The Sun around the Milky Way: Gaia Collaboration 2023, A&A 674, A37, eq. 11, after Reid & Brunthaler 2020, ApJ 892, 39; distance to the middle: GRAVITY Collaboration 2021, A&A 647, A59',
            'The Sun’s path: gravity from Khalil et al. 2025, arXiv 2411.12800',
            'Speeds of Andromeda and Triangulum today: Wu, Zhang & Huang 2026, arXiv 2612.10982, not yet reviewed by other scientists. For Andromeda it agrees with van der Marel et al. 2012, ApJ 753, 8 and Wu et al. 2025, A&A 701, A265; the Gaia Collaboration 2026, arXiv 2612.04025, finds a faster sideways motion',
            'Galaxies nearby move along: Tully et al. 2008, ApJ 676, 184',
            'Width of the Milky Way: NASA, “How Big is Our Galaxy, the Milky Way?”',
            'Large galaxies: model after Sawala et al. 2025, arXiv 2408.00064, run backwards as in Vasiliev et al. 2021, MNRAS 501, 2279, and Correa Magnus & Vasiliev 2022, arXiv 2110.00018; Andromeda gets closer: van der Marel et al. 2012, ApJ 753, 8',
            'What pulls: Kocevski & Ebeling 2006, ApJ 645, 1043; Stiskalek et al. 2026, arXiv 2601.08524; Dressler & Monson 2026, arXiv 2604.02470, not yet reviewed',
            'Counts of far galaxies: Secrest et al. 2025, Reviews of Modern Physics 97, 041001; Böhme et al. 2025, Physical Review Letters, arXiv 2509.16732; Bashir et al. 2026, ApJ 1003, 162',
            'Planets do not trail the Sun: Phil Plait, Bad Astronomy, 4 March 2013',
            'Planets: JPL ephemeris DE440. Nearby stars: Gaia and Hipparcos, as on the map of stars',
          ]}
        />
      </Chapter>
    </Card>
  );
}
