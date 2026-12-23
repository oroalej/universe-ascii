import { type CraftView, PADS, ROCKS } from '@/app/MissionFlight.ts';
import { followed } from '@/app/missionPath.ts';
import { column } from '@/app/Turning.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { add, addScaled, distance, dot, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type Asteroid, asteroids, craterPlaces } from '@/core/missions/asteroids.ts';
import { type CraftLook, standsAt } from '@/core/missions/index.ts';
import {
  type Landmark,
  landmarks,
  landmarksB,
  landmarksStarship,
  PAD_HEIGHT,
} from '@/core/missions/launchPad.ts';
import { LEAVES, paceAt, things, walkers } from '@/core/missions/moonwalk.ts';
import { PICKED_UP, porchAt, seenPickedUp, SHIP } from '@/core/missions/pickedUp.ts';
import { RECOVERY, seenAfloat } from '@/core/missions/recovery.ts';
import { poleNames } from '@/core/missions/southPole.ts';
import { craters } from '@/core/missions/tranquility.ts';
import { hawkAt } from '@/scene/pickedUpModel.ts';
import { helicopterAt } from '@/scene/recoveryModel.ts';
import {
  afloatMark,
  baseMark,
  baseNames,
  craftMark,
  craterMark,
  landmarkMark,
  moonwalkMark,
  placeMark,
} from '@/scene/missionMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

/** Two craft this close on the screen share a name, CSS pixels. */
const TOGETHER = 12;

/** Room for the card at the right, with a gap, CSS pixels. */
const CARD = 322;

/** The land around the launch pad has names for a camera this close to it, km. */
const NEAR_PAD_KM = 0.8;
const SMOKE_M = 500;

/** The names in a planned base are there from this close, km. */
const BASE_KM = 6;

/**
 * Craters at the pole of the Moon: only from this high up most of them are not behind the horizon, km, and close to a
 * craft they would be in its way.
 */
const POLE = { from: 1, beside: 0.09, radius: 1737.4, near: ['Shackleton', 'Spudis'] };

/** What stands around each pad, and how far the place of its model is above the ground there, m. */
const AROUND: Partial<Record<CraftLook, { list: readonly Landmark[]; raised: number }>> = {
  'launch-tower': { list: landmarks, raised: PAD_HEIGHT },
  'mobile-launcher': { list: landmarksB, raised: PAD_HEIGHT },
  'starship-tower': { list: landmarksStarship, raised: 0 },
};

/** The craters of an asteroid have a name if they are this many marks wide, are not seen from the side, and lie in the light. */
const CRATER = { marks: 9, facing: 0.42, sunlit: 0.12 };

/** Radius of Eagle in marks from which there is room for the names of what stands next to it. */
const MOONWALK_PIXELS = 9;
/** Heights at which their names are, m. */
const TALL = { walker: 2.35, thing: 1.2, flag: 2.6 };

/** Looks that are much longer than they are wide. */
const SLIM: ReadonlySet<CraftLook> = new Set<CraftLook>([
  ...(['saturn-v', 'saturn-v-upper', 'saturn-v-bare', 'third-stage', 'turnaround'] as const),
  ...(['sls', 'sls-core', 'sls-bare', 'icps-orion', 'icps'] as const),
  ...(['apollo-stack', 'apollo-docked', 'apollo-reunited', 'columbia'] as const),
  ...(['moon-stack', 'super-heavy', 'super-heavy-landing', 'depot', 'tanker'] as const),
  ...(['moon-starship', 'moon-starship-landing', 'moon-starship-landed'] as const),
  ...(['starship', 'starship-entry', 'starship-landing', 'starship-landed'] as const),
]);

/** Names of the places on the way of a mission. */
export class MissionPlaceNames extends NameGroup {
  place({ settings }: View): void {
    const { mission, missionMarks } = this.simulation;
    if (!mission.active || !settings.toggles.labels) return;
    for (const [label, place] of missionMarks ?? []) {
      const at = this.board.project(...place);
      if (at) this.board.place(placeMark(mission.story.id, label), at.x + 8, at.y);
    }
  }
}

/** Names of the craft in the replay of a mission, and of what is around them. */
export class MissionNames extends NameGroup {
  place({ settings }: View): void {
    const { mission, flight } = this.simulation;
    if (!mission.active || !settings.toggles.labels) return;
    const main = flight.whole(mission.stage.craft)?.craft.id;
    const ordered = [...flight.list].sort(
      (a, b) => Number(b.craft.id === main) - Number(a.craft.id === main),
    );
    const placed: { x: number; y: number }[] = [];
    for (const view of ordered) {
      const at = view.available ? this.placeCraft(view, placed) : null;
      if (at) placed.push(at);
      if (view.available && view.pixels > MOONWALK_PIXELS) this.placeMoonwalk(view, at);
      if (view.available && PADS.has(view.look)) this.placeLandmarks(view);
      if (view.available && view.look === 'afloat') this.placeAfloat(view);
      if (view.available && view.look === 'orion-afloat') this.placePickedUp(view);
      if (view.available && view.look === 'tranquility') this.placeCraters(view);
      if (view.available && view.craft.passes) this.placeOnAsteroid(view);
      if (view.available && baseNames[view.look]) this.placeBase(view);
      if (view.available && view.look === 'moon-base') this.placePole(view);
    }
  }

