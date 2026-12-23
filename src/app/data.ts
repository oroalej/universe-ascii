/** Static files under public/data. Relative URLs keep the app working under any sub-path. */
export const dataUrl = (path: string): string => `${import.meta.env.BASE_URL}data/${path}`;

/** Nothing here is as urgent as the program and the pictures of what is in view. */
async function request(url: string): Promise<Response> {
  const response = await fetch(url, { priority: 'low' });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

export const fetchJson = async <T>(url: string): Promise<T> =>
  (await (await request(url)).json()) as T;

/** For large files that are packed with gzip, whatever the server does. */
export async function fetchPacked(url: string): Promise<ArrayBuffer> {
  const { body } = await request(url);
  return new Response(body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export const fetchBinary = async (url: string): Promise<ArrayBuffer> =>
  (await request(url)).arrayBuffer();

/** Milliseconds until another try, so that a failing network does not turn into a storm of requests. */
const RETRY_DELAY_MS = 10_000;

/** Loads something on the first call, and once more some time after that failed. Null until it is there. */
export function onDemand<T>(what: string, load: () => Promise<T>): () => T | null {
  let found: T | null = null;
  let nextTry = 0;
  return () => {
    if (found === null && Date.now() >= nextTry) {
      nextTry = Infinity;
      load()
        .then((value) => (found = value))
        .catch((error: unknown) => {
          nextTry = Date.now() + RETRY_DELAY_MS;
          console.warn(`Could not load ${what}, will retry`, error);
        });
    }
    return found;
  };
}
