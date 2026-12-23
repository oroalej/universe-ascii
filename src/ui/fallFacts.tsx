import type { FallTime } from '@/app/FallTime.ts';
import { count, gees, kmOf, paceText, shiftText, shortSpan, span } from '@/app/fallWords.ts';
import { FALL_VIEWS } from '@/app/placeViews.ts';
import { DEG } from '@/core/constants.ts';
import { BLACK_HOLE, GRAVITATIONAL_SECONDS } from '@/core/galaxy/sagittariusA.ts';
import {
  darkRadius,
  fallSpeed,
  falling,
  LAST_ORBIT,
  LIGHT_CIRCLE,
} from '@/core/gravity/bentLight.ts';
import {
  FALL_SECONDS,
  type FallStory,
  INSIDE_SECONDS,
  secondsLeft,
} from '@/core/gravity/fallStory.ts';
import {
  behindPace,
  outwardLight,
  fallInto,
  hoverPace,
  PERSON,
  secondsBefore,
  stretchAt,
} from '@/core/gravity/freeFall.ts';
import { sizes } from '@/core/sizes/index.ts';
import { useSettings } from '@/state/settings.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import { useLive } from '@/ui/useLive.ts';

const SOURCES = [
  'Mass of Sagittarius A*: GRAVITY Collaboration 2022, A&A 657, L12',
  'Paths of light: Hilbert 1917; Chandrasekhar 1983, The Mathematical Theory of Black Holes, section 20',
  'Time and space of the fall: Painlevé 1921, Gullstrand 1922; Hamilton & Lisle 2008, Am. J. Phys. 76, 519 (arXiv gr-qc/0411060)',
  'What you see inside: Riazuelo 2019, arXiv 1511.06025; A. Hamilton, jila.colorado.edu/~ajsh/insidebh',
  'Most time that is left inside: Lewis & Kwan 2007, arXiv 0705.1029',
  'Same fall as a film: NASA Goddard, Schnittman and Powell 2024, svs.gsfc.nasa.gov/14576',
  'When the tide hurts: Gott & Freedman 2003, arXiv astro-ph/0308325',
  'When it tears a body apart: Misner, Thorne & Wheeler 1973, Gravitation, section 32.6',
  'How your image fades: Cardoso et al. 2021, arXiv 2102.07784',
  'Gas that falls in from the last orbit: Cunningham 1975, ApJ 202, 788; seen by Mummery et al. 2024, arXiv 2405.09175',
  'Gas around Sagittarius A*: Event Horizon Telescope Collaboration 2024, arXiv 2311.09478',
  'Orbits of the S stars: GRAVITY Collaboration 2022; Gillessen et al. 2017, ApJ 837, 30',
  'How the stars there are spread: Gallego-Cano et al. 2020, A&A 634, A71 (arXiv 2001.08182)',
  'The spacesuit: NASA, Extravehicular Mobility Unit, nasa.gov/wp-content/uploads/2009/07/188963main_extravehicular_mobility_unit.pdf',
  'Inside of real, spinning black holes: Hamilton 2019, arXiv 1907.05292',
];

/** When a moment of the story is, in words. */
export const fallMoment = (story: FallStory, moment: number): string =>
  story.id === 'yours' ? `${span(-moment)} left` : `${span(moment)} on the far clock`;
/** How fast the story runs. */
export const fallPace = ({ story, seconds, rate }: FallTime): string =>
  `${shortSpan(Math.abs(story.perSecond(seconds) * rate))} / s`;

