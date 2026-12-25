import { Group, Line, LineBasicMaterial } from 'three';
import { currentOrbit } from '@/app/orbits.ts';
import type { PathView } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { type SamplePosition, TrailBuffer } from '@/app/TrailBuffer.ts';
import { bodies, moonsOf } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { sub, type Vec3 } from '@/core/math/vec3.ts';
import { trailFragment } from '@/render/shaders/lines.ts';
import { apexPoint } from '@/scene/labels/ApexName.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { TrailLine } from '@/scene/TrailLine.ts';

/** Fewer samples per revolution than this and the coils of a fast body turn into polygons. */
const SAMPLES_PER_ORBIT = 32;
/** Milliseconds in one frame for working out where bodies were. The rest follows in the next frames. */
const BUDGET = 4;
/** The Sun swings around the solar system's centre of mass in step with Jupiter. */
const JUPITER_YEAR = 4333;

const POINTS: Readonly<Record<BodyDefinition['kind'], number>> = {
  star: 1024,
  planet: 1024,
  'dwarf-planet': 512,
  moon: 768,
  asteroid: 512,
  comet: 1024,
  // Next to the Moon's trail, those of satellites would be too small to see.
  spacecraft: 0,
};
const STRENGTH: Readonly<Record<BodyDefinition['kind'], number>> = {
  star: 0.9,
  planet: 0.85,
  'dwarf-planet': 0.4,
  moon: 0.85,
  asteroid: 0.5,
  comet: 0.5,
  spacecraft: 0,
};

/** Where a body was, joined to a line. */
class Trail {
  /** The planet whose system this belongs to; null for the solar system as a whole. */
  readonly system: string | null;
  readonly body: BodyDefinition;
  readonly line: TrailLine;
  private readonly simulation: Simulation;
  private readonly buffer: TrailBuffer;
  private periodDays: number | null = null;

  constructor(simulation: Simulation, body: BodyDefinition, system: string | null) {
    this.simulation = simulation;
    this.body = body;
    this.system = system;
    this.buffer = system
      ? new TrailBuffer(POINTS.moon, this.withinSystem(system), this.wayOf(system))
      : new TrailBuffer(POINTS[body.kind], this.wayOf(body.id));
    const { color } = body.appearance;
    this.line = new TrailLine(this.buffer, color, trailFragment, STRENGTH[body.kind]);
    this.line.visible = false;
  }

  /** Works on the line until the time is up. */
  update(paths: PathView, until: number): void {
    const { simulation, line, buffer } = this;
    const { store, snapshot, rig } = simulation;
    this.periodDays ??= this.findPeriod();
    const period = this.periodDays ?? JUPITER_YEAR;
    const reach = Math.min(paths.spanDays, (period * buffer.length) / SAMPLES_PER_ORBIT);
    const step = reach / (buffer.length - 2);
    buffer.update(snapshot.tdb, step, store.revision, rig.position, paths, until);
    line.geometry.send(buffer.count);
    line.material.set({ uSpan: buffer.step * (buffer.length - 2) });
  }

  /** Places measured from the centre of mass of the solar system. */
  private wayOf(id: string): SamplePosition {
    const state = createState();
    return (tdb, out) => {
      if (!this.simulation.system.barycenterStateAt(id, tdb, state)) return false;
      apply(out, ICRF_TO_ECLIPTIC, state.position);
      return true;
    };
  }

  /** Places measured from the centre of mass of a planet and its moons. */
  private withinSystem(planet: string): SamplePosition {
    const own = createState();
    const center = createState();
    return (tdb, out) => {
      const { system } = this.simulation;
      if (!system.barycenterStateAt(planet, tdb, center)) return false;
      if (!system.stateAt(this.body.id, tdb, own)) return false;
      apply(out, ICRF_TO_ECLIPTIC, sub(own.position, own.position, center.position));
      return true;
    };
  }

