import { type JobName, type Order, type Outcome, start } from '@/core/background/jobs.ts';

/** What goes to the other thread, and what comes back. */
export interface Request<N extends JobName> {
  ticket: number;
  name: N;
  order: Order<N>;
}
export interface Reply {
  ticket: number;
  outcome: unknown;
}

interface Open extends Request<JobName> {
  done: (outcome: never) => void;
}

/** Milliseconds of work between two frames, where there is no other thread. */
const SLICE = 6;

const open = new Map<number, Open>();
let tickets = 0;
/** Null until the first job, and once it turned out that there is no other thread. */
let worker: Worker | null = null;
let alone = typeof Worker === 'undefined';
let slicing = false;

/** Works the open jobs off on this thread, a bit at a time, so that the camera keeps moving. */
async function workAlone(): Promise<void> {
  if (slicing) return;
  slicing = true;
  for (const [ticket, { name, order, done }] of open) {
    const work = start(name, order);
    let end = performance.now() + SLICE;
    let step = work.next();
    while (!step.done) {
      if (performance.now() > end) {
        await new Promise((resolve) => setTimeout(resolve, 4));
        end = performance.now() + SLICE;
      }
      step = work.next();
    }
    open.delete(ticket);
    done(step.value as never);
  }
  slicing = false;
}

function hire(): Worker {
  const hired = new Worker(new URL('./background.worker.ts', import.meta.url), { type: 'module' });
  hired.onmessage = ({ data: { ticket, outcome } }: MessageEvent<Reply>) => {
    const { done } = open.get(ticket) ?? {};
    open.delete(ticket);
    done?.(outcome as never);
  };
  hired.onerror = giveUp;
  return hired;
}

/** Some pages do not allow another thread. */
function giveUp(): void {
  alone = true;
  worker?.terminate();
  worker = null;
  void workAlone();
}

/** Works something out without holding up the picture, on another thread if there is one. */
export function inBackground<N extends JobName>(name: N, order: Order<N>): Promise<Outcome<N>> {
  return new Promise((resolve) => {
    const request: Request<JobName> = { ticket: tickets++, name, order };
    open.set(request.ticket, { ...request, done: resolve });
    if (!alone) {
      try {
        worker ??= hire();
        worker.postMessage(request);
        return;
      } catch {
        giveUp();
      }
    }
    void workAlone();
  });
}
