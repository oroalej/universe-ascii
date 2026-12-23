import type { ReactNode } from 'react';

interface Entry {
  id: string;
  title: ReactNode;
  detail: ReactNode;
  /** To the right of the title: how far away it is. */
  aside?: string;
  current?: boolean;
  /** Without it, there is only something to read. */
  go?: () => void;
}

/** Buttons with a line of text below their name. */
export function MomentList({ moments }: { moments: readonly Entry[] }) {
  return (
    <ul className="moment-list">
      {moments.map(({ id, title, detail, aside, current, go }) => (
        <li key={id}>
          <button
            type="button"
            className="moment"
            aria-current={current || undefined}
            disabled={!go}
            onClick={go}
          >
            <span className="moment-title">
              {title}
              {aside && <span className="until">{aside}</span>}
            </span>
            <span className="muted">{detail}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
