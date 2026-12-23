import { focusBody, visitLanding } from '@/app/visits/bodies.ts';
import { visitFlyby, visitMoment } from '@/app/visits/events.ts';
import { moments } from '@/app/moments.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { milestones } from '@/core/birthday/milestones.ts';
import { flybys } from '@/core/bodies/stories/flybys.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { landingSites, touchdownTdb } from '@/core/landings/index.ts';
import { calendarToTdb, utcMsToTdb } from '@/core/time/index.ts';

/** Something in space that happened while somebody was alive. */
export interface SpaceEvent {
  id: string;
  title: string;
  detail: string;
  tdb: number;
  /** The most memorable are always listed, the others when there is room. */
  weight: number;
  /** Shows it, or what is left of it. */
  go: (simulation: Simulation) => void;
}

/** Dates in the list of events that made history, with the day itself: their views often start earlier. */
const HISTORIC: Readonly<Record<string, readonly [title: string, tdb: number]>> = {
  'eclipse-1919': ['The eclipse that tested Einstein', calendarToTdb(1919, 5, 29, 13)],
  'halley-1986': ['Halley’s Comet passes the Sun', calendarToTdb(1986, 2, 9, 12)],
  'storm-1989': ['The storm that cut off Quebec', calendarToTdb(1989, 3, 13, 8)],
  'hale-bopp-1997': ['Hale-Bopp passes the Sun', calendarToTdb(1997, 4, 1, 3)],
  'voyager-1-2012': ['Voyager 1 leaves the solar wind', calendarToTdb(2012, 8, 25, 12)],
  'first-wave-2015': ['The first gravitational wave', calendarToTdb(2015, 9, 14, 10)],
  'kilonova-2017': ['Two neutron stars are seen colliding', calendarToTdb(2017, 8, 17, 12, 41)],
  'oumuamua-2017': ['The first visitor from another star', calendarToTdb(2017, 10, 19, 12)],
  'borisov-2019': ['The first comet from another star', calendarToTdb(2019, 8, 30, 1)],
  'atlas-2025': ['A third visitor from another star', calendarToTdb(2025, 7, 1, 5)],
  'conjunction-2020': ['Jupiter and Saturn align', calendarToTdb(2020, 12, 21, 18)],
  'storm-2024': ['The great aurora', calendarToTdb(2024, 5, 11, 4)],
  'parker-2024': ['Closest flight past the Sun', calendarToTdb(2024, 12, 24, 12)],
};

/** Craft whose start is worth a line of its own. */
const LAUNCHES = ['voyager-1', 'hubble', 'jwst', 'parker'] as const;

const noon = (day: string): number => utcMsToTdb(Date.parse(`${day}T12:00Z`));

/** Things in the solar system are shown on the date, all others as they are. */
function goTo(simulation: Simulation, id: string, tdb: number): void {
  if (bodyById(id)) simulation.clock.set(tdb);
  focusBody(simulation, id);
}

/** Everything there is, by date. */
const all: readonly SpaceEvent[] = [
  ...milestones.map(({ id, title, detail, tdb, focus }): SpaceEvent => ({
    ...{ id, title, detail, tdb, weight: 3 },
    go: (simulation) => goTo(simulation, focus, tdb),
  })),
  ...moments.flatMap((moment): SpaceEvent[] => {
    const known = HISTORIC[moment.id];
    if (!known) return [];
    const [title, tdb] = known;
    return [
      {
        ...{ id: moment.id, title, detail: moment.detail, tdb, weight: 3 },
        go: (simulation) => visitMoment(simulation, moment),
      },
    ];
  }),
  ...landingSites.map((site): SpaceEvent => {
    const where = site.body === 'moon' ? 'the Moon' : bodyById(site.body)!.name;
    const first = /\bfirst\b/i.test(site.summary);
    return {
      ...{ id: site.id, title: `${site.name} lands on ${where}`, detail: site.summary },
      ...{ tdb: touchdownTdb(site), weight: first ? 2 : 1 },
      go: (simulation) => visitLanding(simulation, site),
    };
  }),
  ...flybys.map((flyby): SpaceEvent => {
    const [probe, body] = [flyby.probe, flyby.body].map((id) => bodyById(id)!.name);
    return {
      ...{ id: flyby.id, title: `${probe} passes ${body}`, detail: flyby.what, tdb: flyby.tdb },
      weight: bodyById(flyby.body)!.kind === 'moon' ? 1 : 2,
      go: (simulation) => visitFlyby(simulation, flyby),
    };
  }),
  ...bodies
    .filter(({ id }) => (LAUNCHES as readonly string[]).includes(id))
    .map((body): SpaceEvent => ({
      ...{ id: `launch-${body.id}`, title: `${body.name} is launched`, detail: body.summary },
      ...{ tdb: noon(body.spacecraft!.launched), weight: 2 },
      go: (simulation) => goTo(simulation, body.id, noon(body.spacecraft!.launched) + 1),
    })),
].sort((a, b) => a.tdb - b.tdb);

/** What happened between two dates, by date. */
export const eventsBetween = (from: number, to: number): SpaceEvent[] =>
  all.filter(({ tdb }) => tdb >= from && tdb <= to);

/** The most memorable of them, still by date. */
export function highlights(events: readonly SpaceEvent[], most: number): SpaceEvent[] {
  const chosen = [...events].sort((a, b) => b.weight - a.weight).slice(0, most);
  return events.filter((event) => chosen.includes(event));
}

/** Those closest to a date, by date, and at most so many days from it. */
export const closestEvents = (tdb: number, most: number, within = 400): SpaceEvent[] => {
  const off = (event: SpaceEvent) => Math.abs(event.tdb - tdb);
  return all
    .filter((event) => off(event) <= within)
    .sort((a, b) => off(a) - off(b))
    .slice(0, most)
    .sort((a, b) => a.tdb - b.tdb);
};
