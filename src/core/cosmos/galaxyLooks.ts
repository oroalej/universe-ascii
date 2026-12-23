import type { DiscPose } from '@/core/cosmos/sky.ts';
import type { GalaxyLook } from '@/core/cosmos/galaxyMaps.ts';

/** What is known about a galaxy beyond the catalogue. */
export interface KnownGalaxy {
  /** The name to show, if the catalogue has none. */
  name?: string;
  /** What kind of galaxy it is, if the type in the catalogue does not say. */
  type?: string;
  pose?: Partial<DiscPose>;
  look?: Partial<GalaxyLook>;
  story?: string;
  facts?: readonly (readonly [label: string, value: string])[];
  sources?: readonly string[];
}

const PITCH = 'Winding of the arms: Abdeen et al. 2020, arXiv 2002.02307';
const PHANGS = 'Tilt: Lang et al. 2020, ApJ 897, 122';
const THINGS = 'Tilt: de Blok et al. 2008, AJ 136, 2648';
const NEAR_SIDE = 'Near side: Iye et al. 2024, arXiv 2407.05737';
const wikipedia = (page: string): string => `Wikipedia: ${page}`;

/** By the first name in the catalogue. The Hubble type and the shape on the sky come from there. */
export const knownGalaxies: Readonly<Record<string, KnownGalaxy>> = {
  'NGC 224': {
    pose: { inclination: 71, positionAngle: 35, nearSide: true, winding: 'S' },
    look: { arms: 2, pitch: 9, ring: 0.49, bar: 0.1, young: 0.75, dust: 1.3 },
    story:
      'The closest large galaxy. You can see it with the naked eye, as Abd al-Rahman al-Sufi did around 964. In 1925 Edwin Hubble proved with its pulsating stars that it lies far outside the Milky Way. It comes towards us at about 110 km/s, and the two may merge in some 5 billion years. How likely that is, scientists still debate.',
    facts: [
      ['Stars', 'about a trillion'],
      ['Ring of young stars', '32,000 light-years from the centre'],
    ],
    sources: [
      wikipedia('Andromeda Galaxy'),
      'Future: van der Marel et al. 2012, arXiv 1205.6865; Sawala et al. 2025, arXiv 2408.00064; Wu et al. 2026, arXiv 2612.10982',
      'Tilt and near side: Iye et al. 2024, arXiv 2407.05737; winding: Iye et al. 2019, arXiv 1910.10926',
    ],
  },
  'ESO056-115': {
    name: 'Large Magellanic Cloud',
    pose: { inclination: 41, positionAngle: 148, nearSide: true },
    look: { arms: 1, pitch: 20, bar: 0.42, ragged: 0.75, young: 1.5, dust: 0.45 },
    story:
      'A small galaxy that circles ours. From the south of the Earth you see it with the naked eye. It holds the Tarantula Nebula. In one to three billion years it will probably fall into the Milky Way.',
    facts: [
      ['Stars', 'about 20 billion'],
      ['Mass', 'a hundredth of the Milky Way'],
    ],
    sources: [
      'Distance: Pietrzyński et al. 2019, Nature 567, 200',
      'Tilt and near side: Gaia, arXiv 2612.14073',
      'Fall into the Milky Way: Sawala et al. 2025, arXiv 2408.00064; Cautun et al. 2019, MNRAS 483, 2185',
      wikipedia('Large Magellanic Cloud'),
    ],
  },
  'NGC 292': {
    look: { arms: 0, bar: 0.4, ragged: 1, young: 1.4, dust: 0.3 },
    story:
      'In its stars Henrietta Leavitt found the rule that tells how far away a pulsating star is. She published it in 1908. With it, Edwin Hubble measured the distance of other galaxies.',
    facts: [['Mass', 'about 7 billion Suns']],
    sources: [wikipedia('Small Magellanic Cloud')],
  },
  'NGC 598': {
    pose: { inclination: 54, positionAngle: 23, nearSide: true, winding: 'Z' },
    look: { arms: 2, pitch: 24, ragged: 0.45, young: 1.6 },
    story:
      'The third-largest galaxy of the Local Group. Its largest star nursery, NGC 604, is nearly 1,500 light-years wide.',
    facts: [['Stars', 'about 40 billion']],
    sources: [NEAR_SIDE, wikipedia('Triangulum Galaxy')],
  },
  'NGC 5194': {
    pose: { inclination: 22, positionAngle: 28, winding: 'S' },
    look: { arms: 2, pitch: 10.2, young: 1.5, dust: 1.2, ragged: 0.15 },
    story:
      'The first galaxy in which anybody saw spiral arms: Lord Rosse. Its small companion may have gone through its disc 500 to 600 million years ago, and again 50 to 100 million years ago. That is believed to have made the spiral.',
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
    pose: { inclination: 7.6, positionAngle: 4, winding: 'S' },
    look: { arms: 4, pitch: 23.3, young: 1.6, ragged: 0.3 },
    story:
      'Its neighbours pull on it, so one side is larger than the other. Several exploding stars were seen in it, the last one in 2023.',
    facts: [['Star nurseries counted', '1,264']],
    sources: [PITCH, wikipedia('Pinwheel Galaxy')],
  },
  'NGC 3031': {
    pose: { inclination: 59, positionAngle: 150, nearSide: false, winding: 'S' },
    look: { arms: 2, pitch: 13.3, young: 1.1 },
    story: 'It passed the Cigar Galaxy M82 a few hundred million years ago.',
    sources: [THINGS, PITCH, wikipedia('Messier 82')],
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
    look: { arms: 0, ring: 0.67, ringWidth: 0.08, young: 0.3, dust: 3 },
    story:
      'We see its disc nearly from the side, with a ring of dust in front of an unusually large bulge. The dust lies 20,000 to 29,000 light-years from the middle, and most new stars form there.',
    facts: [
      ['Black hole in the middle', 'about a billion Suns'],
      ['Globular star clusters', '1,200 to 2,000'],
    ],
    sources: [
      'Distance: McQuinn et al. 2016, AJ 152, 144',
      'Tilt and ring of dust: De Looze et al. 2012, arXiv 1109.0212',
      wikipedia('Sombrero Galaxy'),
    ],
  },
  'NGC 4486': {
    name: 'M87',
    story:
      'A giant in or near the middle of the Virgo Cluster. Its black hole was the first one ever pictured: the image came out on 10 April 2019.',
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
      'A giant that seems to have collided with a smaller spiral galaxy. A band of dust lies across it. A jet shoots out of its middle, and its inner parts move at about half the speed of light.',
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
    story:
      'Two clear arms, seen straight from above. Pierre Méchain found it in 1780. Three exploding stars were seen in it, in 2002, 2003 and 2013.',
    sources: [PITCH, wikipedia('Messier 74')],
  },
  'NGC 5236': {
    pose: { inclination: 24, positionAngle: 45, nearSide: true, winding: 'Z' },
    look: { arms: 2, pitch: 10.6, bar: 0.22, young: 1.6 },
    story:
      'One of the closest and brightest barred spirals. Six exploding stars were seen in it since 1923. Within the last billion years it probably met the small galaxy NGC 5253, and in the middle of both many stars were born.',
    sources: ['Tilt: Lundgren et al. 2004, arXiv astro-ph/0309787', PITCH, wikipedia('Messier 83')],
  },
  'NGC 253': {
    pose: { inclination: 76, positionAngle: 52, nearSide: true, winding: 'Z' },
    look: { arms: 2, bar: 0.2, young: 1.5, dust: 1.6 },
    story:
      'Caroline Herschel found it in 1783 while she was looking for comets. In its middle stars are born so fast that very large star clusters have formed there.',
    sources: [NEAR_SIDE, wikipedia('Sculptor Galaxy')],
  },
  'NGC 4826': {
    pose: { inclination: 65, positionAngle: 121, nearSide: true },
    look: { arms: 2, pitch: 11, ring: 0.17, ringWidth: 0.05, young: 0.5, dust: 2.4 },
    story:
      'A band of dust in front of its bright middle gave it its name. Its outer gas turns the other way than its inner gas and its stars, so it may have come from a small galaxy that was swallowed.',
    sources: [THINGS, wikipedia('Black Eye Galaxy')],
  },
  'NGC 4258': {
    name: 'M106',
    pose: { inclination: 72, positionAngle: 150, nearSide: false, winding: 'S' },
    look: { arms: 2, bar: 0.15, young: 1.3 },
    story:
      'Besides its usual arms it has two extra ones, which glow in X-rays, light and radio waves. Jets from the black hole in the middle probably make shock waves there that heat the gas.',
    facts: [['Black hole in the middle', '39 million Suns']],
    sources: [
      'Tilt: van Albada 1980; the extra arms: Chandra X-ray Center, “Galactic pyrotechnics”',
      wikipedia('Messier 106'),
    ],
  },
  'NGC 6744': {
    pose: { inclination: 53, positionAngle: 14, nearSide: true, winding: 'S' },
    look: { arms: 5, ring: 0.3, bar: 0.16, young: 1.4 },
    story:
      'It probably looks much like our own galaxy does from outside, with its long bulge and its ragged arms.',
    sources: [PHANGS, wikipedia('NGC 6744')],
  },
  'NGC 1232': {
    pose: { inclination: 30, positionAngle: 90, nearSide: true, winding: 'Z' },
    look: { arms: 5, bar: 0.1, young: 1.6 },
    story: 'We see it nearly from above. More than 970 clouds in it glow around young stars.',
    sources: ['Tilt: van Zee & Bryant 1999, arXiv astro-ph/9907278', wikipedia('NGC 1232')],
  },
  'NGC 1365': {
    name: 'Great Barred Spiral',
    pose: { inclination: 55, positionAngle: 21, nearSide: true, winding: 'Z' },
    look: { arms: 2, pitch: 30, bar: 0.36, young: 1.3 },
    story:
      'A giant about 300,000 light-years wide. Its bar takes about 350 million years to turn once. The black hole in its middle turns nearly as fast as it can.',
    facts: [['Black hole in the middle', '2 million Suns']],
    sources: [PHANGS, wikipedia('NGC 1365')],
  },
  'NGC 4565': {
    pose: { inclination: 87.5, positionAngle: 135 },
    look: { arms: 2, bar: 0.18, ring: 0.4, dust: 2.2 },
    story:
      'We see its thin disc exactly from the side, so it looks like a needle. The Spitzer telescope confirmed that there is a bar in the middle.',
    sources: [wikipedia('NGC 4565')],
  },
  'NGC 4038': {
    look: { arms: 2, pitch: 25, ragged: 0.8, young: 1.1, dust: 1.6 },
    story:
      'Two spiral galaxies, NGC 4038 and NGC 4039, that went through each other about 600 million years ago. Where their gas clashes, stars are born by the thousands. In about 400 million years their middles will merge. Two long tails of stars gave them their name; they are fainter than what you see here.',
    sources: ['Distance: Schweizer et al. 2008, AJ 136, 1482', wikipedia('Antennae Galaxies')],
  },
  'NGC 4039': {
    look: { arms: 2, pitch: 25, ragged: 0.8, young: 1, dust: 1.6 },
    story: 'The southern one of the two galaxies that merge as the Antennae.',
    sources: ['Distance: Schweizer et al. 2008, AJ 136, 1482', wikipedia('Antennae Galaxies')],
  },
  'Cartwheel Galaxy': {
    type: 'Ring galaxy',
    // Of the outer ring in the picture.
    pose: { inclination: 44, positionAngle: 124 },
    look: { arms: 0, ring: 0.85, ringWidth: 0.05, young: 2.2, dust: 0.6, ragged: 0.3 },
    story:
      'A smaller galaxy flew right through it, 200 to 300 million years before the moment that we see. Since then a wave runs outwards like a ring on water, and stars are born where it passes.',
    facts: [['The ring grows by', 'about 50 km/s']],
    sources: [
      'Tilt and speed: Higdon 1996, in Appleton & Struck-Marcell 1996, Fundamentals of Cosmic Physics 16, 111',
      wikipedia('Cartwheel Galaxy'),
    ],
  },
  "Hoag's Object": {
    type: 'Ring galaxy',
    pose: { inclination: 18, positionAngle: 43 },
    look: { arms: 0, ring: 0.68, ringWidth: 0.1, young: 1.4, dust: 0.2 },
    story:
      'A ball of old, yellow stars with a nearly perfect ring of young, blue ones around it, and a wide gap in between. How it came to be is not known.',
    sources: [
      'Tilt, ring and middle: Finkelman et al. 2011, arXiv 1108.3079',
      wikipedia('Hoag’s Object'),
    ],
  },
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
  'ESO356-004': {
    story:
      'It has six ball-shaped star clusters of its own, many for such a small galaxy. The largest was found before the galaxy itself, which Harlow Shapley discovered in 1938.',
    sources: [wikipedia('Fornax Dwarf')],
  },
  'ESO351-030': {
    story:
      'Harlow Shapley found it in 1937. It has hardly any heavy elements, only 4% of what the Milky Way has. One of its stars holds less of them than any other known outside our galaxy.',
    sources: [wikipedia('Sculptor Dwarf Galaxy')],
  },
  'Draco Dwarf': {
    story:
      'One of the faintest companions of the Milky Way, only as bright as 200,000 Suns. Albert Wilson found it in 1954. In 2007 no other object was known in which dark matter outweighs the rest by so much.',
    sources: [wikipedia('Draco Dwarf')],
  },
  'NGC 221': {
    story:
      'Small and very dense: half of its stars are within 330 light-years of the middle. It may be what is left of a spiral galaxy that merged with Andromeda about two billion years ago.',
    facts: [['Black hole in the middle', '1.5 to 5 million Suns']],
    sources: [wikipedia('Messier 32')],
  },
  'NGC 205': {
    story:
      'Charles Messier saw this companion of Andromeda in 1773 but left it out of his list. Caroline Herschel found it again in 1783. It became number 110 in 1967, the last one on the list.',
    sources: [wikipedia('Messier 110')],
  },
  'NGC 6822': {
    story:
      'E. E. Barnard found it in 1884. In 1925 Edwin Hubble worked out how far away it is, from stars that pulsate. No distance beyond the Magellanic Clouds had been measured before.',
    sources: [wikipedia('NGC 6822')],
  },
  'IC 10': {
    story:
      'The only galaxy known in our group where new stars are born in a great burst. It lies near the plane of the Milky Way, so dust hides much of it. That it belongs to the group was only confirmed in 1996.',
    sources: [wikipedia('IC 10')],
  },
  'NGC 4889': {
    story:
      'The giant in the Coma Cluster. William Herschel found it in 1785. The black hole in its middle is one of the heaviest known.',
    facts: [['Black hole in the middle', '6 to 37 billion Suns']],
    sources: [wikipedia('NGC 4889')],
  },
  'IC 1101': {
    story:
      'One of the largest galaxies known, in the middle of the cluster Abell 2029. With its faint outskirts it is about 1.7 million light-years wide.',
    sources: [wikipedia('IC 1101')],
  },
  'NGC 1300': {
    pose: { inclination: 32, positionAngle: 98, nearSide: true, winding: 'Z' },
    look: { arms: 2, pitch: 15, bar: 0.42, young: 1.2 },
    story:
      'The bar in its middle is huge. In the core sits a second, small spiral, 3,300 light-years wide.',
    sources: [PHANGS, wikipedia('NGC 1300')],
  },
  'NGC 1275': {
    name: 'Perseus A',
    story:
      'The giant in the middle of the Perseus Cluster. Threads of gas up to 20,000 light-years long hang around it, and weak magnetic fields may hold them together. Another galaxy races towards it at 3,000 km/s.',
    facts: [['Black hole and gas in the middle', 'about 800 million Suns']],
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
      ...['NGC 5194', 'NGC 628', 'NGC 4594', 'NGC 4258', 'NGC 6744', 'NGC 4565', 'NGC 1232'],
      ...['NGC 1365', 'NGC 1300', 'NGC 4038', 'NGC 4486', 'NGC 1275', 'NGC 4889'],
      ...['Cartwheel Galaxy', "Hoag's Object"],
    ],
  ],
];
