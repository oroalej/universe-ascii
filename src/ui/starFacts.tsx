import { watchPass } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { StarPlaceView } from '@/app/StarViews.ts';
import { AU_KM } from '@/core/constants.ts';
import { distance, length } from '@/core/math/vec3.ts';
import { type Exoplanet, type NearbyStar, type StarPlace, stars } from '@/core/stars/catalogue.ts';
import {
  closePasses,
  closestPass,
  DRIFT_LIMIT,
  sidewaysSpeed,
  skyMotion,
} from '@/core/stars/drift.ts';
import { balanceTemperature, habitableZone, starlight, sunMagnitude } from '@/core/stars/light.ts';
import {
  inclinationOf,
  LIGHT_YEAR_KM,
  offsetInSystem,
  SUN_RADIUS_KM,
  starDistanceKm,
} from '@/core/stars/position.ts';
import { stories, type Story } from '@/core/stars/stories.ts';
import {
  bulkOf,
  isLocked,
  isWeighed,
  orbitalSpeed,
  transitDepth,
  yearAt,
} from '@/core/stars/worlds.ts';
import { TRAIL_YEARS } from '@/scene/starMarks.ts';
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

const LOCK_SOURCE =
  'Which planets always show their star the same side: Kasting et al. 1993, Icarus 101, 108';
const DRIFT_SOURCE =
  'Speeds towards and away from us: Reylé et al. 2021, NASA Exoplanet Archive, and Wikipedia for a few bright stars';
const BORDERS_SOURCE =
  'Constellations: borders of the International Astronomical Union, d3-celestial';
const storySource = ({ page, paper }: Story): string =>
  `Story: ${paper ?? `Wikipedia, “${page}”, read in December 2026`}`;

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
/** What stars of a kind have in common. */
const CHARACTER: Record<string, string> = {
  A: 'Hotter and brighter than the Sun, and much shorter-lived.',
  F: 'A little hotter, heavier and shorter-lived than the Sun.',
  G: 'A star of the same kind as the Sun.',
  K: 'Smaller, cooler and longer-lived than the Sun.',
  M: 'Small, cool and dim. It uses its fuel so slowly that it will outlive the Sun many times over.',
  D: 'About as small as the Earth, but almost as heavy as a star. It no longer makes heat, only cools down.',
};
const FAILED_STAR =
  'Too light to burn hydrogen like a star. It glows with the heat left over from its birth, mostly in infrared.';
const SWOLLEN = 'It has used up the hydrogen in its core and swollen.';
/** Radius of the smallest giants, compared with the Sun. */
const GIANT = 4;
/** m/s² at the mean radius: from the same constants as those of the planets. */
const EARTH_GRAVITY = bulkOf({ mass: 1, radius: 1 }).gravity;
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

function character(type: string, radius: number): string {
  if (radius > GIANT) return SWOLLEN;
  return CHARACTER[type[0]] ?? FAILED_STAR;
}

function StoryText({ id }: { id: string }) {
  const story = stories[id];
  return story ? <p>{story.text}</p> : null;
}

const share = (value: number): string => `${format.number(value)} × the Sun`;
/** Fractions say more than decimals with many zeros. */
const light = (value: number): string =>
  value < 0.1 ? `1/${format.rough(1 / value)} of the Sun’s` : share(value);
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
  const zone = !partner && habitableZone(star);
  const hidden = star.others - (double ? 1 : 0);
  const seen = sunMagnitude(away);
  const names = [star.alias, star.hd && `HD ${star.hd}`, star.hip && `HIP ${star.hip}`].filter(
    Boolean,
  );
  return (
    <>
      <p className="muted">{kindOf(itself.type, itself.radius)}</p>
      <p>{character(itself.type, itself.radius)}</p>
      {!partner && <StoryText id={star.id} />}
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
          ['Constellation', star.constellation],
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
          ['Light', light(luminosity)],
          ['Temperature', `${format.number(itself.temperature)} K`],
          !partner && star.age !== undefined && ['Age', ageText(star.age)],
          !partner &&
            star.rotation !== undefined && ['One turn', format.roughDuration(star.rotation)],
          !partner && star.metals !== undefined && ['Iron', share(10 ** star.metals)],
          !partner && names.length > 0 && ['Also called', names.join(', ')],
        ]}
      />
      {!partner && <Facts title="Motion" facts={motionFacts(star)} />}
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
          facts={planets.map((planet) => [
            planet.letter,
            `${sizeOfPlanet(planet)}, year of ${format.duration(planet.period)}${planet.disputed ? ', disputed' : ''}`,
          ])}
        />
      )}
      {zone && (
        <p>
          Between {format.number(zone.inner)} and {format.number(zone.outer)} au
          {planets ? ' (green)' : ''}, a planet like the Earth could have liquid water.
          {star.mass !== undefined &&
            ` A year there lasts ${format.roughDuration(yearAt(zone.inner, star.mass))} to ${format.roughDuration(yearAt(zone.outer, star.mass))}.`}
          {!planets && ' No planet is known here.'}
        </p>
      )}
    </>
  );
}