  /** What stands around the launch pad, while the rocket is still low. */
  private placeLandmarks({ look, local, axes, burning }: CraftView): void {
    const { rig } = this.simulation;
    const around = AROUND[look];
    if (!axes || !around) return;
    if (length(local) > NEAR_PAD_KM || rig.distance > NEAR_PAD_KM) return;
    for (const { id, place, height } of around.list) {
      const from = apply([0, 0, 0], axes, [
        (height - around.raised + 8) * 1e-3,
        ...([place[0] * 1e-3, place[1] * 1e-3] as const),
      ]);
      // What is close to the pad ends up in the smoke.
      if (burning && Math.hypot(...place) < SMOKE_M) continue;
      const at = this.board.project(...add(from, from, local));
      if (at) this.board.place(landmarkMark(id), at.x + 6, at.y - 10);
    }
  }

  /** What a planned base has at this time. */
  private placeBase({ look, local, axes, craft }: CraftView): void {
    const { tdb } = this.simulation.snapshot;
    const rest = standsAt(craft, tdb);
    if (!axes || !rest || length(local) > BASE_KM) return;
    const now = (tdb - rest.at) * SECONDS_PER_DAY;
    for (const { id, at, from, to = Infinity } of baseNames[look] ?? []) {
      if (now < from || now >= to) continue;
      const there = apply([0, 0, 0], axes, scale([0, 0, 0], at, 1e-3));
      const seen = this.board.project(...add(there, there, local));
      if (seen) this.board.place(baseMark(look, id), seen.x + 6, seen.y - 8);
    }
  }

  /** The craters and mountains around the south pole of the Moon, on the way down to it. */
  private placePole({ local, axes }: CraftView): void {
    if (!axes) return;
    const height = -dot(local, column(axes, 0));
    if (height < POLE.from && this.simulation.rig.distance < POLE.beside) return;
    const horizon = Math.sqrt(2 * POLE.radius * Math.max(0, height));
    for (const { name, at, radius } of poleNames()) {
      if (height < POLE.from && !POLE.near.includes(name)) continue;
      const there = apply([0, 0, 0], axes, scale([0, 0, 0], at, 1e-3));
      const away = length(add(there, there, local));
      if (away > horizon + POLE.radius / 50 || away > 0.03 * radius) continue;
      const seen = this.board.project(...there);
      if (seen) this.board.place(craterMark(name), seen.x, seen.y - 8);
    }
  }

  /** The craters around Eagle, as long as they are neither dots nor larger than the view. */
  private placeCraters({ local, axes }: CraftView): void {
    if (!axes) return;
    for (const { name, place, radius } of craters) {
      if (!name) continue;
      const [east, north] = place;
      const rim = apply([0, 0, 0], axes, [0, north * 1e-3, -(east - 0.6 * radius) * 1e-3]);
      const away = length(add(rim, rim, local)) * 1e3;
      const at = away < 45 * radius && away > 1.1 * radius ? this.board.project(...rim) : null;
      if (at) this.board.place(craterMark(name), at.x, at.y);
    }
  }

