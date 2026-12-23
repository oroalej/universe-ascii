/**
 * What old rocks say about how far the Moon was, and how long a day.
 *
 * Tides leave layers that are thicker at spring tide, and the slow wobble of the Earth's axis, which depends on the
 * Moon, comes back in rocks as a rhythm. The distances and days are those of tables D.1 and D.2 in Farhat et al.
 * 2022, who collected them, in Earth radii of 6378.1366 km and hours.
 */
export interface Evidence {
  id: string;
  /** What the mark says. */
  name: string;
  /** Years ago. */
  ago: number;
  /** Earth radii, and how far off that may be. */
  away: readonly [value: number, off: number];
  /** Hours, and how far off. */
  day: readonly [value: number, off: number];
  kind: 'tides' | 'wobble';
}

export const evidence: readonly Evidence[] = [
  {
    ...{ id: 'walvis', name: 'Sea floor, South Atlantic', ago: 0.055e9, kind: 'wobble' },
    ...{ away: [59.94, 0.26], day: [23.8, 0.24] },
  },
  {
    ...{ id: 'mansfield', name: 'Mansfield, Indiana', ago: 0.31e9, kind: 'tides' },
    ...{ away: [58.89, 0.59], day: [22.85, 0.52] },
  },
  {
    ...{ id: 'yangtze', name: 'Yangtze, China', ago: 0.445e9, kind: 'wobble' },
    ...{ away: [58.52, 0.12], day: [22.53, 0.1] },
  },
  {
    ...{ id: 'elatina', name: 'Elatina, Australia', ago: 0.62e9, kind: 'tides' },
    ...{ away: [58.22, 0.28], day: [22.27, 0.23] },
  },
  {
    ...{ id: 'cottonwood', name: 'Big Cottonwood, Utah', ago: 0.9e9, kind: 'tides' },
    ...{ away: [55.06, 1.44], day: [19.87, 0.99] },
  },
  {
    ...{ id: 'xiamaling', name: 'Xiamaling, China', ago: 1.4e9, kind: 'wobble' },
    ...{ away: [53.27, 0.41], day: [18.7, 0.25] },
  },
  {
    ...{ id: 'joffre', name: 'Joffre Gorge, Australia', ago: 2.46e9, kind: 'wobble' },
    ...{ away: [50.24, 0.96], day: [16.98, 0.5] },
  },
  {
    ...{ id: 'moodies', name: 'Moodies, South Africa', ago: 3.2e9, kind: 'tides' },
    ...{ away: [46.45, 1.5], day: [15.17, 0.65] },
  },
] satisfies readonly Evidence[];

/** Of the radius that those distances are counted in, km. */
export const TABLE_RADIUS = 6378.1366;
