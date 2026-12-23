import { type ReactNode, useState } from 'react';
import { visitKilonova, visitKilonovaStage } from '@/app/actions.ts';
import { KILONOVA_VIEWS } from '@/app/placeViews.ts';
import {
  AU_KM,
  DAYS_PER_JULIAN_YEAR,
  SECONDS_PER_DAY,
  SPEED_OF_LIGHT_KMS,
  TAU,
} from '@/core/constants.ts';
import { chirpOf } from '@/core/kilonova/chirp.ts';
import { heavyElements } from '@/core/kilonova/elements.ts';
import { DISTANCE_KM, EVENT, GOLD, JET } from '@/core/kilonova/event.ts';
import { FILM, hottestAt } from '@/core/kilonova/film.ts';
import {
  afterglowAt,
  EDGE_SPEED,
  jetAside,
  lightAt,
  surfaceSpeed,
  warmthAt,
} from '@/core/kilonova/light.ts';
import {
  DAY,
  FILM_END,
  jetHead,
  kilonovaSteps,
  kilonovaStory,
  pairAt,
  slowedBy,
  stepAt,
  wavesPerSecond,
} from '@/core/kilonova/story.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { formatUtc } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';
import { playChirp } from '@/ui/waveSound.ts';

const SOURCES = [
  'Discovery, time of the crash: Abbott et al. 2017, Phys. Rev. Lett. 119, 161101',
  'Masses, spins and energy: GWTC-1, Phys. Rev. X 9, 031040',
  'Size of the stars: Abbott et al. 2018, Phys. Rev. Lett. 121, 161101',
  'Who saw what and when: Abbott et al. 2017, ApJL 848, L12',
  'Gamma rays: Goldstein et al. 2017, ApJL 848, L14',
  'Last laps: TaylorT4, Buonanno et al. 2009, Phys. Rev. D 80, 084043; Blanchet 2014, Living Rev. Relativ. 17, 2',
  'Time until the black hole, and the way of the jet through the cloud: Gill, Nathanail & Rezzolla 2019, ApJ 876, 139',
  'Light of the cloud: Drout et al. 2017, Science 358, 1570',
  'Warmth, speed and strontium: Sneppen et al. 2024, A&A 690, A398; Watson et al. 2019, Nature 574, 497',
  'Round shape: Sneppen et al. 2023, Nature 614, 436',
  'Parts of the cloud: Villar et al. 2017, ApJL 851, L21; Kasen et al. 2017, Nature 551, 80',
  'Tellurium in 2023: Levan et al. 2024, Nature 626, 737',
  'Gold: Côté et al. 2018, ApJ 855, 99',
  'Where the elements come from: Prantzos et al. 2020, MNRAS 491, 1832',
  'Movement of the jet: Mooley et al. 2018, Nature 561, 355, and 2022, Nature 610, 273',
  'Afterglow over the years: Katira et al. 2025, arXiv 2504.12241',
  'Distance: Cantiello et al. 2018, ApJL 854, L31',
  'The galaxy, its shells and the age of the pair: Blanchard et al. 2017, ApJL 848, L22; Ebrová et al. 2020, A&A 634, A73; Kilpatrick et al. 2022, ApJ 926, 49',
];

const [heavier, lighter] = EVENT.masses;

/** "0.35 milliseconds before the crash", "1.2 days after the crash" */
export function kilonovaMoment(time: number): string {
  const text = format.anyTime(time / (DAYS_PER_JULIAN_YEAR * SECONDS_PER_DAY));
  if (Math.abs(time) < 5e-6) return 'the crash';
  return `${text} ${time < 0 ? 'before' : 'after'} the crash`;
}

/** What happened last, for the time bar. */
export function KilonovaStepLine({ time }: { time: number }) {
  const { title, seen } = stepAt(time);
  return (
    <p className="scrubber-step scrubber-step-short">
      <b>{title}</b>
      {!seen && ' (computed, not seen)'}
    </p>
  );
}

