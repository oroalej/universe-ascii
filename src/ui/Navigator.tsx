import { type ReactNode, useState } from 'react';
import {
  focusBody,
  followPaths,
  showOverview,
  toggleMotion,
  visitEclipse,
  visitField,
  visitGalaxy,
  visitLanding,
  visitMoment,
  visitShower,
  visitSpiral,
} from '@/app/actions.ts';
import { upcomingEclipses } from '@/app/eclipseDates.ts';
import { upcomingShowers } from '@/app/meteors.ts';
import { type Moment, splitMoments } from '@/app/moments.ts';
import { outerMoon } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodies, bodyById, childrenOf } from '@/core/bodies/index.ts';
import type { BodyDefinition, SpacecraftRole } from '@/core/bodies/types.ts';
import { landingSites, landingsOn, type LandingSite } from '@/core/landings/index.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { ECLIPSE_NAMES } from '@/ui/eclipseFacts.tsx';
import { timeUntil } from '@/ui/format.ts';
import { landingDay } from '@/ui/landingFacts.tsx';
import { Panel } from '@/ui/Panel.tsx';

interface Group {
  title: string;
  bodies: readonly BodyDefinition[];
}

const ofKind = (kind: BodyDefinition['kind']) => bodies.filter((body) => body.kind === kind);
const craft = (wanted: (role: SpacecraftRole) => boolean): BodyDefinition[] =>
  bodies.filter(({ spacecraft }) => spacecraft && wanted(spacecraft.role));

const PLANETS = [...ofKind('star'), ...ofKind('planet')];
/** Long lists stay folded until somebody wants them. */
const FOLDED: readonly { title: string; groups: readonly Group[] }[] = [
  {
    title: 'Dwarf planets, asteroids, comets',
    groups: [
      { title: 'Dwarf planets', bodies: ofKind('dwarf-planet') },
      { title: 'Asteroids', bodies: ofKind('asteroid') },
      { title: 'Comets', bodies: ofKind('comet') },
    ],
  },
  {
    title: 'Spacecraft',
    groups: [
      { title: 'Space stations', bodies: craft((role) => role === 'station') },
      { title: 'Space telescopes', bodies: craft((role) => role === 'telescope') },
      { title: 'Probes', bodies: craft((role) => role === 'probe') },
      {
        title: 'Satellites',
        bodies: craft((role) => !['station', 'telescope', 'probe'].includes(role)),
      },
    ],
  },
];

interface Shortcut {
  label: string;
  go: (simulation: Simulation) => void;
}
const SOLAR_SYSTEM: readonly Shortcut[] = [
  { label: 'Inner planets', go: (simulation) => showOverview(simulation, 'inner') },
  { label: 'Outer planets', go: (simulation) => showOverview(simulation, 'outer') },
  { label: 'Heliosphere', go: (simulation) => showOverview(simulation, 'heliosphere') },
];
const GALAXY: readonly Shortcut[] = [
  { label: 'From above', go: (simulation) => visitGalaxy(simulation, 'above') },
  { label: 'From the side', go: (simulation) => visitGalaxy(simulation, 'side') },
  { label: 'Central stars', go: (simulation) => visitGalaxy(simulation, 'stars') },
  { label: 'Black hole', go: (simulation) => visitGalaxy(simulation, 'hole') },
];

/** Other ways to look at a body than its close-up, offered once it is chosen. */
function viewsOf({ id, kind }: BodyDefinition): Shortcut[] {
  const views: Shortcut[] = [];
  if (kind === 'star' || kind === 'planet') {
    views.push({ label: 'Magnetic field', go: (simulation) => visitField(simulation, id) });
  }
  if (id === 'sun') {
    views.push(
      { label: 'Field spiral', go: visitSpiral },
      { label: 'Its own loops', go: (simulation) => followPaths(simulation, 'wobble') },
    );
  }
  if (id === 'earth') {
    views.push({
      label: 'Magnetic shield',
      go: (simulation) => showOverview(simulation, 'magnetosphere'),
    });
  }
  if (outerMoon(id)) {
    views.push({
      label: id === 'earth' ? 'Moon path' : 'Moon paths',
      go: (simulation) => followPaths(simulation, { system: id }),
    });
  }
  const landings = landingsOn(id);
  if (landings.length < FEW_LANDINGS) {
    for (const site of landings) {
      views.push({
        label: `${site.name} landing`,
        go: (simulation) => visitLanding(simulation, site),
      });
    }
  }
  return views;
}
/** Below this, buttons do. */
const FEW_LANDINGS = 3;

