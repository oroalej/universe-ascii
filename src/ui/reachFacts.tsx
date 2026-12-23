import { focusBody, lookBackFrom, visitReach } from '@/app/actions.ts';
import { REACH_VIEWS } from '@/app/placeViews.ts';
import { reachedKm } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { EVENT_HORIZON_MPC, MPC_KM } from '@/core/cosmos/cosmology.ts';
import { length, sub } from '@/core/math/vec3.ts';
import { answerArrival, COUNTDOWN, FLASH_SOURCES, flashReach } from '@/core/reach/flash.ts';
import {
  agoOf,
  earthMoments,
  LOOK_BACK_SOURCES,
  momentBefore,
  distanceOfView,
  yearsSeen,
} from '@/core/reach/lookBack.ts';
import { type Message, messages, MESSAGE_SOURCES } from '@/core/reach/messages.ts';
import {
  broadcasts,
  FIRST_ESCAPE,
  RADIO_SOURCES,
  signs,
  systemsWithin,
} from '@/core/reach/radio.ts';
import { earthInTheirSky, mirrorFor, SIGHT_SOURCES } from '@/core/reach/sight.ts';
import { TRANSIT_SOURCE, transitWatchers, transitWindow } from '@/core/reach/transits.ts';
import { seenDate, type Watcher, watcherAt, wellKnownWatchers } from '@/core/reach/watchers.ts';
import { flightText, whenText, yearsText } from '@/core/reach/words.ts';
import { BRIGHT_STAR_SOURCE } from '@/core/reach/brightStars.ts';
import type { NearbyStar } from '@/core/stars/catalogue.ts';
import { EARTH_RADIUS_KM, LIGHT_YEAR_KM, starDistanceKm } from '@/core/stars/position.ts';
import { formatUtc } from '@/core/time/index.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

/** How far light got: in km, in distances of the Sun, or in light-years. */
function farText(km: number): string {
  if (km < 1e6) return `${format.rough(km)} km`;
  if (km < 0.5 * AU_KM) return `${format.large(km)} km`;
  if (km < 0.3 * LIGHT_YEAR_KM) return `${format.large(km / AU_KM)} × the way to the Sun`;
  return `${yearsText(km / LIGHT_YEAR_KM).replace(' years', ' light-years')}`;
}

/** What the time bar says, in words. */
export function reachMoment({ reach }: Simulation): string {
  const { id, value } = reach;
  if (id === 'radio') return `Year ${Math.floor(value)}`;
  if (id === 'seen') return `They see ${whenText(value, reach.today)}`;
  return value > 0 ? `${flightText(value)} on its way` : 'About to leave';
}

/** How fast time passes in the story. */
export function reachPace({ reach }: Simulation): string {
  if (reach.isReal) return 'Real time';
  const speed = reach.course.perSecond(reach.seconds) * reach.rate;
  const back = speed < 0 ? 'Back ' : '';
  const size = Math.abs(speed);
  if (reach.id !== 'flash') {
    return size < 0.095 ? 'Almost still' : `${back}${yearsText(size, 2)} / s`;
  }
  if (reach.seconds < COUNTDOWN || size < 1.05) return `${back}Real time`;
  return `${back}${flightText(size)} / s`;
}

export function ReachInspector() {
  const { reach } = useLive();
  const stage = reach.course.stageAt(reach.seconds);
  const title = REACH_VIEWS.find(({ id }) => id === reach.id)!.label;
  return (
    <Card title={title} kind={stage.name} views={REACH_VIEWS} view={reach.id}>
      <p>{stage.text}</p>
      {reach.id === 'flash' && <FlashFacts />}
      {reach.id === 'radio' && <RadioFacts />}
      {reach.id === 'seen' && <SeenFacts />}
    </Card>
  );
}

