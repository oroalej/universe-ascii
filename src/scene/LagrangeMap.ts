import { Group, LineSegments } from 'three';
import { inBackground } from '@/app/background.ts';
import {
  fromCamera,
  inFrame,
  lapDays,
  massShare,
  type PairFrame,
  pairFrame,
  type PointBody,
  pointsInView,
  pointsOf,
  pointSystem,
} from '@/app/lagrange.ts';
import { currentOrbit } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { WindClock } from '@/app/WindClock.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, TAU } from '@/core/constants.ts';
import { type GravityMap, POINTS } from '@/core/gravity/lagrange.ts';
import { haloWay, MOON_HALOS, type Ways, waysAround, waysFrom } from '@/core/gravity/pointWays.ts';
import { createOrbit, placeOnOrbit } from '@/core/gravity/trojans.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import type { OsculatingOrbit } from '@/core/physics/orbit.ts';
import { gravityFragment, gravityVertex, wayVertex } from '@/render/shaders/lagrange.ts';
import { threadFragment } from '@/render/shaders/magnetism.ts';
import { geometryOf, joinLines, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';

/** Hilltops, where things stay, and the saddles between them, where they do not. */
const STABLE: Vec3 = [1, 0.78, 0.36];
const SHAKY: Vec3 = [0.55, 0.85, 1];
/** Seconds in which a map appears. */
const APPEARS = 1.4;

/** Points of the loop that an asteroid makes in one lap of its planet. */
const LOOP_POINTS = 72;
/** A loop is worked out again after this share of a lap. */
const LOOP_LASTS = 1 / 50;
/** More loops than this would hide each other. */
const MOST_LOOPS = 28;
const AHEAD: Vec3 = [1, 0.68, 0.3];
const BEHIND: Vec3 = [0.36, 0.78, 1];

/** Points in the tail of something that was let go, and how much of its way the tail covers. */
const TAIL = 7;
const TAIL_SHARE = 0.055;

const createLines = () =>
  new GlowMaterial({
    vertexShader: gravityVertex,
    fragmentShader: gravityFragment,
    uniforms: { uStrength: 0, uUnit: 1, uMark: 1e-3 },
  });
const createWays = () =>
  new GlowMaterial({
    vertexShader: wayVertex,
    fragmentShader: threadFragment,
    uniforms: { uStrength: 0 },
  });

/** Lines that are written anew now and then, on axes that turn with the two bodies. */
class WayLines extends LineSegments<
  LiveGeometry<'position' | 'aColor'>,
  ReturnType<typeof createWays>
> {
  constructor(
    readonly lines: number,
    readonly points: number,
  ) {
    const sizes = { position: 3, aColor: 3 };
    super(LiveGeometry.ofSize(lines * points, sizes, joinLines(lines, points)), createWays());
    handPlaced(this, 1);
  }

  write(line: number, point: number, at: Readonly<Vec3>, color: Readonly<Vec3>, light: number) {
    const { position, aColor } = this.geometry.attributes;
    const index = line * this.points + point;
    position.setXYZ(index, ...(at as Vec3));
    aColor.setXYZ(index, color[0] * light, color[1] * light, color[2] * light);
  }
}

/** The triangles that the points make with the two bodies, as dashes, and the line through both. */
function straightLines(id: PointBody): { ends: number[]; heights: number[]; gaps: number[] } {
  const { L2, L3, L4, L5 } = pointsOf(id);
  const ends: number[] = [];
  const dashes = 46;
  for (const [from, to] of [
    [[0, 0], L4],
    [[1, 0], L4],
    [[0, 0], L5],
    [[1, 0], L5],
    [L3, L2],
  ] as const) {
    for (let i = 0; i < dashes; i++) {
      for (const part of [i, i + 0.4]) {
        const share = part / dashes;
        ends.push(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share);
      }
    }
  }
  const pieces = ends.length / 4;
  return { ends, heights: Array(pieces).fill(-1), gaps: Array(pieces).fill(1e3) };
}

/** The map as lines, together with the straight ones. */
function gravityLines(id: PointBody, map: GravityMap): LineSegments {
  const extra = straightLines(id);
  const flat = [...map.ends, ...extra.ends];
  const twice = (values: ArrayLike<number>, more: number[]) =>
    [...Array.from(values), ...more].flatMap((value) => [value, value]);
  const position = new Float32Array((flat.length / 2) * 3);
  for (let i = 0; i < flat.length / 2; i++) position.set([flat[i * 2], flat[i * 2 + 1]], i * 3);
  return new LineSegments(
    geometryOf({
      position: [position, 3],
      aHeight: [twice(map.heights, extra.heights), 1],
      aGap: [twice(map.gaps, extra.gaps), 1],
    }),
    createLines(),
  );
}

/** Things that were let go near a point, at different times, so that there are always some on the way. */
class LetGo {
  readonly object: WayLines;
  private readonly offsets: number[];

  constructor(
    private readonly ways: Ways,
    private readonly color: Readonly<Vec3>,
    /** Whether they go around for ever, or are let go again. */
    private readonly endless: boolean,
  ) {
    this.object = new WayLines(ways.count, TAIL);
    this.offsets = Array.from({ length: ways.count }, (_, i) => (i * 0.618034) % 1);
  }

  /** @param time in units in which a lap of the two bodies takes 2 pi */
  update(time: number): void {
    const { ways, object, color, endless, offsets } = this;
    const at: Vec3 = [0, 0, 0];
    for (let i = 0; i < ways.count; i++) {
      const phase = time / ways.span + offsets[i];
      const share = phase - Math.floor(phase);
      const ends = endless ? 0.04 : 0.1;
      const light = Math.min(1, share / ends, (1 - share) / ends);
      const tail = endless ? TAIL_SHARE * 0.4 : TAIL_SHARE;
      for (let j = 0; j < TAIL; j++) {
        const back = Math.max(0, share - (tail * j) / (TAIL - 1));
        const where = back * (ways.points - 1);
        const first = Math.min(ways.points - 2, Math.floor(where));
        for (let axis = 0; axis < 3; axis++) {
          const place = (i * ways.points + first) * 3 + axis;
          const from = ways.places[place];
          at[axis] = from + (ways.places[place + 3] - from) * (where - first);
        }
        object.write(i, j, at, color, light * (1 - j / (TAIL - 1)) ** 1.5);
      }
    }
    object.geometry.send();
  }
}

/** Something that goes around on a closed path, with the path behind it. */
class Halo {
  readonly object: WayLines;

  constructor(
    private readonly way: Ways,
    private readonly color: Readonly<Vec3>,
  ) {
    this.object = new WayLines(1, way.points);
  }

  update(time: number): void {
    const { way, object, color } = this;
    const phase = time / way.span;
    for (let i = 0; i < way.points; i++) {
      const share = i / (way.points - 1);
      const behind = phase - share - Math.floor(phase - share);
      const at = way.places.subarray(i * 3, i * 3 + 3);
      object.write(0, i, [at[0], at[1], at[2]], color, 0.22 + 1.5 * Math.exp(-behind * 14));
    }
    object.geometry.send();
  }
}

/** Where a body is on its ellipse some days from now, km on ecliptic axes. */
function later(orbit: OsculatingOrbit, days: number, out: Vec3): Vec3 {
  const { eccentricity: e, eccentricAnomaly, periodDays, center, major, minor } = orbit;
  const mean = eccentricAnomaly - e * Math.sin(eccentricAnomaly) + (TAU * days) / periodDays;
  let anomaly = mean;
  for (let i = 0; i < 12; i++) {
    anomaly -= (anomaly - e * Math.sin(anomaly) - mean) / (1 - e * Math.cos(anomaly));
  }
  const [cos, sin] = [Math.cos(anomaly), Math.sin(anomaly)];
  for (let i = 0; i < 3; i++) out[i] = center[i] + major[i] * cos + minor[i] * sin;
  return apply(out, ICRF_TO_ECLIPTIC, out);
}

/** The loops of asteroids that share the orbit of a planet, as they look from the turning axes. */
class Loops {
  readonly object: WayLines;
  private made = Number.NaN;
  private readonly table: number[] = [];
  private readonly named: readonly string[];

  constructor(simulation: Simulation, id: PointBody) {
    this.named = pointSystem(id).named;
    const group = simulation.trojans.data?.groups.find(({ planet }) => planet === id);
    if (group) {
      // The brightest of both swarms in turn.
      const { first, ahead, behind } = group;
      for (let i = 0; i < Math.max(ahead, behind) && this.table.length < MOST_LOOPS; i++) {
        if (i < ahead) this.table.push(first + i);
        if (i < behind) this.table.push(first + ahead + i);
      }
    }
    this.object = new WayLines(this.table.length + this.named.length, LOOP_POINTS);
  }

  update(simulation: Simulation, id: PointBody, lap: number): void {
    const { tdb } = simulation.snapshot;
    if (Math.abs(tdb - this.made) < lap * LOOP_LASTS) return;
    const planet = currentOrbit(simulation, bodyById(id)!);
    const { data } = simulation.trojans;
    if (!planet) return;
    this.made = tdb;
    const orbit = createOrbit();
    const normal = apply([0, 0, 0], ICRF_TO_ECLIPTIC, planet.normal);
    const lead: Vec3 = [0, 0, 0];
    const own: Vec3 = [0, 0, 0];
    const bodies = this.named.map((name) => currentOrbit(simulation, bodyById(name)!));
    for (let j = 0; j < LOOP_POINTS; j++) {
      const days = (j / (LOOP_POINTS - 1) - 0.5) * lap;
      const x = normalize([0, 0, 0], later(planet, days, lead));
      const y = cross([0, 0, 0], normal, x);
      const axes: Mat3 = [x[0], y[0], normal[0], x[1], y[1], normal[1], x[2], y[2], normal[2]];
      const add = (line: number, light: number, color?: Readonly<Vec3>) => {
        applyTranspose(own, axes, own);
        const tone = color ?? (own[1] > 0 ? AHEAD : BEHIND);
        // Brightest where the asteroid is at the moment.
        const near = 1 - Math.abs(j / (LOOP_POINTS - 1) - 0.5) * 2;
        const at = own.map((value) => value / AU_KM) as Vec3;
        this.object.write(line, j, at, tone, light * (0.35 + 0.65 * near * near));
      };
      this.table.forEach((which, line) => {
        data!.orbitAt(which, tdb, orbit);
        placeOnOrbit(orbit, days, own);
        add(line, this.table.length > 12 ? 0.3 : 0.55);
      });
      bodies.forEach((body, k) => {
        if (body) later(body, days, own);
        add(this.table.length + k, body ? 1 : 0, bodyById(this.named[k])!.appearance.color);
      });
    }
    this.object.geometry.send();
  }
}

/** Everything that is drawn around one pair of bodies. */
class PairScene {
  readonly object = new Group();
  private readonly marks = POINTS.map(
    (point) => new PlaceMark(point === 'L4' || point === 'L5' ? STABLE : SHAKY, 13, 3),
  );
  private map: LineSegments | null = null;
  private loops: Loops | null = null;
  private readonly letGo: LetGo[] = [];
  private readonly halos: Halo[] = [];
  private readonly clock: WindClock;
  /** 0 when it is gone, 1 when it is there. */
  shown = 0;

  constructor(
    readonly id: PointBody,
    lap: number,
  ) {
    this.object.add(...this.marks);
    const mu = massShare(id);
    void inBackground('gravityMap', { mu }).then((map) => {
      this.map = gravityLines(id, map);
      handPlaced(this.map, 0);
      this.object.add(this.map);
    });
    // Two seconds for a lap at least, or they would only flicker.
    this.clock = new WindClock(lap / 2);
    if (id === 'earth' || id === 'moon') {
      const count = id === 'earth' ? 54 : 26;
      this.letGo.push(
        new LetGo(waysFrom(mu, 'L1', count, 11), SHAKY, false),
        new LetGo(waysFrom(mu, 'L2', count, 12), SHAKY, false),
      );
    }
    if (id === 'moon') {
      this.letGo.push(
        new LetGo(waysAround(mu, 'L4', 60, 13), STABLE, true),
        new LetGo(waysAround(mu, 'L5', 60, 14), STABLE, true),
      );
      const colors: Vec3[] = [
        [1, 0.86, 0.36],
        [0.5, 1, 0.62],
      ];
      this.halos.push(...MOON_HALOS.map((halo, i) => new Halo(haloWay(halo), colors[i])));
    }
    for (const { object } of [...this.letGo, ...this.halos]) this.object.add(object);
  }

  update(simulation: Simulation, { delta, size }: FrameState, wanted: boolean): void {
    const step = delta / APPEARS;
    this.shown = Math.min(1, Math.max(0, this.shown + (wanted ? step : -2 * step)));
    this.object.visible = this.shown > 0;
    if (!this.object.visible) return;
    const { id } = this;
    const frame = pairFrame(simulation, id, simulation.snapshot.tdb);
    if (!frame) {
      this.object.visible = false;
      return;
    }
    const lap = lapDays(simulation, id);
    this.clock.update(simulation, delta);
    const time = (this.clock.days / lap) * TAU;
    const at = fromCamera(simulation, frame.origin);
    this.placeMarks(simulation, frame);
    if (this.map) {
      place(this.map, frame.axes, frame.distance, at);
      (this.map.material as ReturnType<typeof createLines>).set({
        uStrength: 0.42 * this.shown,
        uUnit: frame.distance,
        // Three marks to a character of about eight pixels wide and fifteen high.
        uMark: (0.83 * 5) / size.height,
      });
    }
    for (const ways of [...this.letGo, ...this.halos]) {
      ways.update(time);
      place(ways.object, frame.axes, frame.distance, at);
      ways.object.material.set({ uStrength: 0.85 * this.shown });
    }
    if (id === 'moon') return;
    if (!this.loops && (simulation.trojans.data || id === 'earth')) {
      this.loops = new Loops(simulation, id);
      this.object.add(this.loops.object);
    }
    if (!this.loops) return;
    this.loops.update(simulation, id, lap);
    place(this.loops.object, frame.axes, AU_KM, at);
    this.loops.object.material.set({ uStrength: 0.8 * this.shown });
  }

  private placeMarks(simulation: Simulation, frame: PairFrame): void {
    const places = pointsOf(this.id);
    POINTS.forEach((point, i) => {
      const mark = this.marks[i];
      const [x, y] = places[point];
      const offset = inFrame(frame, x, y);
      const at = fromCamera(simulation, offset.map((v, axis) => v + frame.origin[axis]) as Vec3);
      mark.position.set(...at);
      mark.material.set({ uStrength: this.shown });
    });
  }
}

/** The Lagrange points of two bodies, the lie of the land around them, and what moves there. */
export class LagrangeMap extends SceneLayer {
  readonly object = new Group();
  private readonly pairs = new Map<PointBody, PairScene>();

  update(frame: FrameState): void {
    const { simulation, settings, pairs } = this;
    const wanted = settings.motion === null ? pointsInView(settings) : null;
    if (wanted && !pairs.has(wanted) && pairFrame(simulation, wanted, simulation.snapshot.tdb)) {
      const pair = new PairScene(wanted, lapDays(simulation, wanted));
      pairs.set(wanted, pair);
      this.object.add(pair.object);
    }
    for (const [id, pair] of pairs) pair.update(simulation, frame, id === wanted);
  }
}
