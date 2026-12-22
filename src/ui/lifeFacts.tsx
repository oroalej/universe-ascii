import { type PointerEvent, useState } from 'react';
import { visitLife } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { AU_KM } from '@/core/constants.ts';
import { EARTH_RADIUS_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import {
  type Stage,
  stageAt,
  stages,
  sinceBirth,
  sunAt,
  sunlightOnEarth,
  type SunState,
  swallowedAt,
  TODAY,
  wholeLife,
} from '@/core/stars/sunLife.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { Panel } from '@/ui/Panel.tsx';
import { useLive } from '@/ui/useLive.ts';

const SOURCES = [
  'The Sun as a giant, its mass, and the end of the planets: Schröder & Smith 2008, MNRAS 386, 155',
  'Up to 8 billion years: Bahcall, Pinsonneault & Basu 2001, ApJ 555, 990',
  'First swelling and the end of the helium: Sackmann, Boothroyd & Kraemer 1993, ApJ 418, 457, as quoted by R. Pogge, Ohio State University',
  'Course between those points: Hurley, Pols & Tout 2000, MNRAS 315, 543, computed with COSMIC',
  'Length of the late stages: Miller Bertolami 2016, A&A 588, A25',
  'Cooling of the white dwarf: Renedo et al. 2010, ApJ 717, 183',
  'Young Sun: D’Antona & Mazzitelli 1994, as quoted by Wuchterl & Tscharnuter 2003, A&A 398, 1081',
  'Shell of gas: Gesicki, Zijlstra & Miller Bertolami 2018, Nature Astronomy 2, 580',
  'Doubts about the Earth: arXiv 2304.07808. Planets on new orbits: Laskar & Gastineau 2009, Nature 459, 817',
  'Cells on a giant star: Paladini et al. 2018, Nature 553, 310',
];

/** "256 × today", "1/73 of today" */
const compared = (value: number): string =>
  value < 0.095 ? `1/${format.rough(1 / value)} of today` : `${format.number(value)} × today`;

function sizeText({ radius }: SunState): string {
  const km = 2 * radius * SUN_RADIUS_KM;
  if (radius < 0.05) return `${format.number(km / (2 * EARTH_RADIUS_KM))} × the Earth`;
  return km > 0.1 * AU_KM
    ? `${format.number(km / AU_KM)} au`
    : `${format.rough(km / 1e6)} million km`;
}

function facts(state: SunState): Fact[] {
  const sunlight = sunlightOnEarth(state);
  return [
    ['Age', format.longTime(sinceBirth(state.age))],
    ['Radius', compared(state.radius)],
    ['Width', sizeText(state)],
    ['Light', compared(state.light)],
    ['Surface', `${format.rough(state.temperature)} K`],
    ['Mass', compared(state.mass)],
    ['Sunlight on Earth', sunlight === null ? 'no Earth left' : compared(sunlight)],
  ];
}

/** Buttons to every stage. */
export function StageList({ stages: listed }: { stages: readonly Stage[] }) {
  const simulation = useSimulation();
  return (
    <ul className="moment-list">
      {listed.map((stage) => (
        <li key={stage.id}>
          <StageButton stage={stage} simulation={simulation} />
        </li>
      ))}
    </ul>
  );
}

function StageButton({ stage, simulation }: { stage: Stage; simulation: Simulation }) {
  const { life } = simulation;
  const current = life.active && stageAt(life.age).id === stage.id;
  return (
    <button
      type="button"
      className="moment"
      aria-current={current || undefined}
      onClick={() => visitLife(simulation, stage.start)}
    >
      <span>{stage.name}</span>
      <span className="muted">
        {format.capitalised(format.longTimeAway(stage.start - TODAY))}, for{' '}
        {format.longTime(stage.end - stage.start)}
      </span>
    </button>
  );
}

export function LifeInspector({ onClose }: { onClose: () => void }) {
  const simulation = useLive();
  const { life } = simulation;
  const state = sunAt(life.age);
  const stage = stageAt(state.age);
  const gone = ['mercury', 'venus', 'earth'].filter((id) => state.age > swallowedAt(id)).length;
  return (
    <Panel title="Life of the Sun" side="right" onClose={onClose}>
      <p className="muted">{stage.name}</p>
      <p>{stage.text}</p>
      <Facts title="At this age" facts={facts(state)} />
      {gone > 0 && (
        <p>
          {['Mercury is', 'Mercury and Venus are', 'Mercury, Venus and the Earth are'][gone - 1]}{' '}
          gone. The orbits of the others are {format.number(1 / state.mass)} times as wide as today.
        </p>
      )}
      <LightChart simulation={simulation} state={state} />
      <section>
        <h3>Stages</h3>
        <StageList stages={stages} />
      </section>
      <section>
        <h3>What is real here</h3>
        <p>
          The future comes from computer models that were fitted to the Sun, and checked against
          stars of every age. Size, light, warmth and mass follow them, and all sizes on screen are
          to scale. Time slows down where a lot happens; the time bar says how fast it goes.
        </p>
        <p>
          Models disagree about how large the giant gets, from about 170 to 256 times the Sun today,
          because nobody knows exactly how much mass it loses. In some of them the Earth just
          escapes. Here it does not, as in the model for the largest giant.
        </p>
        <p>
          Not known: the pattern on the surface, the shape of the last pulses and of the shell of
          gas. They are sketches. Where a planet will be on its orbit cannot be worked out so far
          ahead, so only the orbits are drawn, as today and widened. The stars in the background are
          those of today.
        </p>
        <details>
          <summary>Sources</summary>
          <ul className="sources">
            {SOURCES.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      </section>
    </Panel>
  );
}

const CHART = { width: 270, height: 200, left: 8, right: 8, top: 18, bottom: 34 };
/** Ends of the axes, as powers of ten. Hot is on the left, as astronomers draw it. */
const HEAT = { left: 5.05, right: 3.38 };
const LIGHT = { top: 3.9, bottom: -4.8 };

const across = ({ temperature }: SunState): number =>
  CHART.left +
  ((HEAT.left - Math.log10(temperature)) / (HEAT.left - HEAT.right)) *
    (CHART.width - CHART.left - CHART.right);
const down = ({ light }: SunState): number =>
  CHART.top +
  ((LIGHT.top - Math.log10(light)) / (LIGHT.top - LIGHT.bottom)) *
    (CHART.height - CHART.top - CHART.bottom);

const path = wholeLife
  .map((state, i) => `${i ? 'L' : 'M'}${across(state).toFixed(1)} ${down(state).toFixed(1)}`)
  .join('');
const now = sunAt(TODAY);
const TICKS = [30_000, 10_000, 3000];

/** Light against warmth: the chart in which astronomers follow a star. Pick a point to go there. */
function LightChart({ simulation, state }: { simulation: Simulation; state: SunState }) {
  const [hovered, setHovered] = useState<SunState | null>(null);
  const nearest = (event: PointerEvent<SVGSVGElement>): SunState => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * CHART.width;
    const y = ((event.clientY - box.top) / box.height) * CHART.height;
    const gap = (point: SunState) => Math.hypot(across(point) - x, down(point) - y);
    return wholeLife.reduce((best, point) => (gap(point) < gap(best) ? point : best));
  };
  const shown = hovered ?? state;
  const base = CHART.height - CHART.bottom;
  const heat = (temperature: number) => across({ ...now, temperature });
  return (
    <section>
      <h3>Light and warmth</h3>
      <svg
        className="life-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label={`The Sun’s path from bright and cool as a giant to hot and dim as a white dwarf. Now ${format.rough(state.temperature)} K, light ${compared(state.light)}.`}
        onPointerMove={(event) => setHovered(nearest(event))}
        onPointerLeave={() => setHovered(null)}
        onPointerUp={(event) => visitLife(simulation, nearest(event).age)}
      >
        <text x={CHART.left} y={11}>
          Brighter ↑
        </text>
        <line x1={CHART.left} x2={CHART.width - CHART.right} y1={base} y2={base} stroke="#2a2d3a" />
        {TICKS.map((kelvin) => (
          <text key={kelvin} x={heat(kelvin)} y={base + 14} textAnchor="middle">
            {kelvin.toLocaleString('en-US')}
          </text>
        ))}
        <text x={CHART.width - CHART.right} y={base + 29} textAnchor="end">
          K, cooler →
        </text>
        <path d={path} fill="none" stroke="#ffb454" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={across(now)} cy={down(now)} r={3} fill="#9a96a0" />
        <text x={across(now) - 7} y={down(now) + 4} textAnchor="end">
          today
        </text>
        {hovered && (
          <circle cx={across(hovered)} cy={down(hovered)} r={5} fill="none" stroke="#e4ddcb" />
        )}
        <circle
          cx={across(state)}
          cy={down(state)}
          r={5}
          fill="#e4ddcb"
          stroke="#070910"
          strokeWidth={2}
        />
      </svg>
      <p className="muted">
        {stageAt(shown.age).name}: {format.rough(shown.temperature)} K, light{' '}
        {compared(shown.light)}
      </p>
    </section>
  );
}
