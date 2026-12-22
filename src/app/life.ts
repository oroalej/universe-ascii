import { currentOrbit } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodies } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, addScaled, cross, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { EARTH_RADIUS_KM, LIGHT_YEAR_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import {
  gasShell,
  orbitGrowth,
  secondsAt,
  stages,
  stageStarts,
  type StageId,
  STORY_SECONDS,
  type SunState,
  sunAt,
  swallowedAt,
} from '@/core/stars/sunLife.ts';

/**
 * How far away the camera stands over the story, so that the Sun visibly grows, but a white dwarf still
 * fills the view. Seconds into the story, and km.
 */
const startOf = (id: StageId): number => stageStarts[stages.findIndex((stage) => stage.id === id)];
/** Where the story opens when it comes from elsewhere, and the usual view of a star like today's. */
export const CLOSE = 10 * SUN_RADIUS_KM;
const GIANT = 4.4 * AU_KM;
const BEYOND_SHELL = 6 * LIGHT_YEAR_KM;
const DWARF_VIEW = 8 * 9470;
const SHOTS: readonly [seconds: number, distance: number][] = [
  [0, 2.1 * CLOSE],
  [startOf('young') + 5, CLOSE],
  [startOf('swelling'), CLOSE],
  [startOf('giant'), 2 * CLOSE],
  // By then the orbit of Mercury comes into view.
  [startOf('giant') + 9, 0.55 * AU_KM],
  [startOf('giant') + 16, 2.4 * AU_KM],
  [startOf('giant') + 21, GIANT],
  [startOf('helium') + 0.8, GIANT],
  [startOf('helium') + 5, 0.42 * AU_KM],
  [startOf('second-giant'), 0.5 * AU_KM],
  [startOf('second-giant') + 6, 3 * AU_KM],
  [startOf('shell') + 0.5, 3 * AU_KM],
  // The gas needs a few thousand years to get anywhere.
  [startOf('shell') + 7, BEYOND_SHELL],
  [startOf('dwarf') + 0.8, BEYOND_SHELL],
  [startOf('dwarf') + 5, DWARF_VIEW],
  [STORY_SECONDS, DWARF_VIEW],
];

/** Distance of the camera for a place in the story, before the user zooms. */
export function shotDistance(seconds: number): number {
  const next = SHOTS.findIndex(([at]) => at > seconds);
  if (next === -1) return SHOTS[SHOTS.length - 1][1];
  if (next === 0) return SHOTS[0][1];
  const [[from, near], [to, far]] = [SHOTS[next - 1], SHOTS[next]];
  const t = (seconds - from) / (to - from);
  return near * (far / near) ** (t * t * (3 - 2 * t));
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.45;
/** Closest view, in radii of the Sun at that age. */
const CLOSEST = 1.15;
/** The least distance after a jump, in the same radii. */
const ROOM = 2.6;
/** Smallest radius on screen, in marks. */
const LEAST_MARKS = { sun: 1.8, companion: 1 };
/** Radius, compared with the Sun today, below which the Earth is the better measure. */
const EARTH_SCALE = 0.05;
/** Room between the Sun and what stands next to it, in radii of the smaller and the larger one. */
const GAP = { smaller: 0.45, larger: 0.13 };
/** Seconds of the story in which a swallowed planet's orbit fades. */
const FADE_SECONDS = 1.6;

export interface OrbitView {
  id: string;
  name: string;
  color: Readonly<Vec3>;
  /** Of the whole ellipse, relative to the camera, km on ecliptic axes. */
  center: Vec3;
  major: Vec3;
  minor: Vec3;
  /** 0 when it is gone. */
  strength: number;
  /** Whether it has just gone into the Sun. */
  doomed: boolean;
}

/** What stands next to the Sun to show how large it is. */
export interface Companion {
  id: 'sun' | 'earth';
  local: Vec3;
  /** Towards the right of the picture. */
  right: Vec3;
  radius: number;
}

/** Everything that the scene shows of the Sun at one age. */
export interface LifeView {
  state: SunState;
  /** The Sun, relative to the camera, km on ecliptic axes. */
  local: Vec3;
  /** km. Larger than in reality when it would vanish otherwise. */
  drawRadius: number;
  pixels: number;
  companion: Companion | null;
  orbits: OrbitView[];
}

const planets = bodies.filter(({ kind }) => kind === 'planet');

/** Moves the story and the camera on by one frame. */
export function advanceLife(simulation: Simulation, seconds: number): void {
  const { life, rig } = simulation;
  if (!life.active) return;
  life.advance(seconds);
  const wanted = shotDistance(life.seconds);
  const radius = sunAt(life.age).radius * SUN_RADIUS_KM;
  const eased = life.shot * (wanted / life.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  // After a jump the Sun may be hundreds of times larger at once. Never end up inside it.
  const next = Math.max(eased, ROOM * radius);
  rig.carry(next / life.shot, CLOSEST * radius);
  life.shot = next;
}

/** @param markAngle angle covered by one mark at the centre of the view, radians */
export function lifeView(simulation: Simulation, markAngle: number): LifeView | null {
  const { life, rig } = simulation;
  const sun = simulation.views.get('sun');
  if (!life.active || !sun?.available) return null;
  const state = sunAt(life.age);
  const local: Vec3 = [...sun.local];
  const mark = markAngle * sun.cameraDistance;
  const radius = state.radius * SUN_RADIUS_KM;
  const drawRadius = Math.max(radius, LEAST_MARKS.sun * mark);
  return {
    state,
    local,
    drawRadius,
    pixels: drawRadius / mark,
    companion: drawRadius > radius ? null : companionOf(state, local, mark, rig),
    orbits: planets.flatMap((planet) => orbitView(simulation, planet, state, local)),
  };
}

function companionOf(
  { radius }: SunState,
  sun: Vec3,
  mark: number,
  { up, backward }: Simulation['rig'],
): Companion | null {
  // Next to its own twin there is nothing to compare.
  if (Math.abs(Math.log(radius)) < 0.05) return null;
  const id = radius < EARTH_SCALE ? 'earth' : 'sun';
  const own = radius * SUN_RADIUS_KM;
  const size = Math.max(
    id === 'earth' ? EARTH_RADIUS_KM : SUN_RADIUS_KM,
    LEAST_MARKS.companion * mark,
  );
  const right = cross([0, 0, 0], up, backward);
  normalize(right, right);
  const away = own + size + GAP.smaller * Math.min(own, size) + GAP.larger * Math.max(own, size);
  return { id, radius: size, right, local: addScaled([0, 0, 0], sun, right, away) };
}

function orbitView(
  simulation: Simulation,
  body: (typeof planets)[number],
  state: SunState,
  sun: Vec3,
): OrbitView[] {
  const orbit = currentOrbit(simulation, body);
  if (!orbit) return [];
  const growth = orbitGrowth(state);
  const toView = (icrf: Readonly<Vec3>): Vec3 => {
    const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);
    return scale(place, place, growth);
  };
  const end = swallowedAt(body.id);
  const since = state.age > end ? simulation.life.seconds - secondsAt(end) : 0;
  const left = Math.max(0, 1 - since / FADE_SECONDS);
  if (left === 0) return [];
  const size = (orbit.semiMajorAxis * growth) / simulation.rig.distance;
  // From close up it is only a line across the view, and from far away a speck.
  const strength = Math.min(1, Math.max(0, 3.2 - size)) * Math.min(1, Math.max(0, size * 30 - 0.6));
  return [
    {
      id: body.id,
      name: body.name,
      color: body.appearance.color,
      center: add([0, 0, 0], sun, toView(orbit.center)),
      major: toView(orbit.major),
      minor: toView(orbit.minor),
      strength: strength * left,
      doomed: since > 0,
    },
  ];
}

export const shellView = (simulation: Simulation) =>
  simulation.life.active ? gasShell(simulation.life.age) : null;
