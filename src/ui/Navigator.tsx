import { Fragment, type ReactNode, useEffect, useState } from 'react';
import {
  focusBody,
  followPaths,
  showNebulaMap,
  showOverview,
  showSizes,
  showStarMap,
  toggleMotion,
  visitCosmicView,
  visitCosmos,
  visitEclipse,
  visitEruptions,
  visitField,
  visitGalaxy,
  visitLanding,
  visitMerger,
  visitLife,
  visitMoment,
  visitPlumes,
  visitShield,
  visitShower,
  visitSpiral,
  visitTails,
  visitWeather,
} from '@/app/actions.ts';
import { upcomingEclipses } from '@/app/eclipseDates.ts';
import { upcomingShowers } from '@/app/meteors.ts';
import { type Moment, splitMoments } from '@/app/moments.ts';
import { outerMoon } from '@/app/paths.ts';
import { type ActiveMoon, isActiveMoon } from '@/app/plumes.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { isShielded } from '@/app/winds.ts';
import { weatherOf, weatherViews, type WeatherView } from '@/app/weather.ts';
import { bodies, bodyById, childrenOf } from '@/core/bodies/index.ts';
import type { BodyDefinition, SpacecraftRole } from '@/core/bodies/types.ts';
import { isBare } from '@/core/physics/planetFields.ts';
import { idOf } from '@/core/cosmos/galaxies.ts';
import { LISTED } from '@/core/cosmos/galaxyLooks.ts';
import type { Landmark } from '@/core/cosmos/landmarks.ts';
import type { Nebula } from '@/core/cosmos/nebulae.ts';
import { type CosmicPlace, fixedPlaces } from '@/core/cosmos/places.ts';
import { landingSites, landingsOn, type LandingSite } from '@/core/landings/index.ts';
import { length } from '@/core/math/vec3.ts';
import { plumes } from '@/core/plumes/io.ts';
import { darkPlumes } from '@/core/plumes/triton.ts';
import { type SizeEntry, sizes } from '@/core/sizes/index.ts';
import {
  allStarPlaces,
  type NearbyStar,
  placesOf,
  starMatches,
  type StarPlace,
  starPlace,
  stars,
} from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starDistanceKm } from '@/core/stars/position.ts';
import { lives } from '@/core/stars/lives.ts';
import { isComet } from '@/core/physics/cometTails.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import { globalStorms } from '@/core/weather/marsStorms.ts';
import { namedClusters } from '@/scene/cosmicMarks.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';
import { useSettings } from '@/state/settings.ts';
import { ECLIPSE_NAMES } from '@/ui/eclipseFacts.tsx';
import * as format from '@/ui/format.ts';
import { roughDuration, timeUntil } from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';
import { landingDay } from '@/ui/landingFacts.tsx';
import { SizeList } from '@/ui/sizeFacts.tsx';
import { StageList, type StageOfLife } from '@/ui/lifeFacts.tsx';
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

interface StarGroup {
  title: string;
  stars: readonly NearbyStar[];
}
/** Light-years within which every star is listed, and the faintest of the others by name alone. */
const CLOSEST = 12.5;
const BRIGHT = 3.6;
const lightYearsTo = (star: NearbyStar): number => starDistanceKm(star) / LIGHT_YEAR_KM;
const isBright = ({ magnitude }: NearbyStar): boolean => magnitude !== null && magnitude < BRIGHT;
const further = stars.filter((star) => lightYearsTo(star) >= CLOSEST);
/** Each star is listed once. The search and the map have the rest. */
const STARS: readonly StarGroup[] = [
  { title: 'Closest', stars: stars.filter((star) => lightYearsTo(star) < CLOSEST) },
  { title: 'Bright', stars: further.filter(isBright) },
  { title: 'With planets', stars: further.filter((star) => star.planets && !isBright(star)) },
];
/** The length of its year. */
const planetDetail = ({ planet }: StarPlace): string | undefined =>
  planet ? roughDuration(planet.period) : undefined;
