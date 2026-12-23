import { currentOrbit } from '@/app/orbits.ts';
import { OVERVIEW } from '@/app/poses.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodies } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, addScaled, cross, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { type Plasma, plasmaAt, pulsarGlow } from '@/core/stars/plasma.ts';
import { EARTH_RADIUS_KM, LIGHT_YEAR_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import type { GasShell, LifeId, StarKind, StarLife, StarState } from '@/core/stars/starLife.ts';
import {
  fireballStrength,
  heavyLife,
  heaviestLife,
  redDwarfLife,
} from '@/core/stars/otherLives.ts';
import { orbitGrowth, sunLife, swallowedAt } from '@/core/stars/sunLife.ts';

const ABOVE = { yaw: OVERVIEW.yaw, pitch: 0.42 };

type Shot = readonly [seconds: number, distance: number];
const startIn =
  ({ stages, stageStarts }: StarLife) =>
  (id: string): number =>
    stageStarts[stages.findIndex((stage) => stage.id === id)];

/** Where the story opens when it comes from elsewhere, and the usual view of a star like today's. */
export const CLOSE = 10 * SUN_RADIUS_KM;
/** How far one can zoom out: enough for a whole cloud of wreckage before it fades. */
export const FARTHEST = 600 * LIGHT_YEAR_KM;
const GIANT = 4.4 * AU_KM;
const BEYOND_SHELL = 6 * LIGHT_YEAR_KM;
const DWARF_VIEW = 8 * 9470;

const sun = startIn(sunLife);
const small = startIn(redDwarfLife);
const heavy = startIn(heavyLife);
const heaviest = startIn(heaviestLife);

/**
 * How far away the camera stands over each story, so that the star visibly grows, but what is left of it still
 * fills the view. Seconds into the story, and km.
 */
const SHOTS: Readonly<Record<LifeId, readonly Shot[]>> = {
  sun: [
    [0, 2.1 * CLOSE],
    [sun('young') + 4, 0.75 * CLOSE],
    [sun('steady'), 0.62 * CLOSE],
    [sun('swelling'), 0.75 * CLOSE],
    [sun('giant'), 2 * CLOSE],
    // By then the orbit of Mercury comes into view.
    [sun('giant') + 9, 0.55 * AU_KM],
    [sun('giant') + 16, 2.4 * AU_KM],
    [sun('giant') + 21, GIANT],
    [sun('helium') + 0.8, GIANT],
    [sun('helium') + 5, 0.42 * AU_KM],
    [sun('second-giant'), 0.5 * AU_KM],
    [sun('second-giant') + 6, 3 * AU_KM],
    [sun('shell') + 0.5, 3 * AU_KM],
    // The gas needs a few thousand years to get anywhere.
    [sun('shell') + 7, BEYOND_SHELL],
    [sun('dwarf') + 0.8, BEYOND_SHELL],
    [sun('dwarf') + 5, DWARF_VIEW],
    [sunLife.seconds, DWARF_VIEW],
  ],
  'red-dwarf': [
    [0, 0.6 * CLOSE],
    [2, 0.11 * CLOSE],
    [small('helium-dwarf') + 1, 0.11 * CLOSE],
    [small('helium-dwarf') + 5, 0.028 * CLOSE],
  ],
  heavy: [
    [0, 5 * CLOSE],
    [heavy('supergiant') + 0.5, 9 * CLOSE],
    [heavy('supergiant') + 3.3, 16 * AU_KM],
    [heavy('last-fuels') + 6, 22 * AU_KM],
    // The blast breaks through 3.8 seconds in.
    [heavy('supernova') + 3.5, 22 * AU_KM],
    [heavy('supernova') + 5.5, 60 * AU_KM],
    [heavy('supernova') + 7.5, 190 * AU_KM],
    [heavy('supernova') + 11, 330 * AU_KM],
    [heavy('supernova') + 14.5, 440 * AU_KM],
    ...[0, 3, 6, 9, 12].map((after): Shot => {
      const seconds = heavy('wreckage') + after;
      return [seconds, 3.1 * heavyLife.gas(heavyLife.ageAt(seconds))!.radius];
    }),
    [heavy('neutron-star') + 0.6, 220 * LIGHT_YEAR_KM],
    [heavy('neutron-star') + 5, 130],
  ],
  heaviest: [
    [0, 9 * CLOSE],
    [heaviest('losing-layers') - 1, 20 * CLOSE],
    [heaviest('losing-layers') + 2, 44 * AU_KM],
    [heaviest('losing-layers') + 13.8, 44 * AU_KM],
    [heaviest('bare-core') + 3, 0.8 * CLOSE],
    [heaviest('black-hole') + 6, 0.8 * CLOSE],
    [heaviest('black-hole') + 11, 850],
  ],
};

/** From where the camera looks at each star. */
export const LIFE_POSES: Readonly<Record<LifeId, { yaw: number; pitch: number }>> = {
  // A little above the orbits, so that they open up around the star.
  ...{ sun: ABOVE, 'red-dwarf': ABOVE, heavy: ABOVE },
  // With the middle of the Milky Way behind the black hole, which could not be seen otherwise.
  heaviest: { yaw: 1.52, pitch: 0.13 },
};

/** Distance of the camera for a place in the story, before the user zooms. */
export function shotDistance({ id }: StarLife, seconds: number): number {
  const shots = SHOTS[id];
  const next = shots.findIndex(([at]) => at > seconds);
  if (next === -1) return shots[shots.length - 1][1];
  if (next === 0) return shots[0][1];
  const [[from, near], [to, far]] = [shots[next - 1], shots[next]];
  const t = (seconds - from) / (to - from);
  return near * (far / near) ** (t * t * (3 - 2 * t));
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.45;
/** Closest view, in radii of the star at that age. Next to a black hole, light bends too much to draw it here. */
const CLOSEST = { ball: 1.15, hole: 5 };
/** The least distance after a jump, in the same radii. */
const ROOM = 2.6;
/** Smallest radius on screen, in marks. */
const LEAST_MARKS = { sun: 1.8, companion: 1 };
/** Radii, compared with the Sun today, below which Jupiter, the Earth and a small moon are the better measure. */
const JUPITER_SCALE = 0.3;
const EARTH_SCALE = 0.05;
const MOON_SCALE = 0.001;
/** Room between the star and what stands next to it, in radii of the smaller and the larger one. */
const GAP = { smaller: 0.45, larger: 0.13 };
/** Mean radii. Phobos, a moon of Mars, is about as wide as a neutron star. */
const COMPANION_KM = { sun: SUN_RADIUS_KM, jupiter: 69_911, earth: EARTH_RADIUS_KM, phobos: 11.08 };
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

/** What stands next to the star to show how large it is. */
export interface Companion {
  id: 'sun' | 'jupiter' | 'earth' | 'phobos';
  local: Vec3;
  /** Towards the right of the picture. */
  right: Vec3;
  radius: number;
}

/** Everything that the scene shows of the star at one age. */
export interface LifeView {
  state: StarState;
  kind: StarKind;
  /** How much of it can still be seen, 0 to 1. */
  strength: number;
  /** What streams and bursts out of it. */
  plasma: Plasma;
  /** The star, relative to the camera, km on ecliptic axes. */
  local: Vec3;
  /** km. Larger than in reality when it would vanish otherwise. */
  drawRadius: number;
  pixels: number;
  /**
   * How a black hole bends the light of the sky: the way to it, and the square of the angle at which a star right
   * behind it shows up as a ring, 4 G M / (c² distance).
   */
  lens: { towards: Vec3; strength: number } | null;
  companion: Companion | null;
  orbits: OrbitView[];
  /** Whether those are only there to show how large the star is. */
  borrowed: boolean;
}

const planets = bodies.filter(({ kind }) => kind === 'planet');

/** Moves the story and the camera on by one frame. */
export function advanceLife(simulation: Simulation, seconds: number): void {
  const { life, rig } = simulation;
  if (!life.active) return;
  // The story waits for the camera, or a long flight would miss an explosion.
  if (!rig.flying) life.advance(seconds);
  const wanted = shotDistance(life.story, life.seconds);
  const radius = life.story.stateAt(life.age).radius * SUN_RADIUS_KM;
  const hole = life.story.kindAt(life.age) === 'black-hole';
  const eased = life.shot * (wanted / life.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  // After a jump the star may be hundreds of times larger at once. Never end up inside it.
  const next = Math.max(eased, ROOM * radius);
  rig.carry(next / life.shot, (hole ? CLOSEST.hole : CLOSEST.ball) * radius);
  life.shot = next;
}

/**
 * How wide the dark disc of a black hole looks, as the radius of a ball in its place: Synge 1966, MNRAS 131, 463.
 * Light that passes within 2.6 radii of the hole falls in.
 */
const shadowRadius = (hole: number, distance: number): number =>
  (27 ** 0.5 / 2) * hole * Math.sqrt(1 - hole / distance) || hole;

/** @param markAngle angle covered by one mark at the centre of the view, radians */
export function lifeView(simulation: Simulation, markAngle: number): LifeView | null {
  const { life, rig } = simulation;
  const sun = simulation.views.get('sun');
  if (!life.active || !sun?.available) return null;
  const { story, age } = life;
  const state = story.stateAt(age);
  const kind = story.kindAt(age);
  const local: Vec3 = [...sun.local];
  const mark = markAngle * sun.cameraDistance;
  const own = state.radius * SUN_RADIUS_KM;
  const hole = kind === 'black-hole';
  const radius = hole ? shadowRadius(own, sun.cameraDistance) : own;
  const drawRadius = Math.max(radius, LEAST_MARKS.sun * mark);
  return {
    state,
    kind,
    strength: kind === 'fireball' ? fireballStrength(age) : 1,
    plasma: plasmaAt(story, age),
    local,
    drawRadius,
    pixels: drawRadius / mark,
    lens: hole
      ? { towards: normalize([0, 0, 0], local), strength: (2 * own) / sun.cameraDistance }
      : null,
    companion: drawRadius > radius ? null : companionOf(state.radius, radius, local, mark, rig),
    orbits: planets.flatMap((planet) => orbitView(simulation, planet, state, local)),
    borrowed: story !== sunLife,
  };
}

function companionOf(
  radius: number,
  own: number,
  star: Vec3,
  mark: number,
  { up, backward }: Simulation['rig'],
): Companion | null {
  // Next to its own twin there is nothing to compare.
  if (Math.abs(Math.log(radius)) < 0.05) return null;
  const id =
    radius < MOON_SCALE
      ? 'phobos'
      : radius < EARTH_SCALE
        ? 'earth'
        : radius < JUPITER_SCALE
          ? 'jupiter'
          : 'sun';
  const size = Math.max(COMPANION_KM[id], LEAST_MARKS.companion * mark);
  const right = cross([0, 0, 0], up, backward);
  normalize(right, right);
  const away = own + size + GAP.smaller * Math.min(own, size) + GAP.larger * Math.max(own, size);
  return { id, radius: size, right, local: addScaled([0, 0, 0], star, right, away) };
}

function orbitView(
  simulation: Simulation,
  body: (typeof planets)[number],
  state: StarState,
  sun: Vec3,
): OrbitView[] {
  const orbit = currentOrbit(simulation, body);
  if (!orbit) return [];
  const { story, seconds } = simulation.life;
  const own = story === sunLife;
  const growth = own ? orbitGrowth(state) : 1;
  const toView = (icrf: Readonly<Vec3>): Vec3 => {
    const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);
    return scale(place, place, growth);
  };
  const end = own ? swallowedAt(body.id) : Infinity;
  const since = state.age > end ? seconds - story.secondsAt(end) : 0;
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

/** Gas far around the star, and how much a pulsar in its middle lights up. */
export function shellView({ life }: Simulation): (GasShell & { pulsar: number }) | null {
  const gas = life.active ? life.story.gas(life.age) : null;
  return gas && { ...gas, pulsar: pulsarGlow(life.story, life.age) };
}
