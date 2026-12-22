import type { Simulation } from '@/app/Simulation.ts';
import type { SurfacePoint } from '@/core/orientation/index.ts';
import {
  centralView,
  type EclipseType,
  hiddenShare,
  magnitudeAt,
  onMap,
} from '@/core/physics/eclipse.ts';
import { formatUtc } from '@/core/time/index.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

export const ECLIPSE_NAMES: Record<EclipseType, string> = {
  total: 'Total',
  annular: 'Annular',
  hybrid: 'Total and annular',
  partial: 'Partial',
};

const EXPLAINED: Record<EclipseType, string> = {
  total: 'Inside the small outline the Moon covers the whole Sun.',
  annular:
    'The Moon is too far away to cover the whole Sun. Inside the small outline a ring of it stays.',
  hybrid:
    'Along the middle of the path the Moon just covers the whole Sun. At the ends it is a little too far away, and a ring stays.',
  partial: 'The full shadow misses the Earth, so the Moon covers only a part of the Sun.',
};

/** Before this year nobody can know how far the Earth will have turned. */
const LAST_SURE_YEAR = 2040;

const placeText = ({ lat, lon }: SurfacePoint): string =>
  `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`;

function clockText(seconds: number): string {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes > 0 ? `${minutes} min ` : ''}${whole % 60} s`;
}

/** The solar eclipse that is under way, if there is one. */
export function EclipseSection({ simulation }: { simulation: Simulation }) {
  const { eclipses, snapshot } = simulation;
  const { tdb } = snapshot;
  const eclipse = eclipses.at(tdb);
  const peak = eclipse && eclipses.shadow(eclipse.greatest);
  if (!eclipse || !peak) return null;
  const view = centralView(eclipses.shadow, tdb);
  const greatest = formatUtc(eclipse.greatest);
  const facts: Fact[] = [
    ['Kind', ECLIPSE_NAMES[eclipse.type]],
    ['Greatest', `${greatest.slice(11, 16)} UTC`],
    ['Greatest at', placeText(onMap(eclipse.place))],
    eclipse.type === 'partial' && [
      'Most of the Sun hidden',
      `${(hiddenShare(peak, eclipse.place) * 100).toFixed(0)}%`,
    ],
    eclipse.type !== 'partial' &&
      eclipse.central && [
        'Moon’s width',
        `${magnitudeAt(peak, eclipse.place, true).toFixed(3)} × the Sun’s`,
      ],
    eclipse.type !== 'partial' && [
      'Shadow now',
      view ? placeText(onMap(view.place)) : 'Off the Earth',
    ],
    view !== null && [
      view.total ? 'Darkness lasts' : 'Ring lasts',
      `${clockText(view.seconds)} there`,
    ],
    view?.width != null && ['Width of the path', format.distance(view.width)],
    view !== null && ['Speed', format.speed(view.speed)],
  ];
  return (
    <Chapter id="eclipse" title="Solar eclipse">
      <Facts facts={facts} />
      <p>
        {EXPLAINED[eclipse.type]}
        {eclipse.type !== 'partial' &&
          ' Around it the Sun is partly hidden, less and less further out.'}
        {Number(greatest.slice(0, 4)) > LAST_SURE_YEAR &&
          ' This far ahead the path may lie a little further east or west, because nobody knows exactly how fast the Earth will turn.'}
      </p>
    </Chapter>
  );
}
