import { weatherById } from '@/app/weather.ts';
import { type LookId, LOOKS, type ReachId } from '@/state/settings.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { landingById } from '@/core/landings/index.ts';
import { motionFrames, type MotionFrameId } from '@/core/physics/solarMotion.ts';
import { isWatcher } from '@/core/reach/watchers.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { lifeById } from '@/core/stars/lives.ts';
import type { LifeId } from '@/core/stars/starLife.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';

/** A view that can be written into the page address and read back. */
export interface SharedView {
  tdb: number | null;
  /** A body, another star, a planet of another star, or something in the line-up of sizes. */
  focus: string | null;
  /** A nebula, a galaxy or another place far outside. */
  place: string | null;
  /** A landing site on the body in focus. Yaw and pitch are then on the axes of that body. */
  site: string | null;
  /** A storm that the camera turns with, see app/weather.ts. */
  weather: string | null;
  /** What the menus show as the chosen view. The camera angles say the rest. */
  look: LookId | null;
  distance: number | null;
  yaw: number | null;
  pitch: number | null;
  motion: MotionFrameId | null;
  /** Whether the way forward is drawn at its real length. */
  trueLength: boolean;
  galaxy: boolean;
  /** The star whose life is told, and its age in years. Null outside such a story. */
  life: { star: LifeId; age: number } | null;
  /** The part of the story about our light and our radio, and seconds into it. Null outside that. */
  reach: { part: ReachId; seconds: number } | null;
  /** The star from which it looks back at the Earth. */
  seenFrom: string | null;
  /** The black holes of the first gravitational wave. */
  merger: boolean;
  /** Seconds before or after their crash. */
  seconds: number | null;
  /** Time on the map of nearby stars, in years from the date. */
  years: number | null;
}

function finite(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseLife(params: URLSearchParams): SharedView['life'] {
  const { id, opening } = lifeById(params.get('star'));
  return { star: id, age: finite(params.get('age')) ?? opening };
}

const REACH_PARTS: readonly ReachId[] = ['flash', 'radio', 'seen'];
function parseReach(params: URLSearchParams): SharedView['reach'] {
  const part = REACH_PARTS.find((id) => id === params.get('part')) ?? 'flash';
  return { part, seconds: Math.max(0, finite(params.get('at')) ?? 0) };
}

/** An explosion is a matter of days, so its age needs more than whole years. */
const lifeAge = (age: number): string => String(Number(age.toFixed(6)));

/** How the ids of places far outside are written. The list of galaxies may not be loaded yet. */
const PLACE = /^[a-z0-9-]+$/;

export function parseView(hash: string): SharedView {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const time = Date.parse(params.get('t') ?? '');
  const site = landingById(params.get('site') ?? '');
  const storm = weatherById(params.get('storm') ?? '');
  const focus = site?.body ?? storm?.body ?? params.get('focus');
  const distance = finite(params.get('d'));
  return {
    tdb: Number.isNaN(time) ? null : utcMsToTdb(time),
    focus: focus && (bodyById(focus) || starPlace(focus) || sizeEntry(focus)) ? focus : null,
    place: PLACE.exec(params.get('place') ?? '')?.[0] ?? null,
    site: site?.id ?? null,
    weather: site ? null : (storm?.id ?? null),
    look: LOOKS.find((look) => look === params.get('look')) ?? null,
    distance: distance !== null && distance > 0 ? distance : null,
    yaw: finite(params.get('yaw')),
    pitch: finite(params.get('pitch')),
    motion: motionFrames.find((frame) => frame.id === params.get('motion'))?.id ?? null,
    trueLength: params.get('length') === 'true',
    galaxy: params.get('view') === 'galaxy',
    life: params.get('view') === 'life' ? parseLife(params) : null,
    reach: params.get('view') === 'light' ? parseReach(params) : null,
    seenFrom: focus === 'earth' && isWatcher(params.get('from') ?? '') ? params.get('from') : null,
    merger: params.get('view') === 'black-holes',
    seconds: finite(params.get('seconds')),
    years: finite(params.get('years')),
  };
}

export function formatView(view: {
  tdb: number;
  focus: string;
  place?: string | null;
  site: string | null;
  weather?: string | null;
  look?: LookId | null;
  distance: number;
  yaw: number;
  pitch: number;
  motion: MotionFrameId | null;
  trueLength: boolean;
  galaxy: boolean;
  life?: SharedView['life'];
  reach?: SharedView['reach'];
  seenFrom?: string | null;
  /** Seconds before or after two black holes collide, while that is in view. */
  mergerSeconds?: number | null;
  years?: number;
}): string {
  const params = new URLSearchParams({
    t: `${formatUtc(view.tdb).replace(' ', 'T')}Z`,
    ...(view.galaxy
      ? { view: 'galaxy' }
      : view.place
        ? { place: view.place }
        : typeof view.mergerSeconds === 'number'
          ? { view: 'black-holes', seconds: view.mergerSeconds.toFixed(4) }
          : view.life
            ? { view: 'life', star: view.life.star, age: lifeAge(view.life.age) }
            : view.reach
              ? { view: 'light', part: view.reach.part, at: view.reach.seconds.toFixed(1) }
              : view.site
                ? { site: view.site }
                : view.weather
                  ? { storm: view.weather }
                  : { focus: view.focus }),
    d: view.distance.toPrecision(5),
    yaw: view.yaw.toFixed(3),
    pitch: view.pitch.toFixed(3),
  });
  if (view.seenFrom) params.set('from', view.seenFrom);
  if (view.years) params.set('years', view.years.toFixed(0));
  if (view.motion) params.set('motion', view.motion);
  if (view.look) params.set('look', view.look);
  if ((view.motion || view.galaxy) && view.trueLength) params.set('length', 'true');
  return `#${params.toString()}`;
}
