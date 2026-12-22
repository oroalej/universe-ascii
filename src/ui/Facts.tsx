import type { ReactNode } from 'react';

export type Fact = readonly [label: string, value: ReactNode] | false | null;

export function Facts({ title, facts }: { title: string; facts: readonly Fact[] }) {
  const shown = facts.filter((fact): fact is Exclude<Fact, false | null> => Boolean(fact));
  if (shown.length === 0) return null;
  return (
    <section>
      <h3>{title}</h3>
      <dl className="facts">
        {shown.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Sources({ sources }: { sources: readonly string[] }) {
  return (
    <details>
      <summary>Sources</summary>
      <ul className="sources">
        {sources.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </details>
  );
}
