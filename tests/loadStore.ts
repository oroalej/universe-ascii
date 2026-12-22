import { readFile } from 'node:fs/promises';
import { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import type { EphemerisManifest } from '@/core/ephemeris/manifest.ts';

const directory = new URL('../public/data/ephemeris/', import.meta.url);

/** The real shipped data, read from disk instead of over HTTP. */
export async function loadStore(): Promise<EphemerisStore> {
  const manifest = JSON.parse(
    await readFile(new URL('manifest.json', directory), 'utf8'),
  ) as EphemerisManifest;
  return new EphemerisStore(manifest, async (file) => {
    const bytes = await readFile(new URL(file, directory));
    return new Uint8Array(bytes).buffer;
  });
}
