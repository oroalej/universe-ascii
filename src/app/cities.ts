import { dataUrl, fetchJson } from '@/app/data.ts';
import { citiesOf, type City, type CityFile, largestIn } from '@/core/birthday/cities.ts';

let loading: Promise<readonly City[]> | null = null;
let loaded: readonly City[] = [];

/** All cities, largest first. Loaded when somebody opens the story of a birthday. */
export function loadCities(): Promise<readonly City[]> {
  loading ??= fetchJson<CityFile>(dataUrl('birthday/cities.json')).then(
    (file) => (loaded = citiesOf(file)),
    (error: unknown) => {
      // The next try may work.
      loading = null;
      throw error;
    },
  );
  return loading;
}

/** Those that are here so far. */
export const cities = (): readonly City[] => loaded;

/** A time zone can have an old and a new name, such as Asia/Calcutta and Asia/Kolkata. */
const usualName = (zone: string): string =>
  new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone;

/** The largest city whose clocks agree with those of this computer: a guess at where somebody is. */
export function likelyCity(all: readonly City[]): City {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const direct = largestIn(all, zone);
  if (direct) return direct;
  const same = [...new Set(all.map((city) => city.zone))].find((one) => usualName(one) === zone);
  return (same && largestIn(all, same)) || all[0];
}

/** For when the list cannot be loaded: GeoNames 2643743. */
export const FALLBACK: City = {
  ...{ id: 2643743, name: 'London', country: 'United Kingdom', zone: 'Europe/London' },
  ...{ lat: 51.50853, lon: -0.12574 },
};
