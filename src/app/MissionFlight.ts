import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { attitude } from '@/app/missionAttitude.ts';
import { axesAlong, column, Turning } from '@/app/Turning.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { groundRadius, longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  copy,
  cross,
  distance,
  length,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import {
  burnAt,
  type Craft,
  type CraftLook,
  type Mission,
  phaseAt,
  standsAt,
} from '@/core/missions/index.ts';
import type { Rest } from '@/core/missions/Mission.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';

type Docking = NonNullable<Craft['docks']>;

const PREFIX = 'mission-';
/** What the camera calls a craft, so that it is never mistaken for a landing site. */
export const craftPlace = (id: string): string => PREFIX + id;

/** Radius on the screen below which a craft is only a dot, in marks. */
const LEAST_MARKS = 1.5;

/** Where the air glows around something that falls into it: height in km, and speed in km/s. */
const GLOW: Partial<Record<CraftLook, { on: string; below: number; from: number }>> = {
  capsule: { on: 'earth', below: 105, from: 3.2 },
  'orion-capsule': { on: 'earth', below: 105, from: 3.2 },
  'orion-burnt': { on: 'earth', below: 105, from: 3.2 },
  huygens: { on: 'titan', below: 550, from: 1.5 },
  'cassini-breaking': { on: 'saturn', below: 2500, from: 5 },
  'starship-entry': { on: 'mars', below: 95, from: 2.2 },
};

/** One craft at the moment shown. All in km and km/s on ecliptic axes. */
export interface CraftView {
  readonly craft: Craft;
  /** False before its flight and after it. */
  available: boolean;
  /** Relative to the solar system barycentre. */
  readonly position: Vec3;
  readonly velocity: Vec3;
  /** Relative to the camera. */
  readonly local: Vec3;
  look: CraftLook;
  name: string;
  /** Seconds in the mission since it began to look like this. */
  age: number;
  /** Whether its main engine runs, or the air glows around it. */
  burning: boolean;
  /** Whether that engine runs now or in a moment, so that the craft turns for it before it starts. */
  aims: boolean;
  /** Its own axes as columns: ahead, to the left, up. Null until it is shown. */
  readonly axes: Mat3 | null;
  readonly turning: Turning;
  /** Half its length. */
  radius: number;
  drawRadius: number;
  /** Radius on the screen, in marks. */
  pixels: number;
}

/** Half the length of each look, km. */
const RADIUS: Readonly<Record<CraftLook, number>> = {
  'launch-tower': 0.065,
  'saturn-v': 0.0555,
  'saturn-v-upper': 0.034,
  'saturn-v-bare': 0.0305,
  'third-stage': 0.0185,
  turnaround: 0.0185,
  'apollo-stack': 0.0205,
  'apollo-docked': 0.009,
  'apollo-reunited': 0.0075,
  columbia: 0.0056,
  capsule: 0.002,
  drogues: 0.0145,
  parachutes: 0.025,
  afloat: 0.003,
  eagle: 0.0047,
  'eagle-landed': 0.0047,
  'eagle-upper': 0.0022,
  'eagle-base': 0.0047,
  // As far as its rocks go.
  tranquility: 0.8,
  'mobile-launcher': 0.095,
  sls: 0.05,
  'sls-core': 0.05,
  'sls-bare': 0.044,
  'icps-orion': 0.0125,
  icps: 0.008,
  orion: 0.0095,
  'orion-capsule': 0.0026,
  'orion-burnt': 0.0026,
  'orion-drogues': 0.016,
  'orion-mains': 0.032,
  'orion-afloat': 0.004,
  'cassini-huygens': 0.0055,
  'cassini-breaking': 0.0055,
  cassini: 0.0055,
  'rosetta-philae': 0.016,
  rosetta: 0.016,
  huygens: 0.00135,
  'huygens-parachute': 0.012,
  'huygens-landed': 0.00065,
  philae: 0.0014,
  abydos: 0.06,
  sais: 0.095,
  steins: 3.4,
  lutetia: 61,
  'starship-tower': 0.09,
  'moon-stack': 0.0622,
  'super-heavy': 0.0362,
  'super-heavy-landing': 0.0362,
  'moon-starship': 0.0261,
  'moon-starship-landing': 0.0261,
  'moon-starship-landed': 0.0261,
  depot: 0.0261,
  tanker: 0.0261,
  starship: 0.0261,
  'starship-entry': 0.0261,
  'starship-landing': 0.0261,
  'starship-landed': 0.0261,
  // As far as most of what stands there.
  'moon-base': 0.35,
  'mars-base': 0.5,
};

