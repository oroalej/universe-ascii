import { Group } from 'three';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { GALACTIC_TO_ECLIPTIC, galaxyParts, locateInGalaxy } from '@/app/galaxy.ts';
import { currentOrbit } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import {
  DISC_AXES,
  homeOf,
  inScene,
  PLANET_AXES,
  showsPlanets,
  shiftOf,
  SUN_DRIFT,
} from '@/app/voyage.ts';
import type { VoyageMark } from '@/app/VoyageTime.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG, TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  cross,
  distance,
  dot,
  length,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { ramp } from '@/core/stories/stages.ts';
import { calendarToTdb, formatUtc, MONTHS } from '@/core/time/index.ts';
import {
  movedBy,
  sunMovedAround,
  sunMovedBy,
  TRAVELLERS,
  type TravellerId,
  velocityAt,
} from '@/core/voyage/space.ts';
import { voyageStory } from '@/core/voyage/story.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { Strokes } from '@/scene/parts/Strokes.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';
import {
  type ArrowId,
  momentMark,
  RING_NAMES,
  ringMark,
  VOYAGE_COUNTER,
  VOYAGE_SCALE,
} from '@/scene/voyageMarks.ts';
import { pictureHeight, whenShown } from '@/scene/voyageWords.ts';

const SUN: Readonly<Vec3> = [1, 0.8, 0.28];
const AROUND: Readonly<Vec3> = [1, 0.5, 0.2];
const CIRCLE: Readonly<Vec3> = [0.36, 0.5, 0.78];
const EARTH: Readonly<Vec3> = [0.35, 0.72, 1];
const STAR: Readonly<Vec3> = [0.62, 0.68, 0.85];
const CROSS: Readonly<Vec3> = [0.42, 0.46, 0.55];

/** The large galaxies: their name, and the colour of their trail. */
const GALAXIES: Readonly<Record<TravellerId, { name: string; color: Readonly<Vec3> }>> = {
  'milky-way': { name: 'Milky Way', color: [0.45, 0.68, 1] },
  andromeda: { name: 'Andromeda', color: [1, 0.55, 0.72] },
  triangulum: { name: 'Triangulum', color: [0.45, 0.95, 0.72] },
  lmc: { name: 'Large Magellanic Cloud', color: [0.78, 0.62, 1] },
};

/** Millions of years between two places of the Sun that are worked out ahead, and in the last of these steps. */
const STEP = 1;
/** As far back as the trails go, millions of years. The story begins there. */
const FIRST = Math.ceil(voyageStory.begins / 1e6);
/** Points in the last step, closer and closer together towards now. */
const CLOSE_POINTS = 150;

/** From where something is today to where it was, for each step back, km on ecliptic axes. */
const wayBack = (movedAt: (myr: number) => Vec3, step: number): Vec3[] =>
  Array.from({ length: Math.floor(-FIRST / step) + 1 }, (_, i) => inScene(movedAt(-i * step)));

/** Trails are worked out once somebody opens the story. */
const createWays = () => ({
  sun: wayBack(sunMovedBy, STEP),
  galaxies: Object.fromEntries(
    TRAVELLERS.map((id) => [id, wayBack((myr) => movedBy(id, myr), GALAXY_STEP)]),
  ) as Record<TravellerId, Vec3[]>,
});
const GALAXY_STEP = 5;

/** Millions of years between two rings that stay where the circle of the Sun was. */
const RING_EVERY = 25;
const RING_POINTS = 120;
const CIRCLE_POINTS = Array.from({ length: RING_POINTS + 1 }, (_, i): Vec3 => {
  const angle = (i / RING_POINTS) * TAU;
  const [x, y] = [Math.cos(angle), Math.sin(angle)].map((v) => v * SUN_GALACTIC_RADIUS_KPC);
  return locateInGalaxy([x, y, 0]);
});
const CENTER = locateInGalaxy([0, 0, 0]);

/** Rings that stay where the orbit of a planet was, and how close the camera is while they show, au. */
const ORBIT_RINGS = [
  { id: 'neptune', every: 'year', from: [24, 60], to: [900, 2200], most: 16 },
  { id: 'earth', every: 'month', from: [0, 1], to: [16, 34], most: 9 },
] as const;
const ORBIT_POINTS = 96;

