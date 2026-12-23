import { BufferAttribute, BufferGeometry } from 'three';
import { type MachineId, machines } from '@/core/trip/machines.ts';
import type { MachineGeometry } from '@/scene/machines/shapes.ts';
import type { PackedMachine, PackedShape } from '@/scene/machines/worker.ts';

function unpack({ position, normal, color, index }: PackedShape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  if (normal.length > 0) geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  if (index) geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** Where the machines are built, once somebody wants to see them: on a thread of its own, if there is one. */
export class MachineYard {
  private readonly ready = new Map<MachineId, MachineGeometry>();
  private opened = false;
  /** The code that builds them did not arrive. The film then runs without a model until the story is opened again. */
  failed = false;

  /** Starts to build all of them, this one first. */
  open(first: MachineId): void {
    if (this.opened) return;
    this.opened = true;
    this.failed = false;
    const order = machines.map(({ id }) => id);
    order.sort((a, b) => +(b === first) - +(a === first));
    try {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, hull, panels, glow } }: MessageEvent<PackedMachine>) => {
        this.ready.set(id, {
          ...{ hull: unpack(hull), panels: panels && unpack(panels) },
          ...(glow && { glow: unpack(glow) }),
        });
        if (this.ready.size === order.length) worker.terminate();
      };
      worker.onerror = () => {
        worker.terminate();
        void this.buildHere(order);
      };
      for (const id of order) worker.postMessage(id);
    } catch {
      void this.buildHere(order);
    }
  }

  /** Some pages do not allow another thread. Then the picture waits for a moment with each machine. */
  private async buildHere(order: readonly MachineId[]): Promise<void> {
    try {
      const { MODELS } = await import('@/scene/machines/index.ts');
      for (const id of order) {
        if (!this.ready.has(id)) this.ready.set(id, MODELS[id]());
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    } catch (error) {
      console.warn('Could not build the vehicles', error);
      this.failed = true;
    }
  }

  /** The next opening may try again. */
  close(): void {
    if (this.failed) this.opened = false;
  }

  /** Null until it is built. */
  get(id: MachineId): MachineGeometry | null {
    return this.ready.get(id) ?? null;
  }
}
