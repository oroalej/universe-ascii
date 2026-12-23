import { CLOUD_FALLS, DISC_GONE, OUT_OF_CLOUD, sunNursery } from '@/core/stars/birth.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import record from '@/core/stars/sunLife.json';
import {
  type GasShell,
  type Nursery,
  ramp,
  SECONDS_PER_YEAR,
  type StarKind,
  type StarState,
  tellLife,
  type TrackRow,
} from '@/core/stars/starLife.ts';

/**
 * The life of the Sun, from the cloud that it was born in to a cold white dwarf. tools/life builds the numbers and
 * says where each comes from. Ages count from the start of steady hydrogen burning, in years.
 */

export const { today: TODAY, tip: TIP, dwarf: DWARF, bare: BARE } = record;

/** Years since the Sun was born: its first 50 million years come before hydrogen burns steadily. */
const sinceBirth = (age: number): number =>
  Math.max(age, Math.min(age - record.birth, -record.birth));

/**
 * When the planets end up in the Sun: Earth half a million years before the giant is largest, Venus 1.0 and
 * Mercury 3.8 million years before that (Schröder & Smith 2008, MNRAS 386, 155).
 */
const SWALLOWED: Readonly<Record<string, number>> = {
  mercury: TIP - 4.3e6,
  venus: TIP - 1.5e6,
  earth: TIP - 0.5e6,
};

export const swallowedAt = (planet: string): number => SWALLOWED[planet] ?? Infinity;

/**
 * How much wider orbits are than today. A star that loses mass slowly lets go of its planets: distance times
 * mass stays the same.
 */
export const orbitGrowth = ({ mass }: StarState): number => 1 / mass;

/** Sunlight at the Earth, compared with today. Null before and after the time of the Earth. */
export const sunlightOnEarth = (state: StarState): number | null =>
  state.age >= 0 && state.age < swallowedAt('earth') ? state.light / orbitGrowth(state) ** 2 : null;

/**
 * Distances from the Sun, au, between which water could be liquid on a planet like the Earth: 0.95 to 1.37 today, and wider
 * by the square root of the light (Schröder & Smith 2008, section 4). Null while hydrogen does not burn steadily.
 */
export const habitableZone = ({ age, light }: StarState): readonly [number, number] | null =>
  age < 0 || age > BARE ? null : [0.95 * Math.sqrt(light), 1.37 * Math.sqrt(light)];

/** Speed of the gas that leaves a dying star, km/s: the usual value in Gesicki et al. 2018. */
const SHELL_SPEED = 20;
/** Years before the core shows in which most of the visible shell was thrown off. */
const SHELL_HEAD_START = 1000;
/** Years after that until ultraviolet light makes the gas glow: the same paper. */
export const SHELL_LIT = 5000;
/** Years over which the shell thins out until it cannot be seen. */
const SHELL_FADES = [25_000, 48_000];

/** The gas around the dying Sun, or null while there is none to see. */
function gasShell(age: number): GasShell | null {
  const years = age - BARE;
  const strength =
    ramp(years, -SHELL_HEAD_START, 1500) * (1 - ramp(years, SHELL_FADES[0], SHELL_FADES[1]));
  if (strength <= 0) return null;
  return {
    kind: 'planetary',
    radius: (years + SHELL_HEAD_START) * SECONDS_PER_YEAR * SHELL_SPEED,
    strength,
    glow: ramp(years, SHELL_LIT, 2.5 * SHELL_LIT),
  };
}

/**
 * A quarter to half of all white dwarfs have crumbs of planets on their surface, and around some a disc of dust is seen,
 * from 0.2 to 1.2 radii of the Sun: Malamud 2024, arXiv 2403.07427. Whether
 * the Sun gets one, and when, nobody can say.
 */
const CRUMBS = { inner: 0.2, outer: 1.2, comes: [80e6, 200e6], goes: [1.2e9, 2.2e9] };

