import { bubble, dwarfNursery, HEAVY_GROWS, heavyNursery } from '@/core/stars/birth.ts';
import dwarf from '@/core/stars/redDwarf.json';
import heavy from '@/core/stars/heavyStar.json';
import heaviest from '@/core/stars/heaviestStar.json';
import {
  type GasShell,
  ramp,
  SECONDS_PER_YEAR,
  type StarKind,
  tellLife,
  type TrackRow,
} from '@/core/stars/starLife.ts';

/** Lives that end differently from the Sun's. tools/life builds the numbers and says where each comes from. */

const DAY = 1 / 365.25;

/** Age of the universe, years: Planck Collaboration 2020, A&A 641, A6. */
const UNIVERSE = 13.787e9;

export const redDwarfLife = tellLife({
  id: 'red-dwarf',
  name: 'Red dwarf',
  title: 'Life of a red dwarf',
  track: dwarf.track as TrackRow[],
  restarts: [dwarf.hottest],
  landmark: { name: 'Universe today', age: UNIVERSE },
  nursery: dwarfNursery,
  stages: [
    {
      id: 'small-birth',
      name: 'Slow start',
      also: 'birth red dwarf disc trappist planets',
      text: 'It is born like the Sun, in a cloud and with a disc, only smaller. After one million years the disc lies open. The star is still seven times as wide as it will be. It takes two billion years to shrink until the burning of hydrogen holds it up.',
      plasma:
        'Gas from the disc falls along the magnetic field onto the star. Strong flares and X-rays begin right away.',
      end: 2e9,
      seconds: 13,
      dense: { at: 'start', floor: 6e6 },
    },
    {
      id: 'dim',
      name: 'Small and dim',
      also: 'proxima trappist',
      text: 'A tenth of the Sun’s mass gives less than a thousandth of its light. The star stirs itself all through, so it can use nearly all of its hydrogen. That lasts for trillions of years: no red dwarf in the universe has got past this stage yet.',
      plasma:
        'Small as it is, the star is stormy. Strong magnetic fields hold arcs of plasma, and flares follow each other closely. Six to eight a day were seen on Proxima, a star much like this, and with the weaker ones it is thought to have about 60. Such a star stays this wild for some four billion years, and then calms down.',
      end: 3.05e12,
      seconds: 14,
      dense: { at: 'start', floor: 0.5e9 },
    },
    {
      id: 'warmer',
      name: 'Slowly warmer',
      text: 'As helium builds up, the star has to burn hotter to hold itself up. It gets three times as bright, and its colour goes from deep red to orange.',
      plasma:
        'After trillions of years the star turns slowly, and its storms should be long over. Nobody knows for sure, because no red dwarf is that old yet.',
      end: dwarf.core,
      seconds: 11,
    },
    {
      id: 'blue',
      name: 'Hot but small',
      also: 'blue dwarf',
      text: 'Only a sixth of the star is hydrogen now, and its middle no longer stirs. A heavier star would now swell into a giant. This one shrinks and heats up, until its surface is as hot as the Sun’s. Even so it never gives more than about 1% of the Sun’s light.',
      plasma: 'Whether anything still stirs above its surface is not known.',
      end: dwarf.hottest,
      seconds: 11,
    },
    {
      id: 'helium-dwarf',
      name: 'White dwarf',
      also: 'helium white dwarf',
      text: 'After six trillion years the hydrogen runs out. There is no explosion and no shell of gas. The star shrinks to three times the width of the Earth and goes out slowly, as a white dwarf made of helium.',
      plasma:
        'No corona and no wind: white dwarfs on their own have never been seen with either once they are cool. Inside it is still plasma, packed very tightly.',
      end: dwarf.track[dwarf.track.length - 1][0],
      seconds: 14,
      dense: { at: 'start', floor: 0.4e9 },
    },
  ],
});

/** For both heavy stars. Years of steady burning for which the story watches the bubble. */
const BUBBLE_SHOWN = 4e5;
const HEAVY_BIRTH =
  'Heavy stars are rare and are born in a hurry, deep inside dense clouds: in about 300,000 years. The star already burns hydrogen while gas still rains down on it. From outside nothing of it can be seen, only its jets and the warm dust.';
const BUBBLE_TEXT =
  'The hot star lights up what is left of the cloud, and blows a bubble into it that is light-years wide. The one called RCW 120 was made by a single star in about 150,000 years. New stars may form in its rim.';

