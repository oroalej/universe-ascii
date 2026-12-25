import { type ComponentType, useMemo } from 'react';
import { type CosmicScale, cosmosParts, magnification, scaleOf } from '@/app/cosmosParts.ts';
import { visitMeeting } from '@/app/actions.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { Simulation } from '@/app/Simulation.ts';
import {
  ageAt,
  distanceTo,
  HORIZON_MPC,
  LAST_SCATTERING,
  lightTravelTime,
  MPC_KM,
  OLDEST_LIGHT_MPC,
  redshiftAt,
} from '@/core/cosmos/cosmology.ts';
import { clusterStories } from '@/core/cosmos/clusterStories.ts';
import type { DistanceMethod, Galaxy } from '@/core/cosmos/galaxies.ts';
import { type Landmark, quasars, superclusterList } from '@/core/cosmos/landmarks.ts';
import type { Nebula } from '@/core/cosmos/nebulae.ts';
import { pictures } from '@/core/cosmos/pictures.ts';
import { type CosmicPlace, fixedPlaces, type StarCluster } from '@/core/cosmos/places.ts';
import { nearClouds } from '@/core/galaxy/nearGas.ts';
import { yearsSeen } from '@/core/reach/lookBack.ts';
import { whenText } from '@/core/reach/words.ts';
import { length } from '@/core/math/vec3.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

const CATALOGUE =
  'Place, size, type and brightness: OpenNGC by M. Verga, CC BY-SA 4.0, after NED and HyperLEDA';
const COSMOLOGY =
  'Distances and ages in the growing universe: Planck Collaboration 2020, A&A 641, A6';
const GROUPS = 'Groups of galaxies: R. Powell, Atlas of the Universe';
const DWARFS = 'Small galaxies of the Local Group: Durham University, after McConnachie and others';
const NEAREST =
  'Distances of nearby galaxies: Wikipedia, List of nearest galaxies; McQuinn et al. 2016';
const QUASARS = 'Quasars: Véron-Cetty & Véron 1998, through the German Virtual Observatory';
const OLDEST =
  'Oldest light: size and strength of the spots after Planck Collaboration 2020, A&A 641, A5';
const SUPERCLUSTERS =
  'Superclusters: R. Powell, Atlas of the Universe, after Zucca et al. 1993, ApJ 407, 470, and others';

/** Blue light of the Sun: Willmer 2018, ApJS 236, 47. */
const SUN_BLUE_MAGNITUDE = 5.44;

const farMpc = (mpc: number): string => format.farAway(mpc * MPC_KM);
const billions = (value: number): string => `${format.large(value * 1e9)} years`;

/** Further away than this, Mpc, the growth of the universe on the way counts. */
const GROWN = 40;
const lightTook = (km: number): string => {
  const mpc = km / MPC_KM;
  if (mpc < GROWN) return `${format.large(km / LIGHT_YEAR_KM)} years`;
  return billions(lightTravelTime(redshiftAt(mpc)));
};

/** About a nebula, a galaxy or another place far outside the solar system. */
export function CosmosInspector({ place }: { place: CosmicPlace }) {
  return (
    <Card title={place.name}>
      {place.kind === 'nebula' && <NebulaFacts place={place} nebula={place.nebula} />}
      {place.kind === 'star cluster' && <ClusterFacts place={place} cluster={place.cluster} />}
      {place.kind === 'galaxy' && <GalaxyFacts place={place} galaxy={place.galaxy} />}
      {place.kind === 'landmark' && <LandmarkFacts landmark={place.landmark} />}
    </Card>
  );
}

/** What somebody there gets to see of the Earth now. */
const seenThere = (km: number): Fact => {
  const ago = yearsSeen(km);
  return ago > 0 && ['They see the Earth of', whenText(ago, new Date().getUTCFullYear())];
};

const whereFacts = (place: CosmicPlace): Fact[] => [
  ['Distance', format.farAway(length(place.position))],
  ['Width', format.farAway(2 * place.radius)],
  seenThere(length(place.position)),
];