  /** The largest craters of an asteroid that goes by. */
  private placeOnAsteroid({ look, local, axes, position, radius, pixels }: CraftView): void {
    const sun = this.simulation.views.get('sun');
    if (!axes || !sun || pixels < 3 * CRATER.marks) return;
    const toSun = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], sun.position, position));
    const toCamera = applyTranspose([0, 0, 0], axes, local);
    const [light, away] = [length(toSun), -length(toCamera)];
    for (const { name, at, width } of craterPlaces(asteroids[look as Asteroid['id']])) {
      if ((width / 2 / radius) * pixels < CRATER.marks / 2) continue;
      const far = length(at);
      if (dot(at, toCamera) / (away * far) < CRATER.facing) continue;
      if (dot(at, toSun) / (light * far) < CRATER.sunlit) continue;
      const there = apply([0, 0, 0], axes, at);
      const seen = this.board.project(...add(there, there, local));
      if (seen) this.board.place(craterMark(name), seen.x, seen.y);
    }
  }

  /** What is around Columbia in the Pacific. */
  private placeAfloat({ local, axes, age }: CraftView): void {
    if (!axes) return;
    const now = age - RECOVERY.lead;
    for (const { id, place, from, to } of seenAfloat) {
      if (now < from || now >= to) continue;
      let at = place;
      if (at === 'helicopter') {
        const { up, east, north } = helicopterAt(1, now, 0);
        at = [up, east, north];
      }
      this.placeAtSea(id, at, { local, axes });
    }
  }

  /** What is around Integrity in the Pacific. */
  private placePickedUp({ local, axes, age }: CraftView): void {
    if (!axes) return;
    const now = age - PICKED_UP.lead;
    for (const { id, place, from, to } of seenPickedUp) {
      if (now < from || now >= to) continue;
      const hawk = hawkAt(0, now, 0);
      const places = {
        porch: [1.4, ...porchAt(now)],
        helicopter: [hawk.up, hawk.east, hawk.north],
        ship: [40, ...SHIP],
      } as const;
      this.placeAtSea(id, typeof place === 'string' ? places[place] : place, { local, axes });
    }
  }

  private placeAtSea(
    id: string,
    [up, east, north]: Readonly<Vec3>,
    { local, axes }: { local: Readonly<Vec3>; axes: Readonly<Mat3> },
  ): void {
    const there = apply([0, 0, 0], axes, [up * 1e-3, east * 1e-3, north * 1e-3]);
    const seen = this.board.project(...add(there, there, local));
    if (seen) this.board.place(afloatMark(id), seen.x + 10, seen.y);
  }

  /** Who and what is next to Eagle on the Moon. */
  private placeMoonwalk(view: CraftView, eagle: { x: number; y: number } | null): void {
    const { look, age, local, axes } = view;
    if (!axes || (look !== 'eagle-landed' && look !== 'eagle-base')) return;
    const now = age + (look === 'eagle-base' ? LEAVES : 0);
    const put = (id: string, [x, y, z]: Readonly<Vec3>) => {
      const from = apply([0, 0, 0], axes, [x * 1e-3, y * 1e-3, z * 1e-3]);
      const at = this.board.project(...add(from, from, local));
      const hidden =
        at &&
        eagle &&
        length(from) > length(local) &&
        Math.hypot(at.x - eagle.x, at.y - eagle.y) < 0.6 * view.pixels * this.board.markPx;
      if (at && !hidden) this.board.place(moonwalkMark(id), at.x + 14, at.y);
    };
    for (const walker of walkers) {
      const pace = paceAt(walker, now);
      if (pace) put(walker.id, [pace.place[0] + TALL.walker, pace.place[1], pace.place[2]]);
    }
    for (const { id, place, from, to } of things) {
      if (now >= from && now < to) put(id, [id === 'flag' ? TALL.flag : TALL.thing, ...place]);
    }
  }

  /** Whether the body that this stage is about lies in front. */
  private isBehind(local: Readonly<Vec3>): boolean {
    const { views, mission } = this.simulation;
    const middle = views.get(mission.stage.center);
    if (!middle?.available || middle.body.appearance.shape) return false;
    const away = length(local);
    const along = dot(middle.local, local) / away ** 2;
    if (along <= 0 || along >= 1) return false;
    return distance(middle.local, scale([0, 0, 0], local, along)) < middle.drawRadius * 0.999;
  }

  /** How far a craft reaches to the side, which is all the length of a rocket that lies across the screen, CSS pixels. */
  private aside(view: CraftView, middle: number): number {
    const { board } = this;
    const long = view.pixels * board.markPx;
    if (!view.axes || view.pixels < 3) return long;
    if (view.craft.passes) return Math.min(0.9 * long, board.width / 4);
    if (!SLIM.has(view.look)) return Math.min(0.45 * long, board.width / 4);
    const [x, , , y, , , z] = view.axes;
    const nose = addScaled([0, 0, 0], view.local, [x, y, z], view.radius);
    const end = board.project(...nose);
    return Math.min(0.3 * long + (end ? Math.abs(end.x - middle) : long) * 0.8, board.width / 4);
  }

  private placeCraft(
    view: CraftView,
    others: readonly { x: number; y: number }[],
  ): { x: number; y: number } | null {
    const { board, simulation } = this;
    const at = board.project(...view.local);
    if (!at || ROCKS.has(view.look)) return null;
    if (followed(simulation, view) < 0.5 || this.isBehind(view.local)) return null;
    if (PADS.has(view.look) && length(view.local) > NEAR_PAD_KM) return null;
    if (others.some(({ x, y }) => Math.hypot(x - at.x, y - at.y) < TOGETHER)) return null;
    // Only the place where Columbia will come down.
    if (view.look === 'afloat' && view.age < RECOVERY.lead) return null;
    if (view.look === 'orion-afloat' && view.age < PICKED_UP.lead) return null;
    const id = craftMark(view.craft.id);
    board.write(id, view.name);
    const aside = this.aside(view, at.x) + 14;
    const width = board.widthOf(id);
    const most = board.width - Math.min(CARD, board.width / 5) - width;
    // A name that would end behind the card goes to the other side of a small mark, or moves in.
    const x = at.x + aside <= most ? at.x + aside : aside < 40 ? at.x - aside - width : most;
    board.place(id, x, at.y, others.length === 0);
    return at;
  }
}