function FlashFacts() {
  const simulation = useLive();
  const { reach, reachView } = simulation;
  const { value } = reach;
  const all = reachView?.arrivals ?? [];
  const last = all.findLast(({ seconds }) => seconds <= value);
  const next = all.find(({ seconds }) => seconds > value);
  const answer = last && answerArrival(last.km);
  return (
    <>
      <FactList
        facts={[
          ['On its way for', value > 0 ? flightText(value) : 'not yet'],
          ['It has got', farText(flashReach(value))],
          last !== undefined && ['Reached last', last.stop.name],
          answer !== undefined && ['An answer is back', `after ${flightText(answer)}`],
          next !== undefined && ['Next', next.stop.name],
        ]}
      />
      {last && (
        <p>
          <strong>{last.stop.name}.</strong> {last.stop.text}
        </p>
      )}
      <Chapter title="What it gets to, and when">
        <MomentList
          moments={all.map(({ stop, km, seconds }) => ({
            id: stop.id,
            title: stop.name,
            aside: flightText(seconds),
            detail: farText(km),
            current: stop.id === last?.stop.id,
            go: () => visitReach(simulation, 'flash', reach.course.secondsAt(seconds)),
          }))}
        />
      </Chapter>
      <Chapter title="Watch it at its real speed">
        <p>
          Light needs 1.3 seconds to the Moon, over 8 minutes to the Sun and hours to the outer
          planets. At the usual pace the story speeds up; the slowest speed in the time bar keeps
          real time all the way.
        </p>
        <button
          type="button"
          className="button"
          onClick={() => {
            visitReach(simulation, 'flash');
            const { control, speeds } = simulation.time;
            control.setRate(speeds[0].rate);
            simulation.notify();
          }}
        >
          Start in real time
        </button>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          The flash is an example: light leaves the Earth all the time. Its speed, all distances and
          all arrival times are real. The planets stand where they are on the date in the time bar
          of the solar system, {formatUtc(reach.held?.tdb ?? 0).slice(0, 10)}, and they move on
          while the light is on its way to them.
        </p>
        <p>
          From a million years on, space grows noticeably on the way. The map shows where galaxies
          are today, and the flash as far out on that map as it will have got. In this way it slows
          down and never gets past {farText(EVENT_HORIZON_MPC * MPC_KM)}. That limit follows from
          today’s best measurements of the growth of space.
        </p>
        <p>
          The Milky Way turns and stars move meanwhile. They are drawn where they are today. The
          colour of the front, its streaks and its glitter are only there to make it visible.
        </p>
        <Sources sources={[...FLASH_SOURCES, BRIGHT_STAR_SOURCE]} />
      </Chapter>
    </>
  );
}

function RadioFacts() {
  const simulation = useLive();
  const { reach } = simulation;
  const { value: year, today } = reach;
  const size = Math.max(0, year - FIRST_ESCAPE);
  const flying = messages.filter(({ sent, arrives }) => sent <= year && arrives > year).length;
  const latest = broadcasts.findLast((one) => one.year <= year);
  const go = (at: number) => visitReach(simulation, 'radio', reach.course.secondsAt(at));
  return (
    <>
      <FactList
        facts={[
          ['Year', String(Math.floor(year))],
          ['The bubble reaches', size > 0 ? `${format.rough(size)} light-years` : 'nowhere yet'],
          size > 4 && ['Star systems in it', `about ${format.rough(systemsWithin(size))}`],
          flying > 0 && ['Messages on their way', String(flying)],
        ]}
      />
      {latest && year < today + 1 && (
        <p>
          <strong>{latest.name}.</strong> {latest.text}
        </p>
      )}
      <Chapter title="What we sent">
        <MomentList
          moments={broadcasts.map((one) => ({
            id: one.id,
            title: one.name,
            aside: String(Math.floor(one.year)),
            detail: one.escapes
              ? `Now ${format.rough(today - one.year)} light-years away`
              : 'Mostly stayed below the upper air',
            current: one === latest,
            go: () => go(one.year + 0.1),
          }))}
        />
      </Chapter>
      <Chapter title="Messages to the stars">
        <p>
          People have aimed these at stars on purpose. Pick one to see it leave, or its star to go
          there.
        </p>
        <MessageList today={today} go={go} />
      </Chapter>
      <Chapter title="Could anyone hear it?">
        <p>
          Hardly. The waves thin out on their way: twice as far, four times weaker. This is how far
          away a telescope as good as our best could notice each sign of us.
        </p>
        {signs.map(([what, lightYears, text]) => (
          <p key={what}>
            <strong>
              {what}: {lightYears < 1 ? lightYears : format.large(lightYears)} light-years.
            </strong>{' '}
            {format.capitalised(text)}.
          </p>
        ))}
        <p>
          So television shows cannot be watched anywhere out there with a dish like ours. Someone
          would need to build a far larger one, or live in the beam of a radar.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Dates, stars and distances are real, and each ring is as many light-years across as its
          age says. Which day counts as the edge is a choice: here it is 22 March 1935, when regular
          television began in Berlin. Older radio is drawn as a dim red shell, because the upper air
          held most of it back.
        </p>
        <p>
          The sheet of waves is a sketch. Its colours stand for long waves (red), television
          (green), radar and spaceflight (yellow) and digital signals (blue). Nobody has added up
          how loud the Earth was in each year. In reality the waves go out in all directions, and
          each is a few centimetres to a few hundred metres long.
        </p>
        <p>
          The stars around the bubble are those that you can see by eye. Many of their distances are
          uncertain by a tenth or more.
        </p>
        <Sources sources={[...RADIO_SOURCES, ...MESSAGE_SOURCES, BRIGHT_STAR_SOURCE]} />
      </Chapter>
    </>
  );
}

