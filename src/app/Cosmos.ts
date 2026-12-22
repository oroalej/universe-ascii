import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';
import { decodeGalaxies, type Galaxy } from '@/core/cosmos/galaxies.ts';
import { type CosmicPlace, fixedPlaces, galaxyPlace } from '@/core/cosmos/places.ts';

const fixedById = new Map(fixedPlaces.map((place) => [place.id, place]));

/** Nebulae, star clusters, galaxies and everything further out. */
export class Cosmos {
  /** Empty until the list has been loaded, which only happens once somebody goes that far. */
  galaxies: readonly Galaxy[] = [];
  private byId = new Map<string, CosmicPlace>();
  private loading: Promise<void> | null = null;

  /** Loads the list of galaxies, once. */
  load(): Promise<void> {
    this.loading ??= this.fetch().catch((error: unknown) => {
      this.loading = null;
      console.warn('Could not load the galaxies', error);
    });
    return this.loading;
  }

  private async fetch(): Promise<void> {
    const [data, names] = await Promise.all([
      fetchBinary(dataUrl('cosmos/galaxies.bin')),
      fetchJson<string>(dataUrl('cosmos/galaxy-names.json')),
    ]);
    const galaxies = decodeGalaxies(data, names);
    this.byId = new Map(
      galaxies.map((galaxy) => {
        const place = galaxyPlace(galaxy);
        return [place.id, place];
      }),
    );
    this.galaxies = galaxies;
  }

  place(id: string): CosmicPlace | undefined {
    return fixedById.get(id) ?? this.byId.get(id);
  }

  galaxyPlaces(): Iterable<CosmicPlace> {
    return this.byId.values();
  }

  /** Places with this in their name: first those called just that, then those that start with it. */
  find(query: string, most: number): CosmicPlace[] {
    const wanted = query.toLowerCase().replace(/[’']/g, '');
    const [called, first, others]: CosmicPlace[][] = [[], [], []];
    for (const list of [fixedPlaces, this.byId.values()]) {
      for (const place of list) {
        const at = place.words.indexOf(wanted);
        if (at < 0) continue;
        if (` ${place.words} `.includes(` ${wanted} `)) called.push(place);
        else (at === 0 ? first : others).push(place);
      }
    }
    return [...called, ...first, ...others].slice(0, most);
  }
}
