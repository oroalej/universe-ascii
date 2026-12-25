import { galaxyParts } from '@/app/galaxy.ts';
import { GALAXY_VIEWS, MILKY_WAY_VIEWS, UNIVERSE_VIEWS } from '@/app/placeViews.ts';
import { centerView, stepOf } from '@/app/whereabouts.ts';
import { AU_KM, TAU } from '@/core/constants.ts';
import {
  BLACK_HOLE,
  closestDistance,
  fastestSpeed,
  GRAVITATIONAL_RADIUS_KM,
  nextClosest,
  periodOf,
  seenFromEarth,
  SHADOW,
  sStars,
} from '@/core/galaxy/sagittariusA.ts';
import { globularClusters } from '@/core/galaxy/globularClusters.ts';
import { LIFETIMES, orbitRate, TURNING } from '@/core/galaxy/rotation.ts';
import { starFormingRegions } from '@/core/galaxy/structure.ts';
import { lapsOf, SUN_GALACTIC_RADIUS_KPC, turningPoints } from '@/core/physics/galacticOrbit.ts';
import { sunPath } from '@/core/galaxy/sunPath.ts';
import { lightYears } from '@/scene/galaxyMarks.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import { wideView } from '@/ui/cosmosFacts.tsx';
import { GasBubbles, StarStreams } from '@/ui/haloFacts.tsx';
import { CentralGas, MiniSpiralGas } from '@/ui/heartFacts.tsx';
import { GalacticPathNote } from '@/ui/motionFacts.tsx';
import * as format from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';

const GALAXY_SOURCES = [
  'Arms and star-forming regions: Reid et al. 2019, ApJ 885, 131; for the far side Sun et al. 2024, arXiv 2411.11220, and Lin et al. 2026, arXiv 2609.34219; two arms or four: Xu et al. 2023, arXiv 2304.10690',
  'Star clusters and their speeds: H. Baumgardt’s database, after Vasiliev & Baumgardt 2021, MNRAS 505, 5978; orbits in the gravity of Irrgang et al. 2013, A&A 549, A137',
  'Turning of the arms: Dias et al. 2019, MNRAS 486, 5726; doubts: Castro-Ginard et al. 2021, A&A 652, A162',
  'Turning of the bar and speeds of the stars: Khalil et al. 2025, arXiv 2411.12800; their swings: Robin et al. 2022, A&A 667, A98',
  'Lives of massive stars: Crowther 2013, MNRAS 428, 1927',
  'Bar and bulge: Sormani et al. 2022, MNRAS 514, L1',
  'Dust lanes along the bar: Su et al. 2025, arXiv 2503.12313; Sormani & Barnes 2019, MNRAS 484, 1213',
  'Warp of the disc: 2,815 Cepheids, arXiv 2507.06494',
  'Discs of stars: Bland-Hawthorn & Gerhard 2016, ARA&A 54, 529. Dust: Li et al. 2018, ApJ 858, 75',
  'The Sun’s path: gravity from Khalil et al. 2025, arXiv 2411.12800, fitted to Gaia',
];
const CENTER_SOURCES = [
  'Mass, distance, S2, S29, S38 and S55: GRAVITY Collaboration 2022, A&A 657, L12',
  'Other orbits: Gillessen et al. 2017, ApJ 837, 30',
  'Ring and tilt: Event Horizon Telescope Collaboration 2022, ApJL 930, L12',
];

const about = (kpc: number): string => `${lightYears(kpc)} light-years`;
const ago = (myr: number): string => `${Math.round(-myr)} million years ago`;

