/**
 * The maps in public/data/earth, made by tools/earth/build_maps.py: every 5 million years since the Cambrian, every
 * 10 before that. The oldest shows the Earth 1.8 billion years ago.
 */
export const OLDEST_MAP = 1800;
/** Here the story changes from one published plate model to another, below the ice of the first snowball. */
export const JOIN = 690;
const CAMBRIAN = 540;

const range = (from: number, to: number, step: number): number[] =>
  Array.from({ length: (from - to) / step + 1 }, (_, i) => from - i * step);

interface EarthMap {
  /** Millions of years ago. */
  age: number;
  file: string;
}
const old: readonly EarthMap[] = range(OLDEST_MAP, JOIN, 10).map((age) => ({
  age,
  file: `old-${age}`,
}));
const young: readonly EarthMap[] = [
  ...range(JOIN, CAMBRIAN + 10, 10),
  ...range(CAMBRIAN, 0, 5),
].map((age) => ({ age, file: `${age}` }));

/** All of them, in the order of time. */
export const earthMaps: readonly EarthMap[] = [...old, ...young];

export interface MapPair {
  /** Places in `earthMaps`. The same one twice before the first map. */
  from: number;
  to: number;
  /** How far the Earth has got from one to the other. */
  share: number;
}

/** @param moment years from today */
export function mapsAt(moment: number): MapPair {
  const age = Math.min(OLDEST_MAP, Math.max(0, -moment / 1e6));
  const [list, first] = age > JOIN ? [old, 0] : [young, old.length];
  let to = list.findIndex((map) => map.age <= age);
  if (to < 1) to = 1;
  const [older, younger] = [list[to - 1].age, list[to].age];
  return { from: first + to - 1, to: first + to, share: (older - age) / (older - younger) };
}

/** The ice of the last 80,000 years: a sheet of maps, one for every 2,500 years. Below them, the lakes it dammed. */
export const ICE_SHEET = {
  file: 'ice-ages',
  across: 6,
  down: 6,
  count: 33,
  step: 2500,
  since: 80_000,
};
