import { currentOrbit, currentPassage, orbitalPeriodDays } from '@/app/orbits.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { MANY_LANDINGS, SOLAR_SYSTEM_VIEWS, viewsOf } from '@/app/placeViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { isWholeSystem } from '@/app/whereabouts.ts';
import { bodies, bodyById, isSatellite } from '@/core/bodies/index.ts';
import { flattening, semiAxes } from '@/core/bodies/shape.ts';
import type { BodyDefinition, SpacecraftDetails } from '@/core/bodies/types.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { provenanceOf } from '@/core/ephemeris/provenance.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { landingById, landingsOn } from '@/core/landings/index.ts';
import { distance, length } from '@/core/math/vec3.ts';
import {
  escapeVelocity,
  massKg,
  meanDensity,
  relativeSunlight,
  surfaceGravity,
} from '@/core/physics/properties.ts';
import { isComet } from '@/core/physics/cometTails.ts';
import { axialTilt, rotationPeriodDays } from '@/core/physics/spin.ts';
import { watcherAt } from '@/core/reach/watchers.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { formatUtc } from '@/core/time/index.ts';
import { isVisitor } from '@/core/visitors/index.ts';
import { PASSES } from '@/core/visitors/passes.ts';
import { useSettings } from '@/state/settings.ts';
import { kindText } from '@/ui/bodyKinds.ts';
import { BeltSection } from '@/ui/beltFacts.tsx';
import { flybyInView, homeFacts, StorySections } from '@/ui/bodyNotes.tsx';
import { ApophisInspector } from '@/ui/apophisFacts.tsx';
import { VoyageInspector } from '@/ui/voyageFacts.tsx';
import { BirthdayInspector } from '@/ui/birthdayFacts.tsx';
import { CollisionInspector } from '@/ui/collisionFacts.tsx';
import { Card, Chapter } from '@/ui/Card.tsx';
import { CosmosInspector } from '@/ui/cosmosFacts.tsx';
import { type Fact, FactList, Facts, shownFacts, Sources } from '@/ui/Facts.tsx';
import {
  satelliteLiveFacts,
  satelliteOrbitFacts,
  spacecraftFacts,
  SatelliteAccuracy,
} from '@/ui/satelliteFacts.tsx';
import { CometSection } from '@/ui/cometFacts.tsx';
import { FallInspector } from '@/ui/fallFacts.tsx';
import { KilonovaInspector } from '@/ui/kilonovaFacts.tsx';
import { MeetingInspector } from '@/ui/meetingFacts.tsx';
import { ReachInspector, WatcherInspector } from '@/ui/reachFacts.tsx';
import { MergerInspector } from '@/ui/mergerFacts.tsx';
import { MissionInspector } from '@/ui/missionFacts.tsx';
import { MotionSection } from '@/ui/motionFacts.tsx';
import { ProbeAccuracy, probeLiveFacts, probePathFacts } from '@/ui/probeFacts.tsx';
import { GalaxyInspector } from '@/ui/galaxyFacts.tsx';
import { LandingInspector, LandingList } from '@/ui/landingFacts.tsx';
import { LifeInspector } from '@/ui/lifeFacts.tsx';
import { MagneticSection } from '@/ui/magneticFacts.tsx';
import { MoonStoryInspector } from '@/ui/moonStoryFacts.tsx';
import { SizeInspector } from '@/ui/sizeFacts.tsx';
import { StarInspector, StarMapInspector } from '@/ui/starFacts.tsx';
import { EarthInspector } from '@/ui/earthFacts.tsx';
import { TideInspector } from '@/ui/tideFacts.tsx';
import { TripInspector } from '@/ui/tripFacts.tsx';
import { EruptionSection } from '@/ui/eruptionFacts.tsx';
import { EclipseSection } from '@/ui/eclipseFacts.tsx';
import { PlumeSection } from '@/ui/plumeFacts.tsx';
import { PointSection } from '@/ui/pointFacts.tsx';
import { AuroraSection, MeteorSection } from '@/ui/skyFacts.tsx';
import { ShieldSection, SolarWindSection } from '@/ui/windFacts.tsx';
import * as format from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';
import { VisitorInspector } from '@/ui/visitorFacts.tsx';
import { WeatherSection } from '@/ui/weatherFacts.tsx';

