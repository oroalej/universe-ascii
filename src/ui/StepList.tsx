import { useEffect, useRef, useState } from 'react';
import { STEPS, STORIES } from '@/app/placeViews.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { isWholeSystem, type StepId, stepOf } from '@/app/whereabouts.ts';
import { useSettings } from '@/state/settings.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { holds, type PlaceGroup, type PlaceRow, placesIn } from '@/ui/placeLists.ts';
import { useLive } from '@/ui/useLive.ts';

/** The list of the step that is in view: its places, or the stories. */
export function StepList({ onClose }: { onClose: () => void }) {
  const step = stepOf(useLive());
  const title = STEPS.find(({ id }) => id === step)?.label ?? 'Stories';
  return (
    <section className="panel panel-left" aria-label={title}>
      <header className="panel-header">
        <h2>{title}</h2>
        <button
          type="button"
          className="button"
          data-toggles="left"
          aria-label="Close the list"
          onClick={onClose}
        >
          Close
        </button>
      </header>
      <div className="panel-body groups">
        {step === 'stories' ? <Stories /> : <Places step={step} />}
      </div>
    </section>
  );
}

function Stories() {
  const simulation = useSimulation();
  const {
    life,
    birthday,
    moonStory,
    merger,
    kilonova,
    meeting,
    fall,
    tide,
    earth,
    reach,
    size,
    mission,
    trip,
  } = useSettings();
  const apophis = useSettings((state) => state.apophis);
  const visitor = useSettings((state) => state.visitor);
  const told = [
    mission && 'missions',
    life && 'life',
    birthday && 'birthday',
    apophis && 'apophis',
    moonStory && 'moon',
    merger && 'merger',
    kilonova && 'kilonova',
    meeting && 'meeting',
    fall && 'fall',
    reach && 'reach',
    trip && 'trip',
    visitor && 'visitors',
    tide && `torn-${tide}`,
    earth && 'earth',
    size && 'sizes',
  ];
  const current = told.find(Boolean) ?? null;
  return (
    <MomentList
      moments={STORIES.map((story) => ({
        ...{ id: story.id, title: story.title, detail: story.detail },
        current: story.id === current,
        go: () => story.go(simulation),
      }))}
    />
  );
}

/** Longer groups show this many rows first, and the others on demand. */
const AT_ONCE = 8;
const SHORT = 10;

interface Choice {
  /** The step and place at which it was made. Anywhere else the place decides. */
  at: string;
  title: string | null;
}

function Places({ step }: { step: Exclude<StepId, 'stories'> }) {
  const simulation = useSimulation();
  const { star, cosmos, focusId } = useSettings();
  const here = star ?? cosmos ?? (step === 'solar' && !isWholeSystem(simulation) ? focusId : null);
  const [choice, setChoice] = useState<Choice>({ at: '', title: null });
  /** The last group that was opened in each step. */
  const [last, setLast] = useState<Partial<Record<StepId, string>>>({});
  const [whole, setWhole] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step === 'galaxies') void simulation.cosmos.load().then(() => simulation.notify());
  }, [simulation, step]);

  const groups = placesIn(step, simulation);
  const at = `${step} ${here}`;
  const holding = groups.find(({ rows }) => rows.some((row) => holds(row, here)));
  const open =
    choice.at === at ? choice.title : (holding?.title ?? last[step] ?? groups[0]?.title ?? null);
  useEffect(() => {
    // With the moons or planets below it.
    const row = list.current?.querySelector('[aria-current]')?.closest('li');
    row?.scrollIntoView({ block: 'nearest' });
  }, [at, open]);

  if (groups.length === 0) return <p className="muted">Loading the list of galaxies.</p>;

  const rowsOf = ({ title, rows }: PlaceGroup) => {
    const cut =
      rows.length > SHORT &&
      whole !== title &&
      !rows.slice(AT_ONCE).some((row) => holds(row, here));
    return (
      <>
        <ul className="body-list">
          {(cut ? rows.slice(0, AT_ONCE) : rows).map((row) => (
            <Row key={row.id} row={row} here={here} />
          ))}
        </ul>
        {cut && (
          <button type="button" className="more" onClick={() => setWhole(title)}>
            Show all {rows.length}
          </button>
        )}
      </>
    );
  };

  return (
    <div ref={list}>
      {groups.map((group) => {
        const isOpen = group.title === open;
        return (
          <section key={group.title} className="group">
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  setChoice({ at, title: isOpen ? null : group.title });
                  setLast({ ...last, [step]: group.title });
                  setWhole(null);
                }}
              >
                {group.title}
                <span className="muted">{group.rows.length}</span>
              </button>
            </h3>
            {isOpen && rowsOf(group)}
          </section>
        );
      })}
    </div>
  );
}

function Row({ row, here }: { row: PlaceRow; here: string | null }) {
  const simulation = useSimulation();
  const { id, name, sign, color, detail, children, go } = row;
  const unfolded = children.length > 0 && holds(row, here);
  return (
    <li>
      <button
        type="button"
        className="body-link"
        aria-current={id === here || undefined}
        onClick={() => go(simulation)}
      >
        <span className="swatch" style={{ color }} aria-hidden="true">
          {sign}
        </span>
        <span className="row-name">{name}</span>
        {detail && <span className="muted">{detail}</span>}
      </button>
      {unfolded && (
        <ul className="moons">
          {children.map((child) => (
            <Row key={child.id} row={child} here={here} />
          ))}
        </ul>
      )}
    </li>
  );
}
