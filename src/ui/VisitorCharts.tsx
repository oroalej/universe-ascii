import { type PointerEvent, useState } from 'react';
import { visitVisitors } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, GM_SUN } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { escapeVelocity } from '@/core/physics/properties.ts';
import { formatUtc } from '@/core/time/index.ts';
import { lightAt, magnitudesBelow } from '@/core/visitors/flicker.ts';
import { dateOf, visitById, type VisitorId, VISITORS } from '@/core/visitors/index.ts';
import { PASSES } from '@/core/visitors/passes.ts';
import * as format from '@/ui/format.ts';

const WIDTH = 280;
const PLOT = { left: 28, right: 4 };
const wide = WIDTH - PLOT.left - PLOT.right;
/** Where the pointer is on the plot, from 0 to 1. */
function shareOf(event: PointerEvent<SVGSVGElement>): number {
  const box = event.currentTarget.getBoundingClientRect();
  const along = ((event.clientX - box.left) / box.width) * WIDTH - PLOT.left;
  return Math.min(1, Math.max(0, along / wide));
}
const lineThrough = (points: readonly (readonly [x: number, y: number])[]): string =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** In step with the paths, but darker, for thin lines on the card. Labels go where there is room. */
const LINES: Readonly<
  Record<VisitorId, { name: string; color: string; label: readonly [au: number, up: number] }>
> = {
  oumuamua: { name: '’Oumuamua', color: '#d9713c', label: [58, -13] },
  borisov: { name: 'Borisov', color: '#2f8fd0', label: [58, 6] },
  'atlas-3i': { name: '3I/ATLAS', color: '#3aa655', label: [58, 6] },
};

/** Distances from the Sun, au, in steps of equal factors. */
const FAR = { from: 0.2, to: 60, ticks: [0.3, 1, 3, 10, 30] };
const FAST = { top: 18, base: 146, most: 100, lines: [25, 50, 75] };
const xOf = (au: number): number =>
  PLOT.left + (Math.log(au / FAR.from) / Math.log(FAR.to / FAR.from)) * wide;
const yOf = (kms: number): number =>
  FAST.base - (Math.min(kms, FAST.most) / FAST.most) * (FAST.base - FAST.top);
const farAt = (share: number): number => FAR.from * (FAR.to / FAR.from) ** share;
/** Any faster than this, and the Sun cannot hold it, km/s. */
const toLeave = (au: number): number => escapeVelocity(GM_SUN, au * AU_KM);
const speedOf = (id: VisitorId, au: number): number => Math.hypot(PASSES[id].far, toLeave(au));

const curve = (from: number, speed: (au: number) => number): string =>
  lineThrough(
    Array.from({ length: 97 }, (_, i) => {
      const au = from * (FAR.to / from) ** (i / 96);
      return [xOf(au), yOf(speed(au))] as const;
    }),
  );
const curves = VISITORS.map((id) => ({
  id,
  path: curve(PASSES[id].closest, (au) => speedOf(id, au)),
}));
const limit = curve(FAR.from, toLeave);

