import { createContext, type ReactNode, useRef, useState } from 'react';
import { useDismiss } from '@/ui/useDismiss.ts';

/** For what is in a menu, to close it once something is chosen. */
export const CloseMenu = createContext<() => void>(() => {});

interface MenuProps {
  label: string;
  /** What is in it is only made when it is open. */
  children: ReactNode;
}

/** A button that opens a small panel next to it. A press outside of it closes it again. */
export function Menu({ label, children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = (backToButton: boolean) => {
    setOpen(false);
    if (backToButton) button.current?.focus();
  };
  useDismiss(root, open, close);
  return (
    <div className="menu" ref={root}>
      <button
        ref={button}
        type="button"
        className="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {open && (
        <section className={`popover popover-${label.toLowerCase()}`} aria-label={label}>
          <CloseMenu value={() => close(true)}>{children}</CloseMenu>
        </section>
      )}
    </div>
  );
}
