import { visitVisitors } from '@/app/actions.ts';
import { VISITOR_VIEWS } from '@/app/placeViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visitorInView } from '@/app/visitors.ts';
import { gapWithoutPush, SEEN } from '@/app/visitorPaths.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { GM_SUN } from '@/core/constants.ts';
import { distance, length } from '@/core/math/vec3.ts';
import { isComet } from '@/core/physics/cometTails.ts';
import { escapeVelocity } from '@/core/physics/properties.ts';
import { formatUtc } from '@/core/time/index.ts';
import { dateOf, pathEvents, type VisitorId, VISITORS } from '@/core/visitors/index.ts';
import { PASSES } from '@/core/visitors/passes.ts';
import { OTHERS_SOURCES, visitorSources } from '@/core/visitors/sources.ts';
import { StorySections } from '@/ui/bodyNotes.tsx';
import { Card, Chapter } from '@/ui/Card.tsx';
import { CometSection } from '@/ui/cometFacts.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';
import { FlickerChart, SpeedChart } from '@/ui/VisitorCharts.tsx';

/** What the time bar shows: "3 Oct 2025, 04:36" while days matter, and "3 Oct 2025" while years pass. */
export function visitorMoment({ visitors }: Simulation): string {
  const day = format.date(visitors.tdb);
  const slow = Math.abs(visitors.story.perSecond(visitors.seconds)) < 4;
  return slow ? `${day}, ${formatUtc(visitors.tdb).slice(11, 16)}` : day;
}

interface PartProps {
  simulation: Simulation;
}

export function VisitorInspector() {
  const simulation = useLive();
  const { story, seconds } = simulation.visitors;
  const id = visitorInView(simulation);
  const body = id && bodyById(id);
  return (
    <Card
      title={body ? body.name : 'Visitors from other stars'}
      kind={story.stageAt(seconds).name}
      views={VISITOR_VIEWS}
      view={story.id}
    >
      <p>{story.stageAt(seconds).text}</p>
      {id && body ? (
        <>
          <FactList facts={liveFacts(simulation, id)} />
          <Events simulation={simulation} id={id} />
          {id === 'oumuamua' && <Flicker simulation={simulation} />}
          {isComet(id) && <CometSection simulation={simulation} id={id} />}
          <TooFast simulation={simulation} />
          <StorySections simulation={simulation} body={body} />
        </>
      ) : (
        <>
          <FactList facts={VISITORS.map((one) => whereNow(simulation, one))} />
          <Compared simulation={simulation} />
          <TooFast simulation={simulation} />
          <HowMany />
        </>
      )}
      <Honesty id={id} />
    </Card>
  );
}

/** From the Sun and from the Earth, and how fast, relative to the Sun. */
function placeOf({ snapshot }: Simulation, id: VisitorId) {
  const [own, sun, earth] = [id, 'sun', 'earth'].map((one) => snapshot.get(one));
  if (!own || !sun || !earth) return null;
  return {
    fromSun: distance(own.position, sun.position),
    fromEarth: distance(own.position, earth.position),
    speed: distance(own.velocity, sun.velocity),
  };
}

function whereNow(simulation: Simulation, id: VisitorId): Fact {
  const place = placeOf(simulation, id);
  return (
    place && [
      bodyById(id)!.name,
      `${format.distance(place.fromSun).replace(/(\.\d\d)\d+/, '$1')}, ${format.speed(place.speed)}`,
    ]
  );
}

function liveFacts(simulation: Simulation, id: VisitorId): Fact[] {
  const place = placeOf(simulation, id);
  if (!place) return [];
  const { fromSun, fromEarth, speed } = place;
  const { tdb } = simulation.clock;
  const [found, last] = SEEN;
  const gap =
    id === 'oumuamua' && tdb >= found && tdb <= last + 60 && gapWithoutPush(simulation, tdb);
  return [
    ['From the Sun', format.distance(fromSun)],
    ['From the Earth', format.distance(fromEarth)],
    ['Speed', format.speed(speed)],
    ['Needed to leave', format.speed(escapeVelocity(GM_SUN, fromSun))],
    gap && ['The push moved it by', `${format.large(length(gap), 2)} km`],
  ];
}

function Events({ simulation, id }: PartProps & { id: VisitorId }) {
  const { tdb, story } = simulation.visitors;
  const events = pathEvents[id].map((event) => ({ ...event, tdb: dateOf(event.date) }));
  const last = events.findLast((event) => event.tdb <= tdb + 0.5);
  return (
    <Chapter title="What happened when">
      <MomentList
        moments={events.map((event) => ({
          id: event.id,
          title: event.title,
          aside: format.date(event.tdb),
          detail: event.text,
          current: event === last,
          go: () => visitVisitors(simulation, id, story.secondsAt(event.tdb)),
        }))}
      />
    </Chapter>
  );
}

