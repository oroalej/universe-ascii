import { billionYearsFrom, distanceAfter, MPC_KM } from '@/core/cosmos/cosmology.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { yearOf } from '@/core/reach/messages.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { type StageText, tellCourse } from '@/core/stories/course.ts';

/**
 * What light from the Earth shows to whoever gets it today. It left long ago, so the further away they are, the
 * further back it goes.
 */
export interface EarthMoment {
  id: string;
  name: string;
  /** Either the year, with its part, or how many years ago for what is only known roughly. */
  year?: number;
  ago?: number;
  /** What the light shows, in a few words, for the ring on the map. */
  ring: string;
  text: string;
}

export const earthMoments: readonly EarthMoment[] = [
  {
    ...{ id: 'phones', year: yearOf(2007, 6, 29), ring: 'First iPhone' },
    name: 'The first iPhone',
    text: 'People begin to carry the internet around. Facebook is three years old, and Pluto has just stopped being a planet.',
  },
  {
    ...{ id: 'station', year: yearOf(2000, 11, 2), ring: 'Space station' },
    name: 'People move into space',
    text: 'The first crew moves into the International Space Station. Somebody has lived there ever since.',
  },
  {
    ...{ id: 'hubble', year: yearOf(1990, 4, 24), ring: 'Hubble' },
    name: 'The Hubble telescope',
    text: 'It is launched on 24 April 1990. The Berlin Wall fell half a year earlier.',
  },
  {
    ...{ id: 'moon', year: yearOf(1969, 7, 20), ring: 'Moon landing' },
    name: 'The Moon landing',
    text: 'Neil Armstrong and Buzz Aldrin walk on the Moon while Michael Collins circles above them.',
  },
  {
    ...{ id: 'trinity', year: yearOf(1945, 7, 16), ring: 'First atomic bomb' },
    name: 'The first atomic bomb',
    text: 'It is tested in the desert of New Mexico. The Second World War ends a few weeks later.',
  },
  {
    ...{ id: 'flight', year: yearOf(1903, 12, 17), ring: 'First flight' },
    name: 'The first aeroplane',
    text: 'The Wright brothers fly for 12 seconds. Radio is two years older, but nothing that we sent has got this far.',
  },
  {
    ...{ id: 'lamps', year: yearOf(1882, 9, 4), ring: 'Electric light' },
    name: 'Electric light',
    text: 'Edison’s power station in New York lights 400 lamps. Before this the night side of the Earth is dark.',
  },
  {
    ...{ id: 'galileo', year: yearOf(1609, 11, 30), ring: 'Galileo' },
    name: 'Galileo’s telescope',
    text: 'Galileo turns a telescope to the Moon and sees mountains. Within weeks he finds the moons of Jupiter.',
  },
  {
    ...{ id: 'columbus', year: yearOf(1492, 10, 12), ring: 'Columbus' },
    name: 'Columbus lands in America',
    text: 'Three ships reach the Bahamas. Copernicus, who will put the Sun in the middle, is a student of 19.',
  },
  {
    ...{ id: 'vesuvius', year: 79.8, ring: 'Pompeii' },
    name: 'Vesuvius buries Pompeii',
    text: 'The Roman Empire is close to its largest. The volcano covers the city with ash in the year 79.',
  },
  {
    ...{ id: 'pyramid', ago: 4600, ring: 'Great Pyramid' },
    name: 'The Great Pyramid is built',
    text: 'Khufu has his tomb built at Giza. It stays the tallest building on the Earth for more than 3,800 years.',
  },
  {
    ...{ id: 'farming', ago: 11_700, ring: 'End of the ice age' },
    name: 'The last ice age ends',
    text: 'The ice draws back and the sea rises. In the next few thousand years people settle down and begin to farm.',
  },
  {
    ...{ id: 'ice', ago: 23_000, ring: 'Coldest of the ice age' },
    name: 'The ice age at its coldest',
    text: 'Ice more than a kilometre thick covers Canada and Scandinavia. So much water is in it that the sea is about 125 metres lower.',
  },
  {
    ...{ id: 'sapiens', ago: 300_000, ring: 'First of our kind' },
    name: 'The first of our kind',
    text: 'The oldest known bones of Homo sapiens are about 300,000 years old. They were found in Morocco.',
  },
  {
    ...{ id: 'homo', ago: 2_580_000, ring: 'Ice ages begin' },
    name: 'The ice ages begin',
    text: 'The Arctic starts to freeze over again and again. In Africa the first members of the genus Homo make tools of stone.',
  },
  {
    ...{ id: 'dinosaurs', ago: 66e6, ring: 'End of the dinosaurs' },
    name: 'The end of the dinosaurs',
    text: 'An asteroid about 10 kilometres wide hits Mexico. Three out of four species die out, and of the dinosaurs only birds are left.',
  },
  {
    ...{ id: 'permian', ago: 252e6, ring: 'Great dying' },
    name: 'The great dying',
    text: 'Volcanoes in Siberia change the air and the sea. About four out of five species in the sea die out. All land is one continent, Pangaea.',
  },
  {
    ...{ id: 'cambrian', ago: 539e6, ring: 'First large animals' },
    name: 'Animals fill the sea',
    text: 'Within some 20 million years most of the main groups of animals turn up. The land is still bare rock.',
  },
  {
    ...{ id: 'oxygen', ago: 2.4e9, ring: 'Oxygen' },
    name: 'Oxygen fills the air',
    text: 'Tiny living things have learned to use sunlight and give off oxygen. This is the first sign of life that a telescope could find in the air.',
  },
  {
    ...{ id: 'life', ago: 3.48e9, ring: 'Oldest traces of life' },
    name: 'The oldest traces of life',
    text: 'Mats of microbes grow in shallow water. Their traces were found in the rocks of Western Australia.',
  },
  {
    ...{ id: 'birth', ago: 4.51e9, ring: 'Birth of the Moon' },
    name: 'The Moon is born',
    text: 'A body about as large as Mars hits the young Earth. The Moon forms from the pieces.',
  },
  {
    ...{ id: 'nothing', ago: 4.568e9, ring: 'No Earth yet' },
    name: 'Before the Earth',
    text: 'From here on nobody can see us at all. The light that they get now left before the Sun and the Earth existed.',
  },
];

