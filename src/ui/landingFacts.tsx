import type { ReactNode } from 'react';
import { visitLanding } from '@/app/actions.ts';
import { sunAltitude } from '@/app/landings.ts';
import { viewsOf } from '@/app/placeViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { hasTimeOfDay, type LandingSite, touchdownTdb } from '@/core/landings/index.ts';
import { useSettings } from '@/state/settings.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { coordinate, day } from '@/ui/satelliteFacts.tsx';

export const landingDay = ({ landed }: LandingSite): string => day(Date.parse(landed));

function touchdownFacts(site: LandingSite): Fact[] {
  const time = hasTimeOfDay(site)
    ? `, ${site.landed.slice(11, 16)} UTC${site.timeNote ? ` ${site.timeNote}` : ''}`
    : '';
  // As many digits as the place was published with, up to about 3 m on the Moon.
  const digits = Math.min(4, Math.max(...[site.lat, site.lon].map(decimals)));
  return [
    ['Date', `${landingDay(site)}${time}`],
    ['Region', site.place],
    ['Latitude', coordinate(site.lat, 'N', 'S', digits)],
    ['Longitude', coordinate(site.lon, 'E', 'W', digits)],
    ['Sent by', site.from],
  ];
}

const decimals = (value: number): number => String(value).split('.')[1]?.length ?? 0;

function shortDistance(km: number): string {
  if (km < 0.01) return `${(km * 1000).toFixed(1)} m`;
  return km < 1 ? `${Math.round(km * 1000)} m` : `${format.number(km)} km`;
}

const errorSize = (km: number): string => (km < 1 ? shortDistance(km) : `${format.rough(km)} km`);

function missionFacts({ travelled, samplesKg, crewed }: LandingSite): Fact[] {
  return [
    travelled !== undefined && [
      crewed ? 'Way covered' : 'Driven',
      `${shortDistance(travelled[0])}${travelled[1] ? ` by ${travelled[1]}` : ''}`,
    ],
    samplesKg !== undefined && [
      'Brought back',
      samplesKg < 1 ? `${Math.round(samplesKg * 1000)} g` : `${format.number(samplesKg)} kg`,
    ],
  ];
}

function sunText(altitude: number): string {
  const degrees = `${Math.abs(altitude).toFixed(1)}°`;
  return altitude < 0 ? `${degrees} below the horizon` : `${degrees} high`;
}

export function LandingInspector({
  simulation,
  site,
  children,
}: {
  simulation: Simulation;
  site: LandingSite;
  /** The other landings on the same body. */
  children: ReactNode;
}) {
  const body = bodyById(site.body);
  const altitude = sunAltitude(simulation, site);
  const elapsed = simulation.snapshot.tdb - touchdownTdb(site);
  return (
    <Card
      title={site.name}
      kind={
        <>
          Landing on {site.body === 'moon' ? 'the Moon' : body?.name}
          {site.also && ` (${site.also})`}
        </>
      }
      views={body && viewsOf(body)}
      chapter="landings"
    >
      <p>{site.summary}</p>
      <KeyFacts
        facts={[
          ...touchdownFacts(site),
          altitude !== null && ['Sun', sunText(altitude)],
          elapsed >= 1 && ['On the ground for', format.duration(elapsed)],
          ...missionFacts(site),
        ]}
      />
      {children}
      <Chapter title="Accuracy and sources">
        {elapsed < 0 && <p className="warning">On this date it had not landed yet.</p>}
        <p>
          {site.errorKm === null
            ? 'The source gives no error for the place.'
            : `The place is known to about ${errorSize(site.errorKm)}.`}{' '}
          The mark is far larger than what stands there.
        </p>
        {site.note && <p>{site.note}</p>}
        <Sources sources={site.sources} />
      </Chapter>
    </Card>
  );
}

/** Every landing on a body, by date. */
export function LandingList({ sites }: { sites: readonly LandingSite[] }) {
  const simulation = useSimulation();
  const siteId = useSettings((state) => state.siteId);
  return (
    <Chapter id="landings" title={`${sites.length} landing sites`}>
      <MomentList
        moments={sites.map((site) => ({
          id: site.id,
          title: site.name,
          detail: `${landingDay(site)}, ${site.place}`,
          current: site.id === siteId,
          go: () => visitLanding(simulation, site),
        }))}
      />
    </Chapter>
  );
}
