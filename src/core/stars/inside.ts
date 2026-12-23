import { ramp, type StarLife, type StarState } from '@/core/stars/starLife.ts';
import { TODAY } from '@/core/stars/sunLife.ts';
import dwarf from '@/core/stars/redDwarf.json';
import heavy from '@/core/stars/heavyStar.json';
import heaviest from '@/core/stars/heaviestStar.json';

/**
 * The layers of a star at every age. How wide they are is known well for the Sun today and for neutron stars. In giants
 * the core is far too small to be drawn, so there only the order of the layers is right.
 */

/** What moves the heat, or holds the layer up. */
export type LayerKind = 'burning' | 'stirred' | 'quiet' | 'packed' | 'solid' | 'falling' | 'flying';

/** What a layer is mostly made of. */
export type LayerStuff =
  | 'hydrogen'
  | 'helium'
  | 'carbon'
  | 'oxygen'
  | 'neon'
  | 'silicon'
  | 'iron'
  | 'neutrons'
  | 'unknown';

export interface Layer {
  name: string;
  /** Outer edge, as a share of the radius of the star. */
  edge: number;
  kind: LayerKind;
  stuff: LayerStuff;
}

export interface Inside {
  /** From the outside in. */
  layers: readonly Layer[];
  /** Whether the edges are where they really are. */
  toScale: boolean;
}

/** Most layers that a star has at once. */
export const MOST_LAYERS = 8;

const layer = (name: string, edge: number, kind: LayerKind, stuff: LayerStuff): Layer => ({
  name,
  edge,
  kind,
  stuff,
});
const mix = (from: number, to: number, share: number): number => from + share * (to - from);
const sketch = (...layers: Layer[]): Inside => ({ layers, toScale: false });

const DAY = 1 / 365.25;
const GYR = 1e9;

/** Around a dense core that no longer burns or burns something heavier, a giant is stirred all the way up. */
const giant = (...core: Layer[]): Inside =>
  sketch(layer('Stirred outer layers', 1, 'stirred', 'hydrogen'), ...core);

function insideSun({ age }: StarState, stage: string): Inside | null {
  const born = age + 50e6;
  switch (stage) {
    case 'cloud':
      return null;
    case 'protostar':
    case 'planets':
    case 'young': {
      // The quiet zone starts to grow after two million years: Kunitomo et al. 2017, figure 10.
      const calm = ramp(Math.log10(Math.max(born, 1)), Math.log10(2e6), Math.log10(40e6));
      const heats = layer('Core heats up', 0.25 * calm, 'quiet', 'hydrogen');
      const lights = layer('Hydrogen starts to burn', 0.25 * calm, 'burning', 'hydrogen');
      return sketch(
        layer('Stirred all through', 1, 'stirred', 'hydrogen'),
        ...(calm > 0.05 ? [layer('Quiet zone', 0.7 * calm, 'quiet', 'hydrogen')] : []),
        ...(calm > 0.3 ? [born > 30e6 ? lights : heats] : []),
      );
    }
    case 'steady':
      return {
        toScale: true,
        layers: [
          layer('Stirred zone', 1, 'stirred', 'hydrogen'),
          layer('Quiet zone', 0.7, 'quiet', 'hydrogen'),
          layer('Burning core', 0.25, 'burning', 'hydrogen'),
          // Ash gathers in the very middle, where it is hottest.
          ...(age > 6 * GYR
            ? [layer('Helium', 0.1 * ramp(age, 6 * GYR, 10 * GYR), 'quiet', 'helium')]
            : []),
        ],
      };
    case 'swelling': {
      const share = ramp(age, 10 * GYR, 11.6 * GYR);
      return sketch(
        layer('Stirred zone', 1, 'stirred', 'hydrogen'),
        layer('Quiet zone', mix(0.7, 0.42, share), 'quiet', 'hydrogen'),
        layer('Hydrogen burns', 0.25, 'burning', 'hydrogen'),
        layer('Helium core', mix(0.12, 0.2, share), 'quiet', 'helium'),
      );
    }
    case 'giant':
      return giant(
        layer('Hydrogen burns', 0.24, 'burning', 'hydrogen'),
        layer('Helium core, packed tight', 0.2, 'packed', 'helium'),
      );
    case 'helium':
      return giant(
        layer('Quiet hydrogen', 0.42, 'quiet', 'hydrogen'),
        layer('Hydrogen burns', 0.33, 'burning', 'hydrogen'),
        layer('Helium', 0.28, 'quiet', 'helium'),
        layer('Helium burns', 0.15, 'burning', 'helium'),
      );
    case 'second-giant':
    case 'pulses':
      return giant(
        layer('Hydrogen burns', 0.32, 'burning', 'hydrogen'),
        layer('Helium', 0.28, 'quiet', 'helium'),
        layer('Helium burns', 0.22, 'burning', 'helium'),
        layer('Carbon and oxygen', 0.18, 'packed', 'carbon'),
      );
    case 'shell':
      return sketch(
        layer('Last hydrogen', 1, 'burning', 'hydrogen'),
        layer('Helium', 0.88, 'quiet', 'helium'),
        layer('Carbon and oxygen', 0.72, 'packed', 'carbon'),
      );
    default: {
      // About ten billion years from now it has cooled to a crystal: ESA, Gaia, 9 January 2019. When that begins is a guess.
      const solid = 0.85 * ramp(age, TODAY + 8.5 * GYR, TODAY + 10.5 * GYR);
      return sketch(
        layer('Thin hydrogen', 1, 'quiet', 'hydrogen'),
        layer('Helium', 0.96, 'quiet', 'helium'),
        layer('Carbon and oxygen', 0.88, 'packed', 'carbon'),
        ...(solid > 0.02 ? [layer('Crystal', solid, 'solid', 'carbon')] : []),
      );
    }
  }
}

