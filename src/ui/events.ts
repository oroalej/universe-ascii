import { visitEclipse, visitMoment, visitShower } from '@/app/actions.ts';
import { upcomingEclipses } from '@/app/eclipseDates.ts';
import { upcomingShowers } from '@/app/meteors.ts';
import { type Moment, splitMoments } from '@/app/moments.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { formatUtc } from '@/core/time/index.ts';
import { ECLIPSE_NAMES } from '@/ui/eclipseFacts.tsx';
import { date } from '@/ui/format.ts';

/** Something that happens on a date, with the view that shows it. */
export interface DatedEvent {
  id: string;
  title: string;
  detail: string;
  /** TDB days since J2000. */
  tdb: number;
  kind: 'eclipse' | 'shower' | 'other';
  go: (simulation: Simulation) => void;
}

/** "4 Jan 2027, 3:00 UTC" */
function peakTime(tdb: number): string {
  const rounded = tdb + 1 / 48;
  return `${date(rounded)}, ${Number(formatUtc(rounded).slice(11, 13))}:00 UTC`;
}

const ofMoment = (moment: Moment): DatedEvent => ({
  ...{ id: moment.id, title: moment.title, detail: moment.detail, tdb: moment.tdb },
  kind: moment.eclipse ? 'eclipse' : 'other',
  go: (simulation) => visitMoment(simulation, moment),
});

/** All that is still to come after a date, soonest first. */
export function upcomingEvents(now: number): DatedEvent[] {
  const listed = splitMoments(now).upcoming.map(ofMoment);
  const known = (tdb: number) =>
    listed.some((event) => event.kind === 'eclipse' && Math.abs(event.tdb - tdb) < 1);
  const eclipses = upcomingEclipses(now)
    .filter(({ tdb }) => !known(tdb))
    .map(({ id, type, where, tdb }): DatedEvent => {
      return {
        id: `eclipse-${id}`,
        title: `${ECLIPSE_NAMES[type]} solar eclipse, ${date(tdb)}`,
        detail: `Over ${where}.`,
        ...{ tdb, kind: 'eclipse' },
        go: (simulation) => visitEclipse(simulation, tdb),
      };
    });
  const showers = upcomingShowers(now).map((next): DatedEvent => {
    const { id, name, hourlyRate, parent } = next.shower;
    return {
      id: `shower-${id}`,
      title: `${name} meteor shower`,
      detail: `${peakTime(next.tdb)}. Up to ${hourlyRate} per hour, from ${parent}.`,
      ...{ tdb: next.tdb, kind: 'shower' },
      go: (simulation) => visitShower(simulation, next),
    };
  });
  return [...listed, ...eclipses, ...showers].sort((a, b) => a.tdb - b.tdb);
}

export const pastEvents = (now: number): DatedEvent[] => splitMoments(now).past.map(ofMoment);
