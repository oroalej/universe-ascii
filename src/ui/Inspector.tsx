import { currentOrbit, orbitalPeriodDays } from '@/app/orbits.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById, isSatellite } from '@/core/bodies/index.ts';
import { flattening, semiAxes } from '@/core/bodies/shape.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { provenanceOf } from '@/core/ephemeris/provenance.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { landingById } from '@/core/landings/index.ts';
import { distance } from '@/core/math/vec3.ts';
import {
  escapeVelocity,
  massKg,
  meanDensity,
  relativeSunlight,
  surfaceGravity,
} from '@/core/physics/properties.ts';
import { isComet } from '@/core/physics/cometTails.ts';
import { axialTilt, rotationPeriodDays } from '@/core/physics/spin.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { formatUtc } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { CosmosInspector } from '@/ui/cosmosFacts.tsx';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import { Panel } from '@/ui/Panel.tsx';
import {
  roleLabel,
  satelliteLiveFacts,
  satelliteOrbitFacts,
  spacecraftFacts,
  SatelliteAccuracy,
} from '@/ui/satelliteFacts.tsx';
import { CometSection } from '@/ui/cometFacts.tsx';
import { MergerInspector } from '@/ui/mergerFacts.tsx';
import { MotionSection } from '@/ui/motionFacts.tsx';
import { ProbeAccuracy, probeLiveFacts, probePathFacts } from '@/ui/probeFacts.tsx';
import { GalaxyInspector } from '@/ui/galaxyFacts.tsx';
import { LandingInspector } from '@/ui/landingFacts.tsx';
import { LifeInspector } from '@/ui/lifeFacts.tsx';
import { MagneticSection } from '@/ui/magneticFacts.tsx';
import { SizeInspector } from '@/ui/sizeFacts.tsx';
import { StarInspector, StarMapInspector } from '@/ui/starFacts.tsx';
import { EruptionSection } from '@/ui/eruptionFacts.tsx';
import { EclipseSection } from '@/ui/eclipseFacts.tsx';
import { PlumeSection } from '@/ui/plumeFacts.tsx';
import { AuroraSection, MeteorSection } from '@/ui/skyFacts.tsx';
import { ShieldSection, SolarWindSection } from '@/ui/windFacts.tsx';
import * as format from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';
import { WeatherSection } from '@/ui/weatherFacts.tsx';

const KIND_LABEL: Record<Exclude<BodyDefinition['kind'], 'spacecraft'>, string> = {
  star: 'Star',
  planet: 'Planet',
  'dwarf-planet': 'Dwarf planet',
  moon: 'Moon',
  asteroid: 'Asteroid',
  comet: 'Comet',
};

export function Inspector({ onClose }: { onClose: () => void }) {
  const simulation = useLive();
  const galaxy = useSettings((state) => state.galaxy);
  const merger = useSettings((state) => state.merger);
  const life = useSettings((state) => state.life);
  const star = useSettings((state) => state.star);
  const sizeId = useSettings((state) => state.size);
  const cosmos = useSettings((state) => state.cosmos);
  if (merger) return <MergerInspector onClose={onClose} />;
  if (galaxy) return <GalaxyInspector onClose={onClose} />;
  const size = sizeId && sizeEntry(sizeId);
  if (size) return <SizeInspector entry={size} onClose={onClose} />;
  const distant = cosmos && simulation.cosmos.place(cosmos);
  if (distant) return <CosmosInspector key={distant.id} place={distant} onClose={onClose} />;
  if (life) return <LifeInspector onClose={onClose} />;
  const place = star && starPlace(star);
  if (place) return <StarInspector place={place} onClose={onClose} />;
  // Zoomed out from the Sun as far as this, its neighbours are what is in view.
  if (galaxyParts(simulation).neighbours > 0.5) return <StarMapInspector onClose={onClose} />;
  return <BodyInspector onClose={onClose} />;
}