/** Says what a picture adds, with the credit that its licence asks for. */
function PictureNote({ place, depth }: { place: CosmicPlace; depth: string }) {
  const picture = pictures[place.id];
  if (!picture) return null;
  const { light, by, credit, page } = picture;
  return (
    <>
      <p>
        {picture.facing || place.kind === 'nebula'
          ? 'What you see from our side is a real picture '
          : 'The disc is a real picture '}
        {light}. {depth}
      </p>
      <p className="muted">
        <a href={page} target="_blank" rel="noreferrer">
          Picture by {by}
        </a>
        : {credit}, CC BY 4.0. Changed: turned, cut, contrast raised, and most stars taken out.
      </p>
    </>
  );
}

function NebulaFacts({ place, nebula }: { place: CosmicPlace; nebula: Nebula }) {
  const picture = pictures[place.id];
  return (
    <>
      <p className="muted">{nebula.kind}</p>
      <p>{nebula.story}</p>
      <KeyFacts facts={[...whereFacts(place), ...nebula.facts, ['Also called', nebula.also]]} />
      <Chapter title="Its shape in depth">
        <p>{nebula.shape}</p>
      </Chapter>
      <Chapter title="What is real here">
        <PictureNote
          place={place}
          depth="It is flat: how deep each part lies follows from the shape above, and is an estimate."
        />
        <p>
          Measured: where it is, how large it is, and the parts named above.{' '}
          {picture
            ? 'Around the picture, the small clouds and threads are examples, and so are most of the stars.'
            : 'The small clouds and threads are examples, and so are most of its stars.'}
        </p>
        <p>
          The colours {picture && 'outside the picture '}are the real ones of the gas, but much
          stronger: red from hydrogen, blue-green from oxygen, blue from dust that reflects
          starlight or from fast electrons. From close by your eye would only see a faint grey glow.
        </p>
        <Sources sources={nebula.sources} />
      </Chapter>
    </>
  );
}

function ClusterFacts({ place, cluster }: { place: CosmicPlace; cluster: StarCluster }) {
  const { globular, number, name } = cluster;
  const story = clusterStories[place.id];
  return (
    <>
      <p className="muted">{globular ? 'Ball of old stars' : 'Young star cluster'}</p>
      <p>
        {globular
          ? 'Hundreds of thousands of stars, held together by their own gravity. They are among the oldest in the Galaxy.'
          : 'Stars that were born together from one cloud. Over time most such groups drift apart.'}
      </p>
      {story && <p>{story.text}</p>}
      <KeyFacts
        facts={[
          ...whereFacts(place),
          ['Catalogue number', number],
          name.includes(',') && ['Also called', name.split(',')[0]],
        ]}
      />
      <Chapter title="What is real here">
        <p>
          Measured: its place, its distance and its width on our sky. The single stars are examples,
          crowded towards the middle as in a real cluster.
        </p>
        <Sources
          sources={[
            CATALOGUE,
            'Spread of the stars: Plummer 1911, MNRAS 71, 460',
            'Distances of star clusters: Harris 1996, 2010 edition, and OpenNGC',
            ...(story ? [`Wikipedia: ${story.page}`] : []),
          ]}
        />
      </Chapter>
    </>
  );
}

/** Its place, as named in the catalogue. */
const ANDROMEDA = 'ngc-224';

function typeOf({ stage, bar, typed, width, known }: Galaxy): string {
  if (known?.type) return known.type;
  if (!typed) return width < 6 ? 'Small galaxy' : 'Galaxy';
  if (stage <= -4) return 'Elliptical galaxy';
  if (stage <= 0) return 'Lens-shaped galaxy';
  if (stage >= 9.5) return 'Irregular galaxy';
  return bar > 0 ? 'Barred spiral galaxy' : 'Spiral galaxy';
}
const TYPE_STORIES: Record<string, string> = {
  'Elliptical galaxy':
    'A ball of mostly old stars, with little gas to make new ones. Many of these grew when galaxies merged.',
  'Lens-shaped galaxy':
    'A disc like a spiral galaxy, but without arms: it has used up or lost most of its gas.',
  'Irregular galaxy': 'A galaxy without a clear shape, with a lot of gas and many young stars.',
  'Barred spiral galaxy': 'A turning disc of stars, gas and dust with a bar in the middle.',
  'Spiral galaxy': 'A turning disc of stars, gas and dust. New stars light up its arms.',
};
const METHODS: Record<DistanceMethod, string> = {
  measured: 'measured with stars of known brightness, or with stars of a known kind that exploded.',
  group: 'that of the group it belongs to.',
  redshift:
    'worked out from how fast it moves away from us. For galaxies as close as these, it can be off by 10 to 20 percent.',
};