function insideDwarf({ age }: StarState, stage: string): Inside {
  switch (stage) {
    case 'small-birth':
      return sketch(
        layer('Stirred all through', 1, 'stirred', 'hydrogen'),
        ...(age > 0.3 * GYR ? [layer('Hydrogen starts to burn', 0.3, 'burning', 'hydrogen')] : []),
      );
    case 'dim':
    case 'warmer':
      return sketch(
        layer('Stirred all through', 1, 'stirred', age > 3.05e12 ? 'helium' : 'hydrogen'),
        layer('Hydrogen burns', 0.32, 'burning', 'hydrogen'),
      );
    case 'blue': {
      const share = ramp(age, dwarf.core, dwarf.hottest);
      return sketch(
        layer('Stirred zone', 1, 'stirred', 'helium'),
        layer('Quiet zone', mix(0.35, 0.8, share), 'quiet', 'helium'),
        layer('Last hydrogen burns', mix(0.3, 0.6, share), 'burning', 'hydrogen'),
        layer('Helium core', mix(0.05, 0.5, share), 'quiet', 'helium'),
      );
    }
    default:
      return sketch(
        layer('Thin hydrogen', 1, 'quiet', 'hydrogen'),
        layer('Helium, packed tight', 0.93, 'packed', 'helium'),
      );
  }
}

/** When each fuel is lit in the middle, years before the collapse: Woosley & Janka 2005, table 1. */
export const LAST_FUELS = {
  carbon: 2000 + 3.3,
  neon: 0.7 + 2.65,
  oxygen: 2.6 + 18 * DAY,
  silicon: 18 * DAY,
};
/** The same for the heavier star: Hirschi, Meynet & Maeder 2004. */
export const HEAVIEST_FUELS = {
  ...{ carbon: 42.2, neon: (16 + 22 + 0.7) * DAY },
  ...{ oxygen: (22 + 0.7) * DAY, silicon: 0.7 * DAY },
};

/** Shells of ash around each other, like an onion. The middle one burns what the last one has left. */
function onion(before: number, fuels: typeof LAST_FUELS, outer: readonly Layer[]): Inside {
  const heart: Layer[] =
    before > fuels.carbon
      ? [layer('Carbon and oxygen', 0.3, 'quiet', 'carbon')]
      : before > fuels.neon
        ? [layer('Carbon burns', 0.3, 'burning', 'carbon')]
        : before > fuels.oxygen
          ? [
              layer('Carbon and oxygen', 0.38, 'quiet', 'carbon'),
              layer('Neon burns', 0.24, 'burning', 'neon'),
            ]
          : before > fuels.silicon
            ? [
                layer('Carbon and oxygen', 0.43, 'quiet', 'carbon'),
                layer('Oxygen and neon', 0.33, 'quiet', 'neon'),
                layer('Oxygen burns', 0.2, 'burning', 'oxygen'),
              ]
            : [
                layer('Carbon and oxygen', 0.46, 'quiet', 'carbon'),
                layer('Oxygen and neon', 0.38, 'quiet', 'neon'),
                layer('Silicon', 0.27, 'quiet', 'silicon'),
                before > 0
                  ? layer('Silicon turns to iron', 0.15, 'burning', 'iron')
                  : layer('Iron core falls in', 0.15, 'falling', 'iron'),
              ];
  return sketch(...outer, ...heart);
}

