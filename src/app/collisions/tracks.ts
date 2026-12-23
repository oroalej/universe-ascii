import { dataUrl, fetchBinary } from '@/app/data.ts';

/** Loads and reads a file of public/data/collisions on the first call. Null until it is there. */
export function loadedOnce<T>(file: string, read: (data: ArrayBuffer) => T): () => T | null {
  let found: T | null = null;
  let asked = false;
  return () => {
    if (!asked) {
      asked = true;
      fetchBinary(dataUrl(`collisions/${file}`))
        .then((data) => (found = read(data)))
        .catch((error: unknown) => console.warn(`Could not load ${file}`, error));
    }
    return found;
  };
}