function crumbs(age: number): Nursery | null {
  const years = age - DWARF;
  const strength =
    ramp(years, CRUMBS.comes[0], CRUMBS.comes[1]) *
    (1 - ramp(years, CRUMBS.goes[0], CRUMBS.goes[1]));
  if (strength <= 0) return null;
  return {
    cloud: { radius: SUN_RADIUS_KM, strength: 0, packed: 0 },
    disc: {
      radius: CRUMBS.outer * SUN_RADIUS_KM,
      inner: CRUMBS.inner * SUN_RADIUS_KM,
      strength,
      gaps: 0,
    },
    jets: { length: 0, strength: 0 },
    streams: 0,
  };
}

export const sunLife = tellLife({
  id: 'sun',
  name: 'The Sun',
  title: 'Life of the Sun',
  track: record.track as TrackRow[],
  kindAt: (age): StarKind => (age < record.birth ? 'cloud' : 'star'),
  nursery: (age) => sunNursery(age - record.birth) ?? crumbs(age),
  // A white dwarf cools ever more slowly, by a power of its own age.
  restarts: [DWARF],
  landmark: { name: 'Today', age: TODAY },
  sinceBirth,
  gas: gasShell,
  stages: [
    {
      id: 'cloud',
      name: 'Falling cloud',
      also: 'birth dark cloud barnard 68 dense core',
      text: 'It begins with a cold, dark cloud of gas and dust, thousands of times as wide as the orbit of the Earth. Its own weight pulls it together. The middle falls in fastest, gets dense and heats up.',
      plasma:
        'Hardly any. At about ten degrees above absolute zero, nearly all of the gas is made of molecules.',
      end: record.birth,
      seconds: 9,
      dense: { at: 'end', floor: 0.2 * CLOUD_FALLS },
    },
    {
      id: 'protostar',
      name: 'Growing star',
      also: 'protostar jets herbig-haro birth',
      text: 'Once the middle is hot enough to break up the molecules of hydrogen, it falls in a second time, and a tiny star is there. It has about a hundredth of its later mass. The rest rains down on it from the cloud, by way of a disc. Two jets shoot out along the axis.',
      plasma:
        'The jets are partly plasma. Magnetic fields throw them out at a hundred kilometres per second and more, with about a tenth of the gas that falls in.',
      end: record.birth + OUT_OF_CLOUD,
      seconds: 11,
      dense: { at: 'start', floor: 15_000 },
    },
    {
      id: 'planets',
      name: 'Disc of planets',
      also: 'protoplanetary disc t tauri hl tauri birth of planets jupiter earth',
      text: 'The cloud is gone, and the disc lies open. Dust in it clumps together, and planets begin to form. Rings and gaps like these are seen around young stars such as HL Tauri. The giant planets have to hurry: within some four million years the gas is gone.',
      plasma:
        'The magnetic field of the young Sun is thousands of times as strong as that of the Earth today, and keeps the disc at a distance. Gas from its inner edge falls along the field and heats spots where it hits the star.',
      end: record.birth + DISC_GONE,
      seconds: 14,
    },
    {
      id: 'young',
      name: 'Young Sun',
      also: 'pre-main sequence',
      text: 'The Sun is still a loose ball of gas, wider than today. It shines only because it shrinks. That heats its core until hydrogen starts to burn. Around it, rocky planets go on growing by crashes for tens of millions of years.',
      plasma:
        'Strong magnetic fields hold arcs of plasma above the surface. On stars this young the largest are thought to reach several times the width of the star, and half of their strong flares go above 100 million degrees.',
      end: record.steady,
      seconds: 7,
      dense: { at: 'start', floor: 2e6 },
    },
    {
      id: 'steady',
      name: 'Steady Sun',
      also: 'main sequence',
      text: 'The core turns hydrogen into helium and holds the Sun up for ten billion years. It gets brighter all the while, now by about 1% every 110 million years. In about a billion years that is enough for the oceans to start to boil away.',
      plasma:
        'A corona of plasma at more than a million degrees surrounds the Sun, much of it held in magnetic loops. Flares and eruptions tear parts of it loose. A young Sun turns faster and does this far more: at 100 million years old, such stars have a giant flare about once a day. Over billions of years it calms down.',
      end: 10e9,
      seconds: 24,
    },
    {
      id: 'swelling',
      name: 'Swells up',
      also: 'subgiant core runs out',
      text: 'The hydrogen in the core is used up. It goes on burning in a shell around the core, and the outside of the Sun swells and cools.',
      plasma:
        'The wider the Sun gets, the weaker its gravity at the surface. The hot plasma can no longer be held there, and the corona begins to come apart.',
      end: 11.6e9,
      seconds: 8,
    },
    {
      id: 'giant',
      name: 'Red giant',
      text: 'The shell burns faster and faster. The Sun grows to 256 times its size today and swallows Mercury, then Venus, and probably the Earth. It blows a third of its mass into space, so the other planets drift outwards.',
      plasma:
        'The steady corona is gone. Instead a cool wind flows out in clumps, with only bubbles of hot plasma in it. It is much slower than the solar wind of today, but it carries off a third of the Sun.',
      end: TIP,
      seconds: 26,
      dense: { at: 'end', floor: 0.12e6 },
    },
    {
      id: 'helium',
      name: 'Helium burns',
      also: 'helium flash red clump horizontal branch',
      text: 'At 100 million degrees the core suddenly lights its helium. The Sun does not explode. It shrinks to 11 times its size today, and stays calm for some 130 million years.',
      plasma:
        'The Sun is still too wide to hold a steady corona. The wind goes on, but thinner than before.',
      end: record.secondClimb,
      seconds: 10,
      dense: { at: 'start', floor: 0.15e6 },
    },
    {
      id: 'second-giant',
      name: 'Giant again',
      also: 'asymptotic giant branch agb',
      text: 'The helium in the core is used up too. A core of carbon and oxygen is left, with two burning shells around it, and the Sun swells for the second time.',
      plasma: 'The slow, cool wind grows thick again as the Sun swells.',
      end: record.pulses,
      seconds: 8,
      dense: { at: 'end', floor: 0.6e6 },
    },
    {
      id: 'pulses',
      name: 'Last pulses',
      also: 'thermal pulses',
      text: 'The helium shell lights up in flashes, about a hundred thousand years apart. With every one the Sun swells and shrinks, and it loses the rest of its outer layers.',
      plasma:
        'Most of the outer layers leave as a slow, cool wind. Much of it is no plasma any more: it is cool enough for dust to form.',
      end: BARE,
      seconds: 10,
    },
    {
      id: 'shell',
      name: 'Shell of gas',
      also: 'planetary nebula',
      text: 'The outer layers drift away and lay the hot core bare. Its ultraviolet light may make the gas glow for some ten thousand years, as a faint planetary nebula. The Sun is only just heavy enough for one, and some models give none.',
      plasma:
        'Light from the hot core now drives a thin, fast wind. Its ultraviolet rays also knock electrons off the old gas further out. That turns the gas back into plasma, and makes it glow.',
      end: DWARF,
      seconds: 15,
    },
    {
      id: 'dwarf',
      name: 'White dwarf',
      text: 'What is left is a little more than half of the Sun’s mass, in a ball about half again as wide as the Earth. Nothing burns any more. It cools, first from blue to white, then over billions of years to a dim orange.',
      plasma:
        'The wind stops as the star cools below about 100,000 degrees. No white dwarf on its own has ever been seen with a hot corona. Inside it is still plasma, packed so tightly that a teaspoon of it weighs more than a ton.',
      end: record.track[record.track.length - 1][0],
      seconds: 22,
      dense: { at: 'start', floor: 30_000 },
    },
  ],
});