function GalaxyFacts({ place, galaxy }: { place: CosmicPlace; galaxy: Galaxy }) {
  const simulation = useSimulation();
  const { known, method, magnitude, names, tilted } = galaxy;
  const type = typeOf(galaxy);
  const story = known?.story ?? TYPE_STORIES[type];
  const others = names.filter((name) => name !== place.name).slice(0, 4);
  const measuredArms = known?.look?.pitch !== undefined;
  const took = useMemo(() => lightTook(length(place.position)), [place]);
  return (
    <>
      <p className="muted">{type}</p>
      {story && <p>{story}</p>}
      {place.id === ANDROMEDA && (
        <button type="button" className="button" onClick={() => visitMeeting(simulation)}>
          See how they may meet
        </button>
      )}
      <KeyFacts
        facts={[
          ...whereFacts(place),
          ['Its light took', took],
          [
            'Gives off',
            `${format.large(10 ** (0.4 * (SUN_BLUE_MAGNITUDE - magnitude)))} Suns of blue light`,
          ],
          ...(known?.facts ?? []),
          others.length > 0 && ['Also called', others.join(', ')],
        ]}
      />
      <Chapter title="What is real here">
        <PictureNote
          place={place}
          depth={
            pictures[place.id]?.facing
              ? 'It is flat. When you fly around the galaxy, it fades, and a drawn model takes its place.'
              : 'It lies on the disc as a thin sheet, and what lies outside the disc is left out.'
          }
        />
        <p>
          Measured: its place, its width, its brightness{galaxy.typed ? ', its type' : ''}
          {tilted ? ' and how much it is tilted' : ''}. The distance is {METHODS[method]}
        </p>
        <p>
          {measuredArms
            ? 'How tightly the arms are wound is measured as well.'
            : !pictures[place.id] &&
              'What its arms and clouds look like is an example for a galaxy of this type.'}{' '}
          {pictures[place.id] && 'What you see around the picture is drawn, in similar colours. '}
          {known?.pose?.winding && 'Which way the arms wind is known from pictures. '}
          {known?.pose?.nearSide === undefined &&
            galaxy.stage > -4 &&
            (known?.pose?.winding
              ? 'Which side is closer to us was not looked up. '
              : 'Which side is closer to us, and which way it turns, was not looked up. ')}
          The single stars and clouds are examples, and the colours are stretched.
        </p>
        <Sources
          sources={[
            ...(known?.sources ?? []),
            CATALOGUE,
            method === 'group' ? GROUPS : method === 'measured' ? NEAREST : COSMOLOGY,
            ...(galaxy.width < 6 ? [DWARFS] : []),
          ]}
        />
      </Chapter>
    </>
  );
}

const LANDMARK_NOTES: Record<Landmark['kind'], string> = {
  'Cluster of galaxies':
    'Its place and distance are measured. The galaxies in it are the ones with a known place, and they are only the brightest. Inside a cluster their own speeds blur the distances, so those were evened out.',
  Supercluster:
    'Its place and the number of rich clusters in it are from a list. Each dot is an example for many galaxies, and how the clusters are strung together is made up. Superclusters have no sharp edge.',
  'Empty region': 'Its place and size are measured. A few galaxies are in there after all.',
  Quasar: 'Only its place and distance are known. It is drawn as a dot.',
  'Early galaxy': 'Only its place, its light and its distance are known. It is drawn as a dot.',
  Explosion: 'Only its place and distance are known. It is drawn as a dot.',
};

function LandmarkFacts({ landmark }: { landmark: Landmark }) {
  const { kind, distance, radius, facts, story, sources } = landmark;
  const { redshift, took, age } = useMemo(() => {
    const redshift = landmark.redshift ?? redshiftAt(distance);
    return { redshift, took: lightTravelTime(redshift), age: ageAt(redshift) };
  }, [landmark, distance]);
  const wide = !['Quasar', 'Early galaxy', 'Explosion'].includes(kind);
  return (
    <>
      <p className="muted">{kind}</p>
      <p>{story}</p>
      <KeyFacts
        facts={[
          ['Distance today', farMpc(distance)],
          wide && ['Width', `about ${farMpc(2 * radius)}`],
          ['Its light took', billions(took)],
          !wide && ['Universe was then', `${billions(age)} old`],
          !wide && ['Light stretched', `${format.number(1 + redshift)} times`],
          ...facts,
        ]}
      />
      {!wide && (
        <p>
          It is further away than its light has travelled, because the universe grew while the light
          was on its way.
        </p>
      )}
      <Chapter title="What is real here">
        <p>{LANDMARK_NOTES[kind]}</p>
        <Sources sources={[...sources, COSMOLOGY]} />
      </Chapter>
    </>
  );
}