/** "7.60 billion years", "23 million years" */
const ageText = (billions: number): string =>
  billions < 1
    ? `${format.rough(billions * 1000)} million years`
    : `${format.rough(billions)} billion years`;

/** Width of the full moon on the sky, arcseconds. */
const MOON_WIDTH = 1865;

function motionFacts(star: NearbyStar): Fact[] {
  const { radial } = star;
  const aside = sidewaysSpeed(star);
  const pass = closestPass(star);
  const moonYears = MOON_WIDTH / skyMotion(star);
  return [
    ['A Moon’s width', `in ${format.rough(moonYears)} years`],
    radial === null
      ? ['Towards us or away', 'not measured']
      : [radial < 0 ? 'Towards us' : 'Away from us', format.speed(Math.abs(radial))],
    radial !== null && ['Speed past the Sun', format.speed(Math.hypot(aside, radial))],
    ...(pass !== null && Math.abs(pass.years) < DRIFT_LIMIT
      ? ([
          ['Closest to the Sun', format.yearsAway(pass.years)],
          [pass.years < 0 ? 'It was then at' : 'It is then at', format.lightYears(pass.distance)],
        ] as const)
      : []),
  ];
}

const currentYear = (): number => new Date().getUTCFullYear();

function sizeOfPlanet({ radius }: Exoplanet): string {
  return radius > 8
    ? `${format.number(radius / JUPITER.radius)} × Jupiter`
    : `${format.number(radius)} × Earth`;
}
function massOfPlanet({ mass, leastMass, mostMass, massFromSize }: Exoplanet): string {
  const value =
    mass > 95
      ? `${format.number(mass / JUPITER.mass)} × Jupiter`
      : `${format.number(mass)} × Earth`;
  if (mostMass) return `at most ${value}`;
  return leastMass ? `at least ${value}` : massFromSize ? `about ${value}` : value;
}

const TELESCOPES: Record<string, string> = {
  'Multiple Observatories': 'several observatories',
  'Multiple Facilities': 'several observatories',
  'Transiting Exoplanet Survey Satellite (TESS)': 'the space telescope TESS',
};
const METHODS: Record<string, string> = {
  velocity:
    'Its pull makes the star move a little towards us and away again, which shifts the colours of the starlight.',
  transit: 'The star dimmed each time the planet passed in front of it.',
  image: 'It shows up next to its star in infrared pictures.',
  sway: 'Its pull makes the star sway from side to side on the sky.',
  timing: 'Its pull makes the other planets pass in front of the star too early or too late.',
};