/** Years between a moment and today. */
export const agoOf = ({ year, ago }: EarthMoment, today: number): number =>
  ago ?? today - (year ?? today);

/** What was going on when the light left: the last moment before it. */
export function momentBefore(ago: number, today: number): EarthMoment | null {
  return earthMoments.find((moment) => agoOf(moment, today) >= ago) ?? null;
}

/** From this many years on, the growth of space on the way counts. */
const GROWING_YEARS = 1e6;

/** How far away they are today, km, who now get light that left the Earth so many years ago. */
export const distanceOfView = (years: number): number =>
  years < GROWING_YEARS ? years * LIGHT_YEAR_KM : distanceAfter(years / 1e9) * MPC_KM;

/** The other way round: how many years ago the light left that is at this distance now. */
export const yearsSeen = (km: number): number =>
  km < GROWING_YEARS * LIGHT_YEAR_KM ? km / LIGHT_YEAR_KM : billionYearsFrom(km / MPC_KM) * 1e9;

const STAGES: readonly StageText[] = [
  {
    id: 'neighbours',
    name: 'The space age',
    also: 'what aliens see nearby stars look back',
    seconds: 10,
    text: 'Light needs time, so nobody out there sees the Earth of today. From the nearest stars they see it a few years ago, and from the bright stars of our sky in the time of our parents and grandparents.',
  },
  {
    id: 'centuries',
    name: 'Before electric light',
    also: 'columbus galileo rome pompeii',
    seconds: 11,
    text: 'From the stars of Orion they see sailing ships, not satellites. Nothing that we sent by radio has reached them. They could only find an Earth with air, oceans and forests.',
  },
  {
    id: 'ice',
    name: 'The ice age',
    also: 'pyramids stone age',
    seconds: 12,
    text: 'Across the Milky Way they see people build the first pyramids, then hunters in an ice age. From the other end of the galaxy nobody can tell yet that there will ever be a city.',
  },
  {
    id: 'animals',
    name: 'Dinosaurs',
    also: 'andromeda extinction asteroid',
    seconds: 14,
    text: 'From other galaxies they see an Earth without people. From the Fornax Cluster the last dinosaurs still walk about, or the asteroid that ended their time has just hit.',
  },
  {
    id: 'microbes',
    name: 'The young Earth',
    also: 'oxygen first life',
    seconds: 12,
    text: 'Billions of light-years away they see an Earth with nothing but microbes, then one without life. Beyond that the light that arrives left before there was an Earth.',
  },
];

const { log10 } = Math;
const course = wayThrough([
  [0, log10(9)],
  [10, log10(110)],
  [21, log10(2100)],
  [33, log10(45_000)],
  [47, log10(130e6)],
  [57, log10(4.6e9)],
  [59, log10(4.75e9)],
]);

/** Years ago that the light left, which goes back faster and faster. */
export const lookBack = tellCourse(STAGES, (seconds) => 10 ** course(seconds));

export const LOOK_BACK_SOURCES = [
  'Dates of the Earth’s past: International Chronostratigraphic Chart, December 2024; Wikipedia, Timeline of the evolutionary history of life',
  'Oldest bones of our kind: Hublin et al. 2017, Nature 546, 289, about 315,000 years; Richter et al. 2017, Nature 546, 293',
  'Ice age: Clark et al. 2009, Science 325, 710; U.S. Geological Survey',
  'Great Pyramid: Ancient Egypt Research Associates',
  'Pearl Street Station: Edison Tech Center. First flight, Space Station, Hubble, Moon landing: NASA',
  'Everything from Galileo to Pompeii and the first iPhone: Wikipedia, on the pages about each',
  'Way of light through the growing universe: Planck Collaboration 2020, A&A 641, A6',
];
