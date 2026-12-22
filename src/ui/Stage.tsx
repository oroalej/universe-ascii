import { useRef } from 'react';
import { Universe } from '@/scene/Universe.tsx';
import { Labels } from '@/ui/Labels.tsx';
import { usePointerControls } from '@/ui/usePointerControls.ts';

interface StageProps {
  onReady: () => void;
  onError: (error: unknown) => void;
}

/** The canvas, the names on top of it, and the gestures that move the camera. */
export function Stage({ onReady, onError }: StageProps) {
  const stage = useRef<HTMLDivElement>(null);
  usePointerControls(stage);
  return (
    <div ref={stage} className="stage">
      <Universe onReady={onReady} onError={onError} />
      <Labels />
    </div>
  );
}