/** A model with this look is measured from the other end of the craft than the one before it. */
const OTHER_END: ReadonlySet<CraftLook> = new Set<CraftLook>(['apollo-stack', 'huygens-parachute']);
/** Its model begins turned as the craft was before, so that its axes can point along the flight at once. */
const TURNED_INSIDE: CraftLook = 'cassini-breaking';
/** A craft gets ready for a burn so many seconds of the replay before it. */
const TURNS_BEFORE = 3.4;
/** The replay jumped if it is this far from where it was in the last picture, seconds. */
const SEEKS = 0.6;

/** These turn exactly with the ground, however fast time goes. */
const STANDING: ReadonlySet<CraftLook> = new Set<CraftLook>([
  ...(['launch-tower', 'eagle-base', 'tranquility'] as const),
  ...(['huygens-landed', 'afloat', 'abydos', 'sais'] as const),
  ...(['mobile-launcher', 'orion-afloat', 'steins', 'lutetia'] as const),
  ...(['starship-tower', 'moon-starship-landed', 'moon-base'] as const),
  ...(['starship-landed', 'mars-base'] as const),
]);

/** What lies or stands around a craft. It has no name as a whole, and is no dot from afar. */
export const ROCKS: ReadonlySet<CraftLook> = new Set<CraftLook>([
  ...(['tranquility', 'abydos', 'sais'] as const),
  ...(['moon-base', 'mars-base'] as const),
]);

/** Launch pads, with all that stands on them. */
export const PADS: ReadonlySet<CraftLook> = new Set<CraftLook>([
  'launch-tower',
  'mobile-launcher',
  'starship-tower',
]);

/** So many mean radii from the middle of a body, and closer, its own shape counts. */
const AT_GROUND = 1.01;

const NOWHERE_ELSE: Readonly<Vec3> = [0, 0, 0];
/** Two craft this close are docking. */
const DOCKING_KM = 0.05;

/** Where the craft of a mission are, how they are turned, and how large they look. */
export class MissionFlight {
  list: readonly CraftView[] = [];
  private story: Mission | null = null;
  private readonly state = createState();
  /** Where the replay was in the last picture, seconds. */
  private shownAt = 0;
  /** From the main craft to the one in view, while they are about to dock and shortly after that, km. */
  private readonly gap: Vec3 = [0, 0, 0];

  /** What the camera looks at next to each craft that it is at or has just left, from the place of that, km. */
  readonly aims = new Map<string, Readonly<Vec3>>();

  /** The craft that the camera was at last, so that it can fly away from there when the mission is no longer shown. */
  private left: { place: string; center: string; offset: Vec3 } | null = null;

  constructor(private readonly simulation: Simulation) {}

  get(id: string): CraftView | undefined {
    return this.list.find(({ craft }) => craft.id === id);
  }

  /** A craft, or the main one while the other is a part of that. */
  whole(id: string): CraftView | undefined {
    const own = this.get(id);
    return own?.available ? own : this.list[0]?.available ? this.list[0] : own;
  }

  /** For the camera. */
  locate(place: string, out: Vec3): boolean {
    if (!place.startsWith(PREFIX)) return false;
    const id = place.slice(PREFIX.length);
    const view = this.whole(id);
    if (!view?.available) return this.locateLeft(place, out);
    copy(out, view.position);
    if (view.craft.id !== id) add(out, out, this.gap);
    add(out, out, this.aims.get(place) ?? NOWHERE_ELSE);
    const { center } = this.simulation.mission.stage;
    const middle = this.simulation.views.get(center);
    if (middle) this.left = { place, center, offset: sub([0, 0, 0], out, middle.position) };
    return true;
  }

  private locateLeft(place: string, out: Vec3): boolean {
    const { left } = this;
    const middle = left?.place === place && this.simulation.views.get(left.center);
    if (!middle) return false;
    add(out, middle.position, left.offset);
    return true;
  }

  /** Whether the path of the craft has arrived. */
  get ready(): boolean {
    const { store, mission } = this.simulation;
    return store.flight(mission.story.id, mission.story.craft[0].id).length > 0;
  }

