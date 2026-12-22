import { type PointerEvent, useMemo, useState } from 'react';
import { visitLife } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { AU_KM } from '@/core/constants.ts';
import { EARTH_RADIUS_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { plasmaAt } from '@/core/stars/plasma.ts';
import { lives } from '@/core/stars/lives.ts';
import type { Stage, StarLife, StarState } from '@/core/stars/starLife.ts';
import { sunLife, sunlightOnEarth, swallowedAt, TODAY } from '@/core/stars/sunLife.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { lifeNotes, PLASMA_NOTE } from '@/ui/lifeNotes.tsx';
import { Panel } from '@/ui/Panel.tsx';
import { useLive } from '@/ui/useLive.ts';

/** Around the collapse of a core, years: from here on ages are told from that moment. */
const NEAR_COLLAPSE = { before: 5000, after: 5e6 };

/** An age, told as suits the star: "in 7.59 billion years", "12.2 million years old", "40 days after the collapse". */
export function momentIn(life: StarLife, age: number): string {
  if (life === sunLife) return format.longTimeAway(age - TODAY);
  const since = age - (life.collapse ?? Infinity);
  if (since >= 0 && since < NEAR_COLLAPSE.after) {
    return since === 0 ? 'the collapse' : `${format.longTime(since)} after the collapse`;
  }
  if (since < 0 && since > -NEAR_COLLAPSE.before) {
    return `${format.longTime(since)} before the collapse`;
  }
  return age === 0 ? 'newborn' : `${format.longTime(age)} old`;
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
  return [
    ['Age', format.longTime(life.sinceBirth(state.age))],
    ['Radius', compared(state.radius, to)],
    ['Width', sizeText(state)],
    ['Light', compared(state.light, to)],
    ...(gone ? [] : [['Surface', `${amount(state.temperature)} K`] satisfies Fact]),
    ['Mass', compared(state.mass, to)],
    ...(own
      ? [
          [
            'Sunlight on Earth',
            sunlight === null ? 'no Earth left' : compared(sunlight, to),
          ] satisfies Fact,
        ]
      : []),
  ];
}

function plasmaFacts(life: StarLife, age: number): Fact[] {
  const { activity, corona, slow, fast, speed } = plasmaAt(life, age);
  if (life.kindAt(age) !== 'star') return [];
  const [from, to] = speed ?? [0, 0];
  const wind = from === to ? `about ${amount(from)} km/s` : `${from} to ${to} km/s`;
  const hot = corona > 0.5;
  return [
    ['Hot corona', hot ? 'yes' : corona > 0 ? 'coming apart' : 'no'],
    // Only for the Sun is there a law that compares it with today.
    life === sunLife && hot && ['X-rays, ultraviolet', compared(activity, 'today')],
    ['Wind', speed ? wind : Math.max(corona, slow, fast) > 0 ? 'speed not known' : 'none'],
  ];
}

/** A stage and the star it belongs to. */
export type StageOfLife = readonly [life: StarLife, stage: Stage];

/** Buttons to every stage. */
export function StageList({ stages, named }: { stages: readonly StageOfLife[]; named?: boolean }) {
  const simulation = useSimulation();
  return (
    <ul className="moment-list">
      {stages.map(([life, stage]) => (
        <li key={`${life.id} ${stage.id}`}>
          <StageButton life={life} stage={stage} simulation={simulation} named={named} />
        </li>
      ))}
    </ul>
  );
}

interface StageButtonProps {
  life: StarLife;
  stage: Stage;
  simulation: Simulation;
  /** Whether to say which star it is about. */
  named?: boolean;
}

function StageButton({ life, stage, simulation, named }: StageButtonProps) {
  const { active, story, age } = simulation.life;
  const current = active && story === life && life.stageAt(age).id === stage.id;
  return (
    <button
      type="button"
      className="moment"
      aria-current={current || undefined}
      onClick={() => visitLife(simulation, life, stage.start)}
    >
      <span>{stage.name}</span>
      <span className="muted">
        {named && `${life.name}: `}
        {format.capitalised(momentIn(life, stage.start))}, for{' '}
        {format.longTime(stage.end - stage.start)}
      </span>
    </button>
  );
}

export function LifeInspector({ onClose }: { onClose: () => void }) {
  const simulation = useLive();
  const { story, age } = simulation.life;
  const state = story.stateAt(age);
  const stage = story.stageAt(age);
  const notes = lifeNotes[story.id];
  const gone =
    story === sunLife
      ? ['mercury', 'venus', 'earth'].filter((id) => state.age > swallowedAt(id)).length
      : 0;
  return (
    <Panel title={story.title} side="right" onClose={onClose}>
      <div className="life-stars" role="group" aria-label="Star">
        {lives.map((life) => (
          <button
            key={life.id}
            type="button"
            className="button"
            aria-pressed={life === story}
            onClick={() => visitLife(simulation, life)}
          >
            {life.name}
          </button>
        ))}
      </div>
      <p className="muted">{stage.name}</p>
      <p>{stage.text}</p>
      <Facts title="At this age" facts={facts(story, state)} />
      <section>
        <h3>Plasma</h3>
        <p>{stage.plasma}</p>
        <p className="muted">
          Nearly all of a star is plasma: gas so hot that electrons have come off its atoms.
        </p>
      </section>
      <Facts title="Plasma above the surface" facts={plasmaFacts(story, age)} />
      {gone > 0 && (
        <p>
          {['Mercury is', 'Mercury and Venus are', 'Mercury, Venus and the Earth are'][gone - 1]}{' '}
          gone. The orbits of the others are {format.number(1 / state.mass)} times as wide as today.
        </p>
      )}
      <LightChart life={story} simulation={simulation} state={state} />
      <section>
        <h3>Stages</h3>
        <StageList stages={story.stages.map((one) => [story, one] as const)} />
      </section>
      <section>
        <h3>What is real here</h3>
        {notes.text}
        <p>{PLASMA_NOTE}</p>
        <details>
          <summary>Sources</summary>
          <ul className="sources">
            {notes.sources.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      </section>
    </Panel>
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
    <section>
      <h3>Light and warmth</h3>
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
    </section>
  );
}
