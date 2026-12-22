import type { Simulation } from '@/app/Simulation.ts';
import type { StarPlaceView } from '@/app/StarViews.ts';
import { AU_KM } from '@/core/constants.ts';
import { distance } from '@/core/math/vec3.ts';
import { type Exoplanet, type NearbyStar, type StarPlace, stars } from '@/core/stars/catalogue.ts';
import { balanceTemperature, habitableZone, starlight, sunMagnitude } from '@/core/stars/light.ts';
import {
  inclinationOf,
  LIGHT_YEAR_KM,
  offsetInSystem,
  SUN_RADIUS_KM,
  starDistanceKm,
} from '@/core/stars/position.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import { Panel } from '@/ui/Panel.tsx';
import * as format from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';

const ARCHIVE = 'Planets and their stars: NASA Exoplanet Archive, read on 22 December 2026';
const CENSUS =
  'Places and brightness: Reylé et al. 2021, A&A 650, A201 (stars within 10 parsecs), from Gaia and others';
const SIZE_SOURCES: Record<string, string> = {
  archive: ARCHIVE,
  exocat: 'Size and temperature: ExoCat-1, Turnbull 2015, arXiv 1510.01731',
  type: 'Size and temperature: usual values for the spectral type, Pecaut & Mamajek 2013, ApJS 208, 9',
};
const ZONE_SOURCE = 'Belt where water could be liquid: Kopparapu et al. 2014, ApJL 787, L29';

const KINDS: Record<string, string> = {
  A: 'White star',
  F: 'Yellow-white star',
  G: 'Yellow star',
  K: 'Orange dwarf',
  M: 'Red dwarf',
  L: 'Brown dwarf',
  T: 'Brown dwarf',
  Y: 'Brown dwarf',
  B: 'Brown dwarf',
  D: 'White dwarf, the core left by a dead star',
};
/** Radius of the smallest giants, compared with the Sun. */
const GIANT = 4;
/** Radius of Jupiter in Earth radii, and its mass in Earth masses: IAU 2015 Resolution B3. */
const JUPITER = { radius: 11.209, mass: 317.83 };

function kindOf(type: string, radius: number): string {
  return `${radius > GIANT ? 'Giant star' : KINDS[type[0]]}, type ${type}`;
}

