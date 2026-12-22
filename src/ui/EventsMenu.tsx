import { use, useState } from 'react';
import { useSimulation } from '@/app/SimulationContext.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import { type DatedEvent, pastEvents, upcomingEvents } from '@/ui/events.ts';
import { timeUntil } from '@/ui/format.ts';
import { CloseMenu, Menu } from '@/ui/Menu.tsx';
import { MomentList } from '@/ui/MomentList.tsx';

const TABS = ['Soonest', 'Eclipses', 'Meteor showers', 'Past'] as const;
type Tab = (typeof TABS)[number];
const NOTES: Partial<Record<Tab, string>> = {
  Eclipses: 'The Moon’s shadow on its way over the Earth.',
  'Meteor showers':
    'The next peaks. “Inner planets” on the card of the solar system then shows the stream of dust.',
};
/** The others show on demand. */
const AT_ONCE = 8;

/** What happens in the sky, counted from today, whatever date the clock shows. */
export const EventsMenu = () => (
  <Menu label="Events">
    <Events />
  </Menu>
);

function eventsOf(tab: Tab, now: number): DatedEvent[] {
  if (tab === 'Past') return pastEvents(now);
  const coming = upcomingEvents(now);
  if (tab === 'Soonest') return coming;
  return coming.filter(({ kind }) => kind === (tab === 'Eclipses' ? 'eclipse' : 'shower'));
}

function Events() {
  const close = use(CloseMenu);
  const simulation = useSimulation();
  const [now] = useState(() => utcMsToTdb(Date.now()));
  const [tab, setTab] = useState<Tab>('Soonest');
  const [all, setAll] = useState(false);
  const events = eventsOf(tab, now);
  return (
    <>
      <div className="button-row" role="group" aria-label="Which events">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            className="button"
            aria-pressed={name === tab}
            onClick={() => {
              setTab(name);
              setAll(false);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {NOTES[tab] && <p className="muted">{NOTES[tab]}</p>}
      <MomentList
        moments={(all ? events : events.slice(0, AT_ONCE)).map((event) => ({
          ...event,
          aside: tab === 'Past' ? undefined : timeUntil(event.tdb - now),
          go: () => {
            event.go(simulation);
            close();
          },
        }))}
      />
      {!all && events.length > AT_ONCE && (
        <button type="button" className="more" onClick={() => setAll(true)}>
          Show all {events.length}
        </button>
      )}
    </>
  );
}
