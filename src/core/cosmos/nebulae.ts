import type { NebulaId } from '@/core/cosmos/nebulaShapes.ts';

export interface Nebula {
  id: NebulaId;
  name: string;
  /** Other names to find it by. */
  also: string;
  kind:
    | 'Star nursery'
    | 'Dark cloud'
    | 'Bubble around a hot star'
    | 'Remains of an exploded star'
    | 'Shell of a dying star';
  /** Degrees. */
  ra: number;
  dec: number;
  /** Distance and how far it reaches from the middle, parsecs. */
  distance: number;
  radius: number;
  facts: readonly (readonly [label: string, value: string])[];
  story: string;
  /** What is measured about its shape in depth. */
  shape: string;
  sources: readonly string[];
}

/** From hours, minutes and seconds, and degrees, minutes and seconds. */
const at = (h: number, m: number, s: number, d: number, dm: number, ds: number) => {
  const south = Object.is(d, -0) || d < 0;
  return { ra: 15 * (h + m / 60 + s / 3600), dec: d + ((south ? -1 : 1) * (dm + ds / 60)) / 60 };
};
const wikipedia = (page: string): string => `Wikipedia: ${page}`;

export const nebulae: readonly Nebula[] = [
  {
    ...{ id: 'orion', name: 'Orion Nebula', also: 'M42 NGC 1976', kind: 'Star nursery' },
    ...{ ...at(5, 35, 16.5, -5, 23, 23), distance: 388.5, radius: 4 },
    facts: [
      ['Lit by', 'Theta¹ Orionis C'],
      ['Star to wall', '0.65 light-years'],
    ],
    story:
      'The closest place where large stars are born. You can see it with the naked eye, as the middle “star” in the sword of Orion.',
    shape:
      'We look into a hollow in the front of a dark cloud. A star just in front of it burns its way in, and the glow is a thin skin on the wall. The straight edge in the south-east is a wall seen from its side.',
    sources: [
      'Distance: Kounkel et al. 2017, ApJ 834, 142',
      'Shape: Wen & O’Dell 1995, ApJ 438, 784; O’Dell et al. 2009, AJ 137, 367',
    ],
  },
  {
    ...{ id: 'horsehead', name: 'Horsehead Nebula', also: 'Barnard 33 IC 434', kind: 'Dark cloud' },
    ...{ ...at(5, 40, 59, -2, 27, 30), distance: 422, radius: 1.2 },
    facts: [
      ['Head', '8 × 6 arcminutes'],
      ['Curtain lit by', 'Sigma Orionis'],
    ],
    story: 'A pillar of cold dust. It only shows because hydrogen glows behind it.',
    shape:
      'That the dark cloud is in front of the curtain is certain. How thick both are is a guess, and the outline is simplified.',
    sources: [wikipedia('Horsehead Nebula')],
  },
  {
    ...{ id: 'rosette', name: 'Rosette Nebula', also: 'NGC 2237 NGC 2244', kind: 'Star nursery' },
    ...{ ...at(6, 31, 55, 4, 56, 30), distance: 1500, radius: 24 },
    facts: [
      ['Hole in the middle', '30 to 39 light-years wide'],
      ['Ring of dark cloud', 'tilted by 30°'],
    ],
    story: 'Wind from the young stars of NGC 2244 has blown the hole in the middle.',
    shape:
      'Measured: the hole, the glowing ring around it, and a ring of cold cloud that is tilted by 30°. That the cloud is a flat sheet is a model, which fits the size of the hole.',
    sources: [
      'Shape and distance: arXiv 2509.10665',
      'Flat cloud: Wareing et al. 2018, MNRAS 475, 3598',
    ],
  },
  {
    ...{ id: 'eagle', name: 'Eagle Nebula', also: 'M16', kind: 'Star nursery' },
    ...{ ...at(18, 18, 45.1, -13, 47, 13), distance: 1740, radius: 12 },
    facts: [['In it', 'the Pillars of Creation']],
    story:
      'A young star cluster lights a cloud of gas and wears it away. The Pillars of Creation stand in its south-east.',
    shape: 'The outline and the hollow around the cluster are measured. The depth is a guess.',
    sources: [wikipedia('Eagle Nebula')],
  },
  {
    ...{ id: 'pillars', name: 'Pillars of Creation', also: 'in the Eagle Nebula M16' },
    ...{ kind: 'Star nursery', ra: 274.72766, dec: -13.83775, distance: 1740, radius: 1 },
    facts: [
      ['Longest pillar', '4 light-years'],
      ['Mass', '200 Suns'],
      ['They lose', '70 Suns every million years'],
    ],
    story:
      'Columns of cold gas and dust that the light of young stars has not worn away yet. New stars form in their tips. The Hubble telescope made them famous in 1995. In about three million years they will be gone.',
    shape:
      'Measured: the tip of the longest pillar is behind the star cluster and leans towards us. The others are in front of the cluster and lean away.',
    sources: ['Shape: McLeod et al. 2015, MNRAS 450, 1057, ESO release 1518'],
  },
  {
    ...{ id: 'lagoon', name: 'Lagoon Nebula', also: 'M8 NGC 6523', kind: 'Star nursery' },
    ...{ ...at(18, 3, 37, -24, 23, 12), distance: 1250, radius: 16 },
    facts: [['Size', '110 × 50 light-years']],
    story:
      'You can just see it without a telescope. From the middle latitudes of the north, only one other star nursery can be seen like that: the Orion Nebula.',
    shape: 'Its outline is measured. Its depth is a guess: about as deep as it is high.',
    sources: [wikipedia('Lagoon Nebula')],
  },
  {
    ...{ id: 'trifid', name: 'Trifid Nebula', also: 'M20 NGC 6514', kind: 'Star nursery' },
    ...{ ...at(18, 2, 23, -23, 1, 48), distance: 1260, radius: 6.4 },
    facts: [['Radius', '21 light-years']],
    story:
      'Three lanes of dust cut the red part into three. The blue part in the north only reflects starlight.',
    shape: 'The outline and the lanes are measured. Their depth is a guess.',
    sources: [wikipedia('Trifid Nebula')],
  },
  {
    ...{ id: 'carina', name: 'Carina Nebula', also: 'NGC 3372 Eta Carinae', kind: 'Star nursery' },
    ...{ ...at(10, 45, 8.5, -59, 52, 4), distance: 2600, radius: 55 },
    facts: [
      ['Radius', 'about 230 light-years with its faint parts'],
      ['Brightest star', 'Eta Carinae'],
    ],
    story:
      'Four times as large as the Orion Nebula and even brighter. In the 1840s its star Eta Carinae flared up and was for a time the second-brightest in the sky.',
    shape: 'Only the bright inner part is drawn. Its depth is a guess.',
    sources: ['Distance: Kuhn et al. 2019, ApJ 870, 32', wikipedia('Carina Nebula')],
  },
  {
    ...{ id: 'north-america', name: 'North America Nebula', also: 'NGC 7000 Pelican' },
    ...{ kind: 'Star nursery', ...at(20, 59, 17.1, 44, 31, 44), distance: 795, radius: 17 },
    facts: [['North to south', '90 light-years']],
    story:
      'Its outline looks like North America. A dark cloud in front divides one large glowing cloud into this part and the Pelican Nebula.',
    shape: 'That the dust lies in front is certain. How deep everything is, is a guess.',
    sources: ['Distance: Kuhn et al. 2020, ApJ 899, 128', wikipedia('North America Nebula')],
  },
  {
    ...{ id: 'tarantula', name: 'Tarantula Nebula', also: '30 Doradus NGC 2070 R136' },
    ...{ kind: 'Star nursery', ...at(5, 38, 38, -69, 5, 42), distance: 49_590, radius: 140 },
    facts: [
      ['Radius', '931 light-years with its faint parts'],
      ['Lies in', 'the Large Magellanic Cloud'],
    ],
    story:
      'The most active place of star birth in all the galaxies around us. If it were as close as the Orion Nebula, it would cast shadows at night.',
    shape:
      'Many shells around groups of stars overlap here. Where each one is, is an example. Only the bright part is drawn.',
    sources: [wikipedia('Tarantula Nebula'), 'Distance: Pietrzyński et al. 2019, Nature 567, 200'],
  },
  {
    ...{ id: 'crab', name: 'Crab Nebula', also: 'M1 supernova 1054' },
    ...{ kind: 'Remains of an exploded star', ...at(5, 34, 31.94, 22, 0, 52.2) },
    ...{ distance: 2000, radius: 2.3 },
    facts: [
      ['Seen to explode', 'in 1054'],
      ['It grows by', '1,500 km/s'],
      ['In the middle', 'a neutron star, 30.2 turns a second'],
    ],
    story:
      'Astronomers in China wrote down a new star on 4 July 1054. It was bright enough to see by day, and by night for two years.',
    shape:
      'Measured in three dimensions: not an egg but a heart, pinched where the ring of the pulsar’s wind presses, and with one narrow jet in the north.',
    sources: [
      'Shape: Martin, Milisavljevic & Drissen 2021, MNRAS 502, 1864',
      'Jet: arXiv 2606.26231. Distance: Trimble 1973, PASP 85, 579',
    ],
  },
  {
    ...{ id: 'veil', name: 'Veil Nebula', also: 'Cygnus Loop NGC 6960 NGC 6992 Witch’s Broom' },
    ...{ kind: 'Remains of an exploded star', ...at(20, 51, 0, 30, 40, 0) },
    ...{ distance: 725, radius: 18.5 },
    facts: [['Width', '120 light-years']],
    story:
      'A star about 20 times as heavy as the Sun blew up here 10,000 to 20,000 years ago. The blast is still running.',
    shape:
      'A thin skin around a hollow sphere, with a bulge in the south where the wave broke out. It only glows where it runs into clouds.',
    sources: ['Shape and distance: Fesen et al. 2021, MNRAS 507, 244'],
  },
  {
    ...{ id: 'cassiopeia-a', name: 'Cassiopeia A', also: 'Cas A supernova' },
    ...{ kind: 'Remains of an exploded star', ...at(23, 23, 24, 58, 48, 54) },
    ...{ distance: 3400, radius: 2.4 },
    facts: [
      ['Radius of the main shell', '6 light-years'],
      ['It grows by', '4,000 to 6,000 km/s'],
    ],
    story:
      'The light of the explosion reached us around 1667, but nobody is known for certain to have seen it.',
    shape:
      'Measured in three dimensions: the main shell is made of about six rings, where bubbles pushed through it. How large the northern and the south-eastern ones are is known; the others are placed by eye.',
    sources: ['Shape: Milisavljevic & Fesen 2015, Science 347, 526', wikipedia('Cassiopeia A')],
  },
  {
    ...{ id: 'ring', name: 'Ring Nebula', also: 'M57 NGC 6720', kind: 'Shell of a dying star' },
    ...{ ...at(18, 53, 35.1, 33, 1, 45), distance: 782, radius: 0.36 },
    facts: [
      ['Main ring', '75 × 55 arcseconds'],
      ['Age', 'about 6,000 years'],
    ],
    story:
      'A star threw off these outer layers. What is left of it in the middle is becoming a white dwarf.',
    shape:
      'Measured: no ring at all, but an egg with three different widths. We look into it from its open end.',
    sources: ['Shape and distance: arXiv 2501.12223', wikipedia('Ring Nebula')],
  },
  {
    ...{ id: 'helix', name: 'Helix Nebula', also: 'NGC 7293 Eye of God' },
    ...{ kind: 'Shell of a dying star', ...at(22, 29, 38.5, -20, 50, 14), distance: 200 },
    radius: 0.85,
    facts: [
      ['Age', '10,600 years'],
      ['Star in the middle', '120,000 K'],
      ['Knots with tails', 'about 40,000'],
    ],
    story:
      'One of the closest of its kind. Each of its knots is about as large as the solar system.',
    shape:
      'Measured: an inner disc and a wider ring that stand at nearly right angles to each other. Together they look like a coil.',
    sources: [
      'Shape: O’Dell, McCullough & Meixner 2004, AJ 128, 2339',
      'Knots: O’Dell et al. 2002, AJ 123, 3329',
    ],
  },
  {
    ...{ id: 'cats-eye', name: 'Cat’s Eye Nebula', also: 'NGC 6543' },
    ...{ kind: 'Shell of a dying star', ...at(17, 58, 33.4, 66, 37, 59), distance: 1310 },
    radius: 0.13,
    facts: [
      ['Age', 'about 2,100 years'],
      ['Star in the middle', '80,000 K'],
    ],
    story:
      'William Herschel found it in 1786. Its star seems to have thrown off shell after shell, at even intervals.',
    shape:
      'Measured: an egg inside two joined bubbles, a ring where they meet, and two jets that point another way.',
    sources: [
      'Shape: Clairmont, Steffen & Koning 2022, MNRAS 516, 2711',
      'Distance: Chornay & Walton 2021, A&A 656, A110',
      wikipedia('Cat’s Eye Nebula'),
    ],
  },
  {
    ...{ id: 'butterfly', name: 'Butterfly Nebula', also: 'NGC 6302 Bug Nebula' },
    ...{ kind: 'Shell of a dying star', ...at(17, 13, 44.2, -37, 6, 16), distance: 1170 },
    radius: 0.62,
    facts: [['Wings thrown off', 'about 2,250 years ago']],
    story:
      'A thick ring of dust and gas lies around the star and hides it. It is thought to be the reason why the gas streamed out in two wings.',
    shape: 'Measured: the wings lie 15° from the plane of our sky, the ring runs north to south.',
    sources: ['Shape and distance: arXiv 1405.7518', wikipedia('NGC 6302')],
  },
  {
    ...{ id: 'dumbbell', name: 'Dumbbell Nebula', also: 'M27 NGC 6853' },
    ...{ kind: 'Shell of a dying star', ...at(19, 59, 36.3, 22, 43, 16), distance: 389 },
    radius: 0.52,
    facts: [
      ['Size', '1.44 × 1.01 light-years from the middle'],
      ['Age', 'about 9,800 years'],
    ],
    story: 'The first of its kind ever found, by Charles Messier in 1764.',
    shape:
      'Measured: an egg that we see from its side. From its end it would look like the Ring Nebula.',
    sources: [wikipedia('Dumbbell Nebula')],
  },
  {
    ...{ id: 'omega', name: 'Omega Nebula', also: 'M17 Swan NGC 6618', kind: 'Star nursery' },
    ...{ ...at(18, 20, 47, -16, 10, 18), distance: 1980, radius: 2.8 },
    facts: [
      ['Star cluster in it', 'less than a million years old'],
      ['Large, hot stars', 'about 100'],
    ],
    story:
      'One of the brightest and heaviest places in our galaxy where stars are born. Some see a swan in it, others the Greek letter Omega.',
    shape:
      'Measured: we look along the edge of the cloud, so the wall that the young stars light up shows as a bright bar. How deep it goes is a guess.',
    sources: [
      'Distance and layout: Lim, De Buizer & Radomski 2020, ApJ 888, 98, arXiv 1912.02855',
      wikipedia('Omega Nebula'),
    ],
  },
  {
    ...{ id: 'flame', name: 'Flame Nebula', also: 'NGC 2024', kind: 'Star nursery' },
    ...{ ...at(5, 41, 42, -1, 51, 0), distance: 415, radius: 1.8 },
    facts: [['Stars in it', 'about 800, most of them behind dust']],
    story:
      'It burns next to Alnitak, the eastern star in the belt of Orion, but the two have nothing to do with each other. The young stars inside it hide behind gas and dust.',
    shape: 'That the dark lane is in front of the light is certain. All other depths are a guess.',
    sources: [wikipedia('Flame Nebula')],
  },
  {
    ...{ id: 'bubble', name: 'Bubble Nebula', also: 'NGC 7635', kind: 'Bubble around a hot star' },
    ...{ ...at(23, 20, 42.1, 61, 11, 28.4), distance: 2700, radius: 1.9 },
    facts: [
      ['Width of the bubble', '7.5 light-years'],
      ['Star that blew it', 'BD+60°2522, 45 times the mass of the Sun'],
    ],
    story:
      'The wind of one hot star pushes the gas around it together into a thin skin. The gas on one side is denser, so the star does not stand in the middle.',
    shape:
      'Measured: the width of the bubble, and where the star stands in it on our sky. The bubble is drawn as a ball, and the cloud around it is a guess.',
    sources: [
      'Size and distance: Green et al. 2019, A&A 625, A4, arXiv 1903.05505',
      'Place of the star: NASA, “Hubble sees a star inflating a giant bubble”',
    ],
  },
  {
    ...{ id: 'thors-helmet', name: 'Thor’s Helmet', also: 'NGC 2359' },
    ...{ kind: 'Bubble around a hot star', ...at(7, 18, 30, -13, 13, 48), distance: 3670 },
    radius: 3.7,
    facts: [
      ['Radius of the bubble', '8 light-years'],
      ['Star that blew it', 'WR 7, near the end of its life'],
      ['Grows by', '10 to 30 km/s'],
    ],
    story:
      'A star that has lost its outer layers blows a wind of 1,600 km/s. A large cloud of gas next to the bubble seems to have helped to give it its odd shape.',
    shape: 'The radius of the bubble is measured. The depth of the wings is a guess.',
    sources: [
      'Size, distance and wind: Zhekov 2014, MNRAS 443, 12, arXiv 1406.2463',
      wikipedia('NGC 2359'),
    ],
  },
  {
    ...{ id: 'southern-ring', name: 'Southern Ring Nebula', also: 'NGC 3132 Eight-Burst' },
    ...{ kind: 'Shell of a dying star', ...at(10, 7, 1.8, -40, 26, 11), distance: 754 },
    radius: 0.24,
    facts: [
      ['Main ring', '50 × 36 arcseconds'],
      ['Star in the middle', '140,000 K'],
      ['Age of the outer ring', 'about 3,700 years'],
    ],
    story:
      'One of the first places that the Webb telescope showed in 2022. The dying star is the fainter one of the two in the middle. The dust it threw off hides part of its light.',
    shape:
      'Measured: two rings of gas at nearly right angles. We look into one from 15 to 45° off its axis, and see the other nearly from its edge.',
    sources: [
      'Shape and distance: Kastner et al. 2024, ApJ 965, 21, arXiv 2402.11850',
      wikipedia('NGC 3132'),
    ],
  },
  {
    ...{ id: 'ant', name: 'Ant Nebula', also: 'Mz 3 Menzel 3', kind: 'Shell of a dying star' },
    ...{ ...at(16, 17, 13.4, -51, 59, 10), distance: 2400, radius: 0.58 },
    facts: [['Speed of the columns', 'up to 300 km/s']],
    story:
      'It looks like the head and body of an ant. In the middle there is a white dwarf with a second star at its side.',
    shape:
      'Measured: round lobes, columns and wide rays, one pair in the other, on one axis that lies about 17° from the plane of our sky. The distance is known only roughly, so its real size is uncertain.',
    sources: [
      'Shape: Guerrero et al. 2004, AJ 128, 1694, arXiv astro-ph/0407030; Santander-García et al. 2004, A&A 426, 185',
      wikipedia('Mz 3'),
    ],
  },
  {
    ...{ id: 'hourglass', name: 'Hourglass Nebula', also: 'MyCn 18 Etched' },
    ...{ kind: 'Shell of a dying star', ...at(13, 39, 35.1, -67, 22, 52), distance: 3200 },
    radius: 0.17,
    facts: [['Age', 'about 2,700 years']],
    story:
      'Rings like etchings run around both halves, and in the middle there seems to be an eye. The star does not stand exactly in its centre.',
    shape:
      'Measured: an hourglass that stands 52° out of the plane of our sky, with the south-eastern half towards us, and a smaller one inside.',
    sources: [
      'Shape and distance: Clyne et al. 2014, A&A 569, A50, arXiv 1408.4030',
      'Rings, eye and star: NASA, “Hourglass Nebula”',
    ],
  },
  {
    ...{ id: 'saturn-nebula', name: 'Saturn Nebula', also: 'NGC 7009' },
    ...{ kind: 'Shell of a dying star', ...at(21, 4, 10.9, -11, 21, 48), distance: 1400 },
    radius: 0.18,
    facts: [
      ['From the star to each handle', 'half a light-year'],
      ['Age', 'about 6,000 years'],
    ],
    story:
      'William Herschel found it in 1782. It looks a little like Saturn with its rings seen nearly from the side.',
    shape:
      'Measured: an egg inside a rounder shell. Its long axis lies almost in the plane of our sky, with a knot of gas at each end.',
    sources: [
      'Shape and distance: Sabbadin et al. 2004, A&A 416, 955, arXiv astro-ph/0312261',
      wikipedia('Saturn Nebula'),
    ],
  },
];