const km = (value: number): string => `${format.rough(value)} km`;
const wide = (value: number): string =>
  value < 0.5 * AU_KM
    ? `${format.magnitude(value)} km`
    : value < 0.1 * LIGHT_YEAR_KM
      ? `${format.rough(value / AU_KM)} times Earth to Sun`
      : `${format.rough(value / LIGHT_YEAR_KM)} light-years`;

function liveFacts(time: number, seconds: number): Fact[] {
  const seen = `${formatUtc(EVENT.arrival + time / SECONDS_PER_DAY)} UTC`;
  if (time < FILM_END) {
    const { distance, pace } = pairAt(time);
    const slower = slowedBy(seconds);
    const apart = distance > 1.2 * EVENT.radius;
    return [
      ['Apart', apart ? `${km(distance)}, middle to middle` : 'One star'],
      apart && ['Laps', `${format.rough(pace / TAU)} per second`],
      apart && [
        'Meeting speed',
        `${Math.round((100 * pace * distance) / SPEED_OF_LIGHT_KMS)}% of light`,
      ],
      time < 0.0003 && ['Waves', `${Math.round(wavesPerSecond(time))} per second`],
      time > 0 && [
        'Hottest matter',
        `${format.rough(hottestAt(time * 1000) / 1e9)} billion degrees`,
      ],
      slower > 1.3 && ['Laps shown', `${format.magnitude(slower)} times slower`],
      ['On Earth', seen],
    ];
  }
  const days = time / DAY;
  const front = 2 * EDGE_SPEED * SPEED_OF_LIGHT_KMS * time;
  if (time < 60) {
    const jet = jetHead(time) * SPEED_OF_LIGHT_KMS;
    return [
      ['Cloud', `${wide(front)} wide`],
      ['Jets', jet > 0 ? `${wide(jet)} long each` : 'not yet'],
      ['Middle', time < EVENT.collapse ? 'One star' : 'Most likely a black hole'],
      ['On Earth', seen],
    ];
  }
  if (days < 14) {
    return [
      ['Cloud', `${wide(front)} wide`],
      ['Light', `${format.magnitude(lightAt(days))} Suns`],
      ['Warmth', `${format.magnitude(warmthAt(days))} K`],
      ['Glowing layer', `${Math.round(100 * surfaceSpeed(days))}% of light speed`],
      ['On Earth', seen],
    ];
  }
  const speed = (jetAside(days * 1.02) - jetAside(days * 0.98)) / (days * 0.04);
  return [
    ['Cloud', `${wide(front)} wide`],
    ['Jet moved aside', wide(jetAside(days) * DAY * SPEED_OF_LIGHT_KMS)],
    ['Seems to go', `${speed.toFixed(1)} times light speed`],
    ['Radio glow', `${Math.round((100 * afterglowAt(days)) / afterglowAt(150.5))}% of its peak`],
    ['On Earth', seen],
  ];
}