/** Your fall into Sagittarius A*: what happens now, why, and how sure that is. */
export function FallInspector() {
  const { fallTime } = useLive();
  const { fall } = useSettings();
  const { story, seconds, radius } = fallTime;
  const stage = story.stageOf(seconds);
  return (
    <Card
      title="Fall into a black hole"
      kind="Sagittarius A*, in the middle of the Milky Way"
      views={FALL_VIEWS}
      view={fall ?? 'eyes'}
    >
      <p>
        <strong>{stage.name}.</strong> {stage.text}
      </p>
      <FactList facts={story.id === 'yours' ? yourFacts(radius) : farFacts(fallTime)} />
      <Chapter id="eyes" title="What you see">
        <p>
          <strong>The dark disc</strong> is where no light comes from. It is wider than the hole,
          because the hole also swallows light that would have passed close by. Yet you fall so fast
          that everything seems to move forward, like snow in front of a car. So at the horizon the
          dark is only {Math.round((2 * darkRadius(falling(2))) / DEG)}° wide, and never more than
          half of what you see.
        </p>
        <p>
          <strong>The glowing gas</strong> lies in a thick ring around the hole. You see its far
          side above and below the dark, because its light bends around. The side that comes towards
          you is brighter and bluer.
        </p>
        <p>
          <strong>Every star shows twice</strong> or more: straight, and on the other side of the
          hole. Whatever is right behind the hole is drawn out into a ring.
        </p>
        <p>
          <strong>Colours shift.</strong> Light from the front and the sides gets bluer. Light from
          behind gets redder, because you run away from it.
        </p>
        <p>
          Your own body only shows from the last seconds on, when you look down at your feet. Before
          that it would hide the hole.
        </p>
        <GasSwitch />
        <p className="muted">
          The camera looks around by itself. Drag to look elsewhere, and scroll to zoom.
        </p>
      </Chapter>
      <Chapter id="far" title="Two clocks">
        <p>
          By your clock the fall takes {span(FALL_SECONDS)}, and you cross the horizon like any
          other place. Somebody far away sees your clock slow down and never sees you cross. Both
          are right. The last light that you send has an ever longer way out. The far clock is that
          of somebody straight above you. The picture shows you from the side, where the change
          starts a little later.
        </p>
        <Facts
          facts={[
            [
              'Your clock, seen from far away',
              radius > 2 ? paceText(outwardLight(radius)) : 'No longer seen',
            ],
            ['A far clock, seen by you', paceText(behindPace(radius))],
            [
              'If you hovered here',
              radius > 2 ? `${paceText(hoverPace(radius))} of far time` : 'Impossible now',
            ],
          ]}
        />
        <p>
          So you do not see the end of the universe on your way in. That only happens in stories:
          the stars behind you seem to slow down too, since you race away from their light.
        </p>
      </Chapter>
      <Chapter id="tides" title="The tide">
        <p>
          You float, and feel no weight. But the hole pulls your feet harder than your head, since
          they are closer. And it pulls both of your sides towards the same point, which squeezes
          you. The red and green arrows show both. The loose beads show what it does to things that
          nothing holds together. A fresh ring of them starts with each part of the story.
        </p>
        <Facts
          facts={[
            ['Pull now, head to feet', gees(stretchAt(secondsLeft(radius)))],
            ['At the horizon', gees(stretchAt(INSIDE_SECONDS))],
            ['It hurts', `${secondsBefore(PERSON.hurts).toFixed(2)} s before the end`],
          ]}
        />
        <p>
          The last {secondsBefore(PERSON.hurts).toFixed(2)} s are the same for every black hole. The
          mass only decides whether the horizon comes before or after that. The arrows grow with the
          logarithm of the pull, or they would not fit.
        </p>
      </Chapter>
      <Chapter title="Why nothing comes back">
        <LightCones radius={radius} />
        <p>
          Picture space as a river that flows into the hole and carries everything along. Each fan
          shows where light can go: one edge is light sent inwards, the other light sent outwards.
          Outside, light can still swim against the river. At the horizon it only just stays in
          place. Inside, even light that you send outwards is carried in.
        </p>
        <p>
          You can’t stand still there either. Rockets only gain you moments: whatever you do, you
          have at most {Math.round(Math.PI * GRAVITATIONAL_SECONDS)} seconds inside this hole.
        </p>
      </Chapter>
      <Chapter title="Other black holes">
        <OtherHoles />
        <p>
          The picture is the same for all of them, only the pace is not. A small hole tears you
          apart long before its horizon. Into the largest ones you could fall unharmed and have
          hours inside.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Calculated: the way of every ray of light, its colour shift, both clocks and the tide.
          They follow from Einstein’s general relativity for a black hole that does not spin, with
          the measured mass. Outside of the horizon, that theory has passed every test so far.
        </p>
        <p>
          Theory only: everything inside. Nobody has ever seen it, and no signal can come out to
          tell. At the very end the theory gives infinite tides, which means that it fails there.
        </p>
        <p>
          Assumed: you fall straight in, from rest far away. Real black holes spin, and a spinning
          one is different inside: calculations expect a storm of radiation there. How fast
          Sagittarius A* spins is not settled. You also survive the heat and the radiation of the
          gas here, which you would not.
        </p>
        <p>
          Examples: the clouds in the gas, its thickness and its colours. Real gas there shines
          mostly in radio waves. Its tilt is not measured well. The stars are examples too, spread
          like the measured cluster, except for S stars with names. Those are where they are on this
          date.
        </p>
        <p>
          Made visible: differences in brightness are far larger in truth. A lamp next to the camera
          lights your spacesuit, which is modelled on the one of the space station. The lamp in the
          distant view is drawn enormous. Colours beyond violet and red are drawn as violet and red.
        </p>
        <Sources sources={SOURCES} />
      </Chapter>
    </Card>
  );
}