/** Distance between two crosses, in distances of the camera, and from where on none are drawn. */
/** Layers of crosses above and below the middle. */
const FLAT = 3;
const LATTICE = { step: 0.6, reach: 1.7, size: 4.6 };

/** Speeds in the arrows: the length of one with the speed of the Milky Way, in distances of the camera. */
const ARROW = 0.21 / 565;

/** When something is drawn: it comes between the first two seconds, and goes between the others. */
const during = (second: number, [a, b, c, d]: readonly number[]): number =>
  ramp(second, a, b) * (1 - ramp(second, c, d));
const S = Object.fromEntries(
  voyageStory.stages.map(({ id }) => [id, voyageStory.startOf(id)]),
) as Record<(typeof voyageStory.stages)[number]['id'], number>;
const END = voyageStory.seconds;
const SHOWN = {
  flying: [3, 5, S.neighbours + 2, S.neighbours + 4],
  neighbours: [S.neighbours + 3, S.neighbours + 6, S.sun - 2, S.sun],
  sum: [S.sun + 3.5, S.sun + 5.5, S.stars - 0.5, S.stars + 1],
  planets: [S.planets + 6, S.planets + 8, S.together, S.together + 2],
  together: [S.together + 6, S.together + 8, END + 1, END + 2],
};

/** 1, 2, 5, 10, 20, 50 and so on: the first one from `least` on. */
function roundStep(least: number): number {
  const power = 10 ** Math.floor(Math.log10(least));
  return power * ([1, 2, 5, 10].find((digit) => digit * power >= least) ?? 10);
}

const speedText = (value: Readonly<Vec3>, step = 5): string =>
  `${Math.round(length(value) / step) * step} km/s`;

/** The camera and the time in this frame. */
interface Now {
  myr: number;
  years: number;
  /** Of the story. */
  second: number;
  /** From the camera to what it looks at, km. */
  span: number;
  /** From where something stands still in space to where it is from the camera. */
  still: Vec3;
}

/**
 * The trails of the galaxies and of the Sun, what stays behind them in space, and the arrows for their speeds.
 * Everything is worked out in doubles around the camera, because the view gets from a million light-years down to the
 * orbit of the Earth.
 */
