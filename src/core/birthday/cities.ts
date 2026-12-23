import type { SurfacePoint } from '@/core/orientation/index.ts';

/** Names, places and time zones from GeoNames (geonames.org), CC BY 4.0. */
export interface City extends SurfacePoint {
  /** The number that GeoNames gave it. */
  id: number;
  name: string;
  country: string;
  zone: string;
}

/** How they are stored, largest first. */
export interface CityFile {
  zones: string[];
  countries: Record<string, string>;
  cities: [id: number, name: string, country: string, zone: number, lat: number, lon: number][];
}

export const citiesOf = ({ zones, countries, cities }: CityFile): City[] =>
  cities.map(([id, name, country, zone, lat, lon]) => ({
    ...{ id, name, country: countries[country], zone: zones[zone], lat, lon },
  }));

/** Without capitals and accents, so that "sao paulo" finds São Paulo. */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[’ʻ‘]/g, "'")
    .toLowerCase()
    .trim();

/** Cities whose name starts with a text come first, then those of a country, larger ones before smaller ones. */
export function findCities(cities: readonly City[], query: string, limit = 6): City[] {
  const [name, country = ''] = query.split(',').map(plain);
  if (!name) return [];
  const starts: City[] = [];
  const within: City[] = [];
  const inCountry: City[] = [];
  for (const city of cities) {
    const own = plain(city.name);
    const land = plain(city.country);
    if (country && !land.startsWith(country)) continue;
    if (own.startsWith(name)) starts.push(city);
    else if (own.includes(` ${name}`)) within.push(city);
    else if (land.startsWith(name)) inCountry.push(city);
    if (starts.length === limit) break;
  }
  return [...starts, ...within, ...inCountry].slice(0, limit);
}

/** The largest city whose clocks follow a time zone. */
export const largestIn = (cities: readonly City[], zone: string): City | undefined =>
  cities.find((city) => city.zone === zone);