function Flicker({ simulation }: PartProps) {
  return (
    <Chapter title="The light that flickers">
      <p>
        Nobody could see its shape, only how much light came from it. This is what the drawn disc
        would show, computed from how sunlight falls on it as it tumbles. The real light went up and
        down by about as much, but less evenly.
      </p>
      <FlickerChart simulation={simulation} />
      <p>
        A cigar of 324 by 42 by 42 metres fits almost as well. But a cigar has to be turned just
        right to get as faint as it did: that study gives it a chance of 16 percent, against 91
        percent for a disc.
      </p>
    </Chapter>
  );
}

function TooFast({ simulation }: PartProps) {
  return (
    <Chapter title="Too fast for the Sun">
      <p>
        At every distance from the Sun there is a speed that is enough to leave for good. Comets of
        the Sun stay just below it. These three were above it all the way, so they were never around
        the Sun before.
      </p>
      <SpeedChart simulation={simulation} chosen={visitorInView(simulation)} />
    </Chapter>
  );
}

const COMPARED: Readonly<Record<VisitorId, string>> = {
  oumuamua: 'No gas or dust was seen. Perhaps a disc about 115 m wide.',
  borisov: 'A comet with a nucleus of at most 1 km.',
  'atlas-3i': 'A comet with a nucleus of about 2 to 3 km.',
};

function Compared({ simulation }: PartProps) {
  return (
    <Chapter title="The three compared">
      <MomentList
        moments={VISITORS.map((id) => {
          const { closest, far } = PASSES[id];
          return {
            id,
            title: bodyById(id)!.name,
            aside: `${far.toFixed(0)} km/s`,
            detail: `${COMPARED[id]} Closest to the Sun at ${closest.toFixed(2)} au, in ${format.date(dateOf(pathEvents[id].find((event) => event.id === 'sun')!.date)).slice(-8)}.`,
            go: () => visitVisitors(simulation, id),
          };
        })}
      />
      <p className="muted">The speeds are those far away from the Sun.</p>
    </Chapter>
  );
}

function HowMany() {
  return (
    <Chapter title="How many more are there?">
      <p>
        One find tells little, but there is an estimate: about 10,000 things like ’Oumuamua are
        closer to the Sun than Neptune at any moment. Almost all are too small, dark and far away
        for our telescopes.
      </p>
      <p>
        They are probably building blocks of planets that were thrown out of their own systems. The
        Rubin Observatory in Chile, which began its survey in 2026, should find more of them: from 6
        to 51 in all, by one forecast.
      </p>
      <Sources sources={OTHERS_SOURCES} />
    </Chapter>
  );
}

function Honesty({ id }: { id: VisitorId | null }) {
  const shown = id ? [id] : VISITORS;
  return (
    <Chapter title="What is real here">
      <p>
        The paths, dates, distances and speeds are real. They come from the orbits of JPL and agree
        with JPL Horizons within 140 km. How well the orbits themselves are known is another matter:{' '}
        {id === 'borisov' ? 'Borisov' : id === 'atlas-3i' ? '3I/ATLAS' : '’Oumuamua'} was measured{' '}
        {WATCHED[id ?? 'oumuamua']}. Long before and after that it may be off by far more.
      </p>
      <p>
        {id
          ? DRAWN[id]
          : 'No telescope saw the solid body of any of them as more than a dot. Their shapes, bumps and pits are examples, and the tails are drawn much brighter than they are.'}
      </p>
      <p>
        On the paths, white is where a visitor is fastest. The thin lines go to the plane in which
        the Earth moves: blue from above, orange from below. The clock runs faster while little
        happens.
      </p>
      <Sources sources={shown.flatMap((one) => visitorSources[one])} />
    </Chapter>
  );
}

const WATCHED: Readonly<Record<VisitorId, string>> = {
  oumuamua: 'for only 80 days',
  borisov: 'from December 2018 to September 2020',
  'atlas-3i': 'from 2025 on',
};
const DRAWN: Readonly<Record<VisitorId, string>> = {
  oumuamua:
    'The disc is the shape that fits best in one study, if it reflects a tenth of the light, as assumed there. The direction that it tumbles around is from the same study. It goes around once in 7.34 hours, the beat of its light in October 2017. How far it leans is an example, for which its light swings as much as it did. Bumps, pits and colours are made up. The ring for the path without a push is computed from the push that JPL uses, and only for the time in which it was seen.',
  borisov:
    'The nucleus is only known to be 0.4 to 1 km wide. Its shape, bumps and pits are made up, and as nobody knows how it turns, it does not turn here. The tail is computed as for other comets and drawn much brighter than it is. How the burst of March 2020 fades is a guess. The second bright spot stands to the south on the sky of the Earth, as Hubble saw it. How far in front of the comet or behind it is not known.',
  'atlas-3i':
    'The 2 to 3 km are the average width, from its light and its heat. One study of how its own gas pushed it finds only about 1 km. It is drawn about 4 km long and 2 km wide, because its light says that it is at least twice as long as wide. That holds if only its turning changes the light. It goes around in 16 hours, as measured in July 2025. One study found 7 hours after it had passed the Sun. Bumps, pits and the direction of its axis are made up. The fan of dust and the tails are computed and drawn much brighter than they are.',
};
