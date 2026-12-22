import { ChebyshevTrack } from '@/core/ephemeris/ChebyshevTrack.ts';
import type {
  EphemerisManifest,
  Pack,
  SmallBodyPack,
  SpacecraftPack,
} from '@/core/ephemeris/manifest.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';

export type FetchBinary = (file: string) => Promise<ArrayBuffer>;

type Tracks = Map<string, ChebyshevTrack>;

interface LoadedPack {
  pack: Pack;
  tracks: Tracks;
}

const RETRY_DELAY_MS = 3000;

/**
 * Loads Chebyshev packs on demand and answers "where is track X at time T".
 * Fetching is injected, so tests can read files and the app can use HTTP.
 */
export class EphemerisStore {
  readonly manifest: EphemerisManifest;
  readonly start: number;
  readonly end: number;

  private readonly fetchBinary: FetchBinary;
  private readonly loaded = new Map<string, LoadedPack>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly retryAfter = new Map<string, number>();
  private readonly smallBodies = new Map<string, SmallBodyPack>();
  private readonly spacecraft = new Map<string, SpacecraftPack>();
  private revisionCount = 0;

  constructor(manifest: EphemerisManifest, fetchBinary: FetchBinary) {
    const { chunks } = manifest.planets;
    if (chunks.length === 0) throw new Error('The ephemeris manifest lists no planet chunks');
    this.manifest = manifest;
    this.fetchBinary = fetchBinary;
    this.start = chunks[0].start;
    this.end = chunks[chunks.length - 1].end;
    for (const pack of manifest.smallBodies) this.smallBodies.set(pack.tracks[0].id, pack);
    for (const pack of manifest.spacecraft) this.spacecraft.set(pack.tracks[0].id, pack);
  }

  /** Increases whenever new data arrives, so caches know when to rebuild. */
  get revision(): number {
    return this.revisionCount;
  }

  clamp(tdb: number): number {
    return Math.min(this.end, Math.max(this.start, tdb));
  }

  hasPlanets(tdb: number): boolean {
    const chunk = this.chunkAt(tdb);
    return chunk !== undefined && this.loaded.has(chunk.file);
  }

  smallBodyPack(id: string): SmallBodyPack | undefined {
    return this.smallBodies.get(id);
  }

  spacecraftPack(id: string): SpacecraftPack | undefined {
    return this.spacecraft.get(id);
  }

  /** The file with the whole path of one asteroid, comet, dwarf planet or probe. */
  private ownPack(id: string): Pack | undefined {
    return this.smallBodies.get(id) ?? this.spacecraft.get(id);
  }

  /** The whole path of one asteroid, comet, dwarf planet or probe, once it has arrived. */
  ownTrack(id: string): ChebyshevTrack | undefined {
    const pack = this.ownPack(id);
    return pack && this.loaded.get(pack.file)?.tracks.get(id);
  }

  /** Resolves once planets and the Moon are available at `tdb`. */
  async loadPlanets(tdb: number): Promise<void> {
    const chunk = this.chunkAt(this.clamp(tdb));
    if (chunk) await this.load(chunk);
  }

  /** Resolves once the paths of everything besides the planets are available. */
  async loadPaths(): Promise<void> {
    const { smallBodies, spacecraft } = this.manifest;
    await Promise.all([...smallBodies, ...spacecraft].map((pack) => this.load(pack)));
  }

  /** Fire-and-forget: makes sure the chunk at `tdb` is loaded or on its way. */
  prefetch(tdb: number): void {
    const chunk = this.chunkAt(tdb);
    if (chunk) this.request(chunk);
  }

  /** Same as `prefetch`, for the asteroids, comets, dwarf planets and probes. */
  prefetchPaths(): void {
    for (const pack of this.manifest.smallBodies) this.request(pack);
    for (const pack of this.manifest.spacecraft) this.request(pack);
  }

  /** True while the path of one of those still has to arrive. */
  isWaitingFor(id: string): boolean {
    const pack = this.ownPack(id);
    return pack !== undefined && !this.loaded.has(pack.file);
  }

  private request(pack: Pack): void {
    if (this.loaded.has(pack.file) || this.pending.has(pack.file)) return;
    if (Date.now() < (this.retryAfter.get(pack.file) ?? 0)) return;
    this.load(pack).catch((error: unknown) => {
      // Called every frame, so a failing network must not turn into a request storm.
      this.retryAfter.set(pack.file, Date.now() + RETRY_DELAY_MS);
      console.warn(`Could not load ${pack.file}, will retry`, error);
    });
  }

  stateAt(track: string, tdb: number, out: StateVector): boolean {
    const pack = this.ownPack(track) ?? this.chunkAt(tdb);
    if (!pack) return false;
    return this.loaded.get(pack.file)?.tracks.get(track)?.stateAt(tdb, out) ?? false;
  }

  private chunkAt(tdb: number): Pack | undefined {
    const { chunks } = this.manifest.planets;
    if (!(tdb >= this.start && tdb <= this.end)) return undefined;
    // Chunks have almost equal lengths, so the estimate is off by at most one.
    const guess = Math.floor(((tdb - this.start) / (this.end - this.start)) * chunks.length);
    for (let i = Math.max(0, guess - 1); i < chunks.length; i++) {
      if (tdb <= chunks[i].end) return chunks[i];
    }
    return undefined;
  }

  private load(pack: Pack): Promise<void> {
    if (this.loaded.has(pack.file)) return Promise.resolve();
    const inFlight = this.pending.get(pack.file);
    if (inFlight) return inFlight;
    const request = this.fetchBinary(pack.file)
      .then((buffer) => {
        this.loaded.set(pack.file, { pack, tracks: parsePack(pack, buffer) });
        this.revisionCount++;
      })
      .finally(() => this.pending.delete(pack.file));
    this.pending.set(pack.file, request);
    return request;
  }
}

function parsePack(pack: Pack, buffer: ArrayBuffer): Tracks {
  // The files are little-endian, as is every platform that runs WebGL.
  const values = new Float64Array(buffer);
  const tracks: Tracks = new Map();
  for (const { id, offset, segments, terms } of pack.tracks) {
    const first = offset + segments + 1;
    const end = first + segments * 3 * terms;
    if (end > values.length) throw new Error(`${pack.file} is truncated`);
    tracks.set(
      id,
      new ChebyshevTrack(values.subarray(offset, first), values.subarray(first, end), terms),
    );
  }
  return tracks;
}
