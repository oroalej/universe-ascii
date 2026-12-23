import type { ReactNode } from 'react';
import { visitTide } from '@/app/actions.ts';
import type { PlaceView } from '@/app/placeViews.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { length } from '@/core/math/vec3.ts';
import { type TideStory, tideStories } from '@/core/tides/index.ts';
import {
  BROKEN,
  distanceAfter,
  lapHours,
  MARS,
  PHOBOS,
  phobosAt,
  ringAt,
  SINKING_CM,
  stretch,
  YEARS_LEFT,
} from '@/core/tides/tornMoon.ts';
import {
  BROKEN_UP,
  burstAt,
  BURSTS,
  cloudRadius,
  EVENT,
  GRAVITATIONAL_KM,
  lightAt,
  returned,
  returning,
  STAR_KM,
  starPlaceAt,
  starPull,
  SUN_POWER,
  TORN,
  warmthAt,
} from '@/core/tides/tornStar.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

/** Within so many days of the end of Phobos, time is told from there and not from today. */
const NEAR_THE_END = 40_000;
/** A story that starts this close to today starts today, years. */
const TODAY = 60_000;
/** Half a minute, in days. */
const A_MOMENT = 0.5 / 1440;

/** When it is, told as suits the story: "2.4 hours after its closest approach", "in 12 million years". */
export function tideMoment({ id }: TideStory, days: number): string {
  const years = days / DAYS_PER_JULIAN_YEAR;
  if (id === 'moon' && days < -NEAR_THE_END) {
    const ahead = YEARS_LEFT + years;
    return ahead < TODAY ? 'today' : `in ${format.longTime(ahead)}`;
  }
  const what = id === 'star' ? 'closest approach' : 'it breaks up';
  if (Math.abs(days) < A_MOMENT) return `${id === 'star' ? 'at' : 'as'} ${what}`;
  const since = `${format.longTime(years)} ${days < 0 ? 'before' : 'after'}`;
  return `${since} ${what}`;
}

/** One for each story, as the views of one card. */
const TIDE_VIEWS: readonly PlaceView[] = Object.values(tideStories).map(({ id, name }) => ({
  id,
  label: name,
  go: (simulation) => visitTide(simulation, id),
}));

const millionKm = (km: number): string =>
  km < 0.5 * AU_KM ? `${format.rough(km / 1e6)} million km` : `${format.rough(km / AU_KM)} au`;
const percent = (share: number): string => `${Math.round(share * 100)}%`;
const atLeastOne = (share: number): string => (share < 0.01 ? 'under 1%' : percent(share));

/** The light is followed for this many days in the paper. */
const LIGHT_FOLLOWED = 180;

function starFacts(days: number): Fact[] {
  const seen = format.date(BROKEN_UP + days);
  if (days < 1) {
    const away = length(starPlaceAt(days));
    return [
      ['Distance to the hole', millionKm(away)],
      ['Difference in pull', `${atLeastOne(starPull(days))} of the star’s own gravity`],
      ['Black disc', `${format.rough((2 * Math.sqrt(27) * GRAVITATIONAL_KM) / 1e6)} million km`],
      ['Star', `${format.rough((2 * STAR_KM) / 1e6)} million km wide`],
      ['Reached the Earth', seen],
    ];
  }
  const shines = days < LIGHT_FOLLOWED;
  return [
    ['Gas that came back', `${returned(days).toFixed(2)} Suns`],
    shines && ['Light', `${format.magnitude(lightAt(days) / SUN_POWER)} Suns`],
    shines && ['Warmth', `${format.magnitude(warmthAt(days))} K`],
    shines && ['Glowing cloud', `${format.rough((2 * cloudRadius(days)) / AU_KM)} au wide`],
    days > BURSTS.seen[0] - 2 && ['Burst', burstAt(days) > 0.2 ? 'now' : 'waiting for the next'],
    ['Reached the Earth', seen],
  ];
}