function MessageList({ today, go }: { today: number; go: (year: number) => void }) {
  const when = ({ arrives, distance }: Message): string => {
    if (distance > 1000) return `arrives in ${yearsText(arrives - today)}`;
    const back = Math.floor(arrives + distance);
    return `${arrives <= today ? 'arrived' : 'arrives'} ${Math.floor(arrives)}, an answer ${back <= today ? 'could have come by' : 'comes in'} ${back} at the earliest`;
  };
  return (
    <MomentList
      moments={messages.map((message) => ({
        id: message.id,
        title: message.name.includes(message.target)
          ? message.name
          : `${message.name} to ${message.target}`,
        aside: String(Math.floor(message.sent)),
        detail: (
          <>
            {message.text} {format.capitalised(when(message))}.
          </>
        ),
        go: () => go(message.sent + 0.05),
      }))}
    />
  );
}

/** Places outside the map of stars, with what they see: for a list that shows how time adds up. */
const WITNESSES: readonly (readonly [id: string, name: string])[] = [
  ['pleiades', 'Pleiades'],
  ['orion', 'Orion Nebula'],
  ['crab', 'Crab Nebula'],
  ['omega-centauri', 'Omega Centauri'],
  ['eso056-115', 'Large Magellanic Cloud'],
  ['ngc-224', 'Andromeda Galaxy'],
  ['ngc-5128', 'Centaurus A'],
  ['virgo-cluster', 'Virgo Cluster'],
  ['fornax-cluster', 'Fornax Cluster'],
  ['coma-cluster', 'Coma Cluster'],
];

function SeenFacts() {
  const simulation = useLive();
  const { reach } = simulation;
  const { value: ago, today } = reach;
  const moment = momentBefore(ago, today);
  const go = (years: number) => visitReach(simulation, 'seen', reach.course.secondsAt(years));
  return (
    <>
      <FactList
        facts={[
          ['They are', `${farText(reachedKm(simulation))} away`],
          ['The light left', `${yearsText(ago)} ago`],
          ['They see', whenText(ago, today)],
        ]}
      />
      {moment && (
        <p>
          The last great moment before that: <strong>{moment.name}.</strong> {moment.text}
        </p>
      )}
      <Chapter title="Look back from a star">
        <p>
          The Earth as it looks from there today: from that side, on the day when the light left.
        </p>
        <WatcherList />
      </Chapter>
      <Chapter title="What each distance sees">
        <MomentList
          moments={earthMoments.map((one) => {
            const years = agoOf(one, today);
            return {
              id: one.id,
              title: one.name,
              aside: whenText(years, today),
              detail: `From ${farText(distanceOfView(years))}`,
              current: one === moment,
              go: () => go(years),
            };
          })}
        />
      </Chapter>
      <Chapter title="Nebulae and galaxies that watch">
        <Witnesses />
      </Chapter>
      <TransitChapter />
      <Chapter title="What is real here">
        <p>
          Nobody is known to live anywhere out there. “They” stands for anybody who could be. What
          is real: the distances, how long the light took, and what happened on the Earth when it
          left.
        </p>
        <p>
          No telescope that we could build shows people or pyramids from so far away. To see the
          Earth as more than a dot from the nearest star, a mirror has to be more than two
          kilometres wide; the card of each star says how wide.
        </p>
        <p>
          Far-off galaxies move away from us while the light is on its way. The rings are drawn
          where those are today who get the light now, which is further than the light had to go at
          first.
        </p>
        <Sources sources={[...LOOK_BACK_SOURCES, ...SIGHT_SOURCES, TRANSIT_SOURCE]} />
      </Chapter>
    </>
  );
}

