import type { Reply, Request } from '@/app/background.ts';
import { type JobName, start } from '@/core/background/jobs.ts';
import { finish } from '@/core/galaxy/structure.ts';

/** The memory behind all lists of numbers in an outcome, which the page takes over without a copy. */
function buffersIn(data: unknown): ArrayBuffer[] {
  if (ArrayBuffer.isView(data)) return data.buffer instanceof ArrayBuffer ? [data.buffer] : [];
  if (typeof data !== 'object' || data === null) return [];
  return [...new Set(Object.values(data).flatMap(buffersIn))];
}

self.onmessage = ({ data: { ticket, name, order } }: MessageEvent<Request<JobName>>) => {
  const outcome = finish(start(name, order));
  const reply: Reply = { ticket, outcome };
  self.postMessage(reply, { transfer: buffersIn(outcome) });
};