interface WideView {
  title: string;
  kind: string;
  Content: ComponentType<{ simulation: Simulation }>;
}
const WIDE_VIEWS: Partial<Record<CosmicScale, WideView>> = {
  'local-group': { title: 'Local Group', kind: 'Our group of galaxies', Content: LocalGroup },
  galaxies: {
    title: 'Nearby galaxies',
    kind: 'The brightest galaxies around us',
    Content: NearbyGalaxies,
  },
  superclusters: {
    title: 'Superclusters',
    kind: 'The largest structures there are',
    Content: Superclusters,
  },
  universe: {
    title: 'Observable universe',
    kind: 'Everything that we could have seen by now',
    Content: ObservableUniverse,
  },
};

/** What the view is about once you have zoomed out of the Milky Way. */
export function wideView(simulation: Simulation): WideView | undefined {
  if (cosmosParts(simulation).nebulae > 0.5) {
    return {
      title: 'Nebulae and star clusters',
      kind: 'Around the Sun, inside the Milky Way',
      Content: NebulaMap,
    };
  }
  return WIDE_VIEWS[scaleOf(simulation)];
}

const amount = (kind: CosmicPlace['kind']): number =>
  fixedPlaces.filter((place) => place.kind === kind).length;

const NEAR_GAS_SOURCES = [
  'Distances of the clouds: Zucker et al. 2020, A&A 633, A51',
  'Radcliffe Wave: found by Alves et al. 2020, Nature 578, 237; shape from Konietzka et al. 2024, Nature 628, 62',
  'Local Bubble: Zucker et al. 2022, Nature 601, 334; a younger age: Romano & Burkert 2026, A&A 707, A98',
];

function NebulaMap() {
  return (
    <>
      <p>
        Red dots are clouds where stars are born, green ones are shells of dying stars, violet ones
        are bubbles that a hot star has blown, and pale blue ones are what is left of exploded
        stars. Click one to fly there.
      </p>
      <KeyFacts
        facts={[
          ['Nebulae', String(amount('nebula'))],
          ['Star clusters', String(amount('star cluster'))],
          ['Orion Nebula', format.farAway(388.5e-6 * MPC_KM)],
        ]}
      />
      <Chapter title="The gas around us">
        <p>
          The orange threads are {nearClouds.length} clouds of cold gas and dust, in which stars are
          born or will be. Many of them stand in a row that goes up and down: the Radcliffe Wave
          (red), almost 9,000 light-years long. It was found in 2020.
        </p>
        <p>
          The Sun is inside a hollow, the Local Bubble (blue). Exploding stars swept the gas out of
          it: some 15 over the last 14 million years, says a study of 2022, while one of 2026 finds
          it less than 6 million years old. New stars are born on its shell.
        </p>
        <p>
          The Sun is only passing through. In the older of the two studies it came in about 5
          million years ago.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Every dot stands at its measured place, but is drawn larger than it is. Star clusters
          (blue) line the arms, because they were born there. The map ends where dust hides the
          rest.
        </p>
        <p>
          The distance of each cloud is measured, by how it dims the stars behind it. Its size and
          its shape are examples, and so is how wide the wave is. The hollow is drawn smooth, and is
          ragged in truth.
        </p>
        <Sources sources={[CATALOGUE, 'Nebulae: see the card of each one', ...NEAR_GAS_SOURCES]} />
      </Chapter>
    </>
  );
}

/** How far the galaxies of the Local Group are from us at most, Mpc. */
const LOCAL_GROUP = 1.5;

