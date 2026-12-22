import type { ReactNode } from 'react';

interface PanelProps {
  title: string;
  side: 'left' | 'right';
  onClose: () => void;
  children: ReactNode;
}

export function Panel({ title, side, onClose, children }: PanelProps) {
  return (
    <section className={`panel panel-${side}`} aria-label={title}>
      <header className="panel-header">
        <h2>{title}</h2>
        <button type="button" className="button" aria-label={`Close ${title}`} onClick={onClose}>
          Close
        </button>
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}