/** Two neutron stars that collide: what happens now, how it was found, and what is known. */
export function KilonovaInspector() {
  const simulation = useLive();
  const { look } = useSettings();
  const { moment, seconds } = simulation.kilonova;
  const stage = kilonovaStory.stageAt(moment);
  const afar = look === 'telescopes';
  return (
    <Card
      title={kilonovaStory.title}
      kind="GW170817, 17 August 2017"
      views={KILONOVA_VIEWS}
      view={afar ? 'telescopes' : 'crash'}
      chapter={afar ? 'galaxy' : 'none'}
    >
      <h3>{stage.name}</h3>
      <p>{stage.text}</p>
      <FactList facts={liveFacts(moment, seconds)} />
      <Chapter title="What you see">
        <Seen stage={stage.id} />
      </Chapter>
      <Chapter id="galaxy" title="Its galaxy">
        <p>
          The light stood in NGC 4993, a round galaxy without arms in the constellation Hydra,{' '}
          {Math.round(DISTANCE_KM / LIGHT_YEAR_KM / 1e6)} million light-years from here. It holds
          about 45 billion Suns of stars.
        </p>
        <p>
          The pale arcs are shells of stars, left over from a smaller galaxy that it swallowed some
          400 million years ago. Threads of dust run through its middle. The two neutron stars were
          likely born long before that: such pairs take billions of years to come together, about 11
          billion in this case by one estimate.
        </p>
        <p className="muted">
          The picture is drawn from published measurements: size, shape, the edges of ten shells and
          the place of the light. The threads of dust, how far around each shell goes, and the stars
          of our own galaxy in front are examples. It always shows the side that faces us.
        </p>
      </Chapter>
      <Chapter title="The sound of the wave">
        <Chirp time={moment} />
      </Chapter>
      <Chapter title="Gold and other new elements">
        <Elements />
      </Chapter>
      <Chapter title="The light over days">
        <LightChart days={moment / DAY} />
      </Chapter>
      <Chapter title="How it was found">
        <MomentList
          moments={kilonovaSteps
            .filter(({ seen }) => seen)
            .map((step) => ({
              id: step.title,
              title: step.title,
              detail: format.capitalised(kilonovaMoment(step.time)),
              current: step === stepAt(moment),
              go: () => visitKilonova(simulation, 'crash', kilonovaStory.secondsAt(step.time)),
            }))}
        />
        <p>
          It was the first time that one event was seen in gravitational waves and in light. Until
          2026, no other crash found by its waves was clearly seen in light as well.
        </p>
      </Chapter>
      <Chapter title="Stages">
        <MomentList
          moments={kilonovaStory.stages.map((one, i) => ({
            id: one.id,
            title: one.name,
            detail: `From ${kilonovaMoment(one.start)}`,
            current: one.id === stage.id,
            go: () => visitKilonovaStage(simulation, i),
          }))}
        />
      </Chapter>
      <Chapter title="What is real here">
        <Real />
        <Sources sources={SOURCES} />
      </Chapter>
    </Card>
  );
}

const SEEN: Readonly<Record<string, ReactNode>> = {
  close: (
    <>
      <p>
        <strong>The two stars.</strong> A teaspoon of a neutron star weighs billions of tonnes. They
        are so dense that they bend light: you see more than half of each star, and the sky behind
        them is shifted.
      </p>
      <p>
        <strong>The net</strong> stands for space itself. It sinks where time runs slower, and its
        ripples are the gravitational waves: space is stretched where they are{' '}
        <span className="wave-stretch">pink</span> and squeezed where they are{' '}
        <span className="wave-squeeze">blue</span>, along the line to the middle. They leave at the
        speed of light.
      </p>
      <p>
        <strong>Colours of the matter</strong> stand for its heat, and blue is what never rubbed.
        Real eyes would only see blinding blue-white. Once a disc has formed, a slice of it is left
        away, so that the star in the middle can be seen.
      </p>
      <div className="heat-scale" aria-hidden="true" />
      <p className="heat-marks">
        <span>1 billion K</span>
        <span>30 billion</span>
        <span>1,000 billion K</span>
      </p>
    </>
  ),
  far: (
    <>
      <p>
        <strong>The cloud</strong> flies apart, so everything in it keeps its place while all of it
        grows. The camera moves away at the same pace. The circles show how large it is by then: the
        orbits of our Moon, of the Earth and of Neptune.
      </p>
      <p>
        <strong>Its colour</strong> is that of its measured warmth. In the middle, the light comes
        from ever deeper layers. Matter that was thrown out above the poles is bluer, and matter
        around the middle is redder, because it holds more of the heaviest atoms.
      </p>
      <p>
        <strong>Cut open:</strong> until the jets break out, the half of the cloud that faces the
        camera is left away. So one sees them drill their way from the black hole to the outside.
      </p>
      <p>
        <strong>The jets</strong> are thin beams of matter at almost the speed of light. The bubble
        around them is hot gas that they push aside.
      </p>
    </>
  ),
  afterglow: (
    <>
      <p>
        <strong>The jet towards us</strong> seems much longer than the other one, and seems to move
        faster than light. It does not. It runs close behind its own light and comes towards us at{' '}
        {JET.tilt}° to our line of sight, so light that left it years apart arrives within months.
        Both jets are drawn where their light showed them on each date.
      </p>
      <p>
        <strong>The glow</strong> comes from gas between the stars that the jet runs into. It shines
        in radio waves, visible light and X-rays. Violet is a chosen colour.
      </p>
    </>
  ),
};