function moonFacts(days: number): Fact[] {
  if (days > BROKEN.endDays) {
    const { inner, outer } = ringAt(days);
    const [low, high] = days < 40 ? BROKEN.most : [inner, outer];
    return [
      ['Ring', `${format.rough(low)} to ${format.rough(high)} km from the middle of Mars`],
      ['One lap', `${format.rough(lapHours(low))} to ${format.rough(lapHours(high))} hours`],
      ['Lowest rubble', `${format.rough(low - MARS.radius)} km above the ground`],
    ];
  }
  const away = phobosAt(Math.min(0, days));
  const years = YEARS_LEFT + days / DAYS_PER_JULIAN_YEAR;
  const sinking = (distanceAfter(years) - distanceAfter(years + 1000)) * 100;
  return [
    ['Above the ground', `${format.rough(away - MARS.radius)} km`],
    ['From the middle', `${(away / MARS.radius).toFixed(2)} radii of Mars`],
    ['One lap', `${lapHours(away).toFixed(1)} hours`],
    ['Sinks by', `${format.rough(sinking)} cm a year`],
    ['Pulled apart', `${stretch(away).toFixed(1)} times as hard as today`],
  ];
}

interface Notes {
  kind: string;
  /** Chapters of its own. */
  more: ReactNode;
  real: ReactNode;
  sources: readonly string[];
}