  /** How much of the Sun the body of this stage leaves in view, as seen from the main craft: 0 to 1. */
  get sunSeen(): number {
    const { views, mission } = this.simulation;
    const [main] = this.list;
    const sun = views.get('sun');
    const near = views.get(mission.stage.center);
    if (!main?.available || !sun?.available || !near?.available || near === sun) return 1;
    return sunlightOn(this.simulation, main.position, sun, near);
  }

  /** Brings the craft to the date of the last snapshot. */
  updatePositions(): void {
    const { mission, snapshot } = this.simulation;
    if (!mission.active) {
      this.list = [];
      this.story = null;
      return;
    }
    if (this.story !== mission.story) {
      this.story = mission.story;
      this.list = mission.story.craft.map(createView);
    }
    const { tdb } = snapshot;
    const soon = mission.story.dateAt(mission.story.secondsAt(tdb) + TURNS_BEFORE);
    for (const view of this.list) {
      const { craft } = view;
      view.available = tdb >= craft.phases[0].from && this.stateAt(craft, tdb, this.state);
      if (!view.available) continue;
      apply(view.position, ICRF_TO_ECLIPTIC, this.state.position);
      apply(view.velocity, ICRF_TO_ECLIPTIC, this.state.velocity);
      const phase = phaseAt(craft, tdb);
      if (view.look !== phase.look) {
        if (OTHER_END.has(phase.look)) view.turning.swapEnds();
        if (phase.look === TURNED_INSIDE) view.turning.reset();
      }
      view.look = phase.look;
      view.name = phase.name;
      view.age = (tdb - (phase.since ?? phase.from)) * SECONDS_PER_DAY;
      view.radius = RADIUS[phase.look];
      if (craft.lowers) this.lower(view, craft.lowers, tdb);
      if (craft.docks) this.dock(view, craft.docks, tdb);
      if (craft.trails) this.trail(view, craft.trails, tdb);
      view.burning = GLOW[phase.look] ? this.glows(view) : burnAt(craft, tdb) !== undefined;
      view.aims = view.burning || burnAt(craft, soon) !== undefined;
    }
  }

  /** The other craft is in the list before this one. */
  private dock(view: CraftView, { with: id, at, over, apart }: Docking, tdb: number): void {
    const other = this.get(id);
    const share = Math.min(1, 1 - ((at - tdb) * SECONDS_PER_DAY) / over);
    if (!other?.available || share <= 0) return;
    const away = distance(view.position, other.position);
    const wanted = away + (apart - away) * share ** 2 * (3 - 2 * share);
    const way = sub([0, 0, 0], view.position, other.position);
    addScaled(view.position, other.position, way, wanted / away);
  }

  /** So far it has the place of the other craft. */
  private trail(view: CraftView, { gaps }: NonNullable<Craft['trails']>, tdb: number): void {
    const own = relativeTo(this.simulation, view, this.simulation.mission.stage.center);
    if (!own) return;
    const next = gaps.findIndex(([date]) => date > tdb);
    const [from, before] = gaps[Math.max(0, next - 1)];
    const [to, after] = gaps.at(next)!;
    const share = to > from ? (tdb - from) / (to - from) : 0;
    const gap = before + (after - before) * share ** 2 * (3 - 2 * share);
    addScaled(view.position, view.position, own.velocity, -gap / length(own.velocity));
  }

  private lower(view: CraftView, lowers: NonNullable<Craft['lowers']>, tdb: number): void {
    const next = lowers.findIndex(([date]) => date > tdb);
    if (next === 0) return;
    const [from, before] = lowers.at(next === -1 ? -1 : next - 1)!;
    const [to, after] = lowers.at(next)!;
    const by = to > from ? before + ((after - before) * (tdb - from)) / (to - from) : after;
    const own = relativeTo(this.simulation, view, this.simulation.mission.stage.center);
    if (own) addScaled(view.position, view.position, own.position, -by / length(own.position));
  }

  /** Whether a capsule is in air that is thick enough, and still fast enough, to glow. */
  private glows(view: CraftView): boolean {
    const { on, below, from } = GLOW[view.look]!;
    const own = relativeTo(this.simulation, view, on);
    const body = bodyById(on);
    if (!own || !body) return false;
    const height = length(own.position) - longestRadius(body.radius);
    return height < below && length(own.velocity) > from;
  }