/** Search results after this many are left out. */
const MOST_FOUND = 40;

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
  { label: 'Nebulae', go: showNebulaMap },
];
const BEYOND: readonly Shortcut[] = [
  { label: 'Local Group', go: (simulation) => visitCosmicView(simulation, 'local-group') },
  { label: 'Nearby galaxies', go: (simulation) => visitCosmicView(simulation, 'galaxies') },
  { label: 'Superclusters', go: (simulation) => visitCosmicView(simulation, 'superclusters') },
  { label: 'Observable universe', go: (simulation) => visitCosmicView(simulation, 'universe') },
];

const COLLISION: readonly Shortcut[] = [
  { label: 'Black holes collide', go: (simulation) => visitMerger(simulation, 'holes') },
  { label: 'Their waves', go: (simulation) => visitMerger(simulation, 'waves') },
];

/** Other ways to look at a body than its close-up, offered once it is chosen. */
function viewsOf({ id, kind }: BodyDefinition): Shortcut[] {
  const views: Shortcut[] = [];
  if (kind === 'star' || kind === 'planet') {
    views.push({ label: 'Magnetic field', go: (simulation) => visitField(simulation, id) });
  }
  if (isComet(id)) {
    views.push({ label: 'Tails', go: (simulation) => visitTails(simulation, id) });
  }
  if (isActiveMoon(id)) {
    views.push({
      label: id === 'io' ? 'Volcanoes' : 'Geysers',
      go: (simulation) => visitPlumes(simulation, id),
    });
  }
  if (id === 'sun') {
    views.unshift(
      { label: 'Life story', go: (simulation) => visitLife(simulation) },
      { label: 'Plasma bursts', go: visitEruptions },
    );
    views.push(
      { label: 'Field spiral', go: visitSpiral },
      { label: 'Its own loops', go: (simulation) => followPaths(simulation, 'wobble') },
    );
  }
  if (isShielded(id)) {
    views.push({
      label: isBare(id) ? 'Bow shock' : 'Magnetic shield',
      go: (simulation) => visitShield(simulation, id),
    });
  }
  if (outerMoon(id)) {
    views.push({
      label: id === 'earth' ? 'Moon path' : 'Moon paths',
      go: (simulation) => followPaths(simulation, { system: id }),
    });
  }
  if (id !== STORMY) {
    const storms = weatherOf(id).map((storm) => ({
      label: storm.name,
      go: (simulation: Simulation) => visitWeather(simulation, storm),
    }));
    views.unshift(...storms);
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
/** Its dust storms are a list of dates. */
const STORMY = 'mars';
/** Below this, buttons do. */
const FEW_LANDINGS = 3;

const SWATCH: Partial<Record<BodyDefinition['kind'], string>> = {
  star: '@',
  moon: 'o',
  spacecraft: '+',
};

function matches(body: BodyDefinition, query: string): boolean {
  const { id, name } = body;
  const names = [name.toLowerCase(), id, ...(isActiveMoon(id) ? PLUME_WORDS[id] : [])];
  return names.some((text) => text.includes(query));
}

/** Other words that find a moon with plumes. */
const PLUME_WORDS: Record<ActiveMoon, readonly string[]> = {
  io: ['volcanoes', 'lava', 'plumes', 'loki patera', ...plumes.map(({ id }) => id)],
  enceladus: ['geysers', 'plumes', 'tiger stripes'],
  triton: ['geysers', 'plumes', ...darkPlumes.map(({ id }) => id)],
};

const plain = (text: string): string => text.toLowerCase().replace(/['’]/g, '');
const siteMatches = ({ name, also = '' }: LandingSite, query: string): boolean =>
  plain(`${name} ${also}`).includes(plain(query));

const stormMatches = ({ name }: WeatherView, query: string): boolean =>
  plain(name).includes(plain(query));

const allStages: readonly StageOfLife[] = lives.flatMap((life) =>
  life.stages.map((stage) => [life, stage] as const),
);
const stageMatches = ([life, { name, also = '' }]: StageOfLife, query: string): boolean =>
  plain(`${name} ${also} life of ${life.title}`).includes(plain(query));
/** Those that are nowhere else in the lists, and all of them for words such as "biggest". */
const sizeMatches = ({ id, name, type }: SizeEntry, query: string): boolean =>
  SIZE_WORDS.some((word) => query.length > 3 && word.startsWith(query)) ||
  (!bodyById(id.replace('size-', '')) && plain(`${name} ${type}`).includes(plain(query)));
const SIZE_WORDS = ['biggest', 'largest', 'sizes', 'size comparison'];

export function Navigator({ onClose }: { onClose: () => void }) {
  const simulation = useSimulation();
  const star = useSettings((state) => state.star);
  const focusId = useSettings((state) =>
    state.galaxy || state.merger || state.star || state.size || state.cosmos ? null : state.focusId,
  );
  const sizeId = useSettings((state) => state.size);
  const siteId = useSettings((state) => state.siteId);
  const weatherId = useSettings((state) => state.weatherId);
  const motion = useSettings((state) => state.motion);
  const cosmos = useSettings((state) => state.cosmos);
  const visited = cosmos === null ? undefined : simulation.cosmos.place(cosmos);
  const [query, setQuery] = useState('');
  const parentId = focusId && bodyById(focusId)?.parent;
  const needle = query.trim().toLowerCase();
  const found = needle ? bodies.filter((body) => matches(body, needle)) : [];
  const foundStars = needle
    ? allStarPlaces.filter((place) => starMatches(place, needle)).slice(0, MOST_FOUND)
    : [];
  const foundStorms = needle ? weatherViews.filter((view) => stormMatches(view, needle)) : [];
  const foundSizes = needle ? sizes.filter((entry) => sizeMatches(entry, needle)) : [];
  const foundStages = needle ? allStages.filter((stage) => stageMatches(stage, needle)) : [];
  const foundSites = needle ? landingSites.filter((site) => siteMatches(site, needle)) : [];

  const foundPlaces = needle ? simulation.cosmos.find(needle, MOST_FOUND) : [];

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

  const stormButton = (view: WeatherView, title: string, detail: string) => (
    <li key={view.id}>
      <button
        type="button"
        className="moment"
        aria-current={view.id === weatherId || undefined}
        onClick={() => visitWeather(simulation, view)}
      >
        <span>{title}</span>
        <span className="muted">{detail}</span>
      </button>
    </li>
  );
  /** The latest first. */
  const dustStorms = () => (
    <ul className="moment-list">
      {weatherOf(STORMY)
        .map((view, i) => {
          const { title, start, place } = globalStorms[i];
          return stormButton(view, title, `${dayText(start)}, from ${place}`);
        })
        .reverse()}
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
        {body.id === focusId && body.id === STORMY && (
          <Fold title={`${globalStorms.length} global dust storms`} startsOpen={weatherId !== null}>
            {dustStorms()}
          </Fold>
        )}
        {body.id === focusId && landings.length >= FEW_LANDINGS && (
          <Fold title={`${landings.length} landing sites`} startsOpen={siteId !== null}>
            {landingList(landings)}
          </Fold>
        )}
        {showMoons && <ul className="moons">{moons.map(entry)}</ul>}
      </li>
    );
  };

  const starEntry = (place: StarPlace, detail?: string) => {
    const color = place.planet ? [0.7, 0.75, 0.8] : drawnStarColor(temperatureOf(place));
    return (
      <li key={place.id}>
        <button
          type="button"
          className="body-link"
          aria-current={place.id === star || undefined}
          onClick={() => focusBody(simulation, place.id)}
        >
          <span className="swatch" style={{ color: rgb(color) }} aria-hidden="true">
            {place.planet ? 'o' : '*'}
          </span>
          {place.name}
          {detail && <span className="muted"> {detail}</span>}
        </button>
      </li>
    );
  };

  /** A star, with everything around it once it is chosen. */
  const starWithPlanets = (listed: NearbyStar) => {
    const [main, ...others] = placesOf(listed);
    const chosen = starPlace(star ?? '')?.star === listed;
    const count = listed.planets?.length;
    const planets = count ? `, ${count} planet${count > 1 ? 's' : ''}` : '';
    return (
      <Fragment key={listed.id}>
        {starEntry(main, `${lightYearsTo(listed).toFixed(1)} ly${chosen ? '' : planets}`)}
        {chosen && others.length > 0 && (
          <li>
            <ul className="moons">
              {others.map((place) => starEntry(place, planetDetail(place)))}
            </ul>
          </li>
        )}
      </Fragment>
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
          // Thousands of galaxies can be found as well, once their names are here.
          onFocus={() => void simulation.cosmos.load().then(() => simulation.notify())}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            if (found[0]) focusBody(simulation, found[0].id);
            else if (foundStorms[0]) visitWeather(simulation, foundStorms[0]);
            else if (foundStages[0])
              visitLife(simulation, foundStages[0][0], foundStages[0][1].start);
            else if (foundSites[0]) visitLanding(simulation, foundSites[0]);
            else if (foundStars[0]) focusBody(simulation, foundStars[0].id);
            else if (foundSizes[0]) focusBody(simulation, foundSizes[0].id);
            else if (foundPlaces[0]) visitCosmos(simulation, foundPlaces[0]);
          }}
        />
      </label>

      {needle ? (
        [found, foundStorms, foundStages, foundSites, foundStars, foundSizes, foundPlaces].some(
          (list) => list.length > 0,
        ) ? (
          <>
            {found.length > 0 && <ul className="body-list">{found.map(entry)}</ul>}
            {foundStorms.length > 0 && (
              <section>
                <h3>Storms</h3>
                <ul className="moment-list">
                  {foundStorms.map((view) =>
                    stormButton(view, view.name, `On ${bodyById(view.body)?.name}`),
                  )}
                </ul>
              </section>
            )}
            {foundStages.length > 0 && (
              <section>
                <h3>Lives of stars</h3>
                <StageList stages={foundStages} named />
              </section>
            )}
            {foundSites.length > 0 && (
              <section>
                <h3>Landing sites</h3>
                {landingList(foundSites)}
              </section>
            )}
            {foundStars.length > 0 && (
              <section>
                <h3>Nearby stars</h3>
                <ul className="body-list">
                  {foundStars.map((place) =>
                    starEntry(place, planetDetail(place) ?? place.star.constellation),
                  )}
                </ul>
              </section>
            )}
            {foundSizes.length > 0 && (
              <section>
                <h3>Size comparison</h3>
                <SizeList entries={foundSizes} chosen={sizeId} />
              </section>
            )}
            {foundPlaces.length > 0 && (
              <PlaceGroups groups={[{ title: 'Nebulae and galaxies', places: foundPlaces }]} />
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
            <h3>Nearby stars</h3>
            <div className="button-row">{button({ label: 'Star map', go: showStarMap })}</div>
            <Fold title="Stars and their planets" startsOpen={star !== null}>
              {STARS.map(({ title, stars: listed }) => (
                <section key={title}>
                  <h3>{title}</h3>
                  <ul className="body-list">{listed.map(starWithPlanets)}</ul>
                </section>
              ))}
            </Fold>
          </section>
          <section>
            <h3>Biggest stars and black holes</h3>
            <div className="button-row">
              {button({ label: 'Compare with the Sun', go: showSizes })}
            </div>
          </section>
          <section>
            <h3>Milky Way</h3>
            <div className="button-row">{GALAXY.map((view) => button(view))}</div>
            <Fold
              title="Nebulae and star clusters"
              startsOpen={visited?.kind === 'nebula' || visited?.kind === 'star cluster'}
            >
              <PlaceGroups groups={INSIDE} />
            </Fold>
          </section>
          <section>
            <h3>Beyond the Milky Way</h3>
            <div className="button-row">{BEYOND.map((view) => button(view))}</div>
            <Fold title="Galaxies" startsOpen={visited?.kind === 'galaxy'}>
              <GalaxyList />
            </Fold>
            <Fold
              title="Galaxy clusters, quasars and more"
              startsOpen={visited?.kind === 'landmark'}
            >
              <PlaceGroups groups={LANDMARKS} />
            </Fold>
          </section>
          <section>
            <h3>First gravitational wave</h3>
            <div className="button-row">{COLLISION.map((view) => button(view))}</div>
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

interface PlaceGroup {
  title: string;
  places: readonly CosmicPlace[];
}
const landmarksOf = (title: string, ...kinds: Landmark['kind'][]): PlaceGroup => ({
  title,
  places: fixedPlaces.filter(
    (place) => place.kind === 'landmark' && kinds.includes(place.landmark.kind),
  ),
});
const nebulaeOf = (title: string, ...kinds: Nebula['kind'][]): PlaceGroup => ({
  title,
  places: fixedPlaces.filter(
    (place) => place.kind === 'nebula' && kinds.includes(place.nebula.kind),
  ),
});
/** Each one is listed once. The search and the map have the other star clusters. */
const INSIDE: readonly PlaceGroup[] = [
  nebulaeOf('Star nurseries', 'Star nursery', 'Dark cloud', 'Bubble around a hot star'),
  nebulaeOf('Dying stars', 'Shell of a dying star'),
  nebulaeOf('Exploded stars', 'Remains of an exploded star'),
  { title: 'Star clusters', places: namedClusters },
];
const LANDMARKS: readonly PlaceGroup[] = [
  landmarksOf('Clusters of galaxies', 'Cluster of galaxies'),
  landmarksOf('Superclusters', 'Supercluster', 'Empty region'),
  landmarksOf('Quasars', 'Quasar'),
  landmarksOf('The first galaxies', 'Early galaxy', 'Explosion'),
];
const PLACE_SWATCH: Record<CosmicPlace['kind'], { sign: string; color: string }> = {
  nebula: { sign: '%', color: '#ff6f86' },
  'star cluster': { sign: ':', color: '#8fb4ff' },
  galaxy: { sign: '@', color: '#ffc46b' },
  landmark: { sign: '#', color: '#9ad8ff' },
};

/** Nebulae, galaxies and other distant places. */
function PlaceGroups({ groups }: { groups: readonly PlaceGroup[] }) {
  const simulation = useSimulation();
  const cosmos = useSettings((state) => state.cosmos);
  return groups.map(({ title, places }) => (
    <section key={title}>
      <h3>{title}</h3>
      <ul className="body-list">
        {places.map((place) => {
          const { sign, color } = PLACE_SWATCH[place.kind];
          return (
            <li key={place.id}>
              <button
                type="button"
                className="body-link"
                aria-current={place.id === cosmos || undefined}
                onClick={() => visitCosmos(simulation, place)}
              >
                <span className="swatch" style={{ color }} aria-hidden="true">
                  {sign}
                </span>
                {place.name}
                <span className="muted">
                  {' '}
                  {format.large(length(place.position) / LIGHT_YEAR_KM, 2)} ly
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

/** The best known galaxies. The search has all of them. */
function GalaxyList() {
  const simulation = useLive();
  useEffect(() => void simulation.cosmos.load().then(() => simulation.notify()), [simulation]);
  const { cosmos } = simulation;
  if (cosmos.galaxies.length === 0) return <p className="muted">Loading the list of galaxies.</p>;
  return (
    <PlaceGroups
      groups={LISTED.map(([title, names]) => ({
        title,
        places: names.flatMap((name) => cosmos.place(idOf(name)) ?? []),
      }))}
    />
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

const temperatureOf = ({ star, partner }: StarPlace): number =>
  partner && star.double ? star.double.star.temperature : star.temperature;

const rgb = (color: readonly number[]): string =>
  `rgb(${color.map((v) => Math.round(Math.min(1, v) * 255)).join(' ')})`;

function cssColor(body: BodyDefinition): string {
  // Dark bodies such as Phobos would vanish against the panel, so lift them to a minimum.
  const [r, g, b] = body.appearance.color;
  const lift = Math.max(1, 0.7 / Math.max(r, g, b));
  return rgb([r * lift, g * lift, b * lift]);
}