const NOTES: Readonly<Record<TideStory['id'], Notes>> = {
  star: {
    kind: 'AT2019qiz, in a spiral galaxy in Eridanus',
    more: (
      <>
        <Chapter title="What was measured">
          <FactList
            facts={[
              ['Found', 'September 2019'],
              ['Brightest', '8 October 2019'],
              ['Distance', 'about 215 million light-years'],
              ['Star', `about ${EVENT.star} Suns`],
              ['Black hole', `about ${format.magnitude(EVENT.hole)} Suns`],
              ['Greatest light', `${format.magnitude(EVENT.peakPower / SUN_POWER)} Suns`],
              ['Fastest gas', `${format.magnitude(EVENT.wind)} km/s`],
            ]}
          />
          <p>
            Telescopes followed it for half a year. It was close and found early, so for the first
            time astronomers saw the cloud of gas grow around the black hole while the light rose.
          </p>
          <p>
            The mass of the hole is uncertain: other ways to weigh it give 0.6 to 3.3 million Suns.
            So is the loss of the star: the team wrote of about half, and the fit used here of about
            three quarters.
          </p>
        </Chapter>
        <Chapter title="Gas and light">
          <LightChart />
        </Chapter>
      </>
    ),
    real: (
      <>
        <p>
          Measured: the light, its warmth, how fast the cloud grew, and the bursts. The masses and
          how close the star came follow from a fit to that light.
        </p>
        <p>
          Computed: the star as {format.magnitude(TORN.grains)} pieces of gas that pull on each
          other, press on each other, and fall around the hole. It lost {percent(TORN.torn)} of its
          gas. {percent(TORN.escapes)} of the star escapes, at typically{' '}
          {format.magnitude(TORN.typical)} km/s, and {percent(TORN.returns)} comes back, the first
          of it after {Math.round(TORN.firstBack)} days. The hole does not spin here. Whether it
          really does is not known.
        </p>
        <p>
          They do not quite agree. The computed star loses more than the {percent(EVENT.torn)} of
          the fit: it passes so close to the point where nothing of it would be left that small
          differences matter. And most of its gas comes back after about {Math.round(TORN.peakBack)}{' '}
          days, but the light was greatest after about {Math.round(EVENT.peak)}.
        </p>
        <p>
          A sketch: how the gas gathers into a disc, how the disc grows, the patterns in the gas and
          the cloud, and what the bursts look like and what causes them. Astronomers still study how
          all of this works. The cloud is drawn much clearer than it was, or it would hide the disc.
        </p>
        <p>
          Chosen: the colours. Gas from deep inside the star is drawn whiter and gas from its
          surface redder. The bursts are X-rays, which eyes cannot see. What is left of the star is
          marked by a point of light that is larger than the star would look. The orbit lies as it
          suits the view, and the sky behind it is our own. Time slows down where a lot happens. The
          time bar says how fast it goes.
        </p>
      </>
    ),
    sources: [
      'Light, masses and the fit: Nicholl et al. 2020, MNRAS 499, 482',
      'Distance, loss of about half: ESO press release eso2018, 12 October 2020',
      'Bursts and the size of the disc: Nicholl et al. 2024, Nature 634, 804',
      'How much a star loses, and what comes back: Guillochon & Ramirez-Ruiz 2013, ApJ 767, 25',
      'Size of the star: Tout et al. 1996, MNRAS 281, 257',
      'Einstein’s turning orbits: Nelson & Papaloizou 2000, MNRAS 315, 570',
      'How the streams meet and form a disc: Bonnerot, Lu & Hopkins 2021, MNRAS 504, 4885',
    ],
  },
  moon: {
    kind: 'Phobos, the larger moon of Mars',
    more: (
      <>
        <Chapter title="How it sinks">
          <SinkingChart />
          <p>
            Phobos goes around faster than Mars turns. The bulge that it raises in the ground lags
            behind it and pulls it back, so it loses height: about {format.rough(SINKING_CM)} cm a
            year, as measured from its orbit. The closer it is, the faster it sinks.
          </p>
        </Chapter>
        <Chapter title="It happened elsewhere">
          <p>
            <strong>Shoemaker-Levy 9:</strong> this comet passed Jupiter inside the limit in July
            1992 and broke into at least 21 pieces. They hit Jupiter in July 1994.
          </p>
          <p>
            <strong>Saturn:</strong> its rings may be what is left of a moon that came too close
            about 160 million years ago. The team that proposed it named the moon Chrysalis.
          </p>
          <p>
            <strong>Mars itself:</strong> Phobos may be made of an earlier ring. In one model, rings
            and moons of Mars have taken turns for billions of years.
          </p>
        </Chapter>
      </>
    ),
    real: (
      <>
        <p>
          Measured: the orbit of Phobos, how fast it sinks, its size, shape and mass. When it ends
          is less certain: studies say in 20 to 40 million years. It takes{' '}
          {format.rough(YEARS_LEFT / 1e6)} million here, if Mars always gives way to the tide as
          easily as today.
        </p>
        <p>
          Computed: Phobos as {format.magnitude(BROKEN.grains)} loose boulders of{' '}
          {format.rough(2 * BROKEN.smallest * 1000)} to {format.rough(2 * BROKEN.largest * 1000)}{' '}
          metres that pull on each other, touch, and rub. Half of it was gone at{' '}
          {(BROKEN.breaksAt / MARS.radius).toFixed(2)} radii of Mars. A finer computation by Agrusa
          and Michel gave about 2.09. To make this possible to compute, Phobos comes closer by tens
          of kilometres on each lap here. In reality that takes over 100,000 years.
        </p>
        <p>
          Assumed: that nothing glues the rubble together. If it is stronger inside, it holds out
          longer and larger pieces hit Mars. How tightly it is bound is one of the things that
          visiting spacecraft may find out.
        </p>
        <p>
          A sketch: the gravel between the boulders, the bands of the ring, how it widens, and how
          it rains down. The falling rubble glows brighter here than it may in reality, and the ring
          is drawn lighter than the dark ground of Phobos, or it would hardly be seen. Published
          estimates say it lasts 1 to 100 million years.
        </p>
        <p>
          Shown slower: the laps around Mars. One takes {lapHours(BROKEN.breaksAt).toFixed(1)} hours
          when Phobos breaks up, and would be a blur. How the pieces move against each other is not
          changed. Mars is drawn as it looks today.
        </p>
      </>
    ),
    sources: [
      'Break-up of a loose Phobos: Agrusa & Michel 2026, arXiv 2602.21912',
      'Time left, life and density of the ring: Black & Mittal 2015, Nature Geoscience 8, 913',
      'Rubble that drops like meteors: University of California, Berkeley, on ScienceDaily, 24 November 2015',
      'Orbit and how it changes: Jacobson & Lainey 2014, Planet. Space Sci. 102, 35; Lainey et al. 2021, arXiv 2009.06482',
      'Rings and moons that take turns: Hesselbrock & Minton 2017, Nature Geoscience 10, 266',
      'Shoemaker-Levy 9: NASA NSSDC, Comet Shoemaker-Levy 9 Collision with Jupiter',
      'Chrysalis: Wisdom et al. 2022, Science 377, 1285',
    ],
  },
};

/** What is torn apart in the story, what is known about it, and what is computed or a sketch. */
export function TideInspector() {
  const simulation = useLive();
  const { story, moment } = simulation.tides;
  const { id, title, stages, stageStarts } = story;
  const stage = story.stageAt(moment);
  const { kind, more, real, sources } = NOTES[id];
  return (
    <Card title={title} kind={kind} views={TIDE_VIEWS} view={id}>
      <h3>{stage.name}</h3>
      <p>{stage.text}</p>
      <FactList facts={id === 'star' ? starFacts(moment) : moonFacts(moment)} />
      {more}
      <Chapter title="Stages">
        <MomentList
          moments={stages.map((one, i) => ({
            id: one.id,
            title: one.name,
            detail: format.capitalised(tideMoment(story, one.start)),
            current: one.id === stage.id,
            go: () => visitTide(simulation, id, stageStarts[i]),
          }))}
        />
      </Chapter>
      <Chapter title="What is real here">
        {real}
        <Sources sources={sources} />
      </Chapter>
    </Card>
  );
}

