import type { DiscPose } from '@/core/cosmos/sky.ts';
import type { GalaxyLook } from '@/core/cosmos/galaxyMaps.ts';

/** What is known about a galaxy beyond the catalogue. */
export interface KnownGalaxy {
  /** The name to show, if the catalogue has none. */
  name?: string;
  pose?: Partial<DiscPose>;
  look?: Partial<GalaxyLook>;
  story?: string;
  facts?: readonly (readonly [label: string, value: string])[];
  sources?: readonly string[];
}

const PITCH = 'Winding of the arms: Abdeen et al. 2020, arXiv 2002.02307';
const wikipedia = (page: string): string => `Wikipedia: ${page}`;

/** By the first name in the catalogue. The Hubble type and the shape on the sky come from there. */
export const knownGalaxies: Readonly<Record<string, KnownGalaxy>> = {
  'NGC 224': {
    pose: { inclination: 77, positionAngle: 38, nearSide: true, winding: 'S' },
    look: { arms: 2, pitch: 9, ring: 0.49, bar: 0.1, young: 0.75, dust: 1.3 },
    story:
      'The closest large galaxy. You can see it with the naked eye, as Abd al-Rahman al-Sufi did around 964. In 1925 Edwin Hubble proved with its pulsating stars that it lies far outside the Milky Way. The two may merge: the chance is about 50% in the next 10 billion years.',
    facts: [
      ['Stars', 'about a trillion'],
      ['Ring of young stars', '32,000 light-years from the centre'],
    ],
    sources: [
      wikipedia('Andromeda Galaxy'),
      'Near side and winding: Iye et al. 2019, arXiv 1910.10926',
    ],
  },
  'ESO056-115': {
    name: 'Large Magellanic Cloud',
    pose: { inclination: 41, positionAngle: 148, nearSide: true },
    look: { arms: 1, pitch: 20, bar: 0.42, ragged: 0.75, young: 1.5, dust: 0.45 },
    story:
      'A small galaxy that circles ours. From the south of the Earth you see it with the naked eye. It holds the Tarantula Nebula. In about 2.4 billion years it will probably fall into the Milky Way.',
    facts: [
      ['Stars', 'about 20 billion'],
      ['Mass', 'a hundredth of the Milky Way'],
    ],
    sources: [
      'Distance: Pietrzyński et al. 2019, Nature 567, 200',
      'Tilt and near side: Gaia, arXiv 2612.14073',
      wikipedia('Large Magellanic Cloud'),
    ],
  },
  'NGC 292': {
    look: { arms: 0, bar: 0.4, ragged: 1, young: 1.4, dust: 0.3 },
    story:
      'In its stars Henrietta Leavitt found the rule that tells how far away a pulsating star is. She published it in 1908, and with it began the measuring of the universe.',
    facts: [['Mass', 'about 7 billion Suns']],
    sources: [wikipedia('Small Magellanic Cloud')],
  },
  'NGC 598': {
    pose: { inclination: 54 },
    look: { arms: 2, pitch: 24, ragged: 0.45, young: 1.6 },
    story:
      'The third-largest galaxy of the Local Group. Its largest star nursery, NGC 604, is nearly 1,500 light-years wide.',
    facts: [['Stars', 'about 40 billion']],
    sources: [wikipedia('Triangulum Galaxy')],
  },
  'NGC 5194': {
    pose: { inclination: 22, positionAngle: 28, winding: 'S' },
    look: { arms: 2, pitch: 10.2, young: 1.5, dust: 1.2, ragged: 0.15 },
    story:
      'The first galaxy in which anybody saw spiral arms: Lord Rosse. Its small companion went through its disc 500 to 600 million years ago, and again 50 to 100 million years ago. That made the arms so clear.',
    sources: ['Distance: McQuinn et al. 2016, ApJ 826, 21', PITCH, wikipedia('Whirlpool Galaxy')],
  },
  'NGC 5195': {
    look: { arms: 0, bar: 0.15, young: 0.02, dust: 0.3 },
    story:
      'The small companion of the Whirlpool Galaxy, seen just behind the end of one of its arms. Its stars are old. A last burst of new ones came about 400 million years ago, and none form now.',
    sources: ['Stars and dust: Mentuch Cooper et al. 2012, arXiv 1206.2989', wikipedia('NGC 5195')],
  },
  'NGC 5457': {
    name: 'Pinwheel Galaxy',
    pose: { inclination: 7.6, positionAngle: 4 },
    look: { arms: 4, pitch: 23.3, young: 1.6, ragged: 0.3 },
    story:
      'Its neighbours pull on it, so one side is larger than the other. Six exploding stars were seen in it, the last one in 2023.',
    facts: [['Star nurseries counted', '1,264']],
    sources: [PITCH, wikipedia('Pinwheel Galaxy')],
  },
  'NGC 3031': {
    pose: { inclination: 44, positionAngle: 150 },
    look: { arms: 2, pitch: 13.3, young: 1.1 },
    story: 'It passed the Cigar Galaxy M82 a few hundred million years ago.',
    sources: [PITCH, wikipedia('Messier 82')],
  },
  'NGC 3034': {
    pose: { inclination: 80 },
    look: { arms: 2, pitch: 14, ragged: 0.6, young: 1.8, dust: 1.6, bar: 0.25 },
    story:
      'Since it met M81, stars have been born in its middle so fast that it shines about 100 times brighter than the middle of the Milky Way. A star explodes there about every ten years, and the blasts drive gas out of the disc.',
    sources: [wikipedia('Messier 82')],
  },
  'NGC 4594': {
    pose: { inclination: 84, positionAngle: 90 },
    look: { arms: 0, ring: 0.78, young: 0.5, dust: 2.2 },
    story: 'We see its ring of dust nearly from the side, in front of an unusually large bulge.',
    facts: [
      ['Black hole in the middle', 'about a billion Suns'],
      ['Globular star clusters', '1,200 to 2,000'],
    ],
    sources: ['Distance: McQuinn et al. 2016, AJ 152, 144', wikipedia('Sombrero Galaxy')],
  },
  'NGC 4486': {
    name: 'M87',
    story:
      'The giant in the middle of the Virgo Cluster. Its black hole was the first one ever photographed: the picture came out on 10 April 2019.',
    facts: [
      ['Black hole in the middle', '6.5 billion Suns'],
      ['Jet', 'at least 5,000 light-years long'],
      ['Globular star clusters', 'about 12,000'],
    ],
    sources: [wikipedia('Messier 87')],
  },
  'NGC 5128': {
    // Of the layer of dust, about 2 kpc out.
    pose: { inclination: 83, positionAngle: 120 },
    look: { arms: 0, ring: 0.42, young: 0.6, dust: 3, ragged: 0.4 },
    story:
      'A giant that swallowed a smaller spiral galaxy, whose dust still lies across it. Gas shoots out of its middle at half the speed of light.',
    facts: [['Black hole in the middle', '55 million Suns']],
    sources: [
      wikipedia('Centaurus A'),
      'Tilt of the dust: Quillen et al. 2010, PASA 27, 396, arXiv 0912.0632, table 1',
    ],
  },
  'NGC 628': {
    name: 'Phantom Galaxy',
    pose: { inclination: 7, positionAngle: 20, winding: 'Z' },
    look: { arms: 2, pitch: 13.9, young: 1.4 },
    sources: [PITCH],
  },
  'NGC 5236': { look: { arms: 2, pitch: 10.6, bar: 0.22, young: 1.6 }, sources: [PITCH] },
  'NGC 6946': { look: { arms: 5, pitch: 24.1, young: 1.7 }, sources: [PITCH] },
  'NGC 4321': { look: { arms: 2, pitch: 16.1, young: 1.3 }, sources: [PITCH] },
  'NGC 4254': { look: { arms: 4, pitch: 22.5, young: 1.4 }, sources: [PITCH] },
  'NGC 4579': { look: { arms: 2, pitch: 18.2 }, sources: [PITCH] },
  'NGC 2903': { look: { arms: 2, pitch: 24 }, sources: [PITCH] },
  'NGC 1566': { look: { arms: 2, pitch: 18.2, young: 1.4 }, sources: [PITCH] },
  'NGC 5033': { look: { pitch: 10.5 }, sources: [PITCH] },
  'NGC 1042': { look: { pitch: 22.4 }, sources: [PITCH] },
  'NGC 5701': { look: { pitch: 8.1 }, sources: [PITCH] },
  'NGC 5850': { look: { arms: 2, pitch: 7.4 }, sources: [PITCH] },
  'NGC 3938': { look: { pitch: 13.5 }, sources: [PITCH] },
  'NGC 4136': { look: { pitch: 12.1 }, sources: [PITCH] },
  'NGC 7479': { look: { arms: 2, pitch: 15.7 }, sources: [PITCH] },
  'NGC 7552': { look: { arms: 2, pitch: 27.6 }, sources: [PITCH] },
  'Sagittarius Dwarf': {
    story:
      'Behind the middle of the Milky Way, which is pulling it apart. That is why nobody noticed it until 1994. In less than a billion years nothing will be left of it but streams of stars.',
    sources: [wikipedia('Sagittarius Dwarf Spheroidal Galaxy')],
  },
  'IC 1101': {
    story:
      'One of the largest galaxies known, in the middle of the cluster Abell 2029. With its faint outskirts it is about 1.7 million light-years wide.',
    sources: [wikipedia('IC 1101')],
  },
  'NGC 1300': {
    pose: { winding: 'Z' },
    look: { arms: 2, pitch: 15, bar: 0.42, young: 1.2 },
    story:
      'The bar in its middle is huge. In the core sits a second, small spiral, 3,300 light-years wide.',
    sources: [wikipedia('NGC 1300')],
  },
  'NGC 1275': {
    name: 'Perseus A',
    story: 'The giant in the middle of the Perseus Cluster.',
    sources: [wikipedia('NGC 1275')],
  },
};

/** Galaxies with a line of their own in the list, by the first name in the catalogue. */
export const LISTED: readonly (readonly [title: string, names: readonly string[]])[] = [
  [
    'Around the Milky Way',
    ['ESO056-115', 'NGC 292', 'Sagittarius Dwarf', 'ESO356-004', 'ESO351-030', 'Draco Dwarf'],
  ],
  ['Local Group', ['NGC 224', 'NGC 598', 'NGC 221', 'NGC 205', 'NGC 6822', 'IC 10']],
  [
    'Further out',
    [
      ...['NGC 3031', 'NGC 3034', 'NGC 253', 'NGC 5128', 'NGC 5236', 'NGC 5457', 'NGC 4826'],
      ...['NGC 5194', 'NGC 628', 'NGC 4594', 'NGC 4486', 'NGC 4565', 'NGC 1365', 'NGC 1300'],
      ...['NGC 1275', 'NGC 4889'],
    ],
  ],
];