/** Energy of the explosion, 10^51 erg: Bersten, Benvenuto & Hamuy 2011. */
const BLAST = 1.25;
const SOLAR_MASS_G = 1.98841e33;
const EJECTA = 11.85;
/** Typical speed of the wreckage, km/s: what that energy gives the mass that is thrown out. */
const WRECK_SPEED = Math.sqrt((2 * BLAST * 1e51) / (EJECTA * SOLAR_MASS_G)) / 1e5;
const PARSEC_KM = 3.0857e13;
/** Days in which the ball of gas turns clear, and in which the wreckage around it begins to show. */
const CLEARS = [105, 150];
/** Years over which the wreckage fades from view: 20,000 to 80,000 in Sarbadhicary et al. 2017. */
const WRECK_FADES = [20_000, 80_000];
/** Years after the explosion at which the story turns to the neutron star, while the wreckage fades. */
const WRECK_SHOWN = 30_000;

/**
 * The wreckage flies freely until it has swept up as much gas as it weighs. From then on it grows by the law of
 * Sedov, here for one atom per cubic centimetre between the stars.
 */
function wreck(age: number): GasShell | null {
  const years = age - heavy.collapse;
  const strength =
    ramp(years / DAY, CLEARS[0], 2 * CLEARS[1]) * (1 - ramp(years, WRECK_FADES[0], WRECK_FADES[1]));
  if (strength <= 0) return null;
  const free = years * SECONDS_PER_YEAR * WRECK_SPEED;
  const swept = 12.5 * PARSEC_KM * BLAST ** 0.2 * (years / 1e4) ** 0.4;
  return { kind: 'wreck', radius: Math.min(free, swept), strength, glow: 1 };
}

/** How much of the ball of gas can still be seen, 0 to 1, before it turns clear. */
export const fireballStrength = (age: number): number =>
  1 - ramp((age - heavy.collapse) / DAY, CLEARS[0], CLEARS[1]);

/** Days in which the first flash dies down, a little slower here so that it can be seen. */
const FLASH = 0.25;

/**
 * The flash when the blast breaks through the surface, 0 to 1. In the model of Bersten et al. 2011 the light falls to a
 * thirtieth within 7 hours.
 */
export const breakoutFlash = (age: number): number =>
  age < heavy.breakout ? 0 : Math.exp(-(age - heavy.breakout) / DAY / FLASH);

/** When a star has become a giant and swells no further: the next entry of its record. */
const swollen = ({ track, giant }: { track: number[][]; giant: number }): number =>
  track.find(([age]) => age > giant + 1)![0];
const SWOLLEN = swollen(heavy);
const HEAVIEST_SWOLLEN = swollen(heaviest);

/** The first age at which the record holds the neutron star, and no longer the ball of gas. */
const LEFT_OVER = heavy.track.find(([age]) => age > heavy.clear)![0];