const HEAVY_YOUNG = (share: number): Inside =>
  sketch(
    layer('Quiet outside', 1, 'quiet', 'hydrogen'),
    // The part that is stirred shrinks as the hydrogen runs out.
    layer(
      'Core burns and is stirred',
      mix(0.36, 0.22, share),
      'burning',
      share > 0.6 ? 'helium' : 'hydrogen',
    ),
  );
const SHELLS = [
  layer('Hydrogen burns', 0.62, 'burning', 'hydrogen'),
  layer('Helium', 0.57, 'quiet', 'helium'),
];

function insideHeavy({ age }: StarState, stage: string): Inside | null {
  const before = heavy.collapse - age;
  switch (stage) {
    case 'heavy-birth':
    case 'bubble':
    case 'blue-star':
      return HEAVY_YOUNG(ramp(age, 0, heavy.giant));
    case 'heavy-swelling':
      return giant(
        layer('Hydrogen burns', 0.36, 'burning', 'hydrogen'),
        layer('Helium', 0.31, 'quiet', 'helium'),
      );
    case 'supergiant':
      return giant(
        layer('Hydrogen burns', 0.36, 'burning', 'hydrogen'),
        layer('Helium', 0.31, 'quiet', 'helium'),
        layer('Helium burns', 0.2, 'burning', 'helium'),
      );
    case 'last-fuels':
      return onion(before, LAST_FUELS, [
        layer('Stirred outer layers', 1, 'stirred', 'hydrogen'),
        ...SHELLS,
      ]);
    case 'supernova': {
      if (age > heavy.breakout) return null;
      const blast = mix(0.16, 0.97, ramp(age, heavy.collapse, heavy.breakout));
      return sketch(
        layer('Not reached yet', 1, 'stirred', 'hydrogen'),
        layer('Blast wave', blast, 'burning', 'oxygen'),
        layer('Blown outwards', blast * 0.9, 'flying', 'silicon'),
        layer('New neutron star', 0.06, 'packed', 'neutrons'),
      );
    }
    default:
      return {
        toScale: true,
        layers: [
          layer('Outer crust', 1, 'solid', 'iron'),
          layer('Inner crust', 0.976, 'solid', 'neutrons'),
          layer('Neutrons, a few protons', 0.92, 'packed', 'neutrons'),
          layer('Nobody knows', 0.45, 'packed', 'unknown'),
        ],
      };
  }
}

function insideHeaviest({ age }: StarState, stage: string): Inside | null {
  const before = heaviest.collapse - age;
  switch (stage) {
    case 'heaviest-birth':
    case 'heaviest-bubble':
    case 'blue-giant': {
      const { layers } = HEAVY_YOUNG(ramp(age, 0, heaviest.giant));
      return sketch(layers[0], { ...layers[1], edge: 1.4 * layers[1].edge });
    }
    case 'heaviest-swelling':
      return giant(
        layer('Hydrogen burns', 0.42, 'burning', 'hydrogen'),
        layer('Helium', 0.37, 'quiet', 'helium'),
      );
    case 'losing-layers':
      return giant(
        layer('Hydrogen burns', 0.42, 'burning', 'hydrogen'),
        layer('Helium', 0.37, 'quiet', 'helium'),
        layer('Helium burns', 0.26, 'burning', 'helium'),
      );
    case 'bare-core':
      return sketch(
        layer('Helium', 1, 'quiet', 'helium'),
        layer('Helium burns', 0.5, 'burning', 'helium'),
      );
    case 'heavy-last-fuels':
      return onion(before, HEAVIEST_FUELS, [layer('Helium', 1, 'quiet', 'helium')]);
    default:
      return age > heaviest.gone
        ? null
        : sketch(
            layer('Helium falls in', 1, 'falling', 'helium'),
            layer('Carbon and oxygen fall in', 0.6, 'falling', 'carbon'),
            layer('Black hole', 0.1, 'packed', 'unknown'),
          );
  }
}

/** What a cut through the star shows. Null where there is no star to cut. */
export function insideAt(life: StarLife, age: number): Inside | null {
  const state = life.stateAt(age);
  const { id } = life.stageAt(age);
  switch (life.id) {
    case 'sun':
      return insideSun(state, id);
    case 'red-dwarf':
      return insideDwarf(state, id);
    case 'heavy':
      return insideHeavy(state, id);
    case 'heaviest':
      return insideHeaviest(state, id);
  }
}