const CHART = { width: 280, height: 130, top: 8, base: 104 };
const DAYS = { from: 10, to: 400 };
const across = (days: number): number =>
  (Math.log(days / DAYS.from) / Math.log(DAYS.to / DAYS.from)) * CHART.width;
/** Shares of the greatest value, down to one in a hundred. */
const down = (share: number): number =>
  CHART.top + (Math.min(2, -Math.log10(Math.max(share, 1e-3))) / 2) * (CHART.base - CHART.top);

function curve(value: (days: number) => number): string {
  const days = Array.from(
    { length: 141 },
    (_, i) => DAYS.from * (DAYS.to / DAYS.from) ** (i / 140),
  );
  const values = days.map(value);
  const most = Math.max(...values);
  return days
    .map((day, i) => `${across(day).toFixed(1)},${down(values[i] / most).toFixed(1)}`)
    .join(' ');
}
const LIGHT = curve(lightAt);
const GAS = curve(returning);

/** The light that was seen next to the gas that comes back in the computation. */
function LightChart() {
  const { tides } = useLive();
  const at = across(Math.max(1, tides.moment));
  return (
    <>
      <svg
        className="wave-chart tide-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="The light rises for 30 days and then fades. The gas that comes back follows about two weeks later."
      >
        <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
        <polyline className="tide-other" points={GAS} />
        <polyline points={LIGHT} />
        {at >= 0 && at <= CHART.width && (
          <line className="wave-now" x1={at} x2={at} y1={CHART.top} y2={CHART.base} />
        )}
        {[10, 30, 100, 300].map((days) => (
          <text
            key={days}
            x={across(days)}
            y={CHART.base + 14}
            textAnchor={days === 10 ? 'start' : 'middle'}
          >
            {days === 10 ? '10 days' : days}
          </text>
        ))}
      </svg>
      <p className="muted">
        White is the light that was seen, <span className="tide-gas">orange</span> the gas that
        comes back in the computation. Each is compared with its own peak, down to a hundredth of
        it.
      </p>
    </>
  );
}

const SINKING = { years: 40e6, near: 5500, far: 10_000 };
const when = (years: number): number => (years / SINKING.years) * CHART.width;
const height = (km: number): number =>
  CHART.top + ((SINKING.far - km) / (SINKING.far - SINKING.near)) * (CHART.base - CHART.top);
const WAY_DOWN = Array.from({ length: 101 }, (_, i) => (YEARS_LEFT * i) / 100)
  .map((years) => `${when(years).toFixed(1)},${height(distanceAfter(years)).toFixed(1)}`)
  .join(' ');

/** The distance of Phobos from Mars until it breaks. */
function SinkingChart() {
  const { tides } = useLive();
  const years = Math.min(YEARS_LEFT, YEARS_LEFT + tides.moment / DAYS_PER_JULIAN_YEAR);
  const limit = height(BROKEN.breaksAt);
  return (
    <svg
      className="wave-chart tide-chart"
      viewBox={`0 0 ${CHART.width} ${CHART.height}`}
      role="img"
      aria-label={`Phobos sinks from ${PHOBOS.distance} km to ${Math.round(BROKEN.breaksAt)} km from the middle of Mars, faster and faster.`}
    >
      <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
      <line className="tide-limit" x1="0" x2={CHART.width} y1={limit} y2={limit} />
      <text x="0" y={limit + 13}>
        breaks here, {format.magnitude(BROKEN.breaksAt)} km
      </text>
      <polyline points={WAY_DOWN} />
      <circle cx={when(years)} cy={height(distanceAfter(years))} r="4" />
      {[0, 10, 20, 30].map((millions) => (
        <text
          key={millions}
          x={when(millions * 1e6)}
          y={CHART.base + 14}
          textAnchor={millions ? 'middle' : 'start'}
        >
          {millions ? `${millions}` : 'today'}
        </text>
      ))}
      <text x={CHART.width} y={CHART.base + 14} textAnchor="end">
        million years
      </text>
    </svg>
  );
}
