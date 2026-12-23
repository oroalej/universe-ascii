import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { PlaceView } from '@/app/placeViews.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { currentView } from '@/app/whereabouts.ts';
import { type Fact, FactList, shownFacts } from '@/ui/Facts.tsx';

interface Chapters {
  /** One at a time, so that the card stays short. */
  open: string | null;
  toggle: (id: string) => void;
}
const ChaptersContext = createContext<Chapters>({ open: null, toggle: () => {} });

/** Closes the card that is shown. */
export const CardFrame = createContext<() => void>(() => {});

interface CardProps {
  title: string;
  /** What kind of thing it is, in a few words. */
  kind?: ReactNode;
  /** What everybody has to know before they believe what they see, such as that it is only planned. */
  notice?: ReactNode;
  views?: readonly PlaceView[];
  /** Which view is chosen, if it does not follow from the settings. */
  view?: string;
  /** The chapter that belongs to what is in view, if it is not named like the view. */
  chapter?: string;
  children: ReactNode;
}

/** All about the place in view: the ways to look at it, the main facts, and folded chapters. */
export function Card({ title, kind, notice, views = [], view, chapter, children }: CardProps) {
  const simulation = useSimulation();
  const close = use(CardFrame);
  const body = useRef<HTMLDivElement>(null);
  const current = view ?? currentView(simulation);
  const wanted = chapter ?? current;
  const place = `${title} ${wanted}`;
  const [state, setState] = useState({ place, open: wanted as string | null });
  // A new place or view opens the chapter about it, and closes the last one.
  if (state.place !== place) setState({ place, open: wanted });
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [title]);
  const chapters = useMemo<Chapters>(
    () => ({
      open: state.open,
      toggle: (id) => setState((last) => ({ ...last, open: last.open === id ? null : id })),
    }),
    [state.open],
  );
  return (
    <section className="panel panel-right" aria-label={title}>
      <header className="panel-header">
        <h2>{title}</h2>
        <button
          type="button"
          className="button"
          data-toggles="right"
          aria-label={`Close ${title}`}
          onClick={close}
        >
          Close
        </button>
      </header>
      <div className="panel-body" ref={body}>
        {kind && <p className="muted">{kind}</p>}
        {notice && <p className="notice">{notice}</p>}
        {[...new Set(views.map(({ group }) => group))].map((group = 'Views') => (
          <div key={group} className="button-row" role="group" aria-label={group}>
            {group !== 'Views' && <span className="row-heading muted">{group}</span>}
            {views
              .filter((one) => (one.group ?? 'Views') === group)
              .map(({ id, label, go }) => (
                <button
                  key={id}
                  type="button"
                  className="button"
                  aria-pressed={id === current}
                  onClick={() => go(simulation)}
                >
                  {label}
                </button>
              ))}
          </div>
        ))}
        <ChaptersContext value={chapters}>{children}</ChaptersContext>
      </div>
    </section>
  );
}

interface ChapterProps {
  /** The id of a view opens the chapter together with that view. */
  id?: string;
  title: string;
  children: ReactNode;
}

/** A folded part of a card. What is in it is only made when it is open. */
export function Chapter({ title, id = title, children }: ChapterProps) {
  const { open, toggle } = use(ChaptersContext);
  const section = useRef<HTMLElement>(null);
  // Counts clicks, so that only those bring it into view.
  const [clicks, click] = useReducer((count: number) => count + 1, 0);
  const isOpen = open === id;
  useEffect(() => {
    if (clicks > 0) section.current?.scrollIntoView({ block: 'nearest' });
  }, [clicks]);
  return (
    <section className="chapter" ref={section}>
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => {
            toggle(id);
            click();
          }}
        >
          {title}
          <span className="muted" aria-hidden="true">
            {isOpen ? '−' : '+'}
          </span>
        </button>
      </h3>
      {isOpen && <div className="chapter-body">{children}</div>}
    </section>
  );
}

/** Facts that show at once; a fifth is still fine. */
const AT_ONCE = 4;

interface KeyFactsProps {
  facts: readonly Fact[];
  /** What to say about the others. */
  children?: ReactNode;
}

/** The main facts, with the others in a chapter. */
export function KeyFacts({ facts, children }: KeyFactsProps) {
  const shown = shownFacts(facts);
  if (shown.length <= AT_ONCE + 1) return <FactList facts={shown} />;
  return (
    <>
      <FactList facts={shown.slice(0, AT_ONCE)} />
      <Chapter title="More facts">
        <FactList facts={shown.slice(AT_ONCE)} />
        {children}
      </Chapter>
    </>
  );
}