export const heavyLife = tellLife({
  id: 'heavy',
  name: '15 Suns',
  title: 'A star of 15 Suns',
  track: heavy.track as TrackRow[],
  restarts: [heavy.collapse],
  collapse: heavy.collapse,
  sinceBirth: (age) => age + HEAVY_GROWS,
  nursery: (age) => heavyNursery(age + HEAVY_GROWS),
  kindAt: (age): StarKind =>
    age < heavy.breakout ? 'star' : age < LEFT_OVER ? 'fireball' : 'neutron-star',
  gas: (age) => (age < heavy.giant ? bubble(age) : wreck(age)),
  stages: [
    {
      id: 'heavy-birth',
      name: 'Heavy birth',
      also: 'massive protostar cloud',
      text: HEAVY_BIRTH,
      plasma:
        'The star soon gets hot enough to knock electrons off the gas around it. That plasma stays hidden in the cloud for now.',
      end: 0,
      seconds: 10,
    },
    {
      id: 'bubble',
      name: 'Glowing bubble',
      also: 'nebula hii region rcw 120 orion',
      text: BUBBLE_TEXT,
      plasma:
        'Everything that glows red here is plasma: hydrogen that has lost its electrons to the ultraviolet light, and catches them again. Next to the star, its wind has blown an even thinner and much hotter hollow.',
      end: BUBBLE_SHOWN,
      seconds: 9,
      dense: { at: 'start', floor: 30_000 },
    },
    {
      id: 'blue-star',
      name: 'Blue star',
      text: 'With 15 times the mass of the Sun, this star shines 20,000 times as brightly and is five times as hot. It burns through its hydrogen in 12 million years. The Sun takes 800 times as long.',
      plasma:
        'The surface is too hot to boil like the Sun’s, so arcs like there are not expected. The light itself pushes plasma off, at some 2,000 kilometres per second. Clumps in this wind crash into each other and heat up to millions of degrees.',
      end: heavy.giant,
      seconds: 13,
      // The bubble fades first.
      dense: { at: 'start', floor: 0.5e6 },
    },
    {
      id: 'heavy-swelling',
      name: 'Swells up',
      also: 'expands expansion hertzsprung gap',
      text: 'The hydrogen in the core runs out. The core shrinks and heats up, hydrogen goes on burning in a shell around it, and the outside swells. In some 25,000 years the star gets fifty times as wide and cools from blue over white and yellow to red. That is quick: only a five-hundredth of its life.',
      plasma:
        'As the surface cools, the fast wind dies down. A thicker and much slower one takes its place.',
      end: SWOLLEN,
      seconds: 10,
    },
    {
      id: 'supergiant',
      name: 'Red supergiant',
      also: 'betelgeuse',
      text: 'The star is now 700 times as wide as the Sun and would reach past Mars. Betelgeuse in Orion is a star like this. In the core, helium burns for another million years.',
      plasma:
        'No hot corona like the Sun’s has been found on such a star. A slow, cool wind flows out, and now and then the surface throws out a huge cloud. Betelgeuse did in 2019, and then grew dark for months, most likely because the cloud cooled into dust.',
      end: heavy.fuels,
      seconds: 12,
      dense: { at: 'start', floor: 40_000 },
    },
    {
      id: 'last-fuels',
      name: 'Last fuels',
      also: 'carbon neon oxygen silicon burning iron core',
      text: 'The core burns one ash after another, and the time runs out quickly: carbon lasts for 2,000 years, neon for 8 months, oxygen for 2.6 years, and silicon for 18 days. What is left is mostly iron, which gives no more energy.',
      plasma:
        'Outside, the slow wind and the thrown clouds go on. Deep inside, the plasma reaches billions of degrees.',
      end: heavy.collapse,
      seconds: 12,
      dense: { at: 'end', floor: 5 * DAY },
    },
    {
      id: 'supernova',
      name: 'Supernova',
      also: 'explosion core collapse',
      text: 'Within about a second the iron core falls in on itself. The rest of the star is blown off, and a day and a half later the blast breaks through the surface. For three months the ball of glowing gas shines like some 300 million Suns, and it grows wider than the orbit of Neptune.',
      plasma:
        'The whole outside of the star is now one ball of plasma that flies apart. As it cools to about 6,000 degrees, electrons and atoms join up again, and the ball turns clear from the outside in.',
      end: heavy.clear,
      seconds: 18,
      dense: { at: 'start', floor: 0.7 * DAY },
    },
    {
      id: 'wreckage',
      name: 'Cloud of wreckage',
      also: 'supernova remnant crab nebula',
      text: 'The gas flies outwards at thousands of kilometres per second and glows for tens of thousands of years. It carries oxygen, iron and other elements into space, from which new stars and planets form. The Crab Nebula is such a cloud, a thousand years old.',
      plasma:
        'The neutron star in the middle blows out electrons and their antiparticles at nearly the speed of light. In the Crab Nebula they make a ring and two jets that glow in X-rays, drawn in blue here. Around them the wreckage glows as threads of plasma.',
      end: heavy.collapse + WRECK_SHOWN,
      seconds: 15,
      dense: { at: 'start', floor: 3 },
    },
    {
      id: 'neutron-star',
      name: 'Neutron star',
      also: 'pulsar',
      text: 'The core is still there: 1.4 times the mass of the Sun in a ball 25 km wide. It turns many times per second, and beams of radio waves sweep round with it. When one points at us we see it flash, as a pulsar.',
      plasma:
        'Electrons and their antiparticles stream out along the magnetic poles. That thin plasma sends out the beams.',
      end: heavy.track[heavy.track.length - 1][0],
      seconds: 16,
      dense: { at: 'start', floor: 40_000 },
    },
  ],
});

/** Speed of the Crescent Nebula, km/s, and years after which such a shell breaks up: Moore et al. 2000, AJ 119, 2991. */
const SWEPT_SPEED = 70;
const SWEPT_FADES = [60_000, 130_000];
/** Years in which the star shrinks from a giant to its bare core, in the record. */
const SHEDDING = 5500;

/** What the star lost as a giant, swept up by the fast wind of its bare core. */
function swept(age: number): GasShell | null {
  const years = age - heaviest.bare;
  const strength = ramp(years, 0, 3000) * (1 - ramp(years, SWEPT_FADES[0], SWEPT_FADES[1]));
  if (strength <= 0) return null;
  return {
    kind: 'swept',
    radius: years * SECONDS_PER_YEAR * SWEPT_SPEED,
    strength,
    glow: 1,
  };
}