function BodyInspector({ onClose }: { onClose: () => void }) {
  const simulation = useLive();
  const focusId = useSettings((state) => state.focusId);
  const site = useSettings((state) => (state.siteId ? landingById(state.siteId) : undefined));
  const body = bodyById(focusId);
  if (site) return <LandingInspector simulation={simulation} site={site} onClose={onClose} />;
  if (!body) return null;
  const parent = body.parent ? bodyById(body.parent) : undefined;

  return (
    <Panel title={body.name} side="right" onClose={onClose}>
      <p className="muted">
        {body.kind === 'spacecraft' ? roleLabel(body) : KIND_LABEL[body.kind]}
        {parent && body.kind === 'moon' && ` of ${parent.name}`}
      </p>
      <p>{body.summary}</p>
      <MotionSection simulation={simulation} />
      {body.spacecraft ? (
        <>
          {isSatellite(body) ? (
            <>
              <Facts title="At this moment" facts={satelliteLiveFacts(simulation, body)} />
              <Facts title="Orbit" facts={satelliteOrbitFacts(simulation, body)} />
            </>
          ) : (
            <>
              <Facts title="At this moment" facts={probeLiveFacts(simulation, body)} />
              <Facts title="Path" facts={probePathFacts(simulation, body)} />
            </>
          )}
          <Facts title="Spacecraft" facts={spacecraftFacts(body.spacecraft)} />
        </>
      ) : (
        <>
          <Facts title="At this moment" facts={liveFacts(simulation, body, parent)} />
          {body.id === 'earth' && <EclipseSection simulation={simulation} />}
          <WeatherSection simulation={simulation} id={body.id} />
          <Facts title="Orbit" facts={orbitFacts(simulation, body)} />
          <Facts title="Physical" facts={physicalFacts(body)} />
          {body.id === 'sun' && <EruptionSection simulation={simulation} />}
          {isComet(body.id) && <CometSection simulation={simulation} id={body.id} />}
          <PlumeSection simulation={simulation} id={body.id} />
          <MagneticSection simulation={simulation} id={body.id} />
          <ShieldSection simulation={simulation} id={body.id} />
          {body.id === 'sun' && <SolarWindSection simulation={simulation} />}
          {body.id === 'earth' && (
            <>
              <AuroraSection simulation={simulation} />
              <MeteorSection simulation={simulation} />
            </>
          )}
        </>
      )}
      <Accuracy simulation={simulation} body={body} />
    </Panel>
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
        'Orbital speed',
        format.speed(distance(own.velocity, center.velocity)),
      ],
    body.id !== 'sun' && [
      'Sunlight',
      `${format.number(relativeSunlight(fromSun / AU_KM) * 100)}% of Earth’s average`,
    ],
  ];
}

function orbitFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  const orbit = simulation.snapshot.get(body.id) && currentOrbit(simulation, body);
  if (!orbit) return [];
  const normal = apply([0, 0, 0], ICRF_TO_ECLIPTIC, orbit.normal);
  const { rotation } = body;
  const tilt = rotation && axialTilt(rotation, simulation.snapshot.tdb, orbit.normal);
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

function physicalFacts(body: BodyDefinition): Fact[] {
  const { gm, radius, rotation, temperatureK, albedo } = body;
  return [
    ['Mean radius', `${format.number(radius.mean)} km`],
    ...shapeFacts(body),
    gm !== null && ['Mass', `${format.scientific(massKg(gm))} kg`],
    gm !== null && ['Density', `${format.number(meanDensity(gm, radius))} g/cm³`],
    gm !== null && ['Gravity', `${format.number(surfaceGravity(gm, radius.mean))} m/s²`],
    gm !== null && ['Escape speed', format.speed(escapeVelocity(gm, radius.mean))],
    rotation !== null && ['Rotation', format.duration(Math.abs(rotationPeriodDays(rotation)))],
    temperatureK !== null && ['Temperature', `${temperatureK} K`],
    albedo !== null && ['Geometric albedo', String(albedo)],
  ];
}

/** Widths of an irregular body, or how far a planet is from a perfect ball. */
function shapeFacts({ radius }: BodyDefinition): Fact[] {
  const [a, b, c] = semiAxes(radius).map((axis) => axis * 2);
  if (radius.axes && Math.max(a, b, c) / Math.min(a, b, c) > 1.02) {
    return [['Shape', `${[a, b, c].map(format.number).join(' × ')} km`]];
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
    <section>
      <h3>Accuracy</h3>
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
      <details>
        <summary>Sources</summary>
        <ul className="sources">
          {body.sources.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
