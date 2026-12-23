/**
 * The large impact basins of the Moon. Places and main rings: Neumann et al. 2015, Science Advances 1, e1500852.
 * Their order: Fassett et al. 2012, J. Geophys. Res. 117, E00H06.
 *
 * Only a few dates are known. South Pole-Aitken 4.25 billion years: Su et al. 2025. Nectaris 3.92, Imbrium 3.85 and
 * Orientale 3.8 stand for ranges that are still argued about. The others are spread evenly between those, in order.
 */
export interface Basin {
  name: string;
  /** Degrees north and east. */
  at: readonly [latitude: number, longitude: number];
  /** Width of the main ring, km. */
  width: number;
  /** Years ago. */
  ago: number;
  /** Whether that date is measured. */
  dated: boolean;
}

type Entry = readonly [name: string, latitude: number, east: number, width: number, ago?: number];
/** Oldest first. */
const IN_ORDER: readonly Entry[] = [
  ['South Pole-Aitken', -53, 191, 2400, 4.25],
  ['Coulomb-Sarton', 51.2, 237.5, 672],
  ['Smythii', -2.5, 86.9, 878],
  ['Nubium', -21.3, 343.4, 690],
  ['Serenitatis', 25.4, 18.8, 923],
  ['Apollo', -36.1, 208.3, 492],
  ['Freundlich-Sharonov', 18.4, 175.2, 582],
  ['Nectaris', -15.6, 35.1, 885, 3.92],
  ['Korolev', -4.4, 202.2, 417],
  ['Hertzsprung', 2, 231, 571],
  ['Grimaldi', -5, 291.3, 460],
  ['Moscoviense', 26.1, 147, 421],
  ['Crisium', 16.8, 58.4, 1076],
  ['Humorum', -23.8, 320.8, 816],
  ['Humboldtianum', 57.3, 82, 618],
  ['Imbrium', 37, 341.5, 1321, 3.85],
  ['Schrödinger', -74.9, 133.5, 326],
  ['Orientale', -20.1, 265.2, 937, 3.8],
];

export const basins: readonly Basin[] = IN_ORDER.map(([name, latitude, east, width, dated], i) => {
  let before = i;
  let after = i;
  while (IN_ORDER[before][4] === undefined) before--;
  while (IN_ORDER[after][4] === undefined) after++;
  const [from, to] = [IN_ORDER[before][4]!, IN_ORDER[after][4]!];
  const share = before === after ? 0 : (i - before) / (after - before);
  return {
    ...{ name, at: [latitude, east], width, dated: dated !== undefined },
    ago: (from + (to - from) * share) * 1e9,
  };
});
