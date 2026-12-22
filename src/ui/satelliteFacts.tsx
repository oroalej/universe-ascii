import { currentOrbit } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { BodyDefinition, SpacecraftDetails, SpacecraftRole } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { measuredAt } from '@/core/ephemeris/spacecraft/index.ts';
import { distance, sub } from '@/core/math/vec3.ts';
import { heightAbove, planetographicLatitude, subPoint } from '@/core/orientation/index.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import { tdbToUtcMs } from '@/core/time/index.ts';
import type { Fact } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

const ROLE_LABEL: Readonly<Record<SpacecraftRole, string>> = {
  station: 'Space station',
  telescope: 'Space telescope',
  probe: 'Space probe',
  'earth-science': 'Earth science satellite',
  weather: 'Weather satellite',
  navigation: 'Navigation satellite',
  communications: 'Television satellite',
};

export const roleLabel = ({ spacecraft }: BodyDefinition): string =>
  spacecraft ? ROLE_LABEL[spacecraft.role] : '';

export const day = (utcMs: number): string =>
  new Date(utcMs).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const coordinate = (value: number, positive: string, negative: string, digits = 1): string =>
  `${Math.abs(value).toFixed(digits)}° ${value < 0 ? negative : positive}`;

function inLight(fraction: number): string {
  if (fraction === 1) return 'In sunlight';
  return fraction === 0 ? 'In Earth’s shadow' : 'Crossing the edge of Earth’s shadow';
}

export function satelliteLiveFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  const { snapshot } = simulation;
  const own = snapshot.get(body.id);
  const sun = snapshot.get('sun');
  const earth = bodyById('earth');
  const center = snapshot.get('earth');
  if (!own || !sun || !center || !earth?.rotation) return [];
  const { lat, lon } = subPoint(
    earth.rotation,
    snapshot.tdb,
    sub([0, 0, 0], own.position, center.position),
  );
  const height = heightAbove(lat, distance(own.position, center.position), earth.radius);
  const sunRadius = bodyById('sun')?.radius.mean ?? 0;
  const light = sunlitFraction(
    own.position,
    sun.position,
    sunRadius,
    center.position,
    earth.radius.mean,
  );
  const latitude = planetographicLatitude(lat, earth.radius);
  return [
    ['Height', format.distance(height)],
    ['Speed', format.speed(distance(own.velocity, center.velocity))],
    ['Above', `${coordinate(latitude, 'N', 'S')}, ${coordinate(lon, 'E', 'W')}`],
    ['Light', inLight(light)],
  ];
}

export function satelliteOrbitFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  const orbit = currentOrbit(simulation, body);
  const earth = bodyById('earth');
  if (!orbit || !earth) return [];
  const { semiMajorAxis: a, eccentricity: e, periodDays, normal } = orbit;
  const radius = earth.radius.equatorial;
  const minutes = periodDays * 1440;
  return [
    ['One orbit', minutes < 180 ? `${minutes.toFixed(1)} min` : format.duration(periodDays)],
    ['Lowest', format.distance(a * (1 - e) - radius)],
    ['Highest', format.distance(a * (1 + e) - radius)],
    // The equator has moved by less than half a degree since J2000, the epoch of these axes.
    ['Tilt to equator', format.degrees(Math.acos(normal[2]) / DEG)],
  ];
}

export function spacecraftFacts({ launched, size, massKg }: SpacecraftDetails): Fact[] {
  return [
    ['Launched', day(Date.parse(launched))],
    size !== null && ['Size', `${size[0]} m ${size[1]}`],
    massKg !== null && ['Mass', `${massKg.toLocaleString('en-US')} kg`],
  ];
}

const HOUR_MS = 3_600_000;
/** Up to here a satellite is not far from where it is drawn, days. */
const RELIABLE_DAYS = 14;

/** The errors come from tests/spacecraft.test.ts. */
export function SatelliteAccuracy({
  simulation,
  body,
}: {
  simulation: Simulation;
  body: BodyDefinition;
}) {
  const measured = measuredAt(body.id);
  // It is given for midnight TDB, about a minute before midnight UTC.
  const date = day(Math.round(tdbToUtcMs(measured) / HOUR_MS) * HOUR_MS);
  const { snapshot } = simulation;
  const shown = snapshot.get(body.id) !== undefined;
  const days = Math.abs(snapshot.tdb - measured);
  return (
    <>
      <p>
        Orbit from JPL Horizons, measured on {date} and followed from there with the SGP4 model. A
        week away from that date, expect it to be off by 1 to 170 km along its path, as six
        satellites we checked were.
      </p>
      {shown && days > RELIABLE_DAYS && (
        <p className="warning">
          This date is {format.roughDuration(days)} away from the measurement. The height and tilt
          of the orbit are about right, but the place along it is a guess, because air drag and
          engine burns cannot be predicted.
        </p>
      )}
    </>
  );
}
