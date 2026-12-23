import { type PointerEvent, useMemo, useState } from 'react';
import { focusBody, visitLife } from '@/app/actions.ts';
import type { PlaceView } from '@/app/placeViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { EARTH_RADIUS_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { deepInside, insideAt } from '@/core/stars/inside.ts';
import { eventAt, lifeEvents, likenesses } from '@/core/stars/lifeEvents.ts';
import { plasmaAt } from '@/core/stars/plasma.ts';
import { lives } from '@/core/stars/lives.ts';
import type { StarLife, StarState } from '@/core/stars/starLife.ts';
import { sunLife, sunlightOnEarth, swallowedAt, TODAY } from '@/core/stars/sunLife.ts';
import { useSettings } from '@/state/settings.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { INSIDE_NOTE, lifeNotes, PLASMA_NOTE } from '@/ui/lifeNotes.tsx';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

/** Around the collapse of a core, years: from here on ages are told from that moment. */
const NEAR_COLLAPSE = { before: 5000, after: 5e6 };

/** An age, told as suits the star: "in 7.59 billion years", "12.2 million years old", "40 days after the collapse". */
export function momentIn(life: StarLife, age: number): string {
  const born = life.sinceBirth(age);
  if (life === sunLife) {
    // Close to its birth, nobody wants to count from today.
    if (born < 0) return `${format.longTime(born)} before the star is born`;
    if (born === 0) return 'its birth';
    return age < 0 ? `${format.longTime(born)} after its birth` : format.longTimeAway(age - TODAY);
  }
  const since = age - (life.collapse ?? Infinity);
  if (since >= 0 && since < NEAR_COLLAPSE.after) {
    return since === 0 ? 'the collapse' : `${format.longTime(since)} after the collapse`;
  }
  if (since < 0 && since > -NEAR_COLLAPSE.before) {
    return `${format.longTime(since)} before the collapse`;
  }
  return born === 0 ? 'the beginning' : `${format.longTime(born)} old`;
}

/** "256 × today", "1/73 of today", "300 million × the Sun" */
function compared(value: number, to: string): string {
  if (value === 0) return 'none';
  if (value < 0.095) return `1/${amount(1 / value)} of ${to}`;
  return `${value < 1e4 ? format.number(value) : amount(value)} × ${to}`;
}

const amount = (value: number): string =>
  value >= 1e9
    ? `${format.rough(value / 1e9)} billion`
    : value >= 1e6
      ? `${format.rough(value / 1e6)} million`
      : format.rough(value);

function sizeText({ radius }: StarState): string {
  const km = 2 * radius * SUN_RADIUS_KM;
  if (km < 1000) return `${format.rough(km)} km`;
  if (radius < 0.05) return `${format.number(km / (2 * EARTH_RADIUS_KM))} × the Earth`;
  return km > 0.1 * AU_KM
    ? `${format.number(km / AU_KM)} au`
    : `${format.rough(km / 1e6)} million km`;
}

function facts(life: StarLife, state: StarState): Fact[] {
  const own = life === sunLife;
  const to = own ? 'today' : 'the Sun';
  const sunlight = sunlightOnEarth(state);
  const gone = life.kindAt(state.age) === 'black-hole';
  if (life.kindAt(state.age) === 'cloud') {
    return [
      ['Width of the cloud', '12,500 au'],
      ['Warmth', 'about 10 K outside'],
      ['Mass', 'more than one Sun'],
      ['Light', 'none of its own'],
    ];
  }
  return [
    ['Age', format.longTime(life.sinceBirth(state.age))],
    ['Width', sizeText(state)],
    ['Light', compared(state.light, to)],
    ...(gone ? [] : [['Surface', `${amount(state.temperature)} K`] satisfies Fact]),
    ['Mass', compared(state.mass, to)],
    ['Radius', compared(state.radius, to)],
    ...(own
      ? [
          [
            'Sunlight on Earth',
            sunlight === null
              ? state.age < 0
                ? 'no Earth yet'
                : 'no Earth left'
              : compared(sunlight, to),
          ] satisfies Fact,
        ]
      : []),
  ];
}

function plasmaFacts(life: StarLife, age: number): Fact[] {
  const { activity, corona, slow, fast, speed, spots } = plasmaAt(life, age);
  if (life.kindAt(age) !== 'star') return [];
  const [from, to] = speed ?? [0, 0];
  const wind = from === to ? `about ${amount(from)} km/s` : `${from} to ${to} km/s`;
  const hot = corona > 0.5;
  return [
    ['Hot corona', hot ? 'yes' : corona > 0 ? 'coming apart' : 'no'],
    // Only for the Sun is there a law that compares it with today.
    life === sunLife && hot && ['X-rays, ultraviolet', compared(activity, 'today')],
    life === sunLife && corona > 0.5 && ['Dark spots', `about ${percent(spots)} of the surface`],
    ['Wind', speed ? wind : Math.max(corona, slow, fast) > 0 ? 'speed not known' : 'none'],
  ];
}

