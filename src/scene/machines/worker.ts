import type { BufferGeometry } from 'three';
import type { MachineId } from '@/core/trip/machines.ts';
import { MODELS } from '@/scene/machines/index.ts';

/** Builds the machines aside from the page, which would stop for a moment with each of them otherwise. */

/** A shape as plain numbers, which can go from here to the page. */
export interface PackedShape {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  index: Uint32Array | null;
}
export interface PackedMachine {
  id: MachineId;
  hull: PackedShape;
  panels: PackedShape | null;
  glow: PackedShape | null;
}

function pack(geometry: BufferGeometry | null | undefined): PackedShape | null {
  if (!geometry) return null;
  const numbers = (name: string): Float32Array =>
    new Float32Array(geometry.getAttribute(name)?.array ?? []);
  return {
    ...{ position: numbers('position'), normal: numbers('normal'), color: numbers('color') },
    index: geometry.index && new Uint32Array(geometry.index.array),
  };
}

self.onmessage = ({ data: id }: MessageEvent<MachineId>) => {
  const { hull, panels, glow } = MODELS[id]();
  const packed: PackedMachine = {
    ...{ id, hull: pack(hull)!, panels: pack(panels), glow: pack(glow) },
  };
  const transfer = [packed.hull, packed.panels, packed.glow]
    .flatMap((shape) => (shape ? Object.values(shape) : []))
    .flatMap((numbers) => (numbers ? [numbers.buffer] : []));
  self.postMessage(packed, { transfer });
};
