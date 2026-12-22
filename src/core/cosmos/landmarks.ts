import galaxyClusterData from '@/core/cosmos/galaxyClusters.json';
import quasarData from '@/core/cosmos/quasars.json';
import superclusterData from '@/core/cosmos/superclusters.json';
import { distanceTo } from '@/core/cosmos/cosmology.ts';

/** Millions of light-years in a megaparsec. */
export const MLY_PER_MPC = 3.261563777;

export interface Landmark {
  id: string;
  name: string;
  /** Other names to find it by. */
  also?: string;
  kind:
    | 'Cluster of galaxies'
    | 'Supercluster'
    | 'Empty region'
    | 'Quasar'
    | 'Early galaxy'
    | 'Explosion';
  /** Degrees. */
  ra: number;
  dec: number;
  /** Distance today and radius, Mpc. */
  distance: number;
  radius: number;
  redshift?: number;
  facts: readonly (readonly [label: string, value: string])[];
  story: string;
  sources: readonly string[];
}

const wikipedia = (page: string): string => `Wikipedia: ${page}`;

const CLUSTER_STORIES: Readonly<Record<string, string>> = {
  'Virgo Cluster':
    'The closest large cluster, with 1,300 to 2,000 galaxies. Its pull makes us drift away from it about a tenth slower than we would otherwise.',
  'Coma Cluster':
    'More than 1,000 galaxies. In 1933 Fritz Zwicky saw that they move too fast for the matter we can see, and wrote that dark matter must hold them together.',
  'Perseus Cluster':
    'Brighter in X-rays than any other cluster. Its hot gas carries sound waves, 57 octaves below the middle of a piano.',
};
/** Radius of a cluster of galaxies, 1.5 / h Mpc: Abell 1958, ApJS 3, 211. */
const CLUSTER_RADIUS = 1.5 / 0.6766;
export const galaxyClusters: readonly Landmark[] = galaxyClusterData.map((row) => {
  const [name, ra, dec, distance, redshift] = row as [string, ...number[]];
  return {
    ...{ id: name.toLowerCase().replaceAll(' ', '-'), name, kind: 'Cluster of galaxies' },
    ...{ ra, dec, distance, redshift, facts: [] },
    radius: CLUSTER_RADIUS,
    story:
      CLUSTER_STORIES[name] ??
      'Hundreds of galaxies, held together by their gravity and by dark matter.',
    sources: [
      name === 'Fornax Cluster'
        ? 'Place and redshift: its galaxy NGC 1399 in OpenNGC'
        : 'Place and redshift: R. Powell, Atlas of the Universe, nearby superclusters',
      name === 'Fornax Cluster' || name === 'Virgo Cluster'
        ? 'Distance: Blakeslee et al. 2009, ApJ 694, 556'
        : 'Distance: from the redshift, with Planck 2020, A&A 641, A6',
      'Width: Abell 1958, ApJS 3, 211 (the same for all)',
    ],
  };
});

/** Clusters of clusters: name, place, distance in millions of light-years, number of rich clusters. */
export const superclusterList = (
  superclusterData as [string, number, number, number, number][]
).map(([name, ra, dec, mly, clusters]) => ({
  name,
  ra,
  dec,
  distance: mly / MLY_PER_MPC,
  clusters,
}));

const SUPERCLUSTER_STORIES: Readonly<Record<string, string>> = {
  Shapley:
    'One of the densest crowds of galaxies anywhere. It may be one reason why the Milky Way moves in that direction.',
  Horologium: 'About 550 million light-years long.',
  'Perseus-Pisces': 'A long chain of clusters, and one of our neighbours.',
};
export const superclusters: readonly Landmark[] = superclusterList
  .filter(({ name }) => name)
  .map(({ name, ra, dec, distance, clusters }) => ({
    ...{ id: `${name.toLowerCase().replace(' ', '-')}-supercluster`, name: `${name} Supercluster` },
    ...{ kind: 'Supercluster', ra, dec, distance, radius: 14 + 9 * Math.sqrt(clusters) },
    facts: [['Rich clusters in it', String(clusters)]],
    story:
      SUPERCLUSTER_STORIES[name] ??
      'A region where clusters of galaxies stand closer together than elsewhere.',
    sources: [
      'List by R. Powell, Atlas of the Universe, after Zucca et al. 1993, ApJ 407, 470, and others',
    ],
  }));