  /** @param markAngle angle covered by one mark at the centre of the view, radians */
  updateCamera(camera: Readonly<Vec3>, markAngle: number, seconds: number): void {
    this.updateGap(seconds);
    const { mission } = this.simulation;
    // Whoever moves the slider finds everything in its place.
    const jumped = Math.abs(mission.seconds - this.shownAt) > SEEKS;
    this.shownAt = mission.seconds;
    for (const view of this.list) {
      if (!view.available || jumped) view.turning.reset();
      if (!view.available) continue;
      const held = view.craft.beside && this.hold(view, view.craft.beside);
      sub(view.local, view.position, camera);
      const away = Math.max(1e-6, length(view.local));
      view.drawRadius = Math.max(view.radius, LEAST_MARKS * markAngle * away);
      view.pixels = view.drawRadius / (away * markAngle);
      const wanted = held ? null : attitude(this.simulation, view);
      if (!wanted) continue;
      if (STANDING.has(view.look)) view.turning.reset();
      view.turning.follow(wanted, seconds);
    }
  }

  /** After a docking the view slides over to the whole, instead of jumping there. */
  private updateGap(seconds: number): void {
    const { gap, list, simulation } = this;
    const own = this.get(simulation.mission.stage.craft);
    if (!own || !list[0].available) return;
    if (!own.available) scale(gap, gap, Math.exp(-seconds));
    else if (sub(gap, own.position, list[0].position) && length(gap) > DOCKING_KM) {
      gap.fill(0);
    }
  }

  /**
   * Two craft that are docked turn as one, nose to nose. The other one is in the list before this one.
   * @returns whether they are, and not only close to it
   */
  private hold(view: CraftView, { of, places, docked }: NonNullable<Craft['beside']>): boolean {
    const other = this.get(of);
    const { tdb } = this.simulation.snapshot;
    if (!docked || !other?.available || !other.axes) return false;
    const [close, held, off, apart] = docked;
    const share = tdb < held ? (tdb - close) / (held - close) : (apart - tdb) / (apart - off);
    if (share <= 0) return false;
    const place = apply([0, 0, 0], other.axes, placeAt(places, tdb));
    add(place, place, other.position);
    lerp(view.position, view.position, place, eased(Math.min(1, share)));
    if (share < 1) return false;
    const [nose, back] = [column(other.axes, 0), column(other.axes, 2)];
    view.turning.reset();
    view.turning.follow(axesAlong(scale(nose, nose, -1), scale(back, back, -1)), 0);
    return true;
  }

  /** Next to another craft, on axes that point ahead, to the left and away from the body below them. */
  private besideAt(
    { of, places }: NonNullable<Craft['beside']>,
    tdb: number,
    out: StateVector,
  ): boolean {
    const other = this.get(of);
    const middle = this.simulation.snapshot.get(this.simulation.mission.stage.center);
    if (!other || !middle || tdb > places.at(-1)![0] || !this.stateAt(other.craft, tdb, out)) {
      return false;
    }
    const [ahead, left, up] = placeAt(places, tdb);
    const place = sub([0, 0, 0], out.position, middle.position);
    const x = normalize([0, 0, 0], sub([0, 0, 0], out.velocity, middle.velocity));
    const y = normalize([0, 0, 0], cross([0, 0, 0], place, x));
    const z = cross([0, 0, 0], x, y);
    addScaled(out.position, out.position, x, ahead);
    addScaled(out.position, out.position, y, left);
    addScaled(out.position, out.position, z, up);
    return true;
  }

  /** Position and speed of a craft on ICRF axes, seen from the solar system barycentre. */
  private stateAt(craft: Craft, tdb: number, out: StateVector): boolean {
    const { id, trails, passes, beside } = craft;
    if (beside) return this.besideAt(beside, tdb, out);
    if (passes) {
      const other = this.get(passes.by)!.craft;
      const since = (tdb - passes.at) * SECONDS_PER_DAY;
      if (Math.abs(since) > passes.within || !this.stateAt(other, tdb, out)) return false;
      addScaled(out.position, add(out.position, out.position, passes.from), passes.speed, since);
      add(out.velocity, out.velocity, passes.speed);
      return true;
    }
    if (trails) {
      const other = this.get(trails.of)!.craft;
      return tdb <= trails.gaps.at(-1)![0] && this.stateAt(other, tdb, out);
    }
    const rest = standsAt(craft, tdb);
    if (rest) return this.standing(rest, tdb, out);
    const { store, snapshot, mission } = this.simulation;
    const legs = store.flight(mission.story.id, id);
    const leg = legs.find(({ track }) => tdb >= track.start && tdb <= track.end);
    if (!leg?.track.stateAt(tdb, out)) return false;
    if (leg.center === 'ssb') return true;
    const from = snapshot.get(leg.center);
    if (!from) return false;
    add(out.position, out.position, from.position);
    add(out.velocity, out.velocity, from.velocity);
    return true;
  }