/** About the Milky Way, its central stars or its black hole, depending on what is in view. */
export function GalaxyInspector() {
  const simulation = useLive();
  const { bubbles, streams } = galaxyParts(simulation);
  const step = stepOf(simulation);
  const views =
    step === 'galaxies' ? GALAXY_VIEWS : step === 'universe' ? UNIVERSE_VIEWS : MILKY_WAY_VIEWS;
  const wide = wideView(simulation);
  if (wide) {
    return (
      <Card title={wide.title} kind={wide.kind} views={views}>
        <wide.Content simulation={simulation} />
      </Card>
    );
  }
  const around = bubbles > 0.5 ? 'bubbles' : streams > 0.5 ? 'streams' : null;
  const { title, kind, Content } = CARDS[centerView(simulation) ?? around ?? 'whole'];
  return (
    <Card title={title} kind={kind} views={views}>
      <Content tdb={simulation.snapshot.tdb} />
    </Card>
  );
}

/** The cards from the whole Galaxy to its centre. */
const CARDS = {
  whole: { title: 'Milky Way', kind: 'Barred spiral galaxy', Content: MilkyWay },
  bubbles: {
    title: 'Gas bubbles',
    kind: 'Above and below the Milky Way',
    Content: GasBubbles,
  },
  streams: { title: 'Star streams', kind: 'Around the Milky Way', Content: StarStreams },
  core: {
    title: 'Heart of the Milky Way',
    kind: 'The gas around its centre',
    Content: CentralGas,
  },
  'mini-spiral': {
    title: 'Mini spiral',
    kind: 'The gas next to the black hole',
    Content: MiniSpiralGas,
  },
  stars: {
    title: 'Stars around the black hole',
    kind: 'Centre of the Milky Way',
    Content: CentralStars,
  },
  hole: {
    title: 'Sagittarius A*',
    kind: 'Black hole at the centre of the Milky Way',
    Content: BlackHole,
  },
};

const { near, far } = turningPoints(sunPath);
const nearest = near.reduce((a, b) => (b.radius < a.radius ? b : a));
const furthest = far.reduce((a, b) => (b.radius > a.radius ? b : a));
const lap = sunPath.at(-1)!.myr / lapsOf(sunPath).at(-1)!;
/** One turn at a rate in radians per million years. */
const turn = (rate: number): string => `${Math.round(TAU / rate)} million years`;
const highest = Math.max(...sunPath.map(({ position }) => Math.abs(position[2])));

function MilkyWay() {
  return (
    <>
      <p>
        Our home: a disc of stars, gas and dust with a bar in the middle, seen here from outside. No
        spacecraft has ever been out here, so no photo of this view exists.
      </p>
      <FactList
        facts={[
          ['To the centre', about(SUN_GALACTIC_RADIUS_KPC)],
          ['Lap of the Sun', `${Math.round(Math.abs(lap))} million years`],
        ]}
      />
      <Chapter title="The Sun’s path">
        <FactList
          facts={[
            ['Closest', `${about(nearest.radius)}, ${ago(nearest.myr)}`],
            ['Furthest', `${about(furthest.radius)}, ${ago(furthest.myr)}`],
            ['Up and down', `up to ${about(highest)}`],
          ]}
        />
        <GalacticPathNote />
        <p>
          Distances are from the centre. The path is worked out from the Sun’s measured speed and
          the Galaxy’s gravity, with its bar and arms. The further back, the less certain it is.
          Published models differ by about 5% in how far it swings.
        </p>
      </Chapter>
      <Chapter title="How it turns">
        <FactList
          facts={[
            ['Stars 6,500 light-years out', turn(orbitRate(2))],
            ['Bar', turn(TURNING.bar)],
            ['Arms', turn(TURNING.arms)],
            ['Stars 49,000 light-years out', turn(orbitRate(15))],
          ]}
        />
        <p>
          The bar and the arms turn as a whole, and the stars pass through them. A blue star shines
          for about {LIFETIMES.young} million years, so it never gets far from the arm it was born
          in. Pause and speed are in the time bar. The camera circles slowly too, until you pause.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: {starFormingRegions.length} regions where stars form (pink dots) and{' '}
          {globularClusters.length} old star clusters (yellow dots around the disc), each at its own
          place today, and the speed of every cluster. The arms follow those regions. The shape of
          the bar and the bulge, the thickness of the disc, the dust and the bend at its edge are
          fits to star counts.
        </p>
        <p>
          Two dark lanes run along the bar, one on each side. In them gas falls towards the centre.
          Their length and where they end are measured, but not how they bend.
        </p>
        <p>
          Not known: most of the far side is hidden by dust. The arms are continued there by their
          shape, past the few regions and the long arm of gas that were measured. Even the number of
          arms is debated: some studies count two in the inner disc instead of four.
        </p>
        <p>
          All other single stars, the small clouds and the dark branches of the arms are examples,
          and the colours are stretched to show faint arms and the bright middle together.
        </p>
        <p>
          The further from today, the more it is an example. New regions take the place of the
          measured ones after some {LIFETIMES.nebula} million years. How fast the arms turn is
          disputed: they may wind up and be replaced within one lap. Here they keep their shape.
        </p>
        <Sources sources={GALAXY_SOURCES} />
      </Chapter>
    </>
  );
}