function LocalGroup({ simulation }: { simulation: Simulation }) {
  const { galaxies } = simulation.cosmos;
  const members = galaxies.filter(({ position }) => length(position) < LOCAL_GROUP);
  const larger = magnification(simulation);
  return (
    <>
      <p>
        Two large spirals rule it: the Milky Way and the Andromeda Galaxy. Nearly all the others are
        small, and circle one of the two.
      </p>
      <KeyFacts
        facts={[
          ['Other galaxies shown', String(members.length)],
          ['To Andromeda', '2.5 million light-years'],
          ['Seen from', `${format.farAway(simulation.rig.distance)} away`],
        ]}
      />
      <Chapter title="What is real here">
        <p>
          The places are measured, with stars of known brightness. The dimmest dwarf galaxies are
          left out.
          {larger > 1.05 &&
            ` From here galaxies are drawn ${format.number(larger).replace(/0$/, '')} times larger than they are, or they would be specks. The distances between them are true.`}
        </p>
        <Sources sources={[NEAREST, DWARFS, CATALOGUE]} />
      </Chapter>
    </>
  );
}

function NearbyGalaxies({ simulation }: { simulation: Simulation }) {
  const { galaxies } = simulation.cosmos;
  return (
    <>
      <p>
        Every dot is a real galaxy. They gather in groups and in long threads, with emptier space in
        between. The closest large crowd is the Virgo Cluster.
      </p>
      <KeyFacts
        facts={[
          ['Galaxies', format.number(galaxies.length)],
          ['Virgo Cluster', '54 million light-years'],
          ['Seen from', `${format.farAway(simulation.rig.distance)} away`],
        ]}
      />
      <p>Blue dots are spirals with young stars, yellow ones are galaxies of old stars.</p>
      <Chapter title="What is real here">
        <p>
          The list holds galaxies that show in amateur telescopes, so dim ones are missing, and more
          of them the further you go. Two wedges are nearly empty because the dust of the Milky Way
          hides what is behind it.
        </p>
        <p>
          Most distances come from how fast a galaxy moves away. Groups pull on their galaxies,
          which blurs that by a few million light-years.
        </p>
        <Sources sources={[CATALOGUE, NEAREST, GROUPS, COSMOLOGY]} />
      </Chapter>
    </>
  );
}

function Superclusters({ simulation }: { simulation: Simulation }) {
  return (
    <>
      <p>
        Clusters of galaxies stand together in superclusters, along the threads of a web. Between
        them are huge regions with hardly a galaxy.
      </p>
      <KeyFacts
        facts={[
          ['Superclusters', String(superclusterList.length)],
          ['Boötes Void', 'about 330 million light-years wide'],
          ['Seen from', `${format.farAway(simulation.rig.distance)} away`],
        ]}
      />
      <Chapter title="What is real here">
        <p>
          The crowd in the middle are the listed galaxies. Around it, each supercluster is at its
          measured place, but its dots are examples for many galaxies. The black around them is not
          empty: nobody has mapped it all, and this app only holds a small part of what is mapped.
        </p>
        <Sources sources={[SUPERCLUSTERS, CATALOGUE, COSMOLOGY]} />
      </Chapter>
    </>
  );
}

const EDGE = { age: ageAt(0), distance: OLDEST_LIGHT_MPC, first: ageAt(LAST_SCATTERING) };

function ObservableUniverse() {
  return (
    <>
      <p>
        The coloured shell is where the oldest light started, when hot gas first became clear. It
        has travelled ever since the universe was {format.large(EDGE.first * 1e9)} years old. We are
        in the middle only because we look from here: others see a shell around themselves.
      </p>
      <KeyFacts
        facts={[
          ['Age', billions(EDGE.age)],
          ['To the shell, today', farMpc(EDGE.distance)],
          ['To the very edge', farMpc(HORIZON_MPC)],
          ['Shell was away then', farMpc(EDGE.distance / (1 + LAST_SCATTERING))],
          ['Furthest galaxy shown', `${farMpc(distanceTo(14.44))} (MoM-z14)`],
        ]}
      />
      <p>
        The edge is further than {format.large(EDGE.age * 1e9)} light-years because space grew while
        the light was on its way. What lies beyond, nobody knows.
      </p>
      <Chapter title="What is real here">
        <p>
          The {quasars.length} blue dots are measured quasars, the bright hearts of far galaxies.
          The named ones are at their real place too. The faint dots around them are examples: there
          are far more galaxies than anyone has listed.
        </p>
        <p>
          The spots on the shell are an example with about the measured size of one degree. The real
          ones differ by a hundred thousandth of the temperature, so the colours are made up.
        </p>
        <Sources sources={[COSMOLOGY, OLDEST, QUASARS]} />
      </Chapter>
    </>
  );
}
