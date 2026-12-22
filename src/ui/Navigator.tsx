import { useState } from 'react';
import {
  focusBody,
  type GalaxyViewId,
  type OverviewId,
  showOverview,
  visitField,
  visitGalaxy,
  visitMoment,
  visitShower,
  visitSpiral,
} from '@/app/actions.ts';
import { upcomingShowers } from '@/app/meteors.ts';
import { moments } from '@/app/moments.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodies, childrenOf } from '@/core/bodies/index.ts';
import type { BodyDefinition, SpacecraftRole } from '@/core/bodies/types.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { Panel } from '@/ui/Panel.tsx';

const craft = (wanted: (role: SpacecraftRole) => boolean): BodyDefinition[] =>
  bodies.filter(({ spacecraft }) => spacecraft && wanted(spacecraft.role));

interface Group {
  title: string;
  bodies: readonly BodyDefinition[];
}

const GROUPS: readonly Group[] = [
  {
    title: 'Sun and planets',
    bodies: bodies.filter((b) => b.kind === 'star' || b.kind === 'planet'),
  },
  { title: 'Space stations', bodies: craft((role) => role === 'station') },
  { title: 'Space telescopes', bodies: craft((role) => role === 'telescope') },
  { title: 'Probes', bodies: craft((role) => role === 'probe') },
];
/** The Sun and all planets: those without a field of their own are worth a look too. */
const FIELDS = GROUPS[0].bodies;
const MORE_GROUPS: readonly Group[] = [
  { title: 'Dwarf planets', bodies: bodies.filter((b) => b.kind === 'dwarf-planet') },
  { title: 'Asteroids', bodies: bodies.filter((b) => b.kind === 'asteroid') },
  { title: 'Comets', bodies: bodies.filter((b) => b.kind === 'comet') },
  {
    title: 'Satellites',
    bodies: craft((role) => !['station', 'telescope', 'probe'].includes(role)),
  },
];
const OVERVIEWS: readonly { id: OverviewId; label: string }[] = [
  { id: 'inner', label: 'Inner system' },
  { id: 'outer', label: 'Outer system' },
  { id: 'heliosphere', label: 'Heliosphere' },
  { id: 'magnetosphere', label: 'Earth’s magnetic shield' },
];
const GALAXY: readonly { id: GalaxyViewId; label: string }[] = [
  { id: 'above', label: 'From above' },
  { id: 'side', label: 'From the side' },
  { id: 'stars', label: 'Stars around the black hole' },
  { id: 'hole', label: 'The black hole' },
];

const SWATCH: Partial<Record<BodyDefinition['kind'], string>> = {
  star: '@',
  moon: 'o',
  spacecraft: '+',
};

function matches(body: BodyDefinition, query: string): boolean {
  return body.name.toLowerCase().includes(query) || body.id.includes(query);
}

export function Navigator({ onClose }: { onClose: () => void }) {
  const simulation = useSimulation();
  const focusId = useSettings((state) => (state.galaxy ? null : state.focusId));
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const found = needle ? bodies.filter((body) => matches(body, needle)) : [];

  const entry = (body: BodyDefinition) => {
    const moons = childrenOf(body.id).filter((child) => child.kind === 'moon');
    const expanded = !needle && moons.some((moon) => moon.id === focusId);
    const showMoons = moons.length > 0 && !needle && (expanded || body.id === focusId);
    return (
      <li key={body.id}>
        <button
          type="button"
          className="body-link"
          aria-current={body.id === focusId || undefined}
          onClick={() => focusBody(simulation, body.id)}
        >
          <span className="swatch" style={{ color: cssColor(body) }} aria-hidden="true">
            {SWATCH[body.kind] ?? 'O'}
          </span>
          {body.name}
          {moons.length > 0 && !showMoons && (
            <span className="muted">
              {' '}
              {moons.length === 1 ? '1 moon' : `${moons.length} moons`}
            </span>
          )}
        </button>
        {showMoons && <ul className="moons">{moons.map(entry)}</ul>}
      </li>
    );
  };

  const section = (group: Group) => (
    <section key={group.title}>
      <h3>{group.title}</h3>
      <ul className="body-list">{group.bodies.map(entry)}</ul>
    </section>
  );

  return (
    <Panel title="Go to" side="left" onClose={onClose}>
      <label className="field">
        <span className="visually-hidden">Find a body</span>
        <input
          type="search"
          value={query}
          placeholder="Find by name"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && found[0]) focusBody(simulation, found[0].id);
          }}
        />
      </label>

      {needle ? (
        found.length > 0 ? (
          <ul className="body-list">{found.map(entry)}</ul>
        ) : (
          <p className="muted">Nothing here is called “{query.trim()}”.</p>
        )
      ) : (
        <>
          <div className="button-row">
            {OVERVIEWS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className="button"
                onClick={() => showOverview(simulation, id)}
              >
                {label}
              </button>
            ))}
          </div>
          <section>
            <h3>Milky Way</h3>
            <div className="button-row">
              {GALAXY.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  className="button"
                  onClick={() => visitGalaxy(simulation, id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
          {section(GROUPS[0])}
          <section>
            <h3>Magnetic fields</h3>
            <div className="button-row">
              {FIELDS.map((body) => (
                <button
                  key={body.id}
                  type="button"
                  className="button"
                  onClick={() => visitField(simulation, body.id)}
                >
                  {body.name}
                </button>
              ))}
              <button type="button" className="button" onClick={() => visitSpiral(simulation)}>
                Between the planets
              </button>
            </div>
          </section>
          {GROUPS.slice(1).map(section)}
          <section>
            <h3>Dates worth seeing</h3>
            <ul className="moment-list">
              {moments.map((moment) => (
                <li key={moment.id}>
                  <button
                    type="button"
                    className="moment"
                    onClick={() => visitMoment(simulation, moment)}
                  >
                    <span>{moment.title}</span>
                    <span className="muted">{moment.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <ShowerList />
          {MORE_GROUPS.map(section)}
        </>
      )}
    </Panel>
  );
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** "4 Jan 2027, 3:00 UTC" */
function peakTime(tdb: number): string {
  const [date, time] = formatUtc(tdb + 1 / 48).split(' ');
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}, ${Number(time.slice(0, 2))}:00 UTC`;
}

/** The next peak of every shower from today on, whatever date the clock shows. */
function ShowerList() {
  const simulation = useSimulation();
  const [upcoming] = useState(() => upcomingShowers(utcMsToTdb(Date.now())));
  return (
    <section>
      <h3>Meteor showers</h3>
      <p className="muted">Next peaks. Press 1 there to see the stream of dust.</p>
      <ul className="moment-list">
        {upcoming.map((next) => (
          <li key={next.shower.id}>
            <button type="button" className="moment" onClick={() => visitShower(simulation, next)}>
              <span>{next.shower.name}</span>
              <span className="muted">
                {peakTime(next.tdb)}. Up to {next.shower.hourlyRate} per hour, from{' '}
                {next.shower.parent}.
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function cssColor(body: BodyDefinition): string {
  // Dark bodies such as Phobos would vanish against the panel, so lift them to a minimum.
  const [r, g, b] = body.appearance.color;
  const lift = Math.max(1, 0.7 / Math.max(r, g, b));
  return `rgb(${[r, g, b].map((v) => Math.round(Math.min(1, v * lift) * 255)).join(' ')})`;
}