function Witnesses() {
  const simulation = useLive();
  const { today } = simulation.reach;
  return (
    <MomentList
      moments={WITNESSES.flatMap(([id, name]) => {
        const place = simulation.cosmos.place(id);
        if (!place) return [];
        const ago = yearsSeen(length(place.position));
        const moment = momentBefore(ago, today);
        return [
          {
            id,
            title: name,
            aside: whenText(ago, today),
            detail: moment ? `Last before that: ${moment.name}` : 'No Earth yet',
            go: () => focusBody(simulation, id),
          },
        ];
      })}
    />
  );
}

/** The stars that everybody knows, with the year of the Earth that they get to see now. */
function WatcherList({ current }: { current?: string }) {
  const simulation = useLive();
  const { today, todayTdb } = simulation.reach;
  return (
    <MomentList
      moments={wellKnownWatchers.flatMap((id) => {
        const watcher = watcherAt(id, todayTdb);
        if (!watcher) return [];
        const moment = momentBefore(watcher.distance, today);
        return [
          {
            id,
            title: watcher.name,
            aside: whenText(watcher.distance, today),
            detail: `${yearsText(watcher.distance)} of light. Last before that: ${moment?.name}`,
            current: id === current,
            go: () => lookBackFrom(simulation, watcher),
          },
        ];
      })}
    />
  );
}

/** "until 2458", "from 2044 on", "long ago" */
const windowText = (from: number, to: number, year: number): string => {
  const start = Math.round(2000 + from);
  const end = Math.round(2000 + to);
  if (to < year - 2000) return to < -2000 ? 'long ago' : `until ${end}`;
  if (from > year - 2000) return `from ${start} on`;
  return `until ${end}`;
};

const WHEN = ['now', 'later', 'before'];

function TransitChapter() {
  const simulation = useLive();
  const { today, todayTdb } = simulation.reach;
  const now = today - 2000;
  // Those who see it now, then those who will, then those who did, each from near to far.
  const watchers = transitWatchers(today)
    .map((one) => ({
      ...one,
      when: one.to < now ? 'before' : one.from > now ? 'later' : 'now',
      away: starDistanceKm(one.star),
    }))
    .sort((p, q) => WHEN.indexOf(p.when) - WHEN.indexOf(q.when) || p.away - q.away);
  return (
    <Chapter title="Who sees the Earth cross the Sun">
      <p>
        Most planets of other stars were found because they pass in front of their star and dim it a
        little. From a thin band around the sky the Earth does the same: once a year, for up to 13
        hours, it takes 1/12,000 of the Sun’s light away. Such a star could find us like that.
      </p>
      <p>
        Out of the 331,312 stars within 326 light-years, 1,402 are in that band today. These are the
        ones on our map, with those that were or will be in it within 5,000 years.
      </p>
      <MomentList
        moments={watchers.flatMap(({ star, from, to, when, away }) => {
          const watcher = watcherAt(star.id, todayTdb);
          return watcher
            ? [
                {
                  id: star.id,
                  title: star.name,
                  aside: when,
                  detail: `${format.lightYears(away)} away, ${windowText(from, to, today)}`,
                  go: () => lookBackFrom(simulation, watcher),
                },
              ]
            : [];
        })}
      />
    </Chapter>
  );
}

/** How the Earth looks in the sky of a star on a day, as facts. */
function skyFacts(simulation: Simulation, { position, distance }: Watcher): Fact[] {
  const [earth, sun] = ['earth', 'sun'].map((id) => simulation.views.get(id));
  if (!earth?.available || !sun?.available) return [];
  const toSun = sub([0, 0, 0], sun.position, earth.position);
  const away = distance * LIGHT_YEAR_KM;
  const { lit, apart, outshone } = earthInTheirSky(toSun, position, away);
  return [
    ['Lit side', `${Math.round(lit * 100)}% of what they see`],
    ['Next to the Sun', `${format.number(apart)}″ away`],
    ['The Sun is brighter', outshone < 1e14 ? `${format.large(outshone, 2)} times` : 'by far'],
  ];
}

