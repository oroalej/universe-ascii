import { dataUrl, fetchBinary, onDemand } from '@/app/data.ts';

/** Loads and reads a file of public/data/collisions on the first call. Null until it is there. */
export const loadedOnce = <T>(file: string, read: (data: ArrayBuffer) => T): (() => T | null) =>
  onDemand(file, async () => read(await fetchBinary(dataUrl(`collisions/${file}`))));
