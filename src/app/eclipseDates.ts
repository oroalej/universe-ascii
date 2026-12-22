import type { EclipseType } from '@/core/physics/eclipse.ts';
import { jdToTdb } from '@/core/time/index.ts';

export interface EclipseDate {
  /** Date of the greatest eclipse, "2027-08-02". */
  id: string;
  type: Exclude<EclipseType, 'partial'>;
  /** Places on the path of the full shadow, or of the ring. */
  where: string;
  /** Greatest eclipse, TDB days since J2000. */
  tdb: number;
}

/**
 * NASA GSFC, decade tables of solar eclipses by F. Espenak, https://eclipse.gsfc.nasa.gov/solar.html:
 * time of the greatest eclipse in Dynamical Time, type and countries. Partial eclipses are left out.
 */
const TABLE: readonly (readonly [time: string, type: EclipseDate['type'], where: string])[] = [
  ['2027-02-06T16:00:47', 'annular', 'Chile, Argentina and the Atlantic'],
  [
    '2027-08-02T10:07:49',
    'total',
    'Spain, Morocco, Algeria, Libya, Egypt, Saudi Arabia, Yemen and Somalia',
  ],
  ['2028-01-26T15:08:58', 'annular', 'Ecuador, Peru, Brazil, Suriname, Portugal and Spain'],
  ['2028-07-22T02:56:39', 'total', 'Australia and New Zealand'],
  [
    '2030-06-01T06:29:13',
    'annular',
    'Algeria, Tunisia, Greece, Turkey, Russia, northern China and Japan',
  ],
  ['2030-11-25T06:51:37', 'total', 'Botswana, South Africa and Australia'],
  [
    '2031-05-21T07:16:04',
    'annular',
    'Angola, Congo, Zambia, Tanzania, southern India, Malaysia and Indonesia',
  ],
  ['2031-11-14T21:07:30', 'hybrid', 'the Pacific and Panama'],
  ['2032-05-09T13:26:42', 'annular', 'the South Atlantic'],
  ['2033-03-30T18:02:35', 'total', 'eastern Russia and Alaska'],
  [
    '2034-03-20T10:18:45',
    'total',
    'Nigeria, Cameroon, Chad, Sudan, Egypt, Saudi Arabia, Iran, Afghanistan, Pakistan, India and China',
  ],
  ['2034-09-12T16:19:27', 'annular', 'Chile, Bolivia, Argentina, Paraguay and Brazil'],
  ['2035-03-09T23:05:53', 'annular', 'New Zealand and the Pacific'],
  ['2035-09-02T01:56:46', 'total', 'China, Korea, Japan and the Pacific'],
  ['2037-07-13T02:40:35', 'total', 'Australia and New Zealand'],
  [
    '2038-01-05T13:47:10',
    'annular',
    'Cuba, the Dominican Republic, Ivory Coast, Ghana, Niger, Chad and Egypt',
  ],
  [
    '2038-07-02T13:32:54',
    'annular',
    'Colombia, Venezuela, Mauritania, Morocco, Mali, Niger, Chad, Sudan, Ethiopia and Kenya',
  ],
  ['2038-12-26T01:00:10', 'total', 'Australia, New Zealand and the South Pacific'],
  [
    '2039-06-21T17:12:53',
    'annular',
    'Alaska, northern Canada, Norway, Sweden, Finland, Estonia and Russia',
  ],
  ['2039-12-15T16:23:46', 'total', 'Antarctica'],
  ['2041-04-30T11:52:20', 'total', 'Angola, Congo, Uganda, Kenya and Somalia'],
  ['2041-10-25T01:36:21', 'annular', 'Mongolia, China, Korea, Japan and the Pacific'],
  ['2042-04-20T02:17:30', 'total', 'Malaysia, Indonesia, the Philippines and the North Pacific'],
  ['2042-10-14T02:00:41', 'annular', 'Thailand, Malaysia, Indonesia, Australia and New Zealand'],
  ['2043-04-09T18:57:49', 'total', 'north-eastern Russia'],
  ['2043-10-03T03:01:48', 'annular', 'the southern Indian Ocean'],
  ['2044-02-28T20:24:39', 'annular', 'the South Atlantic'],
  ['2044-08-23T01:17:01', 'total', 'Greenland, northern Canada, Montana and North Dakota'],
  ['2045-02-16T23:56:06', 'annular', 'New Zealand and the Pacific'],
  [
    '2045-08-12T17:42:39',
    'total',
    'the southern USA, Haiti, the Dominican Republic, Venezuela, Guyana, Suriname and Brazil',
  ],
  ['2046-02-05T23:06:26', 'annular', 'Papua New Guinea, Hawaii, California, Oregon and Idaho'],
  [
    '2046-08-02T10:21:13',
    'total',
    'Brazil, Angola, Namibia, Botswana, South Africa, Eswatini and Mozambique',
  ],
  [
    '2048-06-11T12:58:52',
    'annular',
    'the USA, Canada, Greenland, Iceland, Norway, Sweden, Russia and Afghanistan',
  ],
  ['2048-12-05T15:35:27', 'total', 'Chile, Argentina, Namibia and Botswana'],
  [
    '2049-05-31T13:59:58',
    'annular',
    'Peru, Ecuador, Colombia, Venezuela, Guyana, Senegal, Mali, Burkina Faso, Ghana and Nigeria',
  ],
  ['2049-11-25T05:33:47', 'hybrid', 'Saudi Arabia, Yemen, Malaysia and Indonesia'],
  ['2050-05-20T20:42:50', 'hybrid', 'the South Pacific'],
];

/** The tables give Dynamical Time, which is TDB for this purpose, so no leap seconds here. */
const fromDynamical = (time: string): number =>
  jdToTdb(Date.parse(`${time}Z`) / 86_400_000 + 2_440_587.5);

export const eclipseDates: readonly EclipseDate[] = TABLE.map(([time, type, where]) => ({
  ...{ id: time.slice(0, 10), type, where },
  tdb: fromDynamical(time),
}));

/** The next eclipses with a path, soonest first. One stays in the list until it is over. */
export const upcomingEclipses = (tdb: number, count = 8): EclipseDate[] =>
  eclipseDates.filter((date) => date.tdb > tdb - 0.15).slice(0, count);
