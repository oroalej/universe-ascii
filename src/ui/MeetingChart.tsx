import { type PointerEvent, useMemo, useState } from 'react';
import { visitMeeting } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { apartAt, birthRateAt, type Outcome, starFrames } from '@/core/galaxy/meeting.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import * as format from '@/ui/format.ts';

const CHART = { width: 270, left: 8, right: 8 };
/** Top and bottom of both curves, and where the years are written. */
const APART = { top: 16, base: 92 };
const BIRTHS = { top: 112, base: 152 };
const STEP = 25;
const BILLION = 1000;

const wide = CHART.width - CHART.left - CHART.right;

/** Both curves, on axes that just hold them. */
function chartOf(outcome: Outcome) {
  const merges = outcome.id === 'merge';
  // Before the simulation begins, they only come closer.
  const start = merges ? starFrames.times[0] : 0;
  const { end } = outcome;
  const times = Array.from({ length: (end - start) / STEP + 1 }, (_, i) => start + i * STEP);
  const x = (myr: number): number => CHART.left + ((myr - start) / (end - start)) * wide;
  const curve = (valueAt: (myr: number) => number, { top, base }: typeof APART) => {
    const most = Math.max(...times.map(valueAt));
    const y = (myr: number): number => base - (valueAt(myr) / most) * (base - top);
    const line = times
      .map((myr, i) => `${i === 0 ? 'M' : 'L'}${x(myr).toFixed(1)} ${y(myr).toFixed(1)}`)
      .join('');
    return { y, line };
  };
  const ticks: number[] = [];
  const every = merges ? BILLION : 2 * BILLION;
  for (let myr = Math.ceil(start / every) * every; myr <= end; myr += every) ticks.push(myr);
  return {
    ...{ start, end, x, ticks },
    apart: curve((myr) => apartAt(outcome.id, myr), APART),
    births: merges ? curve(birthRateAt, BIRTHS) : null,
    bottom: merges ? BIRTHS.base : APART.base,
  };
}

interface MeetingChartProps {
  simulation: Simulation;
  outcome: Outcome;
  myr: number;
}

/** How far apart the galaxies are over time, and how many stars are born. Pick a moment to go there. */
export function MeetingChart({ simulation, outcome, myr }: MeetingChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const { start, end, x, ticks, apart, births, bottom } = useMemo(
    () => chartOf(outcome),
    [outcome],
  );
  const momentAt = (event: PointerEvent<SVGSVGElement>): number => {
    const box = event.currentTarget.getBoundingClientRect();
    const along = ((event.clientX - box.left) / box.width) * CHART.width - CHART.left;
    return start + Math.min(1, Math.max(0, along / wide)) * (end - start);
  };
  const shown = Math.max(start, hovered ?? myr);
  const distance = `${format.farAway(apartAt(outcome.id, shown) * KPC_KM)} apart`;
  const born = births ? `, ${birthRateAt(shown).toFixed(1)} Suns of new stars a year` : '';
  const says = `${format.capitalised(format.longTimeAway(shown * 1e6))}: ${distance}${born}`;
  return (
    <>
      <svg
        className="life-chart"
        viewBox={`0 0 ${CHART.width} ${bottom + 18}`}
        role="img"
        aria-label={says}
        onPointerMove={(event) => setHovered(momentAt(event))}
        onPointerLeave={() => setHovered(null)}
        onPointerUp={(event) => visitMeeting(simulation, outcome, momentAt(event))}
      >
        <line x1={x(shown)} x2={x(shown)} y1={APART.top} y2={bottom} stroke="#3a3e50" />
        <text x={CHART.width - CHART.right} y={11} textAnchor="end">
          Distance between the middles
        </text>
        <path d={apart.line} fill="none" stroke="#ffb454" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={x(shown)} cy={apart.y(shown)} r={4} fill="#e4ddcb" />
        {births && (
          <>
            <text x={CHART.width - CHART.right} y={BIRTHS.top - 4} textAnchor="end">
              New stars
            </text>
            <path d={births.line} fill="none" stroke="#ff6f91" strokeWidth={2} />
            <circle cx={x(shown)} cy={births.y(shown)} r={4} fill="#e4ddcb" />
          </>
        )}
        <line
          x1={CHART.left}
          x2={CHART.width - CHART.right}
          y1={bottom}
          y2={bottom}
          stroke="#2a2d3a"
        />
        {ticks.map((tick) => (
          <text key={tick} x={x(tick)} y={bottom + 14} textAnchor="middle">
            {tick / BILLION}
          </text>
        ))}
        <text x={CHART.left} y={bottom + 14}>
          Billion years
        </text>
      </svg>
      <p className="muted">{says}</p>
    </>
  );
}