function CentralStars({ tdb }: { tdb: number }) {
  const named = ['S2', 'S29', 'S38', 'S55'].map((name) => sStars.find((s) => s.name === name)!);
  return (
    <>
      <p>
        These stars circle something with the mass of {format.number(BLACK_HOLE.mass / 1e6)} million
        Suns that gives off almost no light. Following them for decades earned a half of the 2020
        Nobel Prize in Physics.
      </p>
      <Chapter title="The four best known">
        {named.map((star) => (
          <Facts
            key={star.name}
            title={star.name}
            facts={[
              ['One orbit', `${format.number(periodOf(star))} years`],
              ['Comes as close as', `${format.number(closestDistance(star) / AU_KM)} au`],
              ['Top speed', format.speed(fastestSpeed(star))],
              ['Next close pass', String(Math.floor(nextClosest(star, tdb)))],
            ]}
          />
        ))}
      </Chapter>
      <Chapter title="What is real here">
        <p>
          The {sStars.length} stars with an orbit are real, and stand where they are on this date.
          The four above are known best. The slow turning of the orbits is left out. The loose stars
          without a line are examples.
        </p>
        <Sources sources={CENTER_SOURCES} />
      </Chapter>
    </>
  );
}

function BlackHole() {
  const shadow = 2 * SHADOW * GRAVITATIONAL_RADIUS_KM;
  const facts: Fact[] = [
    ['Mass', `${format.number(BLACK_HOLE.mass / 1e6)} million Suns`],
    ['From us', about(BLACK_HOLE.distance / 1000)],
    ['Point of no return', `${format.rough((4 * GRAVITATIONAL_RADIUS_KM) / 1e6)} million km wide`],
    ['Dark shadow', `${format.rough(shadow / 1e6)} million km wide`],
    ['Seen from Earth', `${format.number(seenFromEarth(shadow))} µas`],
    ['Ring measured', `${BLACK_HOLE.ring} ± 2.3 µas`],
  ];
  return (
    <>
      <p>
        The dark middle is where light falls in. The bright edge is light from hot gas, bent around
        the hole. Gas that comes towards you looks brighter.
      </p>
      <KeyFacts facts={facts}>
        <p>One µas is a millionth of an arcsecond: a doughnut on the Moon is about 50 wide.</p>
      </KeyFacts>
      <Chapter title="What is real here">
        <p>
          The size comes from the measured mass and distance. The path of the light is worked out
          with Einstein’s equations for a hole that does not spin, and agrees with the ring that the
          Event Horizon Telescope photographed in 2017.
        </p>
        <p>
          Not known: how fast it spins and how the gas is tilted. Here it is 30° from face-on,
          because the telescope found that more than 50° is unlikely. The clumps in the gas are
          examples. The telescope sees radio waves, so the colours are made up.
        </p>
        <Sources sources={CENTER_SOURCES} />
      </Chapter>
    </>
  );
}