function Seen({ stage }: { stage: string }) {
  if (stage === 'afterglow' || stage === 'years') return SEEN.afterglow;
  return ['spiral', 'crash', 'remnant'].includes(stage) ? SEEN.close : SEEN.far;
}

function Real() {
  return (
    <>
      <p>
        Measured: the waves, and from them the masses, {heavier} and {lighter} Suns, to about 8%.
        The light, its warmth and the speed of the cloud. The time of the gamma rays. The movement
        and the glow of the jet, and its tilt.
      </p>
      <p>
        Computed from known laws: the last {EVENT.followed} seconds, from the masses alone, with
        Einstein’s equations to high order.
      </p>
      <p>
        Computed for this app: the crash, as {format.magnitude(FILM.pieces)} pieces of star matter
        that pull on each other, press on each other and heat up. It uses Newton’s gravity, a simple
        law for how stiff the matter is, and a drag for the energy of the waves. Full simulations
        with Einstein’s equations look alike but differ in detail: their stars merge a little
        sooner, and throw out more. Here {format.rough(FILM.escapes * 1000)} thousandths of a Sun
        escape. The measured light needs about 50 thousandths. Most of that is thought to blow off
        the disc within the next seconds.
      </p>
      <p>
        Not certain: when, and even whether, the heavy star fell in and became a black hole. No wave
        from after the crash was found. About one second fits the gamma rays best.
      </p>
      <p>
        A sketch: the crust of the stars, the wind, the lumps and threads in and on the cloud, the
        shapes of the jets and their bubble, and how the star falls in. Before the first picture,
        taken 11 hours after the crash, nobody saw the cloud. Its earlier light is continued
        backwards.
      </p>
      <p>
        Easier to see than in reality: the laps before the crash are shown slower, the afterglow is
        far brighter here next to the cloud, and the waves are drawn high and fade too slowly. The
        stars and the Milky Way behind it are our own sky.
      </p>
    </>
  );
}

const CHART = { width: 280, height: 118, base: 98, top: 6 };
const HEARD = { from: -30, low: 30, high: 3000 };
const chirpX = (time: number): number => (1 - time / HEARD.from) * (CHART.width - 4);
const chirpY = (hertz: number): number =>
  CHART.base -
  (Math.log(hertz / HEARD.low) / Math.log(HEARD.high / HEARD.low)) * (CHART.base - CHART.top);
const TRACK = Array.from({ length: 160 }, (_, i) => {
  const time = HEARD.from * (1 - i / 159) ** 4;
  return `${chirpX(time).toFixed(1)},${chirpY(Math.max(HEARD.low, wavesPerSecond(time))).toFixed(1)}`;
}).join(' ');

function Chirp({ time }: { time: number }) {
  const [silent, setSilent] = useState(false);
  const inside = time > HEARD.from && time < 0.01;
  return (
    <>
      <svg
        className="wave-chart kilonova-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="The waves come faster and faster in the last thirty seconds, from about 40 to over 1,000 per second."
      >
        {[100, 1000].map((hertz) => (
          <g key={hertz}>
            <line x1="0" x2={CHART.width} y1={chirpY(hertz)} y2={chirpY(hertz)} />
            <text x="0" y={chirpY(hertz) - 3}>
              {hertz.toLocaleString('en-US')} per second
            </text>
          </g>
        ))}
        <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
        <polyline points={TRACK} />
        {inside && (
          <line
            className="wave-now"
            x1={chirpX(time)}
            x2={chirpX(time)}
            y1={CHART.top}
            y2={CHART.base}
          />
        )}
        <text x="0" y={CHART.base + 14}>
          30 seconds before
        </text>
        <text x={CHART.width} y={CHART.base + 14} textAnchor="end">
          crash
        </text>
      </svg>
      <button
        type="button"
        className="button"
        onClick={() => void playChirp().then(null, () => setSilent(true))}
      >
        Hear the last {Math.round(CHIRP_SECONDS)} seconds
      </button>
      {silent && <p role="alert">This browser cannot play the sound.</p>}
      <p>
        This is the wave of the story above, turned into sound at its true pitch. LIGO followed it
        for about {EVENT.followed} seconds, much longer than the fifth of a second of the first
        black holes. The last notes of the crash itself were too high for its detectors.
      </p>
    </>
  );
}
const CHIRP_SECONDS = chirpOf(50).length / 50;

