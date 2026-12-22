import { type KeyboardEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useSimulation } from '@/app/SimulationContext.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import { type Hit, search } from '@/ui/search.ts';
import { useDismiss } from '@/ui/useDismiss.ts';

const LIST = 'search-hits';
const optionId = (index: number): string => `${LIST}-${index}`;

/** Finds bodies, views, stories, events, stars and galaxies by name. */
export function SearchBox({ input }: { input: RefObject<HTMLInputElement | null> }) {
  const simulation = useSimulation();
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(0);
  const [galaxies, setGalaxies] = useState(simulation.cosmos.galaxies.length);
  const [now] = useState(() => utcMsToTdb(Date.now()));
  const hits = useMemo(
    () => search(simulation, query, now),
    // Thousands of galaxies can be found as well, once their names are here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simulation, query, now, galaxies],
  );
  const open = query.trim() !== '';
  const clear = () => {
    setQuery('');
    setChosen(0);
  };
  useDismiss(root, open, clear);
  useEffect(() => {
    if (open) document.getElementById(optionId(chosen))?.scrollIntoView({ block: 'nearest' });
  }, [open, chosen]);

  const visit = (hit: Hit) => {
    hit.go(simulation);
    clear();
    input.current?.blur();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && hits.length > 0) {
      event.preventDefault();
      setChosen((chosen + step + hits.length) % hits.length);
    } else if (event.key === 'Enter' && hits[chosen]) {
      visit(hits[chosen]);
    } else if (event.key === 'Escape' && !open) {
      input.current?.blur();
    }
  };

  return (
    <div className="find" ref={root}>
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label="Find anything"
        aria-expanded={open}
        aria-controls={LIST}
        aria-activedescendant={open && hits.length > 0 ? optionId(chosen) : undefined}
        autoComplete="off"
        placeholder="Find anything"
        value={query}
        onFocus={() =>
          void simulation.cosmos.load().then(() => setGalaxies(simulation.cosmos.galaxies.length))
        }
        onChange={(event) => {
          setQuery(event.target.value);
          setChosen(0);
        }}
        onKeyDown={onKeyDown}
      />
      {!open && (
        <kbd className="muted" aria-hidden="true">
          /
        </kbd>
      )}
      {open && (
        <div className="popover popover-find">
          {hits.length > 0 ? (
            <ul id={LIST} role="listbox" aria-label="Found">
              {hits.map((hit, i) => (
                <li
                  key={`${hit.what} ${hit.title} ${i}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === chosen}
                  className="hit"
                  onClick={() => visit(hit)}
                >
                  <span className="row-name">{hit.title}</span>
                  <span className="muted">{hit.what}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing here is called “{query.trim()}”.</p>
          )}
        </div>
      )}
    </div>
  );
}
