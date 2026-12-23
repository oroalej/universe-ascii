import { type ReactNode, useState } from 'react';
import {
  exploreBirthday,
  visitBirthday,
  visitEclipse,
  visitShower,
  visitStar,
} from '@/app/actions.ts';
import { ageAt } from '@/app/birthdayAge.ts';
import { type BirthSky, birthSky } from '@/app/birthdaySky.ts';
import { shorteningOf, wayAt } from '@/app/birthday.ts';
import { activeShowers } from '@/app/meteors.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { closestEvents, eventsBetween, highlights, type SpaceEvent } from '@/app/spaceEvents.ts';
import { agesElsewhere } from '@/core/birthday/ages.ts';
import { birthdayStar } from '@/core/birthday/birthdayStar.ts';
import { constellationAt } from '@/core/birthday/constellations.ts';
import {
  circleOf,
  driftSpeed,
  headingOf,
  type JourneyId,
  type PerJourney,
  turningSpeed,
  turnsIn,
} from '@/core/birthday/journeys.ts';
import { civilAt } from '@/core/birthday/localTime.ts';
import { milestones } from '@/core/birthday/milestones.ts';
import type { BirthdayStageId } from '@/core/birthday/story.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { AU_KM, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance } from '@/core/math/vec3.ts';
import { onMap, type SolarEclipse } from '@/core/physics/eclipse.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { formatUtc, tdbToUtcMs } from '@/core/time/index.ts';
import { BirthdayForm } from '@/ui/birthdayForm.tsx';
import { Card, Chapter } from '@/ui/Card.tsx';
import { ECLIPSE_NAMES } from '@/ui/eclipseFacts.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { coordinate, day } from '@/ui/satelliteFacts.tsx';
import { useLive } from '@/ui/useLive.ts';

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const two = (value: number): string => String(value).padStart(2, '0');
const whole = (value: number): string => Math.floor(value).toLocaleString('en-US');
const km = (value: number): string => `${whole(value)} km`;

