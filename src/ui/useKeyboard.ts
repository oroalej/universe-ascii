import { useEffect, useRef } from 'react';

export type Shortcuts = Readonly<Record<string, () => void>>;

const TYPING = 'textarea, select, input:not([type=range], [type=checkbox], [type=radio])';
const USED_BY_INPUTS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/** A slider has no use for the space bar. */
const isSpaceOnSlider = (event: KeyboardEvent): boolean =>
  event.key === ' ' && (event.target as HTMLElement).matches('input[type=range]');

/** Single-key shortcuts, ignored while someone is typing or using a control. */
export function useKeyboard(shortcuts: Shortcuts): void {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest(TYPING)) return;
      // Leave a focused control the keys it needs itself.
      if (target?.closest('button, summary, a') && (event.key === ' ' || event.key === 'Enter')) {
        return;
      }
      if (target?.closest('input') && USED_BY_INPUTS.has(event.key) && !isSpaceOnSlider(event)) {
        return;
      }
      const action = latest.current[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