function Sources({ sources }: { sources: readonly string[] }) {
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

const share = (value: number): string => `${format.number(value)} × the Sun`;
const lightYearsTo = (star: NearbyStar): number => starDistanceKm(star) / LIGHT_YEAR_KM;

export function StarInspector({ place, onClose }: { place: StarPlace; onClose: () => void }) {
  const simulation = useLive();
  const { star, planet, name } = place;
  const view = simulation.starViews.current?.bodies.find((body) => body.place.id === place.id);
  return (
    <Panel title={name} side="right" onClose={onClose}>
      {planet ? (
        <PlanetFacts simulation={simulation} place={place} planet={planet} />
      ) : (
        <StarFacts place={place} />
      )}
      <Accuracy star={star} planet={planet} view={view} />
    </Panel>
  );
}

function StarFacts({ place: { star, partner } }: { place: StarPlace }) {
  const { double, planets } = star;
  const itself = partner && double ? { ...double.star, type: double.type } : star;
  const luminosity = partner
    ? itself.radius ** 2 * (itself.temperature / 5772) ** 4
    : star.luminosity;
  const away = lightYearsTo(star);
  const zone = !partner && planets && habitableZone(star);
  const hidden = star.others - (double ? 1 : 0);
  const seen = sunMagnitude(away);
  return (
    <>
      <p className="muted">{kindOf(itself.type, itself.radius)}</p>
      {double && (
        <p>
          {double.primary} and {double.name} circle each other. Both move here as measured.
        </p>
      )}
      {hidden > 0 && (
        <p>
          {hidden === 1 ? 'One more object belongs' : `${hidden} more objects belong`} to this
          system. {hidden === 1 ? 'It is' : 'They are'} not drawn.
        </p>
      )}
      <Facts
        title="From here"
        facts={[
          ['Distance', format.lightYears(starDistanceKm(star))],
          ['Light left in', String(Math.floor(currentYear() - away))],
          !partner &&
            star.magnitude !== null && [
              'Brightness from Earth',
              `${star.magnitude.toFixed(1)}${star.magnitude > 6.5 ? ', too faint for the eye' : ''}`,
            ],
          ['Our Sun from there', `${seen.toFixed(1)}${seen > 6.5 ? ', too faint' : ''}`],
        ]}
      />
      <Facts
        title="Star"
        facts={[
          ['Radius', share(itself.radius)],
          itself.mass !== undefined && ['Mass', share(itself.mass)],
          ['Light', share(luminosity)],
          ['Temperature', `${format.number(itself.temperature)} K`],
        ]}
      />
      {double && (
        <Facts
          title="Orbit of the pair"
          facts={[
            ['Period', `${format.number(double.orbit.period)} years`],
            ['Mean distance', `${format.number((double.orbit.axis * 1000) / star.parallax)} au`],
            ['Closest approach', String(Math.floor(double.orbit.closest))],
          ]}
        />
      )}
      {planets && (
        <Facts
          title={planets.length === 1 ? 'Planet' : `${planets.length} planets`}
          facts={planets.map(({ letter, period, disputed }) => [
            letter,
            `${format.duration(period)}${disputed ? ', disputed' : ''}`,
          ])}
        />
      )}
      {zone && (
        <p>
          Between {format.number(zone.inner)} and {format.number(zone.outer)} au (green), a planet
          like the Earth could have liquid water.
        </p>
      )}
    </>
  );
}

const currentYear = (): number => new Date().getUTCFullYear();

function sizeOfPlanet({ radius }: Exoplanet): string {
  return radius > 8
    ? `${format.number(radius / JUPITER.radius)} × Jupiter`
    : `${format.number(radius)} × Earth`;
}
function massOfPlanet({ mass, leastMass }: Exoplanet): string {
  const value =
    mass > 95
      ? `${format.number(mass / JUPITER.mass)} × Jupiter`
      : `${format.number(mass)} × Earth`;
  return leastMass ? `at least ${value}` : value;
}

function kindOfPlanet({ radius, mass }: Exoplanet): string {
  if (mass > 13 * JUPITER.mass) return 'Very heavy planet or brown dwarf';
  if (radius > 6) return 'Gas giant';
  if (radius > 3) return 'About the size of Neptune';
  if (radius > 1.7) return 'Between Earth and Neptune in size';
  return 'About the size of the Earth';
}

function PlanetFacts({
  simulation,
  place,
  planet,
}: {
  simulation: Simulation;
  place: StarPlace;
  planet: Exoplanet;
}) {
  const { star } = place;
  const zone = habitableZone(star);
  const inZone = zone && planet.axis > zone.inner && planet.axis < zone.outer;
  const now = distance([0, 0, 0], offsetInSystem(place, simulation.clock.tdb));
  // Width of the star in its sky, compared with half a degree for the Sun in ours.
  const width = (star.radius * SUN_RADIUS_KM) / now / (SUN_RADIUS_KM / AU_KM);
  const facts: Fact[] = [
    ['Distance to its star', format.distance(now)],
    ['One year', format.duration(planet.period)],
    ['Starlight', `${format.number(starlight(star, planet) * 100)}% of Earth’s`],
    ['Star in its sky', `${format.number(width)} × as wide as our Sun`],
    ['Without air', `about ${Math.round(balanceTemperature(star, planet) / 5) * 5} K`],
  ];
  return (
    <>
      <p className="muted">
        {kindOfPlanet(planet)}, found in {planet.year}
      </p>
      {planet.disputed && (
        <p className="warning">Later measurements cast doubt on whether this planet exists.</p>
      )}
      {inZone && (
        <p>It gets the right amount of light for liquid water, if it has air like the Earth’s.</p>
      )}
      <Facts title="At this moment" facts={facts} />
      <Facts
        title="Planet"
        facts={[
          ['Radius', `${planet.transits ? '' : 'about '}${sizeOfPlanet(planet)}`],
          ['Mass', massOfPlanet(planet)],
          ['Eccentricity', planet.eccentricity.toFixed(3)],
          [
            'Tilt to our view',
            planet.inclination === null ? 'not known' : format.degrees(planet.inclination),
          ],
          ['From Earth', format.lightYears(starDistanceKm(star))],
        ]}
      />
    </>
  );
}

function Accuracy({
  star,
  planet,
  view,
}: {
  star: NearbyStar;
  planet: Exoplanet | null;
  view: StarPlaceView | undefined;
}) {
  const enlargement = view ? view.drawRadius / view.radius : 1;
  const planets = star.planets ?? [];
  const guessed = planet?.inclination === null;
  return (
    <section>
      <h3>What is real here</h3>
      {planet ? (
        <>
          <p>
            {planet.transits
              ? 'It passes in front of its star as seen from the Earth, so its size was measured.'
              : 'It was found by the pull on its star or by its own glow. Its size is estimated from its mass.'}{' '}
            Its colours and surface are made up to fit its size and warmth: no telescope can see
            them.
          </p>
          {guessed && (
            <p>
              The tilt of its orbit was not measured.{' '}
              {planets.some(({ inclination }) => inclination)
                ? 'It is drawn like that of its sister planet.'
                : `It is drawn at ${inclinationOf(star, planet)}°, the middle of what is likely.`}
            </p>
          )}
          {planet.phase === null && (
            <p>Where it is on its orbit is not known, so its place there is an example.</p>
          )}
          <p>
            Its place on the orbit comes from a measured date and the length of its year. The
            further from that date, the less certain it is.
          </p>
        </>
      ) : (
        <p>
          Its place, distance and motion across the sky are measured.{' '}
          {star.source === 'type' &&
            'Its size and temperature are the usual ones for a star of its type.'}{' '}
          Its surface is drawn like that of the Sun, in the colour of its warmth.
        </p>
      )}
      {enlargement > 1.05 && (
        <p>
          Drawn {format.number(enlargement)} times its real size so you can see it. Zoom in for true
          scale.
        </p>
      )}
      <Sources
        sources={[
          ...(star.parallax > 100 ? [CENSUS] : []),
          ...(star.double ? [star.double.source] : []),
          ...(star.source in SIZE_SOURCES && star.source !== 'archive'
            ? [SIZE_SOURCES[star.source]]
            : []),
          ...(star.planets ? [ARCHIVE, ZONE_SOURCE] : []),
        ]}
      />
    </section>
  );
}

const TEN_PARSECS_LY = 32.6;
const within = stars.filter((star) => lightYearsTo(star) <= TEN_PARSECS_LY);
const hosts = stars.filter(({ planets }) => planets);
const planetCount = hosts.reduce((sum, { planets }) => sum + planets!.length, 0);
const reds = within.filter(({ type }) => type.startsWith('M')).length;
const nakedEye = within.filter(({ magnitude }) => magnitude !== null && magnitude < 6).length;

/** About the stars around the Sun, while the map is in view. */
export function StarMapInspector({ onClose }: { onClose: () => void }) {
  return (
    <Panel title="Nearby stars" side="right" onClose={onClose}>
      <p className="muted">Our corner of the Milky Way</p>
      <p>
        Every point is a real star at its own place. The lines lead down, or up, to the plane of the
        Earth’s orbit. Choose a star to fly there.
      </p>
      <Facts
        title="On this map"
        facts={[
          ['Star systems', String(stars.length)],
          ['With known planets', String(hosts.length)],
          ['Known planets', String(planetCount)],
          ['Closest', `${stars[0].name}, ${format.lightYears(starDistanceKm(stars[0]))}`],
        ]}
      />
      <p>
        Within {TEN_PARSECS_LY} light-years the list is nearly complete: {within.length} systems.
        Most, {reds} of them, are red dwarfs. Only {nakedEye} can be seen by eye.
      </p>
      <section>
        <h3>What is real here</h3>
        <p>
          Further out only stars with known planets and the brightest ones are shown, up to 52
          light-years. Many more dim stars are there. Larger points give off more light, but all of
          them are drawn far too large.
        </p>
        <p>
          The stars behind the map are as bright as they would look from here. Where a distance is
          not known, a star stays in its place.
        </p>
        <Sources sources={[CENSUS, ARCHIVE, SIZE_SOURCES.exocat, SIZE_SOURCES.type]} />
      </section>
    </Panel>
  );
}