const percent = (share: number): string => `${format.rough(100 * share)}%`;

/** A button for each star whose life can be followed. */
const LIVES: readonly PlaceView[] = lives.map((life) => ({
  id: life.id,
  label: life.name,
  go: (simulation) => visitLife(simulation, life),
}));

/** What the core does, and a button that cuts the star open. */
function DeepInside({ life, stage, age }: { life: StarLife; stage: string; age: number }) {
  const look = useSettings((settings) => settings.look);
  const setLook = useSettings((settings) => settings.setLook);
  const { text, heat, dense } = deepInside(stage);
  const inside = insideAt(life, age);
  const open = look === 'inside';
  return (
    <Chapter id="inside" title="Deep inside">
      <p>{text}</p>
      <FactList
        facts={[heat ? ['Warmth of the core', heat] : null, dense ? ['Density', dense] : null]}
      />
      <button
        type="button"
        className="button"
        aria-pressed={open}
        disabled={!inside && !open}
        onClick={() => setLook(open ? null : 'inside')}
      >
        {open ? 'Close the star' : 'Cut the star open'}
      </button>
      <p className="muted">
        {inside
          ? inside.toScale
            ? 'The layers are drawn to scale. '
            : 'The order of the layers is right, but not how thick they are: many would be too thin or too small to see. '
          : 'There is no star to cut open at this moment.'}
        {inside && 'The colours tell what each is made of.'}
      </p>
    </Chapter>
  );
}

export function LifeInspector() {
  const simulation = useLive();
  const { story, age } = simulation.life;
  const state = story.stateAt(age);
  const stage = story.stageAt(age);
  const notes = lifeNotes[story.id];
  const step = eventAt(story.id, age);
  const alike = likenesses[stage.id];
  const gone =
    story === sunLife
      ? ['mercury', 'venus', 'earth'].filter((id) => state.age > swallowedAt(id)).length
      : 0;
  return (
    <Card title={story.title} kind={stage.name} views={LIVES} view={story.id}>
      <p>{stage.text}</p>
      <KeyFacts facts={facts(story, state)} />
      <Chapter title="Step by step">
        <p className="muted">What happens when, and who found it out. Pick one to go there.</p>
        <MomentList
          moments={lifeEvents[story.id].map((event) => ({
            id: event.title,
            title: event.title,
            detail:
              event === step ? (
                <>
                  {format.capitalised(momentIn(story, event.age))}. {event.text}{' '}
                  <span className="source">{event.source}</span>
                </>
              ) : (
                format.capitalised(momentIn(story, event.age))
              ),
            current: event === step,
            go: () => visitLife(simulation, story, event.age),
          }))}
        />
      </Chapter>
      <DeepInside life={story} stage={stage.id} age={age} />
      {alike && (
        <Chapter title="Real ones like this">
          <MomentList
            moments={alike.map(({ name, text, place }) => ({
              id: name,
              title: name,
              detail: text,
              go: place ? () => focusBody(simulation, place) : undefined,
            }))}
          />
        </Chapter>
      )}
      <Chapter title="Plasma">
        <p>{stage.plasma}</p>
        <p className="muted">
          Nearly all of a star is plasma: gas so hot that electrons have come off its atoms.
        </p>
        <FactList facts={plasmaFacts(story, age)} />
      </Chapter>
      {gone > 0 && (
        <p>
          {['Mercury is', 'Mercury and Venus are', 'Mercury, Venus and the Earth are'][gone - 1]}{' '}
          gone. The orbits of the others are {format.number(1 / state.mass)} times as wide as today.
        </p>
      )}
      <LightChart life={story} simulation={simulation} state={state} />
      <Chapter title="Stages">
        <MomentList
          moments={story.stages.map((one) => ({
            id: one.id,
            title: one.name,
            detail: `${format.capitalised(momentIn(story, one.start))}, for ${format.longTime(one.end - one.start)}`,
            current: one.id === stage.id,
            go: () => visitLife(simulation, story, one.start),
          }))}
        />
      </Chapter>
      <Chapter title="What is real here">
        {notes.text}
        <p>{INSIDE_NOTE}</p>
        <p>{PLASMA_NOTE}</p>
        <Sources sources={notes.sources} />
      </Chapter>
    </Card>
  );
}

const CHART = { width: 270, height: 200, left: 8, right: 8, top: 18, bottom: 34 };
const TICKS = [1_000_000, 100_000, 30_000, 10_000, 3000];
/** Marks on the axis keep this far apart, in its own units. */
const TICK_ROOM = 52;