/** "La Silla Observatory" stays, and general entries become words. */
const telescope = (where: string): string => TELESCOPES[where] ?? where;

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
  const { gravity, escape, density } = bulkOf(planet);
  const weighed = isWeighed(planet);
  const about = weighed ? '' : planet.mostMass ? 'at most ' : 'about ';
  const { axis, eccentricity } = planet;
  const facts: Fact[] = [
    ['Distance to its star', format.distance(now)],
    ['Starlight', `${format.number(starlight(star, planet) * 100)}% of Earth’s`],
    ['Star in its sky', `${format.number(width)} × as wide as our Sun`],
    ['Without air', `about ${Math.round(balanceTemperature(star, planet) / 5) * 5} K`],
  ];
  return (
    <>
      <p className="muted">
        {kindOfPlanet(planet)}, {format.lightYears(starDistanceKm(star))} away
      </p>
      <StoryText id={planet.id} />
      {planet.disputed && (
        <p className="warning">Later measurements cast doubt on whether this planet exists.</p>
      )}
      {inZone && (
        <p>It gets the right amount of light for liquid water, if it has air like the Earth’s.</p>
      )}
      {isLocked(star, planet) && (
        <p>
          It is so close that the same side probably always faces the star: endless day there, and
          endless night on the other side.
        </p>
      )}
      <Facts title="At this moment" facts={facts} />
      <Facts
        title="Orbit"
        facts={[
          ['One year', format.duration(planet.period)],
          ['Mean distance', format.distance(axis * AU_KM)],
          eccentricity >= 0.05 && [
            'From, to',
            `${format.number(axis * (1 - eccentricity))} to ${format.number(axis * (1 + eccentricity))} au`,
          ],
          ['Speed', format.speed(orbitalSpeed(planet))],
          ['Eccentricity', eccentricity.toFixed(3)],
          [
            'Tilt to our view',
            planet.inclination === null ? 'not known' : format.degrees(planet.inclination),
          ],
        ]}
      />
      <Facts
        title="Planet"
        facts={[
          ['Radius', `${planet.transits ? '' : 'about '}${sizeOfPlanet(planet)}`],
          ['Mass', massOfPlanet(planet)],
          weighed && ['Density', `${format.number(density)} g/cm³`],
          ['Gravity', `${about}${format.number(gravity / EARTH_GRAVITY)} × Earth’s`],
          ['Escape speed', `${about}${format.speed(escape)}`],
        ]}
      />
      <Facts
        title="Discovery"
        facts={[
          ['Year', String(planet.year)],
          ['With', telescope(planet.where)],
          planet.transits && [
            'Dims its star by',
            `${format.number(transitDepth(star, planet) * 100)}%`,
          ],
        ]}
      />
      <p>{METHODS[planet.method]}</p>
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
  const story = stories[planet?.id ?? star.id];
  return (
    <section>
      <h3>What is real here</h3>
      {planet ? (
        <>
          <p>
            {planet.transits
              ? 'It passes in front of its star as seen from the Earth, so its size was measured.'
              : 'Its size was not measured. It is estimated from its mass.'}{' '}
            {planet.massFromSize && 'Its mass is what is usual for its size. '}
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
          ...(star.planets ? [ARCHIVE] : []),
          ...(planet ? [LOCK_SOURCE] : [DRIFT_SOURCE, BORDERS_SOURCE]),
          ZONE_SOURCE,
          ...(story ? [storySource(story)] : []),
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

const NEAR_PASS_LY = 5;
const passes = closePasses(NEAR_PASS_LY * LIGHT_YEAR_KM);
/** The better known name, except where it is only the one used in the list of planets. */
const passName = ({ name, alias, planets }: NearbyStar): string => (!planets && alias) || name;
const sidewaysOnly = stars.filter((star) => star.radial === null && !star.with).length;

/** Stars that come, or came, closer to the Sun than any is today or not much further. */
function ClosePasses() {
  const simulation = useSimulation();
  return (
    <section>
      <h3>Close passes of the Sun</h3>
      <ul className="moment-list">
        {passes.map((pass) => (
          <li key={pass.star.id}>
            <button type="button" className="moment" onClick={() => watchPass(simulation, pass)}>
              <span className="moment-title">
                {passName(pass.star)}
                <span className="until">{format.lightYears(pass.distance)}</span>
              </span>
              <span className="muted">{format.yearsAway(pass.years)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** About the stars around the Sun, while the map is in view. */
export function StarMapInspector({ onClose }: { onClose: () => void }) {
  const { drift, starViews } = useLive();
  const { closest } = starViews;
  return (
    <Panel title="Nearby stars" side="right" onClose={onClose}>
      <p className="muted">Our corner of the Milky Way</p>
      <p>
        Every point is a real star at its own place. All of them move past the Sun along their
        measured paths, thousands of years in a few seconds. The trail behind a star is the way it
        came in {format.number(TRAIL_YEARS)} years. Choose a star to fly there.
      </p>
      <Facts
        title="On the map now"
        facts={[
          ['Time', format.yearsAway(drift.years)],
          ['Closest to the Sun', passName(closest.star)],
          ['Its distance', format.lightYears(length(closest.position))],
        ]}
      />
      <ClosePasses />
      <Facts
        title="On this map"
        facts={[
          ['Star systems', String(stars.length)],
          ['With known planets', String(hosts.length)],
          ['Known planets', String(planetCount)],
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
          The Sun stays in the middle, because everything is measured from it. The stars move in
          straight lines, which holds for about 100,000 years each way. Errors of the measured
          speeds grow with time. For {sidewaysOnly} dim stars nobody has measured the speed towards
          or away from us, so they only move sideways.
        </p>
        <p>
          The stars behind the map are as bright as they would look from here. Where a distance is
          not known, a star stays in its place.
        </p>
        <Sources
          sources={[CENSUS, ARCHIVE, SIZE_SOURCES.exocat, SIZE_SOURCES.type, DRIFT_SOURCE]}
        />
      </section>
    </Panel>
  );
}
