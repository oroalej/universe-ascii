import { BoxGeometry, type BufferGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import { fromSun, type Spot } from '@/core/missions/moonBase.ts';
import type { Fire } from '@/scene/missionModels.ts';
import {
  clamp,
  DARK,
  ease,
  mix,
  onGround,
  pool,
  type Shine,
  type Thing,
} from '@/scene/moonBaseParts.ts';
import { DOOR, dustSheet, HINGE, RING_FIRE, SHIP_FIRE, shipLift } from '@/scene/moonBaseShips.ts';
import { build, paint } from '@/scene/parts/craft.ts';

/**
 * How the ships, masts and vehicles of the Moon base move. All of it follows from the seconds after the first landing.
 * Years go by in two minutes of the film, so nothing here has its real speed.
 */

export type Span = readonly [from: number, to: number];
export type Move = Thing['move'];

/** Stands still at a spot from some moment on. */
export const stays =
  (spot: Spot, heading: number, from = -Infinity, until = Infinity): Move =>
  (mesh, seconds) => {
    mesh.position.set(0, ...fromSun(spot));
    mesh.rotation.set(-heading * DEG, 0, 0);
    return seconds >= from && seconds < until;
  };

/** How high above the ground a ship is that comes down, m: it falls fast at first, and slower all the time. */
const heightAt = (seconds: number, [from, to]: Span, high: number) =>
  high * (1 - clamp((seconds - from) / (to - from))) ** 2.5;

/** Comes down from high above the view, a little from the side as it still has some of its speed around the Moon. */
const lands =
  (spot: Spot, heading: number, span: Span, high: number): Move =>
  (mesh, seconds) => {
    const up = heightAt(seconds, span, high);
    const [east, north] = fromSun(spot);
    mesh.position.set(up, east + 0.12 * up, north - 0.09 * up);
    // It leans against that speed.
    const lean = 0.09 * ease(up, 0, 0.12 * high);
    mesh.rotation.set(-heading * DEG, 0, 0);
    mesh.rotateY(-lean * Math.cos(heading * DEG)).rotateZ(lean * Math.sin(heading * DEG));
    return seconds >= span[0];
  };

/** Where and when something lands, from how high above, how far it blows the dust, and when it leaves again. */
export interface Landing {
  spot: Spot;
  span: Span;
  high: number;
  radius: number;
  rises?: Span;
}
/** Seconds until the dust has settled after the engines stop. */
const SETTLES = 26;

/** How strong a landing blows the dust, 0 to 1, and how much of it has settled. */
function blows({ span, high, radius, rises }: Landing, seconds: number): [number, number] | null {
  const leaving = rises !== undefined && seconds >= rises[0];
  const above = leaving
    ? high * clamp((seconds - rises[0]) / (rises[1] - rises[0])) ** 2.5
    : heightAt(seconds, span, high);
  const near = 1 - clamp(above / (3.2 * radius));
  const over = leaving ? 0 : ease(seconds, span[1], span[1] + SETTLES);
  return seconds < span[0] || near <= 0 || over >= 1 ? null : [near, over];
}

/** The dust under a ship and the light of its fire. One thing is enough, as they land one after the other. */
export function dust(landings: readonly Landing[]): Thing {
  const size = 62;
  const light = pool(
    0.34 * size,
    [0.5, 0, 0],
    [onGround(0.95, 0.92, 1.1), onGround(0.52, 0.5, 0.6)],
  );
  return {
    geometry: build([...dustSheet(size), light]).hull,
    flat: true,
    move: (mesh, seconds, clock) => {
      for (const landing of landings) {
        const now = blows(landing, seconds);
        if (!now) continue;
        const [near, over] = now;
        const { spot, radius } = landing;
        const shake = 1 + 0.05 * Math.sin(clock * 23) + 0.04 * Math.sin(clock * 37);
        const wide = (radius / size) * near ** 0.6 * shake * (1 + 0.4 * over);
        // It is a very flat cone, and sinks into the ground when it settles.
        mesh.position.set(mix(0.02, -0.03 * radius, over), ...fromSun(spot));
        mesh.rotation.set(0.05 * Math.sin(clock * 9), 0, 0);
        mesh.scale.set(radius / size, wide, wide);
        return true;
      }
      return false;
    },
  };
}

/** m above the ground at which a Starship comes into view. */
const STARSHIP_HIGH = 3600;

const burns = (fire: Fire, from: number, until: number, grows = 6): Fire => ({
  ...{ ...fire, from, until, grows },
});

/** The clear glow of a fire has no body of its own, but needs one to belong to. */
const wick = (): BufferGeometry => paint(new BoxGeometry(0.1, 0.1, 0.1), DARK, [30, 0, 0]);

/** What a part of the story adds to the base. */
export interface Chapter {
  things: Thing[];
  landings: Landing[];
  shines: Shine[];
}
interface Lander {
  hull: BufferGeometry;
  spot: Spot;
  heading: number;
  span: Span;
}

/** How a Starship lands with cargo, and leaves again if it does. */
export const starshipLanding = (spot: Spot, span: Span, rises?: Span): Landing => ({
  ...{ spot, span, rises, high: STARSHIP_HIGH, radius: 62 },
});
/**
 * A Starship that lands with cargo: its engines, and for the last metres the ring of small ones high on its sides.
 * @param rises when it leaves again, for one that does
 */
export function starshipLands({ hull, spot, heading, span }: Lander, rises?: Span): Thing[] {
  const last = 34;
  const down = lands(spot, heading, span, STARSHIP_HIGH);
  const move: Move = (mesh, seconds, clock) => {
    if (!rises || seconds < rises[0]) return down(mesh, seconds, clock);
    stays(spot, heading)(mesh, seconds, clock);
    mesh.position.x = STARSHIP_HIGH * clamp((seconds - rises[0]) / (rises[1] - rises[0])) ** 2.5;
    return seconds < rises[1];
  };
  const between =
    ([from, to]: Span): Move =>
    (mesh, seconds, clock) =>
      seconds > from && seconds < to && move(mesh, seconds, clock);
  return [
    { geometry: hull, casts: true, glow: burns(SHIP_FIRE, span[0], span[1] - last), move },
    {
      geometry: wick(),
      glow: burns(RING_FIRE, span[1] - last - 8, span[1] + 3),
      move: between([span[1] - last - 10, span[1] + 4]),
    },
    ...(rises
      ? [
          {
            geometry: wick(),
            glow: burns(SHIP_FIRE, rises[0] - 5, rises[1]),
            move: between([rises[0] - 6, rises[1]]),
          },
        ]
      : []),
  ];
}

/** m above the ground at which a robot lander comes into view. */
const LANDER_HIGH = 1500;
export const landerLanding = (spot: Spot, span: Span, radius = 26): Landing => ({
  ...{ spot, span, radius, high: LANDER_HIGH },
});
/** A lander with engines at its lower end. What rides on it uses the same move. */
export const landerLands = ({ hull, spot, heading, span }: Lander, fire: Fire): Thing => ({
  ...{ geometry: hull, casts: true },
  glow: burns(fire, span[0], span[1] + 2, 4),
  rests: span[1] + 2,
  move: landerComes(spot, heading, span),
});
export const landerComes = (spot: Spot, heading: number, span: Span): Move =>
  lands(spot, heading, span, LANDER_HIGH);

/**
 * What the door of a cargo ship does, which is also its lift: it folds down, and goes to the ground and up again.
 * Each way down has the moment at which it starts and at which it arrives.
 */
type Lift = readonly Span[];
/** Seconds that it stands still below, and above before it goes down, and that the door takes to fold. */
const WAITS = { below: 12, above: 18, folds: 24 } as const;
/** How high the floor of the lift is when it is down, m. */
const LOWEST = 0.3;
/** The middle of the lift, m from the middle of the ship. */
export const LIFT_AHEAD = HINGE + 4.5;

/** Seconds in which the empty lift goes up again. */
const GOES_UP = 40;

/** How far the door is folded out, 0 to 1, and how high the lift is, m. */
function liftAt(seconds: number, lift: Lift): { open: number; low: number } {
  const opens = lift[0][0] - WAITS.above - WAITS.folds;
  let below = 0;
  lift.forEach((down, i) => {
    below += ease(seconds, ...down);
    const up = down[1] + WAITS.below;
    const next = lift[i + 1]?.[0] ?? Infinity;
    below -= ease(seconds, up, Math.min(up + GOES_UP, next - WAITS.above));
  });
  const closes = closed(lift) - WAITS.folds;
  return {
    open: ease(seconds, opens, opens + WAITS.folds) - ease(seconds, closes, closes + WAITS.folds),
    low: mix(DOOR.low, LOWEST, below),
  };
}
/** When the door is a part of the hull again. */
export const closed = (lift: Lift): number =>
  lift[lift.length - 1][1] + WAITS.below + GOES_UP + WAITS.folds;

export function liftOf(spot: Spot, heading: number, landing: Span, lift: Lift): Thing {
  const ship = lands(spot, heading, landing, STARSHIP_HIGH);
  return {
    geometry: build(shipLift()).hull,
    casts: true,
    move: (mesh, seconds, clock) => {
      const { open, low } = liftAt(seconds, lift);
      // Until the ship stands, it is a part of the hull.
      if (!ship(mesh, seconds, clock)) return false;
      mesh
        .translateX(low)
        .translateZ(HINGE)
        .rotateY((Math.PI / 2) * open);
      return true;
    },
  };
}

/**
 * Something that a cargo ship brings. It comes up through the floor of the hold, rolls out on to the lift, and goes down
 * with it. Its own way begins when it is below.
 * @param run on which way of the lift it comes down
 * @param place m to the right, and further out, on the lift
 */
export function unloaded(
  { spot, heading, lift }: { spot: Spot; heading: number; lift: Lift },
  run: number,
  [aside, further]: readonly [number, number],
  then: Move,
): Move {
  const [starts, arrives] = lift[run];
  // The first load waits behind the closed door.
  const comes = run === 0 ? -Infinity : starts - 40;
  return (mesh, seconds, clock) => {
    if (seconds >= arrives + 6) return then(mesh, seconds, clock);
    if (seconds < (run === 0 ? starts - WAITS.above - WAITS.folds : comes)) return false;
    stays(spot, heading)(mesh, seconds, clock);
    const { low } = liftAt(seconds, lift);
    const rises = run === 0 ? 1 : ease(seconds, comes, comes + 18);
    const out = ease(seconds, starts - 16, starts - 1);
    const off = ease(seconds, arrives, arrives + 6);
    mesh
      .translateX(out > 0 ? mix(low + 0.12, 0, off) : DOOR.low + 0.12 - 7 * (1 - rises))
      .translateY(aside)
      .translateZ(mix(0.1, LIFT_AHEAD, out) + further);
    return true;
  };
}

/** Something that stands at its place in the geometry already grows up to its full height, with a soft start and end. */
export const rises =
  (low: number, [from, to]: Span): Move =>
  (mesh, seconds) => {
    mesh.position.set(low, 0, 0);
    mesh.scale.set(Math.max(0.004, ease(seconds, from, to)), 1, 1);
    return seconds >= from;
  };

/**
 * Drives straight from one spot to another.
 * @param looks where it looks before it starts, and where it has to look in the end, degrees
 */
export const glides =
  (from: Spot, to: Spot, looks: readonly [number, number], span: Span): Move =>
  (mesh, seconds) => {
    const share = ease(seconds, ...span);
    const [[east, north], [toEast, toNorth]] = [fromSun(from), fromSun(to)];
    const way = Math.atan2(toEast - east, toNorth - north);
    // The shorter way around, at the start and during the last part.
    const turn = (heading: number) => {
      const angle = heading * DEG - way;
      return Math.atan2(Math.sin(angle), Math.cos(angle));
    };
    const [first, last] = [1 - ease(share, 0, 0.1), ease(share, 0.82, 1)];
    mesh.position.set(0, mix(east, toEast, share), mix(north, toNorth, share));
    mesh.rotation.set(-(way + turn(looks[0]) * first + turn(looks[1]) * last), 0, 0);
    return true;
  };
