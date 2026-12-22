import { bodyById } from '@/core/bodies/index.ts';
import { motionFrames, type MotionFrameId } from '@/core/physics/solarMotion.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';

/** A view that can be written into the page address and read back. */
export interface SharedView {
  tdb: number | null;
  focus: string | null;
  distance: number | null;
  yaw: number | null;
  pitch: number | null;
  motion: MotionFrameId | null;
}

function finite(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function parseView(hash: string): SharedView {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const time = Date.parse(params.get('t') ?? '');
  const focus = params.get('focus');
  const distance = finite(params.get('d'));
  return {
    tdb: Number.isNaN(time) ? null : utcMsToTdb(time),
    focus: focus && bodyById(focus) ? focus : null,
    distance: distance !== null && distance > 0 ? distance : null,
    yaw: finite(params.get('yaw')),
    pitch: finite(params.get('pitch')),
    motion: motionFrames.find((frame) => frame.id === params.get('motion'))?.id ?? null,
  };
}

export function formatView(view: {
  tdb: number;
  focus: string;
  distance: number;
  yaw: number;
  pitch: number;
  motion: MotionFrameId | null;
}): string {
  const params = new URLSearchParams({
    t: `${formatUtc(view.tdb).replace(' ', 'T')}Z`,
    focus: view.focus,
    d: view.distance.toPrecision(5),
    yaw: view.yaw.toFixed(3),
    pitch: view.pitch.toFixed(3),
  });
  if (view.motion) params.set('motion', view.motion);
  return `#${params.toString()}`;
}
