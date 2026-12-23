import type { PointerEvent } from 'react';
import { visitMoonStory } from '@/app/actions.ts';
import { DISTANCE, moonAt, type MoonState } from '@/core/moon/drift.ts';
import { evidence, TABLE_RADIUS } from '@/core/moon/evidence.ts';
import { daysAt, moonStory } from '@/core/moon/story.ts';
import { useLive } from '@/ui/useLive.ts';

const WIDTH = 280;
const OLDEST = 4.5e9;
const across = (ago: number): number => (1 - ago / OLDEST) * WIDTH;

const TIMES = Array.from({ length: 171 }, (_, i) => 4.429e9 * (1 - i / 170));

interface PlotProps {
  /** What is on it, with its unit. */
  name: string;
  /** Value at the top of the plot, and the lines across it. */
  top: number;
  lines: readonly number[];
  value: (state: MoonState) => number;
  /** From old rocks: the value, and how far it may be off. */
  measured: readonly { id: string; ago: number; value: number; off: number }[];
  ago: number;
  bottom: number;
}

const HEIGHT = 84;

function Plot({ name, top, lines, value, measured, ago, bottom }: PlotProps) {
  const down = (height: number): number => bottom - (height / top) * HEIGHT;
  const way = TIMES.map(
    (time) => `${across(time).toFixed(1)},${down(value(moonAt(time))).toFixed(1)}`,
  ).join(' ');
  return (
    <>
      <text x="0" y={bottom - HEIGHT - 12}>
        {name}
      </text>
      {lines.map((line) => (
        <g key={line}>
          <line className="grid" x1="0" x2={WIDTH} y1={down(line)} y2={down(line)} />
          <text x="0" y={down(line) - 3}>
            {line}
          </text>
        </g>
      ))}
      <polyline points={way} />
      {measured.map((rock) => (
        <g key={rock.id} className="rock">
          <line
            x1={across(rock.ago)}
            x2={across(rock.ago)}
            y1={down(rock.value - rock.off)}
            y2={down(rock.value + rock.off)}
          />
          <circle cx={across(rock.ago)} cy={down(rock.value)} r="2.6" />
        </g>
      ))}
      {ago >= 0 && (
        <circle className="now" cx={across(ago)} cy={down(value(moonAt(ago)))} r="4.5" />
      )}
    </>
  );
}

/** How far the Moon was and how long a day, with what old rocks say. Pick a time to go there. */
export function MoonDriftChart({ ago }: { ago: number }) {
  const simulation = useLive();
  const visit = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const time = Math.min(4.42e9, Math.max(0, (1 - share) * OLDEST));
    visitMoonStory(simulation, moonStory.secondsAt(daysAt(time)));
  };
  return (
    <>
      <svg
        className="life-chart moon-chart"
        viewBox={`0 0 ${WIDTH} 252`}
        role="img"
        aria-label="The Moon moved away quickly at first and then slowly, up to 384 thousand km today. The day grew from a few hours to 24."
        onPointerUp={visit}
      >
        <Plot
          name="Distance of the Moon, thousand km"
          top={420}
          lines={[100, 200, 300, 400]}
          value={({ distance }) => distance / 1000}
          measured={evidence.map(({ id, ago: then, away: [value, off] }) => ({
            ...{ id, ago: then },
            value: (value * TABLE_RADIUS) / 1000,
            off: (off * TABLE_RADIUS) / 1000,
          }))}
          ago={ago}
          bottom={104}
        />
        <Plot
          name="Length of a day, hours"
          top={26}
          lines={[6, 12, 18, 24]}
          value={({ day }) => day}
          measured={evidence.map(({ id, ago: then, day: [value, off] }) => ({
            ...{ id, ago: then, value, off },
          }))}
          ago={ago}
          bottom={220}
        />
        <line className="base" x1="0" x2={WIDTH} y1={220} y2={220} />
        {[4, 3, 2, 1].map((billions) => (
          <text key={billions} x={across(billions * 1e9)} y={234} textAnchor="middle">
            {billions}
          </text>
        ))}
        <text x={WIDTH} y={234} textAnchor="end">
          today
        </text>
        <text x="0" y={249}>
          billion years ago
        </text>
      </svg>
      <p className="muted">
        The line is computed. <span className="moon-rock">Orange</span> points come from old rocks,
        with how far off they may be. Today the Moon is {Math.round(DISTANCE / 1000)} thousand km
        away.
      </p>
    </>
  );
}
