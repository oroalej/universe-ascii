import type { Simulation } from '@/app/Simulation.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';

/** Points per polynomial of the track. The polynomials themselves get shorter where it bends. */
const POINTS_PER_SEGMENT = 24;
/** Telescopes take about half a year for a loop around L1 or L2. This much is shown each way. */
const LOOP_DAYS = 90;
const LOOP_STEP_DAYS = 1.5;
const LOOP_STEPS = LOOP_DAYS / LOOP_STEP_DAYS;

/**
 * The way of a probe that does not follow an ellipse, for the GPU: positions relative to the camera
 * in km on ecliptic axes, and the days since it was there, negative for the way ahead. The probe
 * itself is always one of the points, so the line runs exactly through it.
 */
export interface ProbePath {
  readonly positions: Float32Array;
  readonly ages: Float32Array;
  /** Days over which the line fades. */
  readonly spanDays: number;
  /** Number of points in use. */
  count: number;
  update(): void;
}

/** Points of a line, relative to the camera, with their ages in days. */
export class PathPoints {
  readonly positions: Float32Array;
  readonly ages: Float32Array;
  count = 0;

  constructor(length: number) {
    this.positions = new Float32Array(length * 3);
    this.ages = new Float32Array(length);
  }

  add(point: Readonly<Vec3>, camera: Readonly<Vec3>, age: number): void {
    const at = this.count * 3;
    for (let axis = 0; axis < 3; axis++) this.positions[at + axis] = point[axis] - camera[axis];
    this.ages[this.count++] = age;
  }
}

/** The whole journey through the solar system. Null until its data has arrived. */
export function journeyOf(simulation: Simulation, id: string): ProbePath | null {
  const { store, views, rig, snapshot } = simulation;
  const track = store.ownTrack(id);
  const view = views.get(id);
  if (!track || !view) return null;
  const state = createState();
  const samples = track.sampleTimes(POINTS_PER_SEGMENT).map((tdb) => {
    track.stateAt(tdb, state);
    return { tdb, position: apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position) };
  });
  const points = new PathPoints(samples.length + 1);
  return Object.assign(points, {
    spanDays: track.end - track.start,
    update() {
      points.count = 0;
      let passed = false;
      for (const { tdb, position } of samples) {
        if (!passed && tdb > snapshot.tdb) {
          points.add(view.position, rig.position, 0);
          passed = true;
        }
        points.add(position, rig.position, snapshot.tdb - tdb);
      }
    },
  });
}

/**
 * The loop around L1 or L2, as seen from the Earth on its way around the Sun: the line turns with
 * the Earth, because a loop only exists compared with the line from the Sun to the Earth.
 */
export function loopOf(simulation: Simulation, id: string): ProbePath | null {
  const { store, system, views, rig, snapshot } = simulation;
  const view = views.get(id);
  const earthView = views.get('earth');
  if (!view || !earthView) return null;
  const own = createState();
  const earth = createState();
  /** Positions on the axes of `sunEarthAxes`, by number of steps since J2000; null without data. */
  const known = new Map<number, Vec3 | null>();
  let revision = -1;

  const locate = (tdb: number): Vec3 | null => {
    const axes = sunEarthAxes(simulation, tdb);
    if (!axes || !system.stateAt(id, tdb, own) || !system.stateAt('earth', tdb, earth)) return null;
    const offset = sub([0, 0, 0], own.position, earth.position);
    return applyTranspose(offset, axes, apply(offset, ICRF_TO_ECLIPTIC, offset));
  };
  const points = new PathPoints(LOOP_STEPS * 2 + 2);
  return Object.assign(points, {
    spanDays: LOOP_DAYS,
    update() {
      points.count = 0;
      if (revision !== store.revision || known.size > 4000) known.clear();
      revision = store.revision;
      const { tdb } = snapshot;
      const axes = sunEarthAxes(simulation, tdb);
      if (!axes) return;
      const last = Math.floor(tdb / LOOP_STEP_DAYS);
      for (let step = last - LOOP_STEPS + 1; step <= last + LOOP_STEPS; step++) {
        if (step === last + 1) points.add(view.position, rig.position, 0);
        const at = step * LOOP_STEP_DAYS;
        let local = known.get(step);
        if (local === undefined) known.set(step, (local = locate(at)));
        if (!local) continue;
        const position = apply([0, 0, 0], axes, local);
        for (let axis = 0; axis < 3; axis++) position[axis] += earthView.position[axis];
        points.add(position, rig.position, tdb - at);
      }
    },
  });
}

/** Columns on ecliptic axes: from the Sun to the Earth, along the Earth's way, and north. */
function sunEarthAxes({ system }: Simulation, tdb: number): Mat3 | null {
  const sun = createState();
  const earth = createState();
  if (!system.barycenterStateAt('sun', tdb, sun)) return null;
  // The common path of Earth and Moon, because the Earth itself sways with every month.
  if (!system.barycenterStateAt('earth', tdb, earth)) return null;
  const out = apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], earth.position, sun.position));
  const along = apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], earth.velocity, sun.velocity));
  const x = normalize(out, out);
  const z = normalize([0, 0, 0], cross([0, 0, 0], x, along));
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