/** Light against warmth over a whole life, on axes that just hold it. */
function chartOf(life: StarLife) {
  // While a star falls in, its light goes to nothing: that would squeeze the rest of the chart.
  const { collapse = Infinity } = life;
  const points = life.whole.filter(
    ({ age, light }) => light > 0 && !(age > collapse && life.kindAt(age) === 'star'),
  );
  const range = (values: number[], room: number) => {
    const logs = values.map(Math.log10);
    return [Math.min(...logs) - room, Math.max(...logs) + room];
  };
  const [coolest, hottest] = range(
    points.map(({ temperature }) => temperature),
    0.05,
  );
  const [dimmest, brightest] = range(
    points.map(({ light }) => light),
    0.3,
  );
  // Hot is on the left, as astronomers draw it.
  const heat = (kelvin: number): number =>
    CHART.left +
    ((hottest - Math.log10(kelvin)) / (hottest - coolest)) *
      (CHART.width - CHART.left - CHART.right);
  const across = ({ temperature }: StarState): number => heat(temperature);
  const down = ({ light }: StarState): number =>
    CHART.top +
    ((brightest - Math.log10(light)) / (brightest - dimmest)) *
      (CHART.height - CHART.top - CHART.bottom);
  const path = points
    .map((state, i) => {
      // What is left after an explosion is another thing than the star: the line starts anew.
      const joined = i > 0 && life.kindAt(points[i - 1].age) === life.kindAt(state.age);
      return `${joined ? 'L' : 'M'}${across(state).toFixed(1)} ${down(state).toFixed(1)}`;
    })
    .join('');
  const ticks: number[] = [];
  for (const kelvin of TICKS) {
    const at = heat(kelvin);
    if (at < CHART.left + 24 || at > CHART.width - CHART.right - 14) continue;
    if (ticks.length === 0 || at - heat(ticks[ticks.length - 1]) > TICK_ROOM) ticks.push(kelvin);
  }
  return { points, heat, across, down, path, ticks };
}

const now = sunLife.stateAt(TODAY);

interface LightChartProps {
  life: StarLife;
  simulation: Simulation;
  state: StarState;
}

/** The chart in which astronomers follow a star. Pick a point to go there. */
function LightChart({ life, simulation, state }: LightChartProps) {
  const [hovered, setHovered] = useState<StarState | null>(null);
  const { points, heat, across, down, path, ticks } = useMemo(() => chartOf(life), [life]);
  const to = life === sunLife ? 'today' : 'the Sun';
  const nearest = (event: PointerEvent<SVGSVGElement>): StarState => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * CHART.width;
    const y = ((event.clientY - box.top) / box.height) * CHART.height;
    const gap = (point: StarState) => Math.hypot(across(point) - x, down(point) - y);
    return points.reduce((best, point) => (gap(point) < gap(best) ? point : best));
  };
  const shown = hovered ?? state;
  const base = CHART.height - CHART.bottom;
  const describe = ({ temperature, light }: StarState): string =>
    light > 0 ? `${amount(temperature)} K, light ${compared(light, to)}` : 'no light at all';
  return (
    <Chapter title="Light and warmth">
      <svg
        className="life-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label={`The path of the star by its light and its warmth. Now ${describe(state)}.`}
        onPointerMove={(event) => setHovered(nearest(event))}
        onPointerLeave={() => setHovered(null)}
        onPointerUp={(event) => visitLife(simulation, life, nearest(event).age)}
      >
        <text x={CHART.left} y={11}>
          Brighter ↑
        </text>
        <line x1={CHART.left} x2={CHART.width - CHART.right} y1={base} y2={base} stroke="#2a2d3a" />
        {ticks.map((kelvin) => (
          <text key={kelvin} x={heat(kelvin)} y={base + 14} textAnchor="middle">
            {kelvin.toLocaleString('en-US')}
          </text>
        ))}
        <text x={CHART.width - CHART.right} y={base + 29} textAnchor="end">
          K, cooler →
        </text>
        <path d={path} fill="none" stroke="#ffb454" strokeWidth={2} strokeLinejoin="round" />
        {down(now) > CHART.top && (
          <>
            <circle cx={across(now)} cy={down(now)} r={3} fill="#9a96a0" />
            <text x={across(now) - 7} y={down(now) + 4} textAnchor="end">
              {life === sunLife ? 'today' : 'Sun'}
            </text>
          </>
        )}
        {hovered && (
          <circle cx={across(hovered)} cy={down(hovered)} r={5} fill="none" stroke="#e4ddcb" />
        )}
        {state.light > 0 && down(state) < base && (
          <circle
            cx={across(state)}
            cy={down(state)}
            r={5}
            fill="#e4ddcb"
            stroke="#070910"
            strokeWidth={2}
          />
        )}
      </svg>
      <p className="muted">
        {life.stageAt(shown.age).name}: {describe(shown)}
      </p>
    </Chapter>
  );
}