export const voids: readonly Landmark[] = [
  {
    ...{ id: 'bootes-void', name: 'Boötes Void', also: 'bootes void great nothing' },
    ...{ kind: 'Empty region', ra: 222.5, dec: 46, distance: 700 / MLY_PER_MPC, radius: 62 },
    facts: [
      ['Galaxies found in it', '60'],
      ['Usual for its size', 'about 2,000'],
    ],
    story:
      'Robert Kirshner’s team found this hole in 1981, while they measured the distances of galaxies.',
    sources: [wikipedia('Boötes Void')],
  },
];

const far = (
  redshift: number,
  place: Omit<Landmark, 'distance' | 'radius' | 'redshift' | 'sources'>,
  sources: readonly string[],
): Landmark => ({ ...place, redshift, distance: distanceTo(redshift), radius: 0.03, sources });

/** Single objects very far away. The distance follows from the redshift. */
export const farObjects: readonly Landmark[] = [
  far(
    0.158339,
    {
      ...{ id: '3c-273', name: '3C 273', kind: 'Quasar', ra: 187.278, dec: 2.0525 },
      facts: [
        ['Black hole', 'about 900 million Suns'],
        ['Jet', 'about 200,000 light-years long'],
      ],
      story:
        'The first quasar whose distance was known. In 1963 Maarten Schmidt saw that this “star” is billions of light-years away, so it has to outshine whole galaxies.',
    },
    [wikipedia('3C 273')],
  ),
  far(
    2.219,
    {
      ...{ id: 'ton-618', name: 'TON 618', kind: 'Quasar', ra: 187.104, dec: 31.4772 },
      facts: [
        ['Black hole', '41 to 66 billion Suns'],
        ['Light', '140 trillion Suns'],
      ],
      story: 'It has one of the heaviest black holes known.',
    },
    [wikipedia('TON 618')],
  ),
  far(
    7.085,
    {
      ...{ id: 'ulas-j1120-0641', name: 'ULAS J1120+0641', kind: 'Quasar', ra: 170.006, dec: 6.69 },
      ...{ facts: [], story: 'When it was found in 2011 it was the most distant quasar known.' },
    },
    ['Mortlock et al. 2011, Nature 474, 616'],
  ),
  far(
    8.13,
    {
      ...{ id: 'dun-aonghasa', name: 'Dún Aonghasa', also: 'J1504+6252 dun aonghasa quasar' },
      ...{ kind: 'Quasar', ra: 226.2, dec: 62.87 },
      facts: [['Black hole', '360 million Suns']],
      story:
        'The most distant quasar in this map. It already shone 630 million years after the beginning.',
    },
    ['Wolf et al. 2026, A&A 715, A356'],
  ),
  far(
    8.2,
    {
      ...{ id: 'grb-090423', name: 'GRB 090423', kind: 'Explosion', ra: 148.888, dec: 18.1497 },
      facts: [['Seen for', 'about 10 seconds']],
      story:
        'A star that exploded 630 million years after the beginning. The flash reached us on 23 April 2009.',
    },
    ['Tanvir et al. 2009, Nature 461, 1254', wikipedia('GRB 090423')],
  ),
  far(
    10.6034,
    {
      ...{ id: 'gn-z11', name: 'GN-z11', kind: 'Early galaxy', ra: 189.106, dec: 62.242 },
      facts: [
        ['Width', 'about 4,000 light-years'],
        ['Black hole', '1.6 million Suns'],
      ],
      story: 'Found with the Hubble telescope, and for years the most distant galaxy known.',
    },
    [wikipedia('GN-z11')],
  ),
  far(
    14.1793,
    {
      ...{ id: 'jades-gs-z14-0', name: 'JADES-GS-z14-0', kind: 'Early galaxy' },
      ...{ ra: 53.0829, dec: -27.8556 },
      facts: [['Radius of its bright part', '850 light-years']],
      story: 'The Webb telescope found it in 2024. It is surprisingly bright for its time.',
    },
    ['Carniani et al. 2024, Nature 633, 318', wikipedia('JADES-GS-z14-0')],
  ),
  far(
    14.44,
    {
      ...{ id: 'mom-z14', name: 'MoM-z14', kind: 'Early galaxy', ra: 150.0933, dec: 2.2731 },
      facts: [
        ['Radius', '241 light-years'],
        ['Mass of its stars', '100 million Suns'],
      ],
      story:
        'The most distant galaxy whose distance has been confirmed when this map was made, in December 2026.',
    },
    ['Naidu et al. 2026, OJAp 9, arXiv 2505.11263'],
  ),
];

/** Every 25th quasar or so of the list by Véron-Cetty & Véron: place and redshift. */
export const quasars: readonly { ra: number; dec: number; distance: number; redshift: number }[] = (
  quasarData as [number, number, number][]
).map(([ra, dec, redshift]) => ({ ra, dec, redshift, distance: distanceTo(redshift) }));
