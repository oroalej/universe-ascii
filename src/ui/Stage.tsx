import { useRef } from 'react';
import { Universe } from '@/scene/Universe.tsx';
import { Labels } from '@/ui/Labels.tsx';
import { usePointerControls } from '@/ui/usePointerControls.ts';

/** The canvas, the names on top of it, and the gestures that move the camera. */
export function Stage({ onReady }: { onReady: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  usePointerControls(stage);
  return (
    <div ref={stage} className="stage">
      <Universe onReady={onReady} />
      <Labels />
    </div>
  );
}