  /** It turns with the ground on which it stands. */
  private standing(rest: Rest, tdb: number, out: StateVector): boolean {
    const { store, snapshot, mission } = this.simulation;
    const body = bodyById(rest.on);
    const from = snapshot.get(rest.on);
    const leg = store
      .flight(mission.story.id, rest.of)
      .find(({ track }) => rest.at >= track.start && rest.at <= track.end);
    if (!body || !from || !leg?.track.stateAt(rest.at, out)) return false;
    const { position } = out;
    apply(position, ICRF_TO_ECLIPTIC, position);
    applyTranspose(position, bodyAxes(body, rest.at), position);
    if (!body.appearance.shape && !rest.aloft) {
      const radii = semiAxes(body.radius);
      scale(position, position, 1 / Math.hypot(...position.map((value, i) => value / radii[i])));
    }
    const step = 10 / SECONDS_PER_DAY;
    const later = apply([0, 0, 0], bodyAxes(body, tdb + step), position);
    apply(position, bodyAxes(body, tdb), position);
    const speed = scale([0, 0, 0], sub(later, later, position), 0.1);
    applyTranspose(speed, ICRF_TO_ECLIPTIC, speed);
    applyTranspose(position, ICRF_TO_ECLIPTIC, position);
    add(position, position, from.position);
    add(out.velocity, from.velocity, speed);
    return true;
  }
}

const eased = (share: number): number => share ** 2 * (3 - 2 * share);

/** Where a craft is next to another one, on the axes of that. It rests at each place for a moment. */
function placeAt(places: NonNullable<Craft['beside']>['places'], tdb: number): Vec3 {
  const next = Math.max(
    1,
    places.findIndex(([date]) => date >= tdb),
  );
  const [[from, before], [to, after]] = [places[next - 1], places[next]];
  return lerp([0, 0, 0], before, after, eased((tdb - from) / (to - from)));
}

const createView = (craft: Craft): CraftView => ({
  craft,
  turning: new Turning(),
  get axes() {
    return this.turning.axes;
  },
  aims: false,
  available: false,
  position: [0, 0, 0],
  velocity: [0, 0, 0],
  local: [0, 0, 0],
  look: craft.phases[0].look,
  name: craft.phases[0].name,
  age: 0,
  burning: false,
  radius: 1,
  drawRadius: 1,
  pixels: 0,
});

/** How much of the Sun a body leaves in view of a craft, 0 to 1. */
export function sunlightOn(
  { snapshot }: Simulation,
  position: Readonly<Vec3>,
  sun: BodyView,
  { body, position: middle }: BodyView,
): number {
  let radius = body.radius.mean;
  const own = sub([0, 0, 0], position, middle);
  // A planet is flattened: far from its equator the ground lies inside of a ball with its mean radius.
  if (length(own) < AT_GROUND * radius) {
    applyTranspose(own, bodyAxes(body, snapshot.tdb), own);
    radius = Math.min(radius, groundRadius(body.radius, own));
  }
  // Whoever stands on the ground is not inside of it.
  radius *= 0.99999;
  return sunlitFraction(position, sun.position, sun.body.radius.mean, middle, radius);
}

/** Position and speed of a craft from the centre of a body, km and km/s on ecliptic axes. */
export function relativeTo(
  { snapshot }: Simulation,
  { position, velocity }: Pick<CraftView, 'position' | 'velocity'>,
  center: string,
): StateVector | null {
  const from = snapshot.get(center);
  if (!from) return null;
  const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, from.position);
  const speed = apply([0, 0, 0], ICRF_TO_ECLIPTIC, from.velocity);
  return {
    position: sub(place, position, place),
    velocity: sub(speed, velocity, speed),
  };
}

export const craftDistance = (a: CraftView, b: CraftView): number =>
  distance(a.position, b.position);