export class VoyageWays extends SceneLayer {
  readonly object = new Group();
  private readonly strokes = new Strokes({ thin: 9000, wide: 2600 }, 14);
  private readonly sun = new PlaceMark([2.4, 2.0, 0.6], 24, 16);
  private ways: ReturnType<typeof createWays> | null = null;
  /** The orbits that the rings show, around the Sun, km. */
  private orbits: Map<string, Vec3[]> | null = null;

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(this.strokes, alwaysDrawn(this.sun, 16));
  }

  update({ size }: FrameState): void {
    const { simulation, object, strokes } = this;
    const { voyage, rig } = simulation;
    voyage.marks.length = 0;
    object.visible = voyage.active && voyage.years !== 0;
    if (!object.visible) {
      if (!voyage.active) this.orbits = null;
      // The very end of the story is today.
      if (!voyage.active || voyage.shown === 0) return;
      object.visible = true;
    }
    this.ways ??= createWays();
    const { myr, years, shown: second } = voyage;
    const sunWay = this.sunFrom(myr);
    const still = sub([0, 0, 0], scale([0, 0, 0], sunWay, -1), rig.position);
    const now: Now = { myr, years, second, span: rig.distance, still };
    this.mark(VOYAGE_COUNTER, null, whenShown(simulation), { needed: true });
    this.mark(VOYAGE_SCALE, null, pictureHeight(rig.distance), { needed: true });
    strokes.begin((2 * Math.tan((FIELD_OF_VIEW * DEG) / 2)) / size.height, unitAt(rig.distance));
    this.showCrosses(now);
    this.showCircles(now);
    this.showGalaxies(now);
    this.showStars(now);
    this.showSun(now);
    this.showOrbits(now);
    this.showSpeeds(now);
    strokes.finish();
  }

  private mark(
    id: string,
    at: Readonly<Vec3> | null,
    text: string,
    more: Partial<VoyageMark> = {},
  ): void {
    this.simulation.voyage.marks.push({ id, ...(at && { at: [...at] as Vec3 }), text, ...more });
  }

  /** From where the Sun is today to where it was, km. Over a short time its way is straight. */
  private sunFrom(myr: number): Vec3 {
    if (myr > -STRAIGHT) return scale([0, 0, 0], SUN_DRIFT, myr);
    return inScene(sunMovedBy(myr));
  }

  /** Small crosses that stand still in space, so that one can see how fast everything passes them. */
  private showCrosses({ span, still }: Now): void {
    const { strokes, simulation } = this;
    const { rig } = simulation;
    const axes = span > LIGHT_YEAR_KM * 5 ? DISC_AXES : PLANET_AXES;
    const level = Math.log2(LATTICE.step * span);
    const middle = sub([0, 0, 0], rig.focusPosition, rig.position);
    const { up } = rig;
    const right = cross([0, 0, 0], up, rig.backward);
    const above: Vec3 = [axes[2], axes[5], axes[8]];
    for (const step of [Math.floor(level), Math.floor(level) + 1]) {
      const every = 2 ** step;
      // The finer ones go as the others come. Those of both stay.
      const fine = step <= level;
      const coarser = level - Math.floor(level);
      const [a, b, c] = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], middle, still)).map((v) =>
        Math.round(v / every),
      );
      const reach = Math.ceil((LATTICE.reach * span) / every);
      for (let i = a - reach; i <= a + reach; i++) {
        for (let j = b - reach; j <= b + reach; j++) {
          for (let k = c - FLAT; k <= c + FLAT; k++) {
            // Those of the finer level that the other one has too.
            if (fine && !(i % 2 || j % 2 || k % 2)) continue;
            const place = apply([0, 0, 0], axes, [i * every, j * every, k * every]);
            add(place, place, still);
            const off = distance(place, middle) / span;
            const high = Math.abs(dot(sub([0, 0, 0], place, middle), above));
            const own = 1 - ramp(high / every, FLAT - 1, FLAT);
            const share = fine
              ? (1 - coarser) * own
              : (1 - coarser) * (1 - ramp((2 * high) / every, FLAT - 1, FLAT)) + coarser * own;
            const light = 0.75 * share * (1 - ramp(off, 0.7 * LATTICE.reach, LATTICE.reach));
            if (light <= 0.01) continue;
            const half = LATTICE.size * strokes.pixelAngle * length(place);
            for (const side of [right, up]) {
              const from = addScaled([0, 0, 0], place, side, -half);
              strokes.piece(from, addScaled([0, 0, 0], place, side, half), CROSS, [light, light]);
            }
          }
        }
      }
    }
  }

  /** The circle of the Sun around the Milky Way, now and where it was. The spoke in each ends at the Sun. */
  private showCircles({ myr, span, still }: Now): void {
    const { strokes } = this;
    const strength =
      ramp(span, 14 * KPC_KM, 45 * KPC_KM) * (1 - 0.75 * ramp(span, 300 * KPC_KM, 900 * KPC_KM));
    if (strength <= 0) return;
    const draw = (then: number, light: number, width?: number): void => {
      const shift = inScene(movedBy('milky-way', then));
      add(shift, shift, still);
      const points = CIRCLE_POINTS.map((point) => add([0, 0, 0], point, shift));
      strokes.through(points, { color: CIRCLE, light, width, dashed: width === undefined });
      const center = add([0, 0, 0], CENTER, shift);
      const sun = add([0, 0, 0], this.sunFrom(then), still);
      strokes.piece(center, sun, SUN, [0.15 * light, 0.9 * light]);
    };
    for (let i = Math.ceil(FIRST / RING_EVERY); i * RING_EVERY < myr; i++) {
      const then = i * RING_EVERY;
      const since = myr - then;
      const light = strength * ramp(since, 0, 3) * (0.42 + 0.7 * Math.exp(-since / 90));
      draw(then, light);
    }
    draw(myr, 1.1 * strength);
  }

  private showGalaxies({ myr, span, still, second }: Now): void {
    const { strokes, simulation } = this;
    const { rig } = simulation;
    const { galaxies } = this.ways!;
    const strength = ramp(span, 10 * KPC_KM, 34 * KPC_KM);
    if (strength <= 0) return;
    for (const id of TRAVELLERS) {
      const { name, color } = GALAXIES[id];
      const home = homeOf(simulation, id);
      if (!home) continue;
      const own = id === 'milky-way';
      const place = sub([0, 0, 0], add([0, 0, 0], home, shiftOf(id, myr)), rig.position);
      const start = add([0, 0, 0], home, still);
      const points = [place];
      const way = galaxies[id];
      for (let i = Math.floor(-myr / GALAXY_STEP) + 1; i < way.length; i++) {
        points.push(add([0, 0, 0], way[i], start));
      }
      const fade = own ? 1 : ramp(span, 70 * KPC_KM, 160 * KPC_KM);
      const light = (i: number): number =>
        strength * fade * (0.28 + 0.75 * Math.exp((-i * GALAXY_STEP) / 110));
      strokes.through(points, { color, light, width: own ? 2.4 : 2 });

      const around = during(second, SHOWN.neighbours);
      const flying = own ? during(second, SHOWN.flying) : 0;
      const shown = Math.max(around, flying);
      const velocity = velocityAt((t) => movedBy(id, t), myr);
      if (shown > 0) {
        const tip = this.arrow(place, velocity, span, color, shown * (id === 'lmc' ? 0.6 : 1));
        if (shown > 0.5 && id !== 'lmc') {
          const towards = own && flying > 0.5 ? ', towards the constellation Hydra' : '';
          this.mark(`voyage-speed-${id}`, tip, `${speedText(velocity)}${towards}`, {
            needed: own,
            tight: { down: -20 },
          });
        }
      }
      if (span > (own ? 130 : 200) * KPC_KM) {
        this.mark(`voyage-${id}`, place, name, { by: [-20, 26], needed: id !== 'lmc' });
      }
    }
  }

  /** An arrow that is as long as something is fast. Returns its tip. */
  private arrow(
    from: Readonly<Vec3>,
    velocity: Readonly<Vec3>,
    span: number,
    color: Readonly<Vec3>,
    light: number,
  ): Vec3 {
    const way = apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, velocity);
    const tip = addScaled([0, 0, 0], from, way, ARROW * span);
    this.strokes.arrow(from, tip, { color, light: 1.25 * light, width: 2.6 }, 12);
    return tip;
  }

  private showSun({ myr, years, span, still }: Now): void {
    const { strokes, simulation, sun: ring } = this;
    const { rig } = simulation;
    const { sun } = this.ways!;
    const here = scale([0, 0, 0], rig.position, -1);
    ring.position.set(...scale([0, 0, 0], here, 1 / unitAt(span)));
    const far =
      ramp(span, 40_000 * AU_KM, 200_000 * AU_KM) * (1 - ramp(span, 150 * KPC_KM, 420 * KPC_KM));
    ring.visible = far > 0;
    ring.material.set({ uStrength: far });

    // On the way in, the way it came would turn like a needle.
    if (simulation.voyage.rewinding) return;
    // Points closer and closer together towards the Sun, and those that were worked out before.
    const points: Vec3[] = [here];
    const least = Math.min(0.1 * STEP, (0.002 * span) / (length(SUN_DRIFT) || 1));
    for (let i = 0; i < CLOSE_POINTS; i++) {
      const then = myr - least * (STEP / least) ** (i / (CLOSE_POINTS - 1));
      if (then < FIRST) break;
      points.push(add([0, 0, 0], this.sunFrom(then), still));
      if (distance(points.at(-1)!, here) > FAR_BACK * span) break;
    }
    if (span > LIGHT_YEAR_KM) {
      const first = Math.floor((STEP - myr) / STEP) + 1;
      for (let i = first; i < sun.length; i++) points.push(add([0, 0, 0], sun[i], still));
    }
    const reach = 1.8 * span;
    const strength = 1 - 0.55 * ramp(span, 300 * KPC_KM, 900 * KPC_KM);
    const light = (i: number): number =>
      strength * (0.42 + 0.85 * Math.exp((-2.2 * distance(points[i], here)) / reach));
    strokes.through(points, { color: SUN, light, width: 2.6 });

    // Moments along the way.
    if (span < 700 * AU_KM || span > 260 * KPC_KM) return;
    const perYear = length(SUN_DRIFT) / 1e6;
    const every = roundStep((0.3 * span) / perYear);
    const next = Math.floor(-years / every) + 1;
    // From close by, long ago, they would have no round numbers.
    if (next > 20) return;
    for (let i = next; i < next + MOST_MOMENTS; i++) {
      const ago = i * every;
      if (-ago / 1e6 < FIRST) break;
      const at = add([0, 0, 0], this.sunFrom(-ago / 1e6), still);
      const along = sub(
        [0, 0, 0],
        at,
        add([0, 0, 0], this.sunFrom((-ago - 0.01 * every) / 1e6), still),
      );
      const half = (4 * strokes.pixelAngle * length(at)) / length(along);
      const [from, to] = [-half, half].map((share) => addScaled([0, 0, 0], at, along, share));
      strokes.piece(from, to, SUN, [1.6, 1.6], 9);
      const away = distance(at, here);
      if (away > 2.4 * span) break;
      // Next to the Sun there is no room for a name.
      if (away < 0.16 * span) continue;
      this.mark(momentMark(i), at, agoText(ago), { by: [10, -14] });
    }
  }

  /** The ways of the stars around the Sun through space, over the same time for all of them. */
  private showStars({ span }: Now): void {
    const { strokes, simulation } = this;
    const { rig, starViews } = simulation;
    const strength =
      ramp(span, 1.5 * LIGHT_YEAR_KM, 12 * LIGHT_YEAR_KM) * galaxyParts(simulation).neighbours;
    if (strength <= 0) return;
    const years = Math.min(60_000, (0.55 * span * 1e6) / length(SUN_DRIFT));
    const sun = scale([0, 0, 0], SUN_DRIFT, 1e-6);
    for (const { position, velocity } of starViews.map) {
      const place = sub([0, 0, 0], position, rig.position);
      const perYear = add([0, 0, 0], sun, velocity);
      const from = addScaled([0, 0, 0], place, perYear, -years);
      const middle = lerpHalf(from, place);
      strokes.piece(from, middle, STAR, [0, 0.16 * strength]);
      strokes.piece(middle, place, STAR, [0.16 * strength, 0.5 * strength]);
    }
  }

  /** Rings where the orbits of the Earth and of Neptune were, with their dates. */
  private showOrbits({ span }: Now): void {
    const { simulation, strokes } = this;
    if (!showsPlanets(simulation)) return;
    const { snapshot, rig } = simulation;
    if (!this.orbits) {
      const orbits = new Map<string, Vec3[]>();
      for (const { id } of ORBIT_RINGS) {
        const orbit = currentOrbit(simulation, bodyById(id)!);
        if (!orbit) return;
        const { center, major, minor } = orbit;
        const points = Array.from({ length: ORBIT_POINTS + 1 }, (_, i): Vec3 => {
          const angle = (i / ORBIT_POINTS) * TAU;
          const point = addScaled([0, 0, 0], center, major, Math.cos(angle));
          addScaled(point, point, minor, Math.sin(angle));
          return apply(point, ICRF_TO_ECLIPTIC, point);
        });
        orbits.set(id, points);
      }
      this.orbits = orbits;
    }
    const { tdb } = snapshot;
    const perDay = scale([0, 0, 0], SUN_DRIFT, 1 / (1e6 * DAYS_PER_JULIAN_YEAR));
    const [year, month] = formatUtc(tdb).slice(0, 7).split('-').map(Number);
    const here = scale([0, 0, 0], rig.position, -1);
    let named = 0;
    for (const { id, every, from, to, most } of ORBIT_RINGS) {
      const strength =
        ramp(span, from[0] * AU_KM, from[1] * AU_KM) *
        (1 - ramp(span, to[0] * AU_KM, to[1] * AU_KM));
      if (strength <= 0) continue;
      const color = bodyById(id)!.appearance.color;
      const points = this.orbits.get(id)!;
      for (let i = 0; i < most; i++) {
        const [y, m] = every === 'year' ? [year - i, 1] : [year, month - i];
        const then = calendarToTdb(y + Math.floor((m - 1) / 12), ((((m - 1) % 12) + 12) % 12) + 1);
        if (then > tdb) continue;
        const since = tdb - then;
        const shift = addScaled([0, 0, 0], here, perDay, -since);
        const fresh = every === 'year' ? 25 : 2.5;
        const old = 1 - i / most;
        const light = strength * ramp(since, 0, fresh) * (0.16 + 0.55 * old);
        const ring = points.map((point) => add([0, 0, 0], point, shift));
        strokes.through(ring, { color, light });
        if (strength < 0.6 || named >= RING_NAMES) continue;
        // The name goes to the lowest point on the screen.
        const lowest = ring.reduce((a, b) => (this.height(b) < this.height(a) ? b : a));
        const when = every === 'year' ? `1 January ${y}` : `1 ${monthOf(then)}`;
        const what = named === 0 ? `${bodyById(id)!.name}’s orbit, ` : '';
        this.mark(ringMark(every === 'year' ? y : 12 * year + month - i), lowest, what + when, {
          by: [-10, 14],
        });
        named++;
      }
    }
  }

  /** How high up on the screen something is, over its distance. */
  private height(place: Readonly<Vec3>): number {
    return dot(place, this.simulation.rig.up) / length(place);
  }

  /** The speeds of the Sun as arrows: with the Milky Way, around in it, and both together. */
  private showSpeeds({ myr, second, span }: Now): void {
    const here = scale([0, 0, 0], this.simulation.rig.position, -1);
    const along = velocityAt((t) => movedBy('milky-way', t), myr);
    const around = velocityAt(sunMovedAround, myr);
    const both = add([0, 0, 0], along, around);
    const note = (
      id: ArrowId,
      at: Readonly<Vec3>,
      text: string,
      shown: number,
      more: Partial<VoyageMark> = {},
    ): void => {
      if (shown <= 0.5) return;
      this.mark(`voyage-arrow-${id}`, at, text, { by: [10, 0], needed: true, ...more });
    };
    const sum = during(second, SHOWN.sum);
    if (sum > 0) {
      const tip = this.arrow(here, along, span, GALAXIES['milky-way'].color, sum);
      const end = this.arrow(tip, around, span, AROUND, sum);
      this.arrow(here, both, span, SUN, sum);
      // The arrows come close together, so their names stand next to the one that ends furthest to the right.
      const right = cross([0, 0, 0], this.simulation.rig.up, this.simulation.rig.backward);
      const at = dot(tip, right) > dot(end, right) ? tip : end;
      const lower = this.height(tip) < this.height(end) ? tip : end;
      const lines = [
        ['along', `Milky Way: ${speedText(along)}`],
        ['around', `Sun around in it: ${speedText(around)}`],
        ['together', `Sun, together: ${speedText(both)}`],
      ] as const;
      const letters = Math.max(...lines.map(([, text]) => text.length));
      lines.forEach(([id, text], i) =>
        note(id, at, text, sum, { line: i - 1, tight: { at: lower, down: 22, letters } }),
      );
    }
    const planets = during(second, SHOWN.planets);
    const last = during(second, SHOWN.together);
    if (planets + last <= 0) return;
    const shown = Math.max(planets, last);
    const tip = this.arrow(here, both, span, SUN, shown);
    const towards = last > 0.5 ? ', towards the constellation Crater' : '';
    note('together', tip, `Sun: ${Math.round(length(both))} km/s${towards}`, shown, {
      tight: { down: 20 },
    });
    const { snapshot, views } = this.simulation;
    const [earth, sun] = [snapshot.get('earth'), snapshot.get('sun')];
    const view = views.get('earth');
    if (!earth || !sun || !view || planets <= 0) return;
    const own = sub([0, 0, 0], earth.velocity, sun.velocity);
    apply(own, ICRF_TO_ECLIPTIC, own);
    const end = addScaled([0, 0, 0], view.local, own, ARROW * span);
    this.strokes.arrow(view.local, end, { color: EARTH, light: 1.3 * planets, width: 2.2 }, 9);
    note('earth', end, `Earth around the Sun: ${Math.round(length(own))} km/s`, planets, {
      by: [10, this.height(end) < this.height(tip) ? 18 : -18],
    });
  }
}

/** Next to the planets, lines pass behind them. Far outside nothing hides anything. */
const unitAt = (span: number): number => (span < 20_000 * AU_KM ? 1 : span);
const MOST_MOMENTS = 5;
/** Close to the planets, the trail of the Sun ends this many distances of the camera behind it, still a straight line. */
const FAR_BACK = 30_000;
/** Millions of years over which the way of the Sun is straight for the eye. */
const STRAIGHT = 0.1;
const monthOf = (tdb: number): string => {
  const [year, month] = formatUtc(tdb + 1)
    .slice(0, 7)
    .split('-')
    .map(Number);
  return `${MONTHS[month - 1]} ${year}`;
};
const lerpHalf = (a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 =>
  a.map((v, i) => (v + b[i]) / 2) as Vec3;
const agoText = (years: number): string =>
  years >= 1e6
    ? `${years / 1e6} million years ago`
    : `${years.toLocaleString('en-US')} year${years === 1 ? '' : 's'} ago`;
