import { currentOrbit } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { PROBE_ERROR_KM } from '@/core/ephemeris/provenance.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance } from '@/core/math/vec3.ts';
import { crossings, regionOf } from '@/core/physics/heliosphere.ts';
import { calendarToTdb, tdbToUtcMs } from '@/core/time/index.ts';
import type { Fact } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { day } from '@/ui/satelliteFacts.tsx';

/** When the paths were retrieved. What comes after is the plan of the mission, or a forecast. */
const RETRIEVED = calendarToTdb(2026, 12, 22);

const REGION = {
  'solar-wind': 'In the solar wind',
  heliosheath: 'Past the termination shock, in the slowed solar wind',
  interstellar: 'Between the stars, outside the heliopause',
} as const;

const EDGE = {
  'termination-shock': 'Termination shock',
  heliopause: 'Heliopause',
} as const;

/** For telescopes and probes that are not close to the Earth. */
export function probeLiveFacts({ snapshot }: Simulation, body: BodyDefinition): Fact[] {
  const own = snapshot.get(body.id);
  const sun = snapshot.get('sun');
  const earth = snapshot.get('earth');
  if (!own || !sun || !earth) return [];
  const fromSun = distance(own.position, sun.position);
  const fromEarth = distance(own.position, earth.position);
  const center = body.parent === 'earth' ? earth : sun;
  return [
    ['From Earth', format.distance(fromEarth)],
    ['Light takes', `${format.lightTime(fromEarth)} to Earth`],
    ['From the Sun', format.distance(fromSun)],
    [
      'Speed',
      `${format.speed(distance(own.velocity, center.velocity))} ${
        center === earth ? 'around the Earth' : 'relative to the Sun'
      }`,
    ],
    body.spacecraft?.realm === 'outbound' && [
      'Surroundings',
      REGION[regionOf(body.id, snapshot.tdb, fromSun / AU_KM)],
    ],
  ];
}

export function probePathFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  const { lagrangePoint, realm } = body.spacecraft ?? {};
  if (lagrangePoint) {
    const side = lagrangePoint === 'L1' ? 'between the Earth and the Sun' : 'behind the Earth';
    return [
      ['Around', `${lagrangePoint}, 1.5 million km ${side}`],
      ['One loop', 'About half a year'],
    ];
  }
  if (realm === 'outbound') {
    return crossings
      .filter(({ probe }) => probe === body.id)
      .map(({ edge, tdb, au }) => [
        EDGE[edge],
        `Crossed on ${day(tdbToUtcMs(tdb))}, ${au.toFixed(1)} au from the Sun`,
      ]);
  }
  const orbit = currentOrbit(simulation, body);
  if (!orbit) return [];
  const { semiMajorAxis: a, eccentricity: e, periodDays, normal } = orbit;
  const tilt = Math.acos(apply([0, 0, 0], ICRF_TO_ECLIPTIC, normal)[2]) / DEG;
  return [
    ['One orbit', format.duration(periodDays)],
    ['Closest', format.distance(a * (1 - e))],
    ['Farthest', format.distance(a * (1 + e))],
    ['Tilt to ecliptic', format.degrees(tilt)],
  ];
}

export function ProbeAccuracy({
  simulation,
  body,
}: {
  simulation: Simulation;
  body: BodyDefinition;
}) {
  const pack = simulation.store.spacecraftPack(body.id);
  const { tdb } = simulation.snapshot;
  if (!pack) return null;
  return (
    <>
      <p>
        Path from positions in JPL Horizons, joined by working out the pull of the Sun, planets and
        moons in between. Against other positions from Horizons it was off by at most{' '}
        {format.errorSize(PROBE_ERROR_KM[body.id])}.
      </p>
      {tdb > RETRIEVED && tdb <= pack.end && (
        <p>This date was still ahead when the data was made, so it shows the forecast by JPL.</p>
      )}
    </>
  );
}
