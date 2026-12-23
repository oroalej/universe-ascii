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