/** The mirror that just tells the Earth from a dot. */
const mirrorText = (distance: number): string =>
  `${format.rough(mirrorFor(2 * EARTH_RADIUS_KM, distance * LIGHT_YEAR_KM))} km wide`;

/** The Earth as they see it now from a star. */
export function WatcherInspector({ watcher }: { watcher: Watcher }) {
  const simulation = useLive();
  const { reach, clock } = simulation;
  const { today, todayTdb } = reach;
  const { distance, star, name, id } = watcher;
  const moment = momentBefore(distance, today);
  const year = today - distance;
  const heard = year - distance;
  const window = star && transitWindow(star, today);
  const inBand = window && window.from <= today - 2000 && window.to >= today - 2000;
  return (
    <Card title="Earth" kind={`As they see it now from ${name}`} views={REACH_VIEWS} view="seen">
      <p>
        {name} is {format.number(distance)} light-years away. Light that gets there today left the
        Earth around {formatUtc(seenDate(watcher, todayTdb)).slice(0, 10)}. The camera is on the
        line to the star.
      </p>
      {moment && (
        <p>
          The last great moment before that: <strong>{moment.name}.</strong> {moment.text}
        </p>
      )}
      <FactList
        facts={[
          ['Date here', formatUtc(clock.tdb).slice(0, 10)],
          ...skyFacts(simulation, watcher),
          ['Mirror to see it as a disc', mirrorText(distance)],
          year >= FIRST_ESCAPE
            ? ['Our radio', `they get that of ${Math.floor(year)}`]
            : ['Our radio', `gets there in ${Math.ceil(FIRST_ESCAPE + distance)}`],
        ]}
      />
      {window && (
        <p>
          {inBand
            ? `From there the Earth passes in front of the Sun once a year, ${windowText(window.from, window.to, today)}. They could have found us that way.`
            : `From there the Earth ${window.to < today - 2000 ? 'passed' : 'will pass'} in front of the Sun once a year, ${windowText(window.from, window.to, today)}.`}
        </p>
      )}
      {heard > 1800 && year > 1974 && (
        <p>
          Had they answered at once to what they saw, that answer would be here in{' '}
          {Math.ceil(today + distance)}.
        </p>
      )}
      <Chapter title="Look back from another star">
        <WatcherList current={id} />
      </Chapter>
      <TransitChapter />
      <Chapter title="What is real here">
        <p>
          The direction and the season are right, within what is known about the distance of the
          star.{' '}
          {star ? '' : 'This one is uncertain by some years, so the season is only an example. '}
          Which side of the Earth faces them changes within hours, so what you see at any one moment
          is an example.
        </p>
        <p>
          The pictures of the ground, the clouds and the city lights are those of today. No
          telescope that exists could see any of this from there: the Earth would be one dot, lost
          in the light of the Sun.
        </p>
        <Sources sources={[...SIGHT_SOURCES, ...LOOK_BACK_SOURCES, TRANSIT_SOURCE]} />
      </Chapter>
    </Card>
  );
}

/** For the card of a star: what they get of us there. */
export function SeenFromStar({ star }: { star: NearbyStar }) {
  const simulation = useLive();
  const { today, todayTdb } = simulation.reach;
  const watcher = watcherAt(star.id, todayTdb);
  if (!watcher) return null;
  const { distance } = watcher;
  const window = transitWindow(star, today);
  const greetings = messages.filter((message) => message.star === star.id);
  return (
    <Chapter title="What they see of the Earth">
      <FactList
        facts={[
          ['They see the year', String(Math.floor(today - distance))],
          ['First television came by', String(Math.floor(FIRST_ESCAPE + distance))],
          ['An answer takes', `${format.number(2 * distance)} years there and back`],
          ['Mirror to see it as a disc', mirrorText(distance)],
          window && ['The Earth crosses the Sun', windowText(window.from, window.to, today)],
        ]}
      />
      {greetings.map((message) => (
        <p key={message.id}>
          <strong>
            {message.name}, {Math.floor(message.sent)}.
          </strong>{' '}
          {message.text} It {message.arrives <= today ? 'arrived' : 'arrives'} in{' '}
          {Math.floor(message.arrives)}.
        </p>
      ))}
      <button type="button" className="button" onClick={() => lookBackFrom(simulation, watcher)}>
        Look back at the Earth
      </button>
    </Chapter>
  );
}