const inHorizons = (r: number): string => `${count(r / 2)} horizon radii`;

function yourFacts(r: number): Fact[] {
  const inside = r < 2;
  const speed = fallSpeed(r);
  return [
    ['To the middle', kmOf(r)],
    [
      inside ? 'Space falls in' : 'Your speed',
      inside ? `${count(speed)} times as fast as light` : `${Math.round(speed * 100)}% of light`,
    ],
    ['Dark disc', `${Math.round((2 * darkRadius(falling(r))) / DEG)}° wide`],
    ['Light from behind', shiftText(behindPace(r))],
    [
      inside ? 'Time left' : 'Until the horizon',
      span(secondsLeft(r) - (inside ? 0 : INSIDE_SECONDS)),
    ],
  ];
}

function farFacts({ radius: r, moment }: FallTime): Fact[] {
  const shift = outwardLight(r);
  return [
    ['You are seen at', inHorizons(r)],
    ['Above the horizon', kmOf(r - 2)],
    ['Far clock', span(moment)],
    ['Your clock, as seen', span(FALL_SECONDS - secondsLeft(r))],
    ['Your light', shiftText(shift)],
  ];
}

function GasSwitch() {
  const { gas, setGas } = useSettings();
  return (
    <label className="check">
      <input type="checkbox" checked={gas} onChange={(event) => setGas(event.target.checked)} />
      <span className="mark" aria-hidden="true" />
      Glowing gas
    </label>
  );
}

const CHART = { width: 280, height: 118, ground: 78, reach: 8, rise: 58 };
const chartX = (r: number): number => 8 + (r / CHART.reach) * (CHART.width - 16);
const CONES = [0.7, 1.3, 2, 3, 4.4, 6.6];
const PLACES = [
  [2, 'Horizon'],
  [LIGHT_CIRCLE, 'Light circle'],
  [LAST_ORBIT, 'Last orbit'],
] as const;

/** Where light can go in the same short time, from several distances. It leans further in the closer it is. */
function LightCones({ radius }: { radius: number }) {
  const { width, height, ground, rise } = CHART;
  const lean = (r: number, sign: 1 | -1): number => (sign - fallSpeed(r)) * 0.37 * rise;
  return (
    <svg
      className="wave-chart fall-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Fans of light at several distances from the hole. They lean towards it, and inside the horizon even their outer edge points inwards."
    >
      <rect x={chartX(0)} y="0" width={chartX(2) - chartX(0)} height={ground} />
      <line x1={chartX(0)} x2={width} y1={ground} y2={ground} />
      {CONES.map((r) => {
        const x = chartX(r);
        const tips = ([1, -1] as const).map((sign) => Math.max(chartX(0), x + lean(r, sign)));
        return (
          <polygon
            key={r}
            className={r < 2 ? 'fall-inside' : undefined}
            points={`${x},${ground} ${tips[0]},${ground - rise} ${tips[1]},${ground - rise}`}
          />
        );
      })}
      {radius < CHART.reach && (
        <line className="wave-now" x1={chartX(radius)} x2={chartX(radius)} y1="0" y2={ground} />
      )}
      {PLACES.map(([r, name], i) => (
        <g key={name}>
          <line x1={chartX(r)} x2={chartX(r)} y1={ground} y2={ground + 6 + (i === 1 ? 14 : 0)} />
          <text x={chartX(r)} y={ground + 18 + (i === 1 ? 14 : 0)} textAnchor="middle">
            {name}
          </text>
        </g>
      ))}
      <text x={chartX(0)} y={ground + 18}>
        End
      </text>
    </svg>
  );
}

const massOf = (id: string): number => sizes.find((entry) => entry.id === id)!.mass!;
const OTHERS = [
  { name: '10 Suns', suns: 10 },
  { name: 'Sagittarius A*', suns: BLACK_HOLE.mass },
  { name: 'M87*', suns: massOf('size-m87') },
  { name: 'TON 618', suns: massOf('size-ton-618') },
].map(({ name, suns }) => ({ name, ...fallInto(suns, BLACK_HOLE.mass) }));

function OtherHoles() {
  return (
    <table className="fall-table">
      <thead>
        <tr>
          <th scope="col">Hole</th>
          <th scope="col">Horizon to end</th>
          <th scope="col">Pull at the horizon</th>
        </tr>
      </thead>
      <tbody>
        {OTHERS.map(({ name, inside, stretch }) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{shortSpan(inside)}</td>
            <td>{gees(stretch)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