/** How fast each visitor is at any distance from the Sun, and what it takes to leave for good. */
export function SpeedChart({
  simulation,
  chosen,
}: {
  simulation: Simulation;
  /** The one that the story is about. */
  chosen: VisitorId | null;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const sun = simulation.snapshot.get('sun');
  const now = VISITORS.flatMap((id) => {
    const own = simulation.snapshot.get(id);
    if (!own || !sun) return [];
    const au = length(sub([0, 0, 0], own.position, sun.position)) / AU_KM;
    return au < FAR.to ? [{ id, au }] : [];
  });
  const shown = hovered ?? Math.max(PASSES['atlas-3i'].closest, 1.5);
  const says = VISITORS.filter((id) => shown >= PASSES[id].closest).map(
    (id) => `${LINES[id].name} ${speedOf(id, shown).toFixed(0)}`,
  );
  const reading = `At ${format.rough(shown)} au from the Sun: ${[...says, `needed to leave ${toLeave(shown).toFixed(0)} km/s`].join(', ')}.`;
  return (
    <>
      <svg
        className="life-chart moon-chart visitor-chart"
        viewBox={`0 0 ${WIDTH} ${FAST.base + 32}`}
        role="img"
        aria-label={`Speed by distance from the Sun. All three are always faster than it takes to leave. ${reading}`}
        onPointerMove={(event) => setHovered(farAt(shareOf(event)))}
        onPointerLeave={() => setHovered(null)}
      >
        <text x="0" y={10}>
          Speed, km/s
        </text>
        {FAST.lines.map((kms) => (
          <g key={kms}>
            <line className="grid" x1={PLOT.left} x2={WIDTH} y1={yOf(kms)} y2={yOf(kms)} />
            <text x="0" y={yOf(kms) + 4}>
              {kms}
            </text>
          </g>
        ))}
        {hovered !== null && (
          <line x1={xOf(shown)} x2={xOf(shown)} y1={FAST.top} y2={FAST.base} stroke="#6a6e80" />
        )}
        <path className="limit" d={limit} />
        <text x={xOf(0.23)} y={yOf(7)}>
          needed to leave
        </text>
        {curves.map(({ id, path }) => (
          <g key={id}>
            <path
              className="speed"
              d={path}
              stroke={LINES[id].color}
              opacity={chosen && chosen !== id ? 0.6 : 1}
            />
            <text
              x={xOf(LINES[id].label[0])}
              y={yOf(speedOf(id, 58)) - LINES[id].label[1]}
              textAnchor="end"
            >
              {LINES[id].name}
            </text>
          </g>
        ))}
        {now.map(({ id, au }) => (
          <circle
            key={id}
            className="now"
            cx={xOf(au)}
            cy={yOf(speedOf(id, au))}
            r={id === chosen ? 5 : 4}
            style={{ fill: LINES[id].color }}
          />
        ))}
        <line className="base" x1={PLOT.left} x2={WIDTH} y1={FAST.base} y2={FAST.base} />
        {FAR.ticks.map((au) => (
          <text key={au} x={xOf(au)} y={FAST.base + 14} textAnchor="middle">
            {au}
          </text>
        ))}
        <text x={PLOT.left} y={FAST.base + 28}>
          au from the Sun (the Earth is at 1)
        </text>
      </svg>
      <p className="muted">{reading}</p>
    </>
  );
}

/** The days on which the light changed most clearly in many telescopes. */
const NIGHTS = { from: dateOf('2017-10-25'), to: dateOf('2017-10-27') };
const LIGHT = { top: 20, base: 104, most: 3 };
const timeAt = (share: number): number => NIGHTS.from + share * (NIGHTS.to - NIGHTS.from);
const xAt = (tdb: number): number =>
  PLOT.left + ((tdb - NIGHTS.from) / (NIGHTS.to - NIGHTS.from)) * wide;
const yAt = (magnitudes: number): number =>
  LIGHT.top + (Math.min(magnitudes, LIGHT.most) / LIGHT.most) * (LIGHT.base - LIGHT.top);
const LEVELS = [1, 3, 10];

const samples = Array.from({ length: 289 }, (_, i) => timeAt(i / 288));
let known: readonly number[] | null = null;
/** How bright the drawn disc looks from the Earth at each time, in magnitudes below its best. */
function flicker({ system }: Simulation): readonly number[] | null {
  if (known) return known;
  const body = bodyById('oumuamua')!;
  const { rotation } = body;
  if (!rotation) return null;
  const [own, sun, earth] = [createState(), createState(), createState()];
  const light: number[] = [];
  for (const tdb of samples) {
    const there = [
      system.stateAt('oumuamua', tdb, own),
      system.stateAt('sun', tdb, sun),
      system.stateAt('earth', tdb, earth),
    ];
    if (!there.every(Boolean)) return null;
    const towards = (to: Readonly<Vec3>): Vec3 => sub([0, 0, 0], to, own.position);
    light.push(lightAt({ ...body, rotation }, tdb, towards(sun.position), towards(earth.position)));
  }
  const brightest = Math.max(...light);
  known = light.map((one) => magnitudesBelow(one, brightest));
  return known;
}

/** How the light of ’Oumuamua goes up and down while the drawn disc tumbles. Pick a time to go there. */
export function FlickerChart({ simulation }: { simulation: Simulation }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const light = flicker(simulation);
  if (!light) return null;
  const { tdb } = simulation.clock;
  const within = tdb >= NIGHTS.from && tdb <= NIGHTS.to;
  const shown = hovered ?? (within ? tdb : null);
  const below = (when: number): number => {
    const at = ((when - NIGHTS.from) / (NIGHTS.to - NIGHTS.from)) * (samples.length - 1);
    const i = Math.min(samples.length - 2, Math.floor(at));
    return light[i] + (light[i + 1] - light[i]) * (at - i);
  };
  const weaker = shown === null ? null : 10 ** (0.4 * below(shown));
  return (
    <>
      <svg
        className="life-chart moon-chart visitor-chart"
        viewBox={`0 0 ${WIDTH} ${LIGHT.base + 18}`}
        role="img"
        aria-label="Its light goes up and down several times a day, by up to about ten times."
        onPointerMove={(event) => setHovered(timeAt(shareOf(event)))}
        onPointerLeave={() => setHovered(null)}
        onPointerUp={(event) => {
          const visit = visitById('oumuamua');
          visitVisitors(simulation, 'oumuamua', visit.secondsAt(timeAt(shareOf(event))));
        }}
      >
        <text x="0" y={10}>
          Light that gets to us
        </text>
        {LEVELS.map((times) => {
          const y = yAt(2.5 * Math.log10(times));
          return (
            <g key={times}>
              <line className="grid" x1={PLOT.left} x2={WIDTH} y1={y} y2={y} />
              <text x="0" y={y + 4}>
                {times === 1 ? 'most' : `1/${times}`}
              </text>
            </g>
          );
        })}
        <path
          className="speed"
          d={lineThrough(samples.map((when, i) => [xAt(when), yAt(light[i])] as const))}
          stroke={LINES.oumuamua.color}
        />
        {shown !== null && (
          <circle className="now" cx={xAt(shown)} cy={yAt(below(shown))} r={4.5} />
        )}
        <line className="base" x1={PLOT.left} x2={WIDTH} y1={LIGHT.base} y2={LIGHT.base} />
        {[25, 26].map((day) => (
          <text key={day} x={xAt(dateOf(`2017-10-${day}`)) + 2} y={LIGHT.base + 14}>
            {day} Oct
          </text>
        ))}
      </svg>
      {shown !== null && weaker !== null && (
        <p className="muted">
          {formatUtc(shown).slice(5, 16)}:{' '}
          {weaker < 1.05
            ? 'as bright as it gets'
            : `${format.rough(weaker)} times fainter than at best`}
        </p>
      )}
    </>
  );
}
