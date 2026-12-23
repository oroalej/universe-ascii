import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  LineSegments,
  Points,
  Vector3,
} from 'three';
import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';
import { pointsInView } from '@/app/lagrange.ts';
import type { PathView } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM, GM_SUN, J2000_JD, TAU } from '@/core/constants.ts';
import { createOrbit, type Trojans } from '@/core/gravity/trojans.ts';
import { length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { asteroidFragment, asteroidVertex } from '@/render/shaders/points.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

interface AsteroidIndex {
  epochJd: number;
  stride: number;
  groups: { name: string; offset: number; count: number }[];
}

const TROJANS = 'jupiter trojans';
const GROUP_COLORS: Readonly<Record<string, [number, number, number]>> = {
  'main belt': [0.95, 0.62, 0.36],
  [TROJANS]: [0.72, 0.42, 0.34],
  'trans-neptunian': [0.38, 0.6, 0.95],
  centaurs: [0.85, 0.45, 0.62],
};
/** The main belt shifts towards this with distance from the Sun. */
const OUTER_BELT_COLOR: [number, number, number] = [0.45, 0.62, 0.78];
const DOT_STRENGTH = 0.6;
const DEFAULT_COLOR: [number, number, number] = [0.8, 0.6, 0.5];

/** Curved streaks behind the asteroids while the whole system moves. */
const STREAK_SEGMENTS = 7;
const STREAK_DAYS = 300;
const STREAK_STRENGTH = 0.12;
/** Circular orbital speed in the middle of the main belt, 2.7 au out, in km/s. */
const BELT_SPEED = Math.sqrt(GM_SUN / (2.7 * AU_KM));
const segmentEnds = Array.from({ length: STREAK_SEGMENTS }, (_, i) => [
  i / STREAK_SEGMENTS,
  (i + 1) / STREAK_SEGMENTS,
]).flat();

const createDotMaterial = (name: string) => {
  const color = GROUP_COLORS[name] ?? DEFAULT_COLOR;
  return new GlowMaterial({
    vertexShader: asteroidVertex,
    fragmentShader: asteroidFragment,
    uniforms: {
      uDays: 0,
      uSun: new Vector3(),
      uKmPerAu: AU_KM,
      uColor: new Vector3(...color),
      uOuterColor: new Vector3(...(name === 'main belt' ? OUTER_BELT_COLOR : color)),
      uStrength: DOT_STRENGTH,
      uSize: 1,
    },
  });
};

/** Shares every uniform with the points that it does not have itself. */
const createStreakMaterial = (points: ReturnType<typeof createDotMaterial>) =>
  new GlowMaterial({
    defines: { STREAK: '' },
    vertexShader: asteroidVertex,
    fragmentShader: asteroidFragment,
    uniforms: { uStrength: STREAK_STRENGTH, uStreakDays: STREAK_DAYS, uDrift: new Vector3() },
  }).borrow(points);

/** One group of asteroids. The graphics card works out where each of them is from its orbit. */
class Belt {
  readonly points: Points<BufferGeometry, ReturnType<typeof createDotMaterial>>;
  readonly streaks: LineSegments<InstancedBufferGeometry, ReturnType<typeof createStreakMaterial>>;

  private readonly buffers: readonly InterleavedBuffer[];

  constructor(
    readonly name: string,
    readonly orbits: Float32Array,
    stride: number,
  ) {
    const count = orbits.length / stride;
    const buffer = new InterleavedBuffer(orbits, stride);
    const geometry = new BufferGeometry();
    // "position" only sets the vertex count; the shader derives real positions from the orbit.
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute('aShape', new InterleavedBufferAttribute(buffer, 4, 0));
    geometry.setAttribute('aPhase', new InterleavedBufferAttribute(buffer, 4, 4));
    this.points = alwaysDrawn(new Points(geometry, createDotMaterial(name)));

    const instances = new InstancedInterleavedBuffer(orbits, stride);
    this.buffers = [buffer, instances];
    const lines = new InstancedBufferGeometry();
    lines.instanceCount = count;
    lines.setAttribute('aBack', new Float32BufferAttribute(segmentEnds, 1));
    lines.setAttribute('position', new Float32BufferAttribute(segmentEnds.length * 3, 3));
    lines.setAttribute('aShape', new InterleavedBufferAttribute(instances, 4, 0));
    lines.setAttribute('aPhase', new InterleavedBufferAttribute(instances, 4, 4));
    this.streaks = alwaysDrawn(new LineSegments(lines, createStreakMaterial(this.points.material)));
  }

  /** Call after a change of `orbits`. */
  send(): void {
    for (const buffer of this.buffers) buffer.needsUpdate = true;
  }

  /** @param paths how the solar system moves, for the streaks; null leaves them out */
  update(days: number, sun: Readonly<Vec3>, paths: PathView | null): void {
    this.points.material.set({ uDays: days, uSun: sun });
    this.streaks.visible = paths !== null;
    if (!paths) return;
    // Longer streaks overlap more, so they get fainter and leave the planets in view.
    const stretch = Math.max(1, (length(paths.drift) * paths.shortening) / BELT_SPEED);
    this.streaks.material.set({
      uDrift: scale([0, 0, 0], paths.drift, paths.shortening),
      uStrength: STREAK_STRENGTH / stretch ** 0.8,
      uStreakDays: Math.min(STREAK_DAYS, paths.spanDays),
    });
  }
}

/** The planet keeps changing the ellipses of its Trojans, so they are written again after so many days. */
const TROJANS_LAST = 15;
const STRIDE = 8;
/** In the view of Lagrange points, those ahead of the planet and behind it have colours of their own. */
const SIDE_COLORS = { ahead: [1, 0.72, 0.36], behind: [0.4, 0.8, 1] } as const;

/** Asteroids that share the orbit of a planet, on one side of it. */
class Swarm {
  readonly belt: Belt;
  /** Their places in the list of all Trojans. */
  private readonly members: number[] = [];
  private made = Number.NaN;

  constructor(
    private readonly trojans: Trojans,
    private readonly side: 'ahead' | 'behind',
  ) {
    for (const { first, ahead, count } of trojans.groups) {
      const [from, to] = side === 'ahead' ? [0, ahead] : [ahead, count];
      for (let i = from; i < to; i++) this.members.push(first + i);
    }
    this.belt = new Belt(TROJANS, new Float32Array(this.members.length * STRIDE), STRIDE);
  }

  /** @param inView whether the camera shows Lagrange points */
  update(tdb: number, days: number, inView: boolean): void {
    const color = inView ? SIDE_COLORS[this.side] : GROUP_COLORS[TROJANS];
    this.belt.points.material.set({
      ...{
        uColor: color,
        uOuterColor: color,
        uStrength: inView ? 1 : DOT_STRENGTH,
        uSize: inView ? 2 : 1,
      },
    });
    if (Math.abs(tdb - this.made) < TROJANS_LAST) return;
    this.made = tdb;
    const { orbits } = this.belt;
    const orbit = createOrbit();
    this.members.forEach((which, i) => {
      const { a, k, h, q, p, longitude, motion } = this.trojans.orbitAt(which, tdb, orbit);
      const [toPerihelion, node] = [Math.atan2(h, k), Math.atan2(p, q)];
      const tilt = 2 * Math.asin(Math.hypot(q, p));
      const mean = (longitude - toPerihelion - motion * days) % TAU;
      const shape = [a, Math.hypot(k, h), tilt, node];
      orbits.set(
        [...shape, toPerihelion - node, mean, motion, this.trojans.sizeOf(which)],
        i * STRIDE,
      );
    });
    this.belt.send();
  }
}

/** Every asteroid with a well-known orbit. */
export class AsteroidCloud extends SceneLayer {
  readonly object = new Group();
  private belts: Belt[] = [];
  private swarms: Swarm[] = [];
  private epochJd = 0;

  constructor(simulation: Simulation) {
    super(simulation);
    this.load().catch((error: unknown) =>
      console.warn('Could not load the asteroid catalogue', error),
    );
  }

  update(): void {
    const { simulation, object, belts, epochJd } = this;
    const sun = simulation.views.get('sun');
    object.visible = this.settings.toggles.asteroids && (sun?.available ?? false);
    if (!object.visible || !sun) return;
    const { paths } = simulation;
    const moving = paths?.subject === 'planets' ? paths : null;
    const days = simulation.snapshot.tdb + J2000_JD - epochJd;
    simulation.trojans.load();
    if (simulation.trojans.data && belts.length > 0 && this.swarms.length === 0) {
      this.addSwarms(simulation.trojans.data);
    }
    const inView = pointsInView(this.settings) !== null;
    for (const swarm of this.swarms) swarm.update(simulation.snapshot.tdb, days, inView);
    for (const belt of this.belts) belt.update(days, sun.local, moving);
  }

  /** Until they arrive, the ellipses of today stand in for the Trojans of Jupiter. */
  private addSwarms(trojans: Trojans): void {
    this.swarms = [new Swarm(trojans, 'ahead'), new Swarm(trojans, 'behind')];
    const old = this.belts.filter(({ name }) => name === TROJANS);
    for (const { points, streaks } of old) this.object.remove(points, streaks);
    const added = this.swarms.map(({ belt }) => belt);
    for (const { points, streaks } of added) this.object.add(points, streaks);
    this.belts = [...this.belts.filter((belt) => !old.includes(belt)), ...added];
  }

  private async load(): Promise<void> {
    const [{ epochJd, stride, groups }, buffer] = await Promise.all([
      fetchJson<AsteroidIndex>(dataUrl('asteroids/index.json')),
      fetchBinary(dataUrl('asteroids/elements.bin')),
    ]);
    const elements = new Float32Array(buffer);
    this.epochJd = epochJd;
    this.belts = groups.map(
      ({ name, offset, count }) =>
        new Belt(name, elements.subarray(offset * stride, (offset + count) * stride), stride),
    );
    for (const { points, streaks } of this.belts) this.object.add(points, streaks);
  }
}