/** "12 May 1990", on the clocks of the city. */
function localDay({ birthday }: Simulation, tdb: number): string {
  const { year, month, day } = civilAt(tdbToUtcMs(tdb), birthday.birth.city?.zone ?? 'UTC');
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
function localClock({ birthday }: Simulation, tdb: number): string {
  const { hour, minute } = civilAt(tdbToUtcMs(tdb), birthday.birth.city?.zone ?? 'UTC');
  return `${two(hour)}:${two(minute)}`;
}

/** What the time bar shows: "12 May 1990, 09:14" on the first days, "3 August 2008, age 18" later. */
export function birthdayMoment(simulation: Simulation): string {
  const { birthday } = simulation;
  const { story, seconds, tdb } = birthday;
  const { id } = story.at(seconds).stage;
  if (['earth', 'moon', 'planets', 'turning'].includes(id)) {
    return `${localDay(simulation, tdb)}, ${localClock(simulation, tdb)}`;
  }
  const { runner } = wayAt(story, seconds);
  const at = runner === null ? tdb : story.born + runner;
  return `${localDay(simulation, at)}, age ${ageAt(simulation, at)}`;
}

/** The time that light needs for a way. */
function lightNeeds(way: number): string {
  const hours = way / SPEED_OF_LIGHT_KMS / 3600;
  if (hours < 1 / 60) return `${format.rough(hours * 3600)} seconds`;
  if (hours < 2) return `${format.rough(hours * 60)} minutes`;
  return hours < 48 ? `${format.rough(hours)} hours` : `${format.rough(hours / 24)} days`;
}
const perHour = (kms: number): string => `${whole(kms * 3600)} km/h`;
const au = (way: number): string =>
  way < 0.05 * AU_KM ? km(way) : `${(way / AU_KM).toFixed(way < 10 * AU_KM ? 2 : 1)} au`;

function heightOf(altitude: number): string {
  const degrees = `${Math.abs(altitude).toFixed(0)}°`;
  return altitude < 0 ? `${degrees} below the horizon` : `${degrees} high`;
}
/** The names that people have for how dark it is, by the height of the Sun. */
function lightOf(altitude: number): string {
  if (altitude > 0) return 'day';
  if (altitude > -18) return 'twilight';
  return 'night';
}

/** Below this lit share, the Moon has an outline. In step with BirthdayWays.ts. */
const DARK = 0.1;

interface StageNotes {
  text: string;
  facts: Fact[];
}

/** What the card says about the part of the story in view. `totals` run on while it is open. */
function notesFor(simulation: Simulation, id: BirthdayStageId, totals: PerJourney): StageNotes {
  const { birthday, clock } = simulation;
  const { birth, story, life, tdb } = birthday;
  const sky = birthSky(simulation);
  const lat = birth.city?.lat ?? 0;
  const soFar = (journey: JourneyId): number => {
    const { runner } = wayAt(story, birthday.seconds);
    return life.coveredBy(runner === null ? tdb : story.born + runner)[journey];
  };
  switch (id) {
    case 'earth': {
      const horizon = sky?.horizon ?? null;
      const sun = sky?.wanderers.find((one) => one.id === 'sun') ?? null;
      return {
        text: birth.timeKnown
          ? 'The Earth at the moment you were born, with the clouds of an example day.'
          : 'The Earth on the day you were born. The time is not given, so it counts from noon. The clouds are those of an example day.',
        facts: [
          [
            'Local time',
            `${localDay(simulation, story.born)}, ${localClock(simulation, story.born)}`,
          ],
          ['In UTC', formatUtc(story.born).slice(0, 16)],
          horizon && ['Sun', `${heightOf(horizon.altitude.sun)}, ${lightOf(horizon.altitude.sun)}`],
          sun && ['To the Sun', `${(sun.distance / 1e6).toFixed(1)} million km`],
          horizon && ['Straight above', horizon.overhead],
        ],
      };
    }
    case 'moon':
      return {
        text: `Your Moon, as it looked from the Earth. The same side always faces us, and the Sun lights a different part of it every day.${
          sky && sky.moon.lit < DARK
            ? ' That day its bright side faced away, so a circle shows where it was.'
            : ''
        }`,
        facts: sky ? moonFacts(sky) : [],
      };
    case 'planets':
      return {
        text: 'Where the planets were. A line leads from the Earth to each of them, and next to its name is the constellation that it stood in.',
        facts: (sky?.wanderers ?? [])
          .filter(({ id }) => id !== 'sun' && id !== 'moon')
          .map(({ id, constellation }) => [bodyById(id)!.name, constellation]),
      };
    case 'turning':
      return {
        text: 'The Earth turns once against the stars in 23 hours and 56 minutes, and takes you along. Closer to a pole the circle is smaller. Three turns are shown, each a little further out.',
        facts: [
          ['Your speed', perHour(turningSpeed(lat))],
          ['One turn', km(circleOf(lat))],
          ['On the equator', km(circleOf(0))],
          ['Turns until now', whole(turnsIn(birthday.today - story.born))],
          ['All of them', km(totals.turning)],
        ],
      };
    case 'orbit':
      return {
        text: 'Every year the Earth takes you around the Sun once. The laps are drawn below each other, so that they can be counted, and a light marks each birthday.',
        facts: [
          ['So far', km(soFar('orbit'))],
          ['Speed', format.speed(life.speedAt(clock.tdb).orbit)],
          ['Until now', km(totals.orbit)],
          ['Light needs', lightNeeds(totals.orbit)],
        ],
      };
    case 'galaxy':
      return {
        text: 'The Sun is moving too, around the middle of the Milky Way, and the planets go with it. That turns your laps into a coil. The thin lines are the ways of the other planets.',
        facts: [
          ['So far', km(soFar('galaxy'))],
          ['Speed of the Sun', `${driftSpeed('galaxy').toFixed(0)} km/s`],
          ['Heading for', constellationAt(headingOf('galaxy'))],
          ['Until now', km(totals.galaxy)],
          ['Light needs', lightNeeds(totals.galaxy)],
        ],
      };
    case 'background':
      return {
        text: 'The oldest light comes from everywhere, and is a little warmer ahead of us than behind. From that follows how fast the solar system moves through it, with the motion of the whole Milky Way included.',
        facts: [
          ['So far', km(soFar('background'))],
          ['Speed of the Sun', `${driftSpeed('background').toFixed(0)} km/s`],
          ['Heading for', constellationAt(headingOf('background'))],
          ['Until now', km(totals.background)],
          ['Light needs', lightNeeds(totals.background)],
        ],
      };
    default:
      return {
        text: 'All four journeys as straight lines, at the same scale. They cannot be added up: each is the same life, measured against something else.',
        facts: [
          ['Oldest light', km(totals.background)],
          ['Milky Way', km(totals.galaxy)],
          ['Around the Sun', km(totals.orbit)],
          ['Turning', km(totals.turning)],
        ],
      };
  }
}

function moonFacts({ moon, wanderers }: BirthSky): Fact[] {
  const where = wanderers.find(({ id }) => id === 'moon') ?? null;
  return [
    ['Phase', moon.name],
    ['Lit', `${(moon.lit * 100).toFixed(0)}%`],
    ['Since new Moon', `${moon.age.toFixed(1)} days`],
    ['Distance', km(moon.distance)],
    where && ['In front of', where.constellation],
  ];
}

/** The day somebody was born, how far they have come since, and what happened in space meanwhile. */
export function BirthdayInspector() {
  const simulation = useLive();
  const { birthday } = simulation;
  const { birth, story, life, ready, seconds } = birthday;
  const [changing, setChanging] = useState(false);
  const now = birthday.today;
  const { stage } = story.at(seconds);
  const totals = life.coveredBy(now);
  const { text, facts } = notesFor(simulation, stage.id, totals);
  const sky = birthSky(simulation);
  const journeys = !['earth', 'moon', 'planets'].includes(stage.id);
  const place = birth.city ? `, ${birth.city.name}` : '';
  const asked = birth.example || changing;
  return (
    <Card
      title="Your birthday in space"
      kind={
        birth.example
          ? 'An example: noon on 1 January 2000'
          : `${localDay(simulation, story.born)}${place}`
      }
    >
      {asked ? (
        <BirthdayForm
          key={`${birth.utcMs} ${birth.city?.id}`}
          birth={birth}
          onDone={() => setChanging(false)}
        />
      ) : (
        <div className="button-row">
          <button type="button" className="button" onClick={() => setChanging(true)}>
            Change
          </button>
          <button type="button" className="button" onClick={() => exploreBirthday(simulation)}>
            Explore that day
          </button>
        </div>
      )}
      <h3>{stage.name}</h3>
      <p>{text}</p>
      {journeys && !ready ? (
        <p className="muted">Working out your way since that day…</p>
      ) : (
        <FactList facts={facts} />
      )}
      {sky && <SkyChapters simulation={simulation} sky={sky} />}
      {ready && <Journeys simulation={simulation} totals={totals} now={now} />}
      <Lifetime simulation={simulation} now={now} />
      <OtherAges simulation={simulation} now={now} />
      <Chapter title="Stages">
        <MomentList
          moments={story.stages.map(({ id, name }) => ({
            ...{ id, title: name, detail: DETAILS[id], current: id === stage.id },
            go: () => visitBirthday(simulation, id),
          }))}
        />
      </Chapter>
      <Accuracy simulation={simulation} />
    </Card>
  );
}

const DETAILS: Readonly<Record<BirthdayStageId, string>> = {
  earth: 'Day and night at that moment',
  moon: 'Its phase, seen from the Earth',
  planets: 'And the constellations they stood in',
  turning: 'With the ground, around the axis of the Earth',
  orbit: 'One lap for every year',
  galaxy: 'Along with the Sun',
  background: 'Through the oldest light there is',
  straight: 'All journeys, at their true length',
};

const SIDE = { morning: 'before sunrise', evening: 'after sunset' } as const;

/** Closer to the Sun than this, nothing is seen in the sky, degrees. */
const IN_THE_GLARE = 10;
/** Almost opposite the Sun, it is up all night. */
const ALL_NIGHT = 165;

function whenSeen({ fromSun, side }: BirthSky['wanderers'][number]): string {
  if (fromSun < IN_THE_GLARE) return 'lost in the light of the Sun';
  return fromSun > ALL_NIGHT ? 'up all night' : `up ${SIDE[side]}`;
}

function SkyChapters({ simulation, sky }: { simulation: Simulation; sky: BirthSky }) {
  const { birthday, eclipses: model } = simulation;
  const { story, birth } = birthday;
  const { born } = story;
  const { wanderers, horizon, phases, eclipses } = sky;
  const sun = wanderers.find(({ id }) => id === 'sun')!;
  const planets = wanderers.filter(({ id }) => id !== 'sun' && id !== 'moon');
  const showers = activeShowers(born);
  const eclipseEntry = (eclipse: SolarEclipse) => {
    const { lat, lon } = onMap(eclipse.place);
    const days = Math.round(Math.abs(eclipse.greatest - born));
    return {
      id: `eclipse-${eclipse.greatest}`,
      title: `${ECLIPSE_NAMES[eclipse.type]} eclipse of the Sun`,
      detail: `${localDay(simulation, eclipse.greatest)}, ${apart(days, eclipse.greatest > born)}. Greatest at ${coordinate(lat, 'N', 'S', 0)}, ${coordinate(lon, 'E', 'W', 0)}.`,
      go: () => visitEclipse(simulation, eclipse.greatest),
    };
  };
  const events = closestEvents(born, 3);
  return (
    <>
      <Chapter title="The sky that day">
        <FactList facts={[['Sun', `in ${sun.constellation}`]]} />
        <div className="text-facts">
          <Facts
            title="Planets"
            facts={planets.map((one): Fact => [
              bodyById(one.id)!.name,
              `In ${one.constellation}, ${au(one.distance)} away, ${whenSeen(one)}${one.backwards ? ', moving backwards' : ''}.`,
            ])}
          />
        </div>
        {horizon && birth.city && (
          <Facts
            title={`Above ${birth.city.name}${birth.timeKnown ? '' : ', at noon'}`}
            facts={[
              ['Straight up', horizon.overhead],
              ['North', horizon.north],
              ['East', horizon.east],
              ['South', horizon.south],
              ['West', horizon.west],
              ['Moon', heightOf(horizon.altitude.moon)],
            ]}
          />
        )}
        {horizon && horizon.altitude.sun > -6 && (
          <p>It was too bright to see the stars, but they were there.</p>
        )}
        <p className="muted">
          These are the borders that astronomers agreed on in 1930. The twelve signs of horoscopes
          are equal pieces that no longer lie at the constellations they are named after. A planet
          seems to move backwards while the Earth overtakes it, or is overtaken.
        </p>
      </Chapter>
      <Chapter title="Your Moon">
        <FactList facts={moonFacts(sky)} />
        <Facts
          title="Around that day, UTC"
          facts={phases.map(({ name, tdb }): Fact => [
            name,
            `${day(tdbToUtcMs(tdb))}, ${formatUtc(tdb).slice(11, 16)}`,
          ])}
        />
      </Chapter>
      <Chapter title="What else was going on">
        <MomentList
          moments={[
            ...[eclipses?.before, eclipses?.after]
              .filter((eclipse) => eclipse !== null && eclipse !== undefined)
              .map(eclipseEntry),
            ...events.map((event) => ({
              ...event,
              detail: `${localDay(simulation, event.tdb)}, ${apart(Math.round(Math.abs(event.tdb - born)), event.tdb > born)}. ${event.detail}`,
              go: () => event.go(simulation),
            })),
            ...showers.map(({ shower, rate }) => ({
              id: shower.id,
              title: `${shower.name}, shooting stars`,
              detail: `Up to about ${format.rough(rate)} an hour that night, in a usual year of today.`,
              go: () => visitShower(simulation, { shower, tdb: born }),
            })),
          ]}
        />
        <Craft simulation={simulation} />
        {model.at(born) && <p>That very moment, the shadow of the Moon was on the Earth.</p>}
      </Chapter>
    </>
  );
}

const apart = (days: number, later: boolean): string => {
  if (days === 0) return 'that very day';
  return `${whole(days)} ${days === 1 ? 'day' : 'days'} ${later ? 'later' : 'before'}`;
};

const [earthThen, craftThen] = [createState(), createState()];

/** Those of the spacecraft here that had been launched. */
function Craft({ simulation }: { simulation: Simulation }) {
  const { system, birthday } = simulation;
  const { born } = birthday.story;
  const flying = bodies.filter(
    ({ spacecraft }) => spacecraft && Date.parse(spacecraft.launched) < tdbToUtcMs(born),
  );
  if (flying.length === 0) {
    return <p>None of the spacecraft that are shown here had been launched yet.</p>;
  }
  const known = system.stateAt('earth', born, earthThen);
  return (
    <Facts
      title="Already in space"
      facts={flying.map(({ id, name, spacecraft }): Fact => {
        const near = bodyById(id)!.parent === 'earth';
        const placed = !near && known && system.stateAt(id, born, craftThen);
        return [
          name,
          placed
            ? `${au(distance(craftThen.position, earthThen.position))} away`
            : `since ${spacecraft!.launched.slice(0, 4)}`,
        ];
      })}
    />
  );
}

function Journeys({
  simulation,
  totals,
  now,
}: {
  simulation: Simulation;
  totals: PerJourney;
  now: number;
}) {
  const { life, birth } = simulation.birthday;
  const speeds = life.speedAt(now);
  const rows: readonly (readonly [JourneyId, title: string, against: string, more: Fact])[] = [
    [
      'turning',
      'Turning with the Earth',
      'the Earth’s axis',
      ['Times around the equator', whole(totals.turning / circleOf(0))],
    ],
    [
      'orbit',
      'Around the Sun',
      'the Sun',
      ['To the Moon and back', `${whole(totals.orbit / (2 * MOON_KM))} times`],
    ],
    [
      'galaxy',
      'Around the Milky Way',
      'its centre',
      ['Heading for', constellationAt(headingOf('galaxy'))],
    ],
    [
      'background',
      'Against the oldest light',
      'cosmic background',
      ['Heading for', constellationAt(headingOf('background'))],
    ],
  ];
  return (
    <Chapter title="How far you have come">
      {rows.map(([id, title, against, more]) => (
        <Facts
          key={id}
          title={title}
          facts={[
            ['Until now', km(totals[id])],
            ['At the moment', id === 'turning' ? perHour(speeds[id]) : format.speed(speeds[id])],
            ['Light needs', lightNeeds(totals[id])],
            more,
            ['Measured against', against],
          ]}
        />
      ))}
      <p>
        The numbers go up while you read. None of them is the true one, because nothing in space
        stands still, and so they are not added up.
      </p>
      <p className="muted">
        They count as if you had always stayed {birth.city ? `in ${birth.city.name}` : 'at home'}.
        Your own trips hardly matter: around the whole Earth is {km(circleOf(0))}, and the Earth
        takes you that far around the Sun in {Math.round(circleOf(0) / speeds.orbit / 60)} minutes.
      </p>
    </Chapter>
  );
}

/** Mean distance of the Moon, km: NASA Moon Fact Sheet. */
const MOON_KM = 384_400;

/** So many are listed at first. */
const FIRST = 20;

function Lifetime({ simulation, now }: { simulation: Simulation; now: number }) {
  const { born } = simulation.birthday.story;
  const [all, setAll] = useState(false);
  const events = eventsBetween(born, now);
  const shown = all ? events : highlights(events, FIRST);
  return (
    <Chapter title="Space in your lifetime">
      {events.length === 0 && <p>Nothing on the list yet. It has only just begun.</p>}
      <EventList simulation={simulation} events={shown} />
      {shown.length < events.length && (
        <div className="button-row">
          <button type="button" className="button" onClick={() => setAll(true)}>
            Show all {events.length}
          </button>
        </div>
      )}
      <p className="muted">
        Landings, flybys, launches and firsts. Pick one to see it here on its date, or how it is
        today.
      </p>
      <Sources
        sources={[...new Set(milestones.map(({ source }) => source))].concat(
          'Landings, flybys and dates from the list of events: on the cards of those places',
        )}
      />
    </Chapter>
  );
}

function EventList({
  simulation,
  events,
}: {
  simulation: Simulation;
  events: readonly SpaceEvent[];
}) {
  return (
    <MomentList
      moments={events.map((event) => ({
        ...{ id: event.id, title: event.title, aside: `age ${ageAt(simulation, event.tdb)}` },
        detail: `${day(tdbToUtcMs(event.tdb))}. ${event.detail}`,
        go: () => event.go(simulation),
      }))}
    />
  );
}

const THOUSAND = 1000;
const BILLION_SECONDS = 1e9 / SECONDS_PER_DAY;

function OtherAges({ simulation, now }: { simulation: Simulation; now: number }) {
  const { born } = simulation.birthday.story;
  const days = now - born;
  const round = (Math.floor(days / THOUSAND) + 1) * THOUSAND;
  const billions = Math.floor(days / BILLION_SECONDS) + 1;
  const found = birthdayStar(born, now);
  const place = found && starPlace(found.star.id);
  const ages: ReactNode = (
    <div className="text-facts">
      <FactList
        facts={agesElsewhere(born, now).map(({ id, age, next }): Fact => [
          bodyById(id)!.name,
          `${age.toFixed(age < 10 ? 2 : 1)} of its years. Next birthday on ${day(tdbToUtcMs(next))}.`,
        ])}
      />
    </div>
  );
  return (
    <Chapter title="Your age elsewhere">
      <p>A year is one lap around the Sun, and every planet takes its own time for it.</p>
      {ages}
      <Facts
        title="In other numbers"
        facts={[
          ['Days until now', whole(days)],
          [`Day ${whole(round)}`, day(tdbToUtcMs(born + round))],
          [`${billions} billion seconds`, day(tdbToUtcMs(born + billions * BILLION_SECONDS))],
        ]}
      />
      {found && place && (
        <>
          <p>
            Tonight’s light from {place.name} left it about when you were born:{' '}
            {found.lightYears.toFixed(1)} light-years away.
          </p>
          <div className="button-row">
            <button type="button" className="button" onClick={() => visitStar(simulation, place)}>
              Fly to {place.name}
            </button>
          </div>
        </>
      )}
    </Chapter>
  );
}

function Accuracy({ simulation }: { simulation: Simulation }) {
  const { story } = simulation.birthday;
  const shorter = 1 / shorteningOf(story);
  return (
    <Chapter title="What is real here">
      <p>
        Computed from JPL’s positions: where everything stood, the Moon and its phases, the
        eclipses, and every lap around the Sun with its changing speed.
      </p>
      <p>
        Measured: the speed against the oldest light, to better than one part in a thousand. The
        speed around the Milky Way is less certain. Published values differ by one or two parts in a
        hundred, and so does that distance.
      </p>
      <p>
        Simplified: for one life, the way around the Milky Way counts as a straight line. A lap
        takes more than 200 million years, so the bend is far too small to see.
      </p>
      <p>
        Drawn differently: around the Sun, the laps lie below each other so that they can be told
        apart. On the way through space, the way forward is drawn {format.rough(shorter)} times
        shorter than it is. At its true length, at the end, the laps disappear in a line. The Sun
        and the planets are drawn larger than they are, as elsewhere here.
      </p>
      <p>
        Local times follow the rules for time zones that your browser knows. For dates before 1970
        they can miss local exceptions. The place is that of the city, not of your home.
      </p>
      <Sources
        sources={[
          'Positions: JPL DE440, Park et al. 2021, AJ 161, 105',
          'Constellations: Roman 1987, PASP 99, 695, with the borders of Delporte 1930',
          'Speed around the Milky Way: GRAVITY Collaboration 2021; Reid & Brunthaler 2020, as listed in arXiv 2411.12800',
          'Speed against the oldest light: Planck Collaboration 2020, A&A 641, A1',
          'Turning of the Earth: IERS Conventions 2010',
          'Years of the planets, size of the Earth, distance of the Moon: NASA Planetary Fact Sheets',
          'New and full Moon: Meeus 1998, Astronomical Algorithms',
          'Cities, their places and time zones: GeoNames, CC BY 4.0',
        ]}
      />
    </Chapter>
  );
}