/** The card about what is in view. */
export function Inspector() {
  const simulation = useLive();
  const { galaxy, merger, kilonova, meeting, fall, life, moonStory, tide, earth, birthday, reach } =
    useSettings();
  const { star, size: sizeId, cosmos, seenFrom } = useSettings();
  const { mission, trip, apophis, voyage, visitor, collision } = useSettings();
  if (mission) return <MissionInspector />;
  if (merger) return <MergerInspector />;
  if (meeting) return <MeetingInspector />;
  if (kilonova) return <KilonovaInspector />;
  if (fall) return <FallInspector />;
  if (reach) return <ReachInspector />;
  const watcher = seenFrom && watcherAt(seenFrom, simulation.reach.todayTdb);
  if (watcher) return <WatcherInspector watcher={watcher} />;
  if (galaxy) return <GalaxyInspector />;
  const size = sizeId && sizeEntry(sizeId);
  if (size) return <SizeInspector entry={size} />;
  const distant = cosmos && simulation.cosmos.place(cosmos);
  if (distant) return <CosmosInspector place={distant} />;
  if (life) return <LifeInspector />;
  if (moonStory) return <MoonStoryInspector />;
  if (tide) return <TideInspector />;
  if (earth) return <EarthInspector />;
  if (collision) return <CollisionInspector />;
  if (birthday) return <BirthdayInspector />;
  if (trip) return <TripInspector />;
  if (apophis) return <ApophisInspector />;
  if (voyage) return <VoyageInspector />;
  if (visitor) return <VisitorInspector />;
  const place = star && starPlace(star);
  if (place) return <StarInspector place={place} />;
  // Zoomed out from the Sun as far as this, its neighbours are what is in view.
  if (galaxyParts(simulation).neighbours > 0.5) return <StarMapInspector />;
  if (isWholeSystem(simulation)) return <SystemInspector />;
  return <BodyInspector />;
}

const count = (...kinds: BodyDefinition['kind'][]): string =>
  String(bodies.filter(({ kind }) => kinds.includes(kind)).length);

/** The Sun and everything that moves around it. */
function SystemInspector() {
  const simulation = useLive();
  const { paths } = simulation;
  return (
    <Card title="Solar system" kind="One star, eight planets" views={SOLAR_SYSTEM_VIEWS}>
      <p>
        Everything circles the Sun, while the Sun itself moves around the middle of the Milky Way.
      </p>
      <FactList
        facts={
          paths
            ? [
                ['Sun moves at', format.speed(length(paths.velocity))],
                ['Trails cover', format.roughDuration(paths.spanDays)],
              ]
            : [
                ['Dwarf planets', count('dwarf-planet')],
                ['Moons', count('moon')],
                ['Asteroids and comets', count('asteroid', 'comet')],
                ['Spacecraft', count('spacecraft')],
              ]
        }
      />
      {!paths && (
        <p className="muted">The numbers are those shown here. Far more are known, mostly small.</p>
      )}
      <MotionSection simulation={simulation} />
      <SolarWindSection simulation={simulation} />
      <Chapter title="Accuracy and sources">
        <p>
          Everything stands where it is on the date in the time bar. The card of each body says how
          exact its position is and where its numbers come from.
        </p>
      </Chapter>
    </Card>
  );
}

function BodyInspector() {
  const simulation = useLive();
  const { focusId, siteId, weatherId, look } = useSettings();
  const body = bodyById(focusId);
  if (!body) return null;
  const site = siteId && landingById(siteId);
  const sites = landingsOn(body.id);
  const landings = sites.length >= MANY_LANDINGS && <LandingList sites={sites} />;
  if (site) {
    return (
      <LandingInspector simulation={simulation} site={site}>
        {landings}
      </LandingInspector>
    );
  }

  return (
    <Card
      title={body.name}
      kind={kindText(body)}
      views={viewsOf(body)}
      // The field winds up into the spiral.
      chapter={
        weatherId
          ? 'weather'
          : look === 'spiral'
            ? 'field'
            : flybyInView(simulation, body)
              ? 'visits'
              : undefined
      }
    >
      <p>{body.summary}</p>
      {body.spacecraft ? (
        <SpacecraftFacts simulation={simulation} body={body} details={body.spacecraft} />
      ) : (
        <BodyFacts simulation={simulation} body={body} />
      )}
      {landings}
      <Accuracy simulation={simulation} body={body} />
    </Card>
  );
}

interface BodyProps {
  simulation: Simulation;
  body: BodyDefinition;
}

function SpacecraftFacts({
  simulation,
  body,
  details,
}: BodyProps & { details: SpacecraftDetails }) {
  const [live, path, title] = isSatellite(body)
    ? [satelliteLiveFacts(simulation, body), satelliteOrbitFacts(simulation, body), 'Orbit']
    : [probeLiveFacts(simulation, body), probePathFacts(simulation, body), 'Path'];
  return (
    <>
      <FactList facts={live} />
      <MotionSection simulation={simulation} />
      <StorySections simulation={simulation} body={body} />
      <Chapter title="Orbit and size">
        <Facts title={title} facts={path} />
        <Facts title="Spacecraft" facts={spacecraftFacts(details)} />
      </Chapter>
    </>
  );
}