export const heaviestLife = tellLife({
  id: 'heaviest',
  name: '40 Suns',
  title: 'A star of 40 Suns',
  track: heaviest.track as TrackRow[],
  restarts: [],
  collapse: heaviest.collapse,
  sinceBirth: (age) => age + HEAVY_GROWS,
  nursery: (age) => heavyNursery(age + HEAVY_GROWS),
  gas: (age) => (age < heaviest.giant ? bubble(age) : swept(age)),
  kindAt: (age): StarKind => (age < heaviest.gone ? 'star' : 'black-hole'),
  stages: [
    {
      id: 'heaviest-birth',
      name: 'Heavy birth',
      also: 'massive protostar cloud',
      text: HEAVY_BIRTH,
      plasma:
        'The star soon gets hot enough to knock electrons off the gas around it. That plasma stays hidden in the cloud for now.',
      end: 0,
      seconds: 10,
    },
    {
      id: 'heaviest-bubble',
      name: 'Glowing bubble',
      also: 'nebula hii region rcw 120 orion',
      text: BUBBLE_TEXT,
      plasma:
        'Everything that glows red here is plasma: hydrogen that has lost its electrons to the ultraviolet light, and catches them again. Next to the star, its wind has blown an even thinner and much hotter hollow.',
      end: BUBBLE_SHOWN,
      seconds: 9,
      dense: { at: 'start', floor: 30_000 },
    },
    {
      id: 'blue-giant',
      name: 'Blue giant',
      text: 'With 40 times the mass of the Sun, this star gives a quarter of a million times its light. That pushes gas off the surface in a strong wind. The hydrogen lasts for less than 5 million years.',
      plasma:
        'The surface is too hot to boil like the Sun’s, so arcs like there are not expected. The light itself pushes plasma off, at up to 3,000 kilometres per second, in clumps that crash into each other and glow in X-rays.',
      end: heaviest.giant,
      seconds: 13,
      dense: { at: 'start', floor: 0.3e6 },
    },
    {
      id: 'heaviest-swelling',
      name: 'Swells up',
      also: 'expands expansion hertzsprung gap',
      text: 'The hydrogen in the core runs out. The core shrinks, and the outside swells to almost sixty times its width in this model. For a star this heavy that takes only some 6,500 years.',
      plasma:
        'As the surface cools, the fast wind dies down. A thicker and much slower one takes its place.',
      end: HEAVIEST_SWOLLEN,
      seconds: 9,
    },
    {
      id: 'losing-layers',
      name: 'Red supergiant',
      text: 'In this model the star is now 1,800 times as wide as the Sun. That is well past where Jupiter would be. It blows away 20 Suns of gas in 260,000 years. Real stars this heavy may lose their gas before they swell: hardly any red supergiant this bright is known.',
      plasma:
        'The outer layers stream away as a slow, cool wind, and the surface throws out huge clouds. Around the star VY Canis Majoris such clouds can be seen.',
      end: heaviest.bare - SHEDDING,
      seconds: 12,
      dense: { at: 'start', floor: 15_000 },
    },
    {
      id: 'bare-core',
      name: 'Bare core',
      also: 'wolf-rayet star',
      text: 'The outer layers are gone and the hot core lies open. It is as small as the Sun, 20 times as hot, and more than 200,000 times as bright. Astronomers call it a Wolf-Rayet star.',
      plasma:
        'The light drives a wind so thick that it hides the surface of the star. It blows at about 1,800 kilometres per second.',
      end: heaviest.fuels,
      seconds: 24,
      dense: { at: 'start', floor: 6000 },
    },
    {
      id: 'heavy-last-fuels',
      name: 'Last fuels',
      also: 'carbon neon oxygen silicon burning iron core',
      text: 'The heavier the star, the faster it goes: carbon lasts for 42 years, neon for 16 days, oxygen for 22 days, and silicon for 17 hours.',
      plasma: 'The thick wind goes on. Deep inside, the plasma reaches billions of degrees.',
      end: heaviest.collapse,
      seconds: 9,
      dense: { at: 'end', floor: 0.2 * DAY },
    },
    {
      id: 'black-hole',
      name: 'Black hole',
      also: 'failed supernova collapse',
      text: 'The core is too heavy to stop as a neutron star, and most likely no explosion gets going. The whole star falls in within ten minutes. A black hole 64 km wide with the mass of 11 Suns is left. Nothing comes out of it; it only bends the light of the stars behind it.',
      plasma:
        'The plasma of the star has fallen in. With no gas left around it, nothing glows. A black hole only shines when plasma from somewhere else circles it.',
      end: heaviest.track[heaviest.track.length - 1][0],
      seconds: 22,
      dense: { at: 'start', floor: 0.002 * DAY },
    },
  ],
});