/** What goes on in the middle, and numbers for it where somebody has published them. */
export interface Deep {
  text: string;
  /** Such as "15 million K". */
  heat?: string;
  dense?: string;
}

const NEWBORN_HEAVY: Deep = {
  text: 'The core gets hot enough to burn hydrogen before the star is even complete. It burns so fiercely that the whole core is stirred, so fresh hydrogen keeps coming in from around it. Farther out, light carries the heat.',
};

const DEEP: Readonly<Record<string, Deep>> = {
  // The Sun. Protostars: Larson 1969; Kunitomo et al. 2017. Today: NASA, Marshall Space Flight Center.
  cloud: {
    text: 'There is nothing to cut open yet. When the middle has become dense enough to keep its warmth in, it stops falling for a while, as a ball several times as wide as the orbit of the Earth. At some 2,000 K the molecules of hydrogen break up. That uses up heat, the ball gives way, and a much smaller one is left: the star.',
    heat: 'about 10 K, then rising',
  },
  protostar: {
    text: 'Gas that falls onto the star heats it. The first thing to burn in the core is deuterium, a rare heavy kind of hydrogen. The star is stirred all through, like a pot of boiling water.',
  },
  planets: {
    text: 'Nothing holds the star up for good yet, so it shrinks, and shrinking heats the core. After about two million years a quiet zone forms in the middle, where light carries the heat instead of rising gas.',
  },
  young: {
    text: 'The quiet zone grows outwards. In the end the core is so hot that hydrogen turns into helium fast enough to make up for all the light that is lost. The shrinking stops.',
  },
  steady: {
    text: 'Four nuclei of hydrogen end up as one of helium, by way of a chain of steps. Some 600 million tonnes of hydrogen are used up every second today. The light bounces from particle to particle, and takes a very long time to get out of the quiet zone: estimates go from about 100,000 to a million years. Above it, hot gas rises, cools at the surface and sinks again.',
    heat: 'about 15 million K today',
    dense: '150 g/cm³ today, over seven times that of gold',
  },
  swelling: {
    text: 'The core is pure helium now and too cool to burn it. It has a tenth of the Sun’s mass. Hydrogen burns in a shell around it and drops more ash on it. While the core shrinks, everything outside of the shell swells.',
  },
  giant: {
    text: 'The helium core is a little wider than Jupiter at first and shrinks to three quarters of that, while its mass grows from about 0.13 to nearly half that of the Sun. It is packed so tightly that electrons hold it up. When it is hot enough, the helium lights all at once. For a short time this flash gives billions of times the light of the Sun, but nothing of it gets out: it only loosens up the core.',
    heat: 'about 170 million K at the flash',
  },
  helium: {
    text: 'Three nuclei of helium make one of carbon, and a fourth turns some of that into oxygen. Around the core the shell of burning hydrogen goes on.',
    heat: 'over 100 million K',
  },
  'second-giant': {
    text: 'The core is carbon and oxygen now, and packed tightly again. The Sun is too light to ever burn it. Two thin shells burn around it: helium inside, hydrogen outside.',
  },
  pulses: {
    text: 'The two shells take turns. Helium piles up under the hydrogen until it lights in a flash. That pushes the hydrogen out, where it goes out for a while. On stars like this it happens again every 10,000 to 100,000 years, for a few hundred years each time.',
  },
  shell: {
    text: 'A last trace of hydrogen burns on the bare core. When it is used up, nothing in the Sun burns any more.',
  },
  dwarf: {
    text: 'Half the mass of the Sun, in a ball about as large as the Earth. Electrons that cannot be squeezed any closer hold it up, without any fire. While it cools, its carbon and oxygen set into a crystal. In about ten billion years from now the Sun should have got there. The Gaia telescope found the traces of this among 15,000 white dwarfs.',
    heat: 'about 10 million K when the crystal forms',
  },

  // A red dwarf: Laughlin, Bodenheimer & Adams 1997.
  'small-birth': {
    text: 'As in every young star, only the shrinking heats the core. This one is so light that the burning of hydrogen only takes over after about two billion years.',
  },
  dim: {
    text: 'The gas is stirred from the middle up to the surface. Ash is carried away, and fresh hydrogen comes in. A half-burnt step on the way to helium, helium-3, piles up for more than a trillion years, until it makes up a tenth of the star.',
    heat: '4.4 million K at first, then 5.1 million',
    dense: '309 g/cm³ at first, then 204',
  },
  warmer: {
    text: 'Now helium-3 burns off faster than it is made. The star is still stirred all through. That keeps it from getting a core of ash, and a star without one does not swell into a giant.',
  },
  blue: {
    text: 'After 5.74 trillion years, light gets through the middle well enough that the gas there comes to rest. A core of helium forms, and the last hydrogen burns around it.',
    heat: 'up to 12 million K',
  },
  'helium-dwarf': {
    text: 'About 1% hydrogen is left, in a thin skin. The rest is helium that never gets hot enough to burn. Electrons hold it up.',
  },

  // 15 Suns: Woosley & Janka 2005, table 1. The neutron star: arXiv 2407.11153.
  'heavy-birth': NEWBORN_HEAVY,
  bubble: NEWBORN_HEAVY,
  'blue-star': {
    text: 'The core burns hydrogen with the help of carbon, nitrogen and oxygen, which come out of it unchanged. At first a good two fifths of the star’s mass are stirred. That share shrinks as the hydrogen turns into helium.',
    heat: 'about 35 million K',
    dense: '6 g/cm³',
  },
  'heavy-swelling': {
    text: 'Inside and outside go opposite ways. The core of helium shrinks and heats up, until it is hot enough to burn. Around it hydrogen burns in a thin shell, and the layers above swell. The cut shows the core far too large.',
  },
  supergiant: {
    text: 'A core of more than three Suns burns helium into carbon and oxygen. It is about half as wide as the Sun, over a thousand times smaller than the star around it. The cut shows it far too large.',
  },
  'last-fuels': {
    text: 'Each fuel burns hotter and faster than the last. What is left of it lies around the core in shells, like an onion. Carbon makes neon and magnesium, neon and oxygen make silicon and sulphur, and silicon makes iron. Most of the energy now leaves as neutrinos, which pass through the star as if it were not there.',
    heat: '810 million K for carbon, 3.3 billion K for silicon',
    dense: '48 tonnes per cm³ at the end',
  },
  supernova: {
    text: 'An iron core of about one and a half Suns, as large as the Earth, falls in at up to a quarter of the speed of light. It stops as a ball of neutrons only tens of kilometres wide. Nearly all of the energy leaves within seconds as neutrinos. A tiny part of it is enough to blow up the star. Neutrinos from such a blast were caught on Earth in 1987, a few hours before its light was seen.',
    heat: 'over 7 billion K',
  },
  wreckage: {
    text: 'In the middle of the cloud is the neutron star. Its crust is a lattice of iron, which gets richer in neutrons further down. Below it there are mostly neutrons, with some 5% protons.',
  },
  'neutron-star': {
    text: 'The crust is about one kilometre thick. Where it ends, the nuclei may be squeezed into sheets and strands that physicists call nuclear pasta. Below are mostly neutrons, with some 5% protons. What the inner core is made of, nobody knows.',
  },

  // 40 Suns.
  'heaviest-birth': NEWBORN_HEAVY,
  'heaviest-bubble': NEWBORN_HEAVY,
  'blue-giant': {
    text: 'The heavier the star, the more of it is stirred: here about two thirds of the mass at first. So more of its hydrogen gets burnt, but it goes so fast that it lasts for less than five million years.',
  },
  'heaviest-swelling': {
    text: 'Inside and outside go opposite ways. The core of helium shrinks and heats up, until it is hot enough to burn. Around it hydrogen burns in a thin shell, and the layers above swell. The cut shows the core far too large.',
  },
  'losing-layers': {
    text: 'A core of more than 11 Suns burns helium. It is about as wide as the Sun, while the star around it is 1,800 times wider. The cut shows it far too large.',
  },
  'bare-core': {
    text: 'What was the inside of the star is now its surface: helium, and later the carbon that it makes. The middle is stirred and goes on burning helium.',
  },
  'heavy-last-fuels': {
    text: 'The same fuels as in lighter stars, one shell inside the other, but each lasts for a much shorter time. Most of the energy leaves as neutrinos.',
  },
  'black-hole': {
    text: 'No force that we know of can hold up a core this heavy. Once the black hole is there, nothing from inside of it can reach us, so there is nothing to cut open. What is in its middle is one of the great open questions of physics.',
  },
};

export const deepInside = (stage: string): Deep => DEEP[stage];