const SWATCH: Partial<Record<BodyDefinition['kind'], string>> = {
  star: '@',
  moon: 'o',
  spacecraft: '+',
};

function matches(body: BodyDefinition, query: string): boolean {
  return body.name.toLowerCase().includes(query) || body.id.includes(query);
}

const plain = (text: string): string => text.toLowerCase().replace(/['’]/g, '');
const siteMatches = ({ name, also = '' }: LandingSite, query: string): boolean =>
  plain(`${name} ${also}`).includes(plain(query));

export function Navigator({ onClose }: { onClose: () => void }) {
  const simulation = useSimulation();
  const focusId = useSettings((state) => (state.galaxy ? null : state.focusId));
  const siteId = useSettings((state) => state.siteId);
  const motion = useSettings((state) => state.motion);
  const [query, setQuery] = useState('');
  const parentId = focusId && bodyById(focusId)?.parent;
  const needle = query.trim().toLowerCase();
  const found = needle ? bodies.filter((body) => matches(body, needle)) : [];
  const foundSites = needle ? landingSites.filter((site) => siteMatches(site, needle)) : [];

  const button = ({ label, go }: Shortcut, pressed?: boolean) => (
    <button
      key={label}
      type="button"
      className="button"
      aria-pressed={pressed}
      onClick={() => go(simulation)}
    >
      {label}
    </button>
  );
  const buttons = (views: readonly Shortcut[]) =>
    views.length > 0 && <div className="button-row views">{views.map((view) => button(view))}</div>;

  const landingList = (sites: readonly LandingSite[]) => (
    <ul className="moment-list">
      {sites.map((site) => (
        <li key={site.id}>
          <button
            type="button"
            className="moment"
            aria-current={site.id === siteId || undefined}
            onClick={() => visitLanding(simulation, site)}
          >
            <span>{site.name}</span>
            <span className="muted">
              {landingDay(site)}, {site.place}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  const entry = (body: BodyDefinition) => {
    const moons = childrenOf(body.id).filter((child) => child.kind === 'moon');
    const landings = landingsOn(body.id);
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
        {body.id === focusId && buttons(viewsOf(body))}
        {body.id === focusId && landings.length >= FEW_LANDINGS && (
          <Fold title={`${landings.length} landing sites`} startsOpen={siteId !== null}>
            {landingList(landings)}
          </Fold>
        )}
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
            if (event.key !== 'Enter') return;
            if (found[0]) focusBody(simulation, found[0].id);
            else if (foundSites[0]) visitLanding(simulation, foundSites[0]);
          }}
        />
      </label>

      {needle ? (
        found.length + foundSites.length > 0 ? (
          <>
            {found.length > 0 && <ul className="body-list">{found.map(entry)}</ul>}
            {foundSites.length > 0 && (
              <section>
                <h3>Landing sites</h3>
                {landingList(foundSites)}
              </section>
            )}
          </>
        ) : (
          <p className="muted">Nothing here is called “{query.trim()}”.</p>
        )
      ) : (
        <>
          <section>
            <h3>Solar system</h3>
            <div className="button-row">
              {SOLAR_SYSTEM.map((view) => button(view))}
              {button({ label: 'Paths in space', go: toggleMotion }, motion !== null)}
            </div>
          </section>
          <section>
            <h3>Milky Way</h3>
            <div className="button-row">{GALAXY.map((view) => button(view))}</div>
          </section>
          {section({ title: 'Sun and planets', bodies: PLANETS })}
          {FOLDED.map(({ title, groups }) => (
            <Fold
              key={title}
              title={title}
              startsOpen={groups.some((group) =>
                group.bodies.some(({ id }) => id === focusId || id === parentId),
              )}
            >
              {groups.map(section)}
            </Fold>
          ))}
          <Fold title="Upcoming events">
            <UpcomingEvents />
          </Fold>
          <Fold title="Past events">
            <PastEvents />
          </Fold>
        </>
      )}
    </Panel>
  );
}

interface FoldProps {
  title: string;
  startsOpen?: boolean;
  children: ReactNode;
}

/** A list that unfolds. What is in it is only made when it is open. */
function Fold({ title, startsOpen = false, children }: FoldProps) {
  const [open, setOpen] = useState(startsOpen);
  return (
    <details className="fold" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{title}</summary>
      {open && <div className="fold-body">{children}</div>}
    </details>
  );
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** "4 Jan 2027" */
function dayText(tdb: number): string {
  const [year, month, day] = formatUtc(tdb).slice(0, 10).split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
/** "4 Jan 2027, 3:00 UTC" */
function peakTime(tdb: number): string {
  const rounded = tdb + 1 / 48;
  return `${dayText(rounded)}, ${Number(formatUtc(rounded).slice(11, 13))}:00 UTC`;
}

interface EventProps {
  title: string;
  detail: ReactNode;
  /** How long until it happens, for something that is still to come. */
  until?: string;
  go: (simulation: Simulation) => void;
}

function EventEntry({ title, detail, until, go }: EventProps) {
  const simulation = useSimulation();
  return (
    <li>
      <button type="button" className="moment" onClick={() => go(simulation)}>
        <span className="moment-title">
          {title}
          {until && <span className="until">{until}</span>}
        </span>
        <span className="muted">{detail}</span>
      </button>
    </li>
  );
}

/** With `now`, each one shows how far away it is. */
function MomentList({ moments, now }: { moments: readonly Moment[]; now?: number }) {
  return (
    <ul className="moment-list">
      {moments.map((moment) => (
        <EventEntry
          key={moment.id}
          title={moment.title}
          detail={moment.detail}
          until={now === undefined ? undefined : timeUntil(moment.tdb - now)}
          go={(simulation) => visitMoment(simulation, moment)}
        />
      ))}
    </ul>
  );
}

function PastEvents() {
  const [past] = useState(() => splitMoments(utcMsToTdb(Date.now())).past);
  return <MomentList moments={past} />;
}

/** What is still to come, counted from today, whatever date the clock shows. */
function UpcomingEvents() {
  const [now] = useState(() => utcMsToTdb(Date.now()));
  const eclipses = upcomingEclipses(now);
  return (
    <>
      <MomentList moments={splitMoments(now).upcoming} now={now} />
      {eclipses.length > 0 && (
        <section>
          <h3>Solar eclipses</h3>
          <p className="muted">The Moon’s shadow on its way over the Earth.</p>
          <ul className="moment-list">
            {eclipses.map(({ id, type, where, tdb }) => (
              <EventEntry
                key={id}
                title={`${dayText(tdb)}, ${ECLIPSE_NAMES[type].toLowerCase()}`}
                detail={`Over ${where}.`}
                until={timeUntil(tdb - now)}
                go={(simulation) => visitEclipse(simulation, tdb)}
              />
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Meteor showers</h3>
        <p className="muted">Next peaks. “Inner planets” then shows the stream of dust.</p>
        <ul className="moment-list">
          {upcomingShowers(now).map((next) => (
            <EventEntry
              key={next.shower.id}
              title={next.shower.name}
              detail={`${peakTime(next.tdb)}. Up to ${next.shower.hourlyRate} per hour, from ${next.shower.parent}.`}
              until={timeUntil(next.tdb - now)}
              go={(simulation) => visitShower(simulation, next)}
            />
          ))}
        </ul>
      </section>
    </>
  );
}

function cssColor(body: BodyDefinition): string {
  // Dark bodies such as Phobos would vanish against the panel, so lift them to a minimum.
  const [r, g, b] = body.appearance.color;
  const lift = Math.max(1, 0.7 / Math.max(r, g, b));
  return `rgb(${[r, g, b].map((v) => Math.round(Math.min(1, v * lift) * 255)).join(' ')})`;
}
