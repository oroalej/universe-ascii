import { useMemo } from 'react';
import { visitApophis } from '@/app/actions.ts';
import { sceneryAt } from '@/app/apophis.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { magnitudeFrom } from '@/core/apophis/brightness.ts';
import { CITIES, EYE, nightOver } from '@/core/apophis/cities.ts';
import { apexAt, RAMSES_KM } from '@/core/apophis/escorts.ts';
import { EARTH_KM, FLYBY, MOON_KM, passing, TV_SATELLITES_KM } from '@/core/apophis/flyby.ts';
import { CAPTURE_KM, FINDINGS, findingAt } from '@/core/apophis/scare.ts';
import { apophisStepAt } from '@/core/apophis/steps.ts';
import { apophisStory, type ApophisStageId } from '@/core/apophis/story.ts';
import { civilAt } from '@/core/birthday/localTime.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { TumblingRotation } from '@/core/bodies/types.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { cross, distance, dot, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { subPoint } from '@/core/orientation/index.ts';
import { tumblingOf } from '@/core/orientation/tumbling.ts';
import { formatUtc, tdbToUtcMs } from '@/core/time/index.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

const earth = bodyById('earth')!;
const rock = bodyById('apophis')!;
const tumble = () => tumblingOf(rock.rotation as TumblingRotation);

/** Within so many days of the closest approach, the hour matters. */
const HOURLY = 5;
const two = (value: number): string => String(value).padStart(2, '0');
const clock = (tdb: number): string => formatUtc(tdb).slice(11, 16);

/** What the time bar shows: when it is, or in the scare of 2004, when that was known. */
export function apophisMoment({ apophis }: Simulation): string {
  const { stage, since } = apophis.place;
  if (stage.id === 'scare') return `Known ${findingAt(since).date}`;
  const { tdb, days } = apophis;
  return Math.abs(days) < HOURLY ? `${format.date(tdb)}, ${clock(tdb)} UTC` : format.date(tdb);
}

/** What just happened, above the time bar. */
export function ApophisStepLine({ seconds }: { seconds: number }) {
  const { title, text } = apophisStepAt(seconds);
  return (
    <p className="scrubber-step">
      <b>{title}.</b> {text}
    </p>
  );
}

const whole = (value: number, step = 1): string =>
  (Math.round(value / step) * step).toLocaleString('en-US');
/** Rounded so that the last digits do not flicker: to 10 km close to the Earth, to 1,000 km far away. */
const km = (value: number): string => {
  if (value > 0.02 * AU_KM) return `${(value / AU_KM).toFixed(2)} au`;
  return `${whole(value, value < 200_000 ? 10 : 1000)} km`;
};
const hours = (days: number): string => `${(days * 24).toFixed(1)} hours`;
const side = (value: number, [plus, minus]: readonly [string, string]): string =>
  `${Math.abs(Math.round(value))}° ${value < 0 ? minus : plus}`;

/** Everything about its way past the Earth at the moment that is shown, or null without positions. */
function passage(simulation: Simulation) {
  const { snapshot } = simulation;
  const [own, home, sun, moon] = ['apophis', 'earth', 'sun', 'moon'].map((id) => snapshot.get(id));
  if (!own || !home || !sun || !moon) return null;
  const from = (a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => sub([0, 0, 0], a, b);
  const place = from(own.position, home.position);
  const motion = from(own.velocity, home.velocity);
  const away = length(place);
  const probe = apexAt(snapshot.tdb);
  return {
    away,
    height: away - EARTH_KM,
    speed: length(motion),
    fromSun: distance(own.position, sun.position),
    aroundSun: length(from(own.velocity, sun.velocity)),
    toMoon: distance(own.position, moon.position),
    /** Degrees an hour across the sky, from the middle of the Earth. */
    across: (length(cross([0, 0, 0], place, motion)) / away ** 2 / DEG) * 3600,
    below: subPoint(earth.rotation!, snapshot.tdb, place),
    magnitude: magnitudeFrom(own.position, sun.position, home.position),
    /** Below the plane of the equator if negative, km. */
    north: place[2],
    probe: probe && length(probe) - EARTH_KM,
    /** How wide the Earth and the Sun look from there, degrees. */
    earthWide: (2 * Math.asin(EARTH_KM / away)) / DEG,
    /** The share of its lit half that we see. */
    lit: (1 + lean(own.position, sun.position, home.position)) / 2,
  };
}

/** Cosine of the angle at a body between the ways to the Sun and to the eye. */
function lean(body: Readonly<Vec3>, sun: Readonly<Vec3>, eye: Readonly<Vec3>): number {
  const [a, b] = [sun, eye].map((place) => sub([0, 0, 0], place, body));
  return dot(a, b) / (length(a) * length(b));
}

/** A star, or something else that is as bright. Magnitudes: SIMBAD, and a horizon free of haze. */
function brightness(magnitude: number): string {
  const seen =
    magnitude > 10
      ? 'telescopes only'
      : magnitude > EYE
        ? 'binoculars needed'
        : 'visible to the eye';
  return `magnitude ${magnitude.toFixed(1)}, ${seen}`;
}

const spinFacts = (after: boolean): Fact[] => {
  const spin = tumble();
  const { swingDays, spinDays } = (after && spin.after) || spin.before;
  return [
    ['One swing', hours(swingDays)],
    ['One roll', hours(spinDays)],
  ];
};

function liveFacts(simulation: Simulation): Fact[] {
  const { stage, since } = simulation.apophis.place;
  const { snapshot } = simulation;
  const now = passage(simulation);
  const id: ApophisStageId = stage.id;
  if (id === 'scare') {
    const { oneIn, level } = findingAt(since);
    return [
      ['Hits in 2029', oneIn ? `1 of ${whole(oneIn)} paths` : 'none'],
      ['Chance', oneIn ? `${Number((100 / oneIn).toPrecision(2))}%` : '0'],
      ['Scale of danger', `level ${level} of 10`],
      ['Red circle', `${whole(2 * CAPTURE_KM, 100)} km wide`],
    ];
  }
  if (!now) return [];
  const height: Fact = ['Above the ground', km(now.height)];
  const light: Fact = ['Brightness', brightness(now.magnitude)];
  const below: Fact = [
    'Right below it',
    `${side(now.below.lat, ['N', 'S'])}, ${side(now.below.lon, ['E', 'W'])}`,
  ];
  const speed: Fact = ['Past the Earth', format.speed(Number(now.speed.toFixed(1)))];
  switch (id) {
    case 'rock':
      return [
        ['Size', '420 m, longest side about 560 m'],
        ...spinFacts(false),
        ['From the Earth', km(now.away)],
      ];
    case 'chase':
    case 'orbit':
      return [
        ['From the Sun', km(now.fromSun)],
        ['Around the Sun', format.speed(Number(now.aroundSun.toFixed(1)))],
        ['From the Earth', km(now.away)],
        ['Its year', id === 'chase' ? '324 days' : '423 days, 324 before'],
      ];
    case 'escort':
      return [
        ['Ramses', `${RAMSES_KM} km from Apophis`],
        ['From the Earth', km(now.away)],
        ['Earth looks', `${now.earthWide.toFixed(1)}° wide from there`],
        speed,
      ];
    case 'moon':
      return [
        ['From the Earth', km(now.away)],
        ['Compared', `${(now.away / MOON_KM).toFixed(2)} times as far as the Moon`],
        light,
        now.probe !== null && ['OSIRIS-APEX', `${km(now.probe)} above the ground`],
      ];
    case 'night':
      return [height, light, below, ['Across the sky', `${now.across.toFixed(0)}° an hour`]];
    case 'ring':
      return [
        height,
        ['TV satellites', `${whole(TV_SATELLITES_KM - 6378)} km above the ground`],
        [
          'Off their plane',
          `${whole(Math.abs(now.north), 100)} km ${now.north < 0 ? 'south' : 'north'}`,
        ],
        light,
      ];
    case 'closest':
      return [height, speed, below, ['Across the sky', `${now.across.toFixed(0)}° an hour`], light];
    case 'shaken': {
      const { before, after } = tumble();
      const tilt = after && Math.acos(Math.min(1, dot(before.pole, after.pole))) / DEG;
      return [
        ['One swing', `${hours(after!.swingDays)}, was ${(before.swingDays * 24).toFixed(1)}`],
        ['One roll', `${hours(after!.spinDays)}, was ${(before.spinDays * 24).toFixed(1)}`],
        tilt !== null && ['Axis tilted by', `${tilt.toFixed(1)}°`],
        height,
      ];
    }
    case 'bent':
      return [
        ['From the Earth', km(now.away)],
        ['From the Moon', km(now.toMoon)],
        ['Way bent by', `${(passing.bend / DEG).toFixed(1)}°`],
        speed,
      ];
    case 'after':
      return [
        ['From the Earth', km(now.away)],
        ['Around the Sun', format.speed(Number(now.aroundSun.toFixed(1)))],
        ['Since the flyby', format.roughDuration(snapshot.tdb - FLYBY.closest)],
      ];
  }
}

/** Goes to a moment of the flyby, in days from the closest approach. */
function visitMoment(simulation: Simulation, days: number): void {
  const seconds = apophisStory.secondsAt(days);
  const { id } = apophisStory.at(seconds).stage;
  visitApophis(simulation, id, seconds - apophisStory.startOf(id));
}

/** The card of the story of Apophis. */
export function ApophisInspector() {
  const simulation = useLive();
  const { stage } = simulation.apophis.place;
  return (
    <Card title="Apophis in 2029" kind="An asteroid passes closer than TV satellites">
      <h3>{stage.name}</h3>
      <p>{stage.text}</p>
      <FactList facts={liveFacts(simulation)} />
      <Chapter title="The day, hour by hour">
        <TheDay />
      </Chapter>
      <Chapter title="Who can see it">
        <Watchers />
      </Chapter>
      <Chapter title="How the danger went away">
        <TheScare />
      </Chapter>
      <Chapter title="Who goes there">
        <Visitors />
      </Chapter>
      <Chapter title="The rock">
        <TheRock />
      </Chapter>
      <Chapter title="Stages">
        <MomentList
          moments={apophisStory.stages.map(({ id, name, start }) => ({
            ...{ id, title: name, current: id === stage.id },
            detail:
              id === 'scare' ? 'December 2004 to March 2021' : format.date(FLYBY.closest + start),
            go: () => visitApophis(simulation, id),
          }))}
        />
      </Chapter>
      <Chapter title="What is real here">
        <WhatIsReal />
      </Chapter>
    </Card>
  );
}

/** The time zone of this computer. */
const HERE = new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
/** "05:46 on the 14th" */
function onClock(tdb: number, zone: string): { day: number; time: string } {
  const { day, hour, minute } = civilAt(tdbToUtcMs(tdb), zone);
  return { day, time: `${two(hour)}:${two(minute)}` };
}
const ordinal = (day: number): string =>
  `${day}${['th', 'st', 'nd', 'rd'][day % 10 > 3 || day === 11 || day === 12 || day === 13 ? 0 : day % 10]}`;

/** Hours from the closest approach. */
const HOURS: readonly { id: string; hours: number; title: string; detail: string }[] = [
  {
    ...{ id: 'moon', hours: -17.15, title: 'Closer than the Moon' },
    detail: 'Its distance falls below 384,400 km.',
  },
  {
    ...{ id: 'eye', hours: -10.9, title: 'Bright enough for the eye' },
    detail: 'Magnitude 6, for the middle of the Earth. Eastern Australia is in the dark by then.',
  },
  {
    ...{ id: 'plane', hours: -1.55, title: 'Through the plane of the equator' },
    detail: '53,100 km from the middle of the Earth, outside the ring of TV satellites.',
  },
  {
    ...{ id: 'in', hours: -0.76, title: 'Closer than TV satellites' },
    detail: 'For 90 minutes. It is far north of their ring by then.',
  },
  {
    ...{ id: 'closest', hours: 0, title: 'The closest point' },
    detail: '31,600 km above the Atlantic, at 7.4 km/s.',
  },
  {
    ...{ id: 'out', hours: 0.76, title: 'Farther than TV satellites' },
    detail: 'Over the United States, still in daylight there. It gets faint fast.',
  },
  {
    ...{ id: 'bent', hours: 16.77, title: 'Past the Moon' },
    detail: '96,000 km from it.',
  },
];

function TheDay() {
  const simulation = useLive();
  const { days } = simulation.apophis;
  const current = HOURS.findLast((moment) => moment.hours <= days * 24 + 1e-3)?.id;
  return (
    <>
      <LightChart />
      <p>
        Times on your clock, for the 13th and 14th of April 2029
        {HERE === 'UTC' ? '' : ` in ${HERE.split('/').pop()!.replaceAll('_', ' ')}`}:
      </p>
      <MomentList
        moments={HOURS.map((moment) => {
          const { day, time } = onClock(FLYBY.closest + moment.hours / 24, HERE);
          return {
            ...{ id: moment.id, title: moment.title, detail: moment.detail },
            aside: `${time} on the ${ordinal(day)}`,
            current: moment.id === current && Math.abs(days) < 2,
            go: () => visitMoment(simulation, moment.hours / 24),
          };
        })}
      />
    </>
  );
}

const CHART = { width: 280, height: 134, top: 10, base: 104 } as const;
const SPAN = { from: -18, to: 3 } as const;
/** Magnitudes at the bottom and at the top of the chart. */
const LIGHT = { faint: 9, bright: 2.5 } as const;
const across = (hour: number): number => ((hour - SPAN.from) / (SPAN.to - SPAN.from)) * CHART.width;
const up = (magnitude: number): number =>
  CHART.top +
  ((magnitude - LIGHT.bright) / (LIGHT.faint - LIGHT.bright)) * (CHART.base - CHART.top);

/** How bright it gets, from the middle of the Earth. */
function LightChart() {
  const simulation = useLive();
  const loaded = simulation.store.hasPlanets(FLYBY.closest);
  const curve = useMemo(() => {
    if (!loaded) return '';
    const points: string[] = [];
    for (let hour = SPAN.from; hour <= SPAN.to; hour += 0.25) {
      const scenery = sceneryAt(simulation, FLYBY.closest + hour / 24);
      if (!scenery) continue;
      const magnitude = magnitudeFrom([0, 0, 0], scenery.sun, scenery.earth);
      if (magnitude > LIGHT.faint) continue;
      points.push(`${across(hour).toFixed(1)},${up(magnitude).toFixed(1)}`);
    }
    return points.join(' ');
  }, [simulation, loaded]);
  const now = simulation.apophis.days * 24;
  return (
    <>
      <svg
        className="wave-chart tide-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="Its brightness rises for a day from magnitude 7 to 3.1, an hour before the closest point, and then drops within two hours."
      >
        <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
        <line className="tide-limit" x1="0" x2={CHART.width} y1={up(EYE)} y2={up(EYE)} />
        <text x="0" y={up(EYE) - 9}>
          visible to the eye
        </text>
        <polyline points={curve} />
        {now > SPAN.from && now < SPAN.to && (
          <line
            className="wave-now"
            x1={across(now)}
            x2={across(now)}
            y1={CHART.top}
            y2={CHART.base}
          />
        )}
        {[-18, -12, -6, 0].map((hour) => (
          <text
            key={hour}
            x={across(hour)}
            y={CHART.base + 14}
            textAnchor={hour === SPAN.from ? 'start' : 'middle'}
          >
            {hour === 0 ? 'closest' : hour === SPAN.from ? '18 h before' : `${-hour} h`}
          </text>
        ))}
      </svg>
      <p className="muted">
        How bright it looks, from magnitude 9 to 2.5. It is brightest an hour before the closest
        point. After that, we see its night side.
      </p>
    </>
  );
}

/** What can be seen from some cities, worked out once. */
let nights: { name: string; zone: string; night: ReturnType<typeof nightOver> }[] | null = null;
function nightsOf(simulation: Simulation): NonNullable<typeof nights> {
  if (nights) return nights;
  const found = CITIES.map((city) => ({
    ...{ name: city.name, zone: city.zone },
    night: nightOver(city, (tdb) => {
      const scenery = sceneryAt(simulation, tdb);
      if (!scenery) return null;
      const { earth: home, sun } = scenery;
      return { apophis: scale([0, 0, 0], home, -1), sun: sub([0, 0, 0], sun, home) };
    }),
  }));
  // Without positions for that day, it tries again.
  if (found.some(({ night }) => night)) nights = found;
  return found;
}

function Watchers() {
  const simulation = useLive();
  return (
    <>
      <p>
        In the night from 13 to 14 April 2029, in clear air and with the eye alone. Times are on the
        clocks of each city.
      </p>
      <table className="fall-table">
        <thead>
          <tr>
            <th scope="col">City</th>
            <th scope="col">Visible</th>
            <th scope="col">Brightest</th>
          </tr>
        </thead>
        <tbody>
          {nightsOf(simulation).map(({ name, zone, night }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>
                {night
                  ? `${onClock(night.from, zone).time}–${onClock(night.to, zone).time}`
                  : 'not at all'}
              </td>
              <td>
                {night && (
                  <>
                    {onClock(night.best, zone).time}, {Math.round(night.altitude)}° up
                    <br />
                    magnitude {night.magnitude.toFixed(1)}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        Computed here from its path. It counts as visible from magnitude 6 on, 10° above the
        horizon, once the Sun is 6° below it. City lights hide it until it gets brighter. In the
        Americas it is day when it passes.
      </p>
    </>
  );
}

const ODDS = FINDINGS.slice(0, 5);
const MOST = 1 / 37;
function TheScare() {
  const simulation = useLive();
  const { stage, since } = simulation.apophis.place;
  const now = stage.id === 'scare' ? findingAt(since) : null;
  const step = CHART.width / ODDS.length;
  return (
    <>
      <svg
        className="wave-chart tide-chart apophis-odds"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="The chance of an impact in 2029 rose from 1 in 5,000 to 1 in 37 within a week, and then fell to nothing."
      >
        <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
        {ODDS.map(({ date, oneIn }, i) => {
          const height = oneIn ? Math.max(1, (76 * (1 / oneIn)) / MOST) : 0;
          return (
            <g key={date}>
              <rect
                x={i * step + 8}
                y={CHART.base - height}
                width={step - 16}
                height={height}
                className={now === ODDS[i] ? 'is-now' : undefined}
              />
              <text
                x={i === 0 ? 0 : (i + 0.5) * step}
                y={CHART.base - height - 5}
                textAnchor={i === 0 ? 'start' : 'middle'}
              >
                {oneIn ? `1 in ${whole(oneIn)}` : 'none'}
              </text>
              <text x={(i + 0.5) * step} y={CHART.base + 14} textAnchor="middle">
                {i === 4 ? 'later' : date.split(' ')[1]}
              </text>
            </g>
          );
        })}
        <text x="0" y={CHART.base + 28}>
          December 2004
        </text>
      </svg>
      <MomentList
        moments={FINDINGS.map((finding) => ({
          ...{ id: finding.date, title: finding.title, current: finding === now },
          detail: `${format.capitalised(finding.date)}. ${finding.text}`,
          go: () => visitApophis(simulation, 'scare', finding.at),
        }))}
      />
      <p>
        The odds rose although it was never going to hit. Each new measurement shrank the band of
        possible paths, and as long as the Earth lay inside it, a larger share of what was left hit
        us. That is what normally happens before a danger is ruled out.
      </p>
      <p>
        The red circle is more than twice as wide as the Earth. Whatever is aimed into it, our
        gravity pulls in.
      </p>
      <p>
        The flyby could also have sent it back to us. A return in 2036 was ruled out in 2013, and
        one in 2068 in 2021.
      </p>
    </>
  );
}

function Visitors() {
  return (
    <>
      <h4>Ramses, ESA</h4>
      <FactList
        facts={[
          ['Decided', 'November 2025'],
          ['Launch', '24 April to 11 May 2028, on an H3 from Japan'],
          ['Arrives', 'February 2029'],
          ['Flyby', `${RAMSES_KM} km away, a picture a minute`],
          ['Brings', 'two CubeSats'],
        ]}
      />
      <h4>OSIRIS-APEX, NASA</h4>
      <FactList
        facts={[
          ['Launched', '2016, as OSIRIS-REx'],
          ['Until 2023', 'brought rubble of Bennu home'],
          ['Flyby', '1,150 km up, 80 minutes later'],
          ['Stays', '18 months'],
          ['In the end', 'blows rubble off the ground'],
        ]}
      />
      <p>
        Of the CubeSats, Farinella is to look inside with radar, and Don Quijote is to land with a
        seismometer. Together, the probes show what a close pass does to an asteroid: Ramses sees it
        before, during and after, OSIRIS-APEX for long after. All of this is what is planned as of
        December 2026.
      </p>
    </>
  );
}

function TheRock() {
  return (
    <>
      <FactList
        facts={[
          ['Size', '420 m, give or take 14 m'],
          ['Longest side', 'about 560 m'],
          ['Kind', 'stony, like LL chondrites'],
          ['Family', 'probably Flora'],
          ['Mass', 'not measured yet'],
          ...spinFacts(false),
        ]}
      />
      <p>
        Older texts give 340 m, from radar in 2012 and 2013, or 375 m. In 2021 it passed in front of
        four stars. How long each one was hidden gave its width, and its size came out larger.
      </p>
      <p>
        Its name is the Greek one of Apep, the snake of Egyptian myths that attacks the Sun on its
        way through the night. Roy Tucker, David Tholen and Fabrizio Bernardi found it on 19 June
        2004.
      </p>
      <p>One this large comes so close to the Earth about once in 4,700 years.</p>
    </>
  );
}

function WhatIsReal() {
  const { before, after } = tumble();
  return (
    <>
      <p>
        Measured: its path, which JPL knows to about 3 km for the flyby, its size, its turning
        before the flyby, and the odds of 2004 and 2005 as they were published.
      </p>
      <p>
        Computed: how bright it looks and who can see it, from its path and its known brightness.
        How the Earth changes its turning, from its shape and the pull of the Earth: one swing takes{' '}
        {hours(after!.swingDays)} after it and {hours(before.swingDays)} before. The study of 2026
        that gave the shape expects 24.5 to 27.5 hours, because nobody knows exactly how it is
        turned on that day.
      </p>
      <p>
        A model: its shape. It was worked out from how its light changes as it turns, which shows no
        hollows. Radar hints at two lumps that touch. Boulders, craters and colours are made up,
        like those that spacecraft saw on the similar asteroid Itokawa.
      </p>
      <p>
        Chosen: the 5,000 lines of the scare. Only the odds were published for the first days, so
        where the band of paths lies and how wide it is was set to match them. The lines stay
        straight far from the Earth, where the real ones curve around the Sun.
      </p>
      <p>
        Planned: both probes. Where exactly Ramses hovers and where OSIRIS-APEX comes down is not
        published, so both places are examples. Their models are simplified. The path of OSIRIS-APEX
        past the Earth is the one that was planned in September 2025.
      </p>
      <p>
        Shown differently: lines and names are only there to explain. Points of light are drawn
        larger than they would look. Time slows down close to the Earth, and the time bar says how
        fast it goes.
      </p>
      <Sources
        sources={[
          'Path, distance, speed: JPL Horizons, orbit 220, checked against 20 of its positions',
          'Planned path of OSIRIS-APEX: JPL Horizons, target -64, solution of 18 September 2025',
          'Size, kind of rock, family, once in 4,700 years: Brož et al. 2026, A&A 708, A162',
          'Shape, turning, how the flyby changes it: Ďurech et al. 2026, A&A 709, A278; DAMIT database, CC BY 4.0',
          'Radar size and two lumps: Brozović et al. 2018, Icarus 300, 115',
          'When its turning changes: Benson et al. 2023, Icarus 390, 115324; quakes: Ballouz et al. 2024, arXiv 2406.04864',
          'Odds, Torino scale, radar of 2005: Chesley 2006, IAU Symposium 229, 215; NASA/JPL CNEOS news of December 2004 and February 2005',
          'No impact for 100 years, 2036 and 2068: NASA/JPL, 25 March 2021 and 10 January 2013',
          'Speed across the sky, how it was to be seen: NASA/JPL, 29 April 2019',
          'Ramses: ESA, 16 July 2024 and 10 February 2026; University of Bern, mission overview, December 2025',
          'OSIRIS-APEX: NASA and University of Arizona; planned stay and thrusters: DellaGiustina et al. 2023, Planetary Science Journal 4, 198',
          'Brightness: H, G system of the IAU, Bowell et al. 1989, with 19.09 and 0.24 from JPL',
          'Places and time zones of cities: GeoNames, CC BY 4.0. Eiffel Tower: Société d’Exploitation de la Tour Eiffel',
        ]}
      />
    </>
  );
}