  /** Time for one coil, read off the current orbit once. It only chooses the sampling step. */
  private findPeriod(): number | null {
    const { body, system } = this;
    if (body.kind === 'star') return JUPITER_YEAR;
    // A planet swings around its system's centre of mass in step with its heaviest moon.
    const partner =
      system === body.id
        ? moonsOf(system).reduce((a, b) => ((b.gm ?? 0) > (a.gm ?? 0) ? b : a))
        : body;
    return currentOrbit(this.simulation, partner)?.periodDays ?? null;
  }
}

/** One trail for everything in the solar system, and one more in each system of a planet and its moons. */
const createTrails = (simulation: Simulation): Trail[] => [
  ...bodies
    .filter(({ kind }) => kind !== 'moon' && kind !== 'spacecraft')
    .map((body) => new Trail(simulation, body, null)),
  ...bodies.flatMap((planet) => {
    const moons = moonsOf(planet.id);
    if (moons.length === 0) return [];
    return [planet, ...moons].map((body) => new Trail(simulation, body, planet.id));
  }),
];

/** A straight line between two places that change. */
class Pointer extends Line<LiveGeometry<'position'>, LineBasicMaterial> {
  constructor(color: number) {
    super(LiveGeometry.ofSize(2, { position: 3 }), new LineBasicMaterial({ color }));
    alwaysDrawn(this);
  }

  join(from: Readonly<Vec3>, to: Readonly<Vec3>): void {
    const { position } = this.geometry.attributes;
    position.setXYZ(0, ...from);
    position.setXYZ(1, ...to);
    this.geometry.send();
  }
}

/**
 * The solar system in motion. Each trail joins the places a body really passed through, measured
 * against the chosen reference frame. See `describePaths` for how the way forward is drawn.
 */
export class MotionTrails extends SceneLayer {
  private readonly heading = new Pointer(0x8a8578);
  /** The way of the centre of mass, which the Sun's own loops wind around. */
  private readonly middle = new Pointer(0x4a6a9a);
  private readonly trails = createTrails(this.simulation);
  readonly object = new Group();
  /** The trail that comes first in this frame. */
  private first = 0;

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(this.heading, this.middle, ...this.trails.map(({ line }) => line));
  }

  update(): void {
    const { simulation, object: group, heading, middle, trails } = this;
    const { store, snapshot, rig, paths } = simulation;
    group.visible = paths !== null;
    if (!paths) return;

    const { tdb } = snapshot;
    const { spanDays } = paths;
    // Older chunks for the far end of the trails, one request per 25-year file.
    for (let t = tdb; t > tdb - spanDays; t -= 20 * DAYS_PER_JULIAN_YEAR) store.prefetch(t);
    store.prefetch(tdb - spanDays);

    const system = typeof paths.subject === 'object' ? paths.subject.system : null;
    const lead = simulation.views.get(system ?? 'sun');
    // The story of our way through space shows the past, and has arrows of its own.
    heading.visible = !simulation.voyage.active;
    if (lead) heading.join(lead.local, apexPoint(simulation, paths));

    const wobble = paths.subject === 'wobble';
    middle.visible = wobble;
    if (wobble) {
      const [x, y, z] = rig.position;
      const back = -spanDays * paths.shortening;
      const [dx, dy, dz] = paths.drift;
      middle.join([-x, -y, -z], [dx * back - x, dy * back - y, dz * back - z]);
    }

    // Each frame starts with another trail, so that all of them grow at the same time.
    const until = performance.now() + BUDGET;
    this.first = (this.first + 1) % trails.length;
    for (let i = 0; i < trails.length; i++) {
      const trail = trails[(this.first + i) % trails.length];
      // Next to the Sun, the planets' trails would only be bars across the view.
      const { kind } = trail.body;
      trail.line.visible =
        trail.system === system &&
        (!wobble || kind === 'star') &&
        (!simulation.voyage.active || kind === 'planet');
      if (trail.line.visible) trail.update(paths, until);
    }
  }
}