function Elements() {
  return (
    <>
      <p>
        The matter of the two stars is almost all neutrons. When it flies apart, atoms catch a
        hundred of them and more within about a second, and grow into the heaviest ones there are.
        The crash made about {GOLD[0]} to {GOLD[1]} times the mass of the Earth in gold alone.
      </p>
      <p>Share of these atoms in the solar system that was made by catching neutrons fast:</p>
      <ul className="elements">
        {heavyElements.map(({ symbol, name, fast, seen }) => (
          <li
            key={symbol}
            style={{ '--share': fast } as React.CSSProperties}
            title={seen && `Seen ${seen}`}
          >
            <span>
              {name}
              {seen && ' *'}
            </span>
            <span className="muted">{fast}%</span>
          </li>
        ))}
      </ul>
      <p className="muted">
        * Seen in the light of such a crash: strontium and yttrium in this one, tellurium most
        likely in another in 2023. Nobody has seen gold itself. Its mass follows from how much
        matter flew out. Whether some rare exploding stars also make such atoms is still being
        studied.
      </p>
    </>
  );
}

const DAYS = { from: 0.4, to: 14 };
const dayX = (days: number): number =>
  (Math.log(days / DAYS.from) / Math.log(DAYS.to / DAYS.from)) * CHART.width;
const curve = (value: (days: number) => number, decades: number): string => {
  const most = value(DAYS.from);
  return Array.from({ length: 81 }, (_, i) => DAYS.from * (DAYS.to / DAYS.from) ** (i / 80))
    .map((days) => {
      const drop = -Math.log10(value(days) / most) / decades;
      return `${dayX(days).toFixed(1)},${(CHART.top + drop * (CHART.base - CHART.top)).toFixed(1)}`;
    })
    .join(' ');
};
const LIGHT = curve(lightAt, 2);
const WARMTH = curve(warmthAt, 0.8);

function LightChart({ days }: { days: number }) {
  return (
    <>
      <svg
        className="wave-chart kilonova-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="Light and warmth both fall from the first night on."
      >
        <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
        <polyline points={LIGHT} />
        <polyline className="kilonova-warmth" points={WARMTH} />
        {days > DAYS.from && days < DAYS.to && (
          <line
            className="wave-now"
            x1={dayX(days)}
            x2={dayX(days)}
            y1={CHART.top}
            y2={CHART.base}
          />
        )}
        {[0.5, 1, 2, 5, 10].map((day) => (
          <text key={day} x={dayX(day)} y={CHART.base + 14} textAnchor="middle">
            {day === 1 ? '1 day' : day}
          </text>
        ))}
      </svg>
      <Facts
        facts={[
          [
            'After 12 hours',
            `${format.magnitude(lightAt(0.5))} Suns, ${format.magnitude(warmthAt(0.5))} K`,
          ],
          [
            'After 10 days',
            `${format.magnitude(lightAt(10))} Suns, ${format.magnitude(warmthAt(10))} K`,
          ],
        ]}
      />
      <p className="muted">
        White is the light, down to a hundredth of its first value.{' '}
        <span className="kilonova-warmth">Orange</span> is its warmth. A supernova takes weeks to
        fade this much. The cloud weighs only about a twentieth of a Sun, and thins out fast.
      </p>
    </>
  );
}