/** What the card says at once, in this order. The rest is in the first chapter. */
const HEADLINES = ['From the Sun', 'From Earth', 'Light takes', 'Orbital speed'];
const AT_ONCE = 2;

function BodyFacts({ simulation, body }: BodyProps) {
  const parent = body.parent ? bodyById(body.parent) : undefined;
  const live = shownFacts(liveFacts(simulation, body, parent));
  const physical = shownFacts(physicalFacts(body));
  const wanted = parent && body.kind === 'moon' ? [`From ${parent.name}`, ...HEADLINES] : HEADLINES;
  // The Sun is its own centre, so its distance from Earth takes that place.
  const first = wanted
    .filter((label) => body.id === 'sun' || label !== 'From Earth' || parent?.id === 'earth')
    .flatMap((label) => live.filter((fact) => fact[0] === label))
    .slice(0, AT_ONCE);
  const size = physical.filter(([label]) => label === 'Mean radius' || label === 'Temperature');
  const rest = (facts: typeof live) =>
    facts.filter((fact) => !first.includes(fact) && !size.includes(fact));
  return (
    <>
      <FactList facts={[...first, ...size]} />
      <MotionSection simulation={simulation} />
      <StorySections simulation={simulation} body={body} />
      <Chapter title="Orbit and size">
        <Facts title="Compared with home" facts={homeFacts(simulation, body)} />
        <Facts title="At this moment" facts={rest(live)} />
        <Facts title="Orbit" facts={orbitFacts(simulation, body)} />
        <Facts title="Physical" facts={rest(physical)} />
      </Chapter>
      {body.id === 'earth' && <EclipseSection simulation={simulation} />}
      <WeatherSection simulation={simulation} id={body.id} />
      {body.id === 'sun' && <EruptionSection simulation={simulation} />}
      {isComet(body.id) && <CometSection simulation={simulation} id={body.id} />}
      <PlumeSection simulation={simulation} id={body.id} />
      <MagneticSection simulation={simulation} id={body.id} />
      <ShieldSection simulation={simulation} id={body.id} />
      <BeltSection simulation={simulation} id={body.id} />
      <PointSection simulation={simulation} id={body.id} />
      {body.id === 'sun' && <SolarWindSection simulation={simulation} />}
      {body.id === 'earth' && (
        <>
          <AuroraSection simulation={simulation} />
          <MeteorSection simulation={simulation} />
        </>
      )}
    </>
  );
}

function liveFacts(
  simulation: Simulation,
  body: BodyDefinition,
  parent: BodyDefinition | undefined,
): Fact[] {
  const own = simulation.snapshot.get(body.id);
  const sun = simulation.snapshot.get('sun');
  const earth = simulation.snapshot.get('earth');
  const center = parent && simulation.snapshot.get(parent.id);
  if (!own || !sun || !earth) return [];
  const fromSun = distance(own.position, sun.position);
  const fromEarth = distance(own.position, earth.position);
  return [
    body.id !== 'sun' && ['From the Sun', format.distance(fromSun)],
    body.id !== 'earth' && ['From Earth', format.distance(fromEarth)],
    body.id !== 'earth' && ['Light takes', `${format.lightTime(fromEarth)} to Earth`],
    parent !== undefined &&
      parent.id !== 'earth' &&
      body.kind === 'moon' &&
      center !== undefined && [
        `From ${parent.name}`,
        format.distance(distance(own.position, center.position)),
      ],
    center !== undefined &&
      parent !== undefined && [
        isVisitor(body.id) ? 'Speed' : 'Orbital speed',
        format.speed(distance(own.velocity, center.velocity)),
      ],
    body.id !== 'sun' && [
      'Sunlight',
      `${format.number(relativeSunlight(fromSun / AU_KM) * 100)}% of Earth’s average`,
    ],
  ];
}

function orbitFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  if (!simulation.snapshot.get(body.id)) return [];
  const orbit = currentOrbit(simulation, body);
  if (!orbit) return passageFacts(simulation, body);
  const normal = apply([0, 0, 0], ICRF_TO_ECLIPTIC, orbit.normal);
  const { rotation } = body;
  // The axis of a body that tumbles never points one way.
  const steady = rotation && rotation.model !== 'tumbling' ? rotation : null;
  const tilt = steady && axialTilt(steady, simulation.snapshot.tdb, orbit.normal);
  return [
    ['Period', format.duration(orbitalPeriodDays(body, orbit))],
    ['Semi-major axis', format.distance(orbit.semiMajorAxis)],
    ['Eccentricity', orbit.eccentricity.toFixed(5)],
    ['Tilt to ecliptic', format.degrees(Math.acos(normal[2]) / DEG)],
    tilt !== null && [
      'Axial tilt',
      // Past 90 degrees the body turns against the direction of its orbit.
      `${format.degrees(tilt)}${tilt > 90 ? ', spins backwards' : ''}`,
    ],
  ];
}

/** For something that passes the Sun once, on a hyperbola. */
function passageFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  const passage = currentPassage(simulation, body);
  if (!passage || !isVisitor(body.id)) return [];
  const { closest, far } = PASSES[body.id];
  const normal = apply([0, 0, 0], ICRF_TO_ECLIPTIC, passage.normal);
  return [
    ['Path', 'Open: it passes the Sun once'],
    ['Closest to the Sun', `${closest} au`],
    ['Speed far away', `${far} km/s`],
    ['Eccentricity', passage.eccentricity.toFixed(2)],
    ['Tilt to ecliptic', format.degrees(Math.acos(normal[2]) / DEG)],
  ];
}

function physicalFacts(body: BodyDefinition): Fact[] {
  const { gm, radius, rotation, temperatureK, albedo } = body;
  return [
    ['Mean radius', format.width(radius.mean)],
    ...shapeFacts(body),
    gm !== null && ['Mass', `${format.scientific(massKg(gm))} kg`],
    gm !== null && ['Density', `${format.number(meanDensity(gm, radius))} g/cm³`],
    gm !== null && ['Gravity', `${format.number(surfaceGravity(gm, radius.mean))} m/s²`],
    gm !== null && ['Escape speed', format.speed(escapeVelocity(gm, radius.mean))],
    rotation !== null && [
      rotation.model === 'tumbling' ? 'Tumbles, one swing' : 'Rotation',
      format.duration(Math.abs(rotationPeriodDays(rotation))),
    ],
    temperatureK !== null && ['Temperature', `${temperatureK} K`],
    albedo !== null && ['Geometric albedo', String(albedo)],
  ];
}

/** Widths of an irregular body, or how far a planet is from a perfect ball. */
function shapeFacts({ radius }: BodyDefinition): Fact[] {
  const [a, b, c] = semiAxes(radius).map((axis) => axis * 2);
  if (radius.axes && Math.max(a, b, c) / Math.min(a, b, c) > 1.02) {
    const [size, unit] = Math.max(a, b, c) < 1 ? [1000, 'm'] : [1, 'km'];
    const widths = [a, b, c].map((width) => format.number(width * size));
    return [['Shape', `${widths.join(' × ')} ${unit}`]];
  }
  if (a === c) return [];
  const share = format.number(flattening(radius) * 100);
  return [['Shape', `${format.number(a - c)} km wider at the equator, or ${share}%`]];
}

function Accuracy({ simulation, body }: { simulation: Simulation; body: BodyDefinition }) {
  const CraftAccuracy = isSatellite(body) ? SatelliteAccuracy : ProbeAccuracy;
  const source = body.spacecraft ? null : provenanceOf(body, simulation.store);
  const year = Number(formatUtc(simulation.snapshot.tdb).slice(0, 4));
  const outside = source !== null && (year < source.fromYear || year >= source.toYear);
  const missing = simulation.snapshot.get(body.id) === undefined;
  const enlargement = simulation.views.get(body.id)?.enlargement ?? 1;
  return (
    <Chapter title="Accuracy and sources">
      {source ? (
        <p>
          Position from {source.model}. Typical error {format.errorSize(source.errorKm)} between{' '}
          {source.fromYear} and {source.toYear}.
        </p>
      ) : (
        <CraftAccuracy simulation={simulation} body={body} />
      )}
      {missing ? (
        <p className="warning">
          {simulation.store.isWaitingFor(body.id)
            ? 'Its path is still loading.'
            : body.spacecraft
              ? 'It is not shown on this date, which is before its launch or too far ahead to predict.'
              : 'There is no reliable position for this date, so it is not shown.'}
        </p>
      ) : (
        outside && (
          <p className="warning">This date is outside that range, so the error is larger.</p>
        )
      )}
      {!missing && enlargement > 1.05 && (
        <p>
          Drawn {format.number(enlargement)} times its real size so you can see it. Zoom in for true
          scale.
        </p>
      )}
      {body.appearance.note && <p>{body.appearance.note}</p>}
      <Sources sources={body.sources} />
    </Chapter>
  );
}
