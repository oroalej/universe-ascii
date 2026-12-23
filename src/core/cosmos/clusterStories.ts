/** What a star cluster is known for, by the id of its place. */
export interface ClusterStory {
  text: string;
  /** The article in the English Wikipedia that it comes from. */
  page: string;
}

export const clusterStories: Readonly<Record<string, ClusterStory>> = {
  pleiades: {
    text: 'Most people see six or seven stars with the naked eye. There are more than 1,000. The Nebra sky disc, made around 1600 BC, probably shows them. Pictures show them in a blue glow: probably a cloud of dust that they happen to fly through.',
    page: 'Pleiades',
  },
  hyades: {
    text: 'The closest star cluster, about 625 million years old. With the bright star Aldebaran it forms the head of the Bull. But Aldebaran only seems to belong to it: it is less than half as far away.',
    page: 'Hyades (star cluster)',
  },
  beehive: {
    text: 'To the eye it is a small patch of mist. Galileo saw 40 stars in it in 1609, and today about 1,000 are known. It may have the same origin as the Hyades. Some of its stars have planets.',
    page: 'Beehive Cluster',
  },
  'omega-centauri': {
    text: 'The largest ball of stars in the Milky Way, with about 10 million of them. It may be the core of a small galaxy that ours has swallowed. Fast stars in its middle point to a black hole, but that is disputed.',
    page: 'Omega Centauri',
  },
  '47-tucanae': {
    text: 'You can see it with the naked eye from the south. The Hubble telescope looked for planets here and found none, though ten to fifteen were expected. 35 stars in it are dead ones that spin hundreds of times per second.',
    page: '47 Tucanae',
  },
  'h-persei-cluster': {
    text: 'One half of the Double Cluster. Its twin, Chi Persei, stands right next to it. Both are only 14 million years old. Hipparchus already had them in his list, around 130 BC.',
    page: 'Double Cluster',
  },
  'butterfly-cluster': {
    text: 'Its brighter stars look like a butterfly with open wings. The brightest is an orange giant, whose light rises and falls. The others are mostly blue. The cluster is about 94 million years old.',
    page: 'Butterfly Cluster',
  },
  'wild-duck-cluster': {
    text: 'Its bright stars form a triangle, like a flock of ducks in flight. Gottfried Kirch found it in 1681. With at least 870 stars it is one of the richest of its kind.',
    page: 'Wild Duck Cluster',
  },
  'jewel-box': {
    text: 'John Herschel called it “a superb piece of fancy jewellery”. Among the blue stars there is one red supergiant. Nicolas Louis de Lacaille found the cluster around 1751 with a tiny telescope.',
    page: 'Jewel Box (star cluster)',
  },
  'christmas-tree-cluster': {
    text: 'Its bright stars draw the outline of a Christmas tree. The stars are only about one to five million years old. The dark Cone Nebula belongs to the same region.',
    page: 'NGC 2264',
  },
};
