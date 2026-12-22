import type { ReactNode } from 'react';

export type Fact = readonly [label: string, value: ReactNode] | false | null;

export const shownFacts = (facts: readonly Fact[]) =>
  facts.filter((fact): fact is Exclude<Fact, false | null> => Boolean(fact));

export function FactList({ facts }: { facts: readonly Fact[] }) {
  const shown = shownFacts(facts);
  if (shown.length === 0) return null;
  return (
    <dl className="facts">
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The title is for a chapter with more than one list. */
export function Facts({ title, facts }: { title?: string; facts: readonly Fact[] }) {
  if (shownFacts(facts).length === 0) return null;
  if (!title) return <FactList facts={facts} />;
  return (
    <section>
      <h4>{title}</h4>
      <FactList facts={facts} />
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
