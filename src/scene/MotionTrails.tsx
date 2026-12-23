import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Line,
  LineBasicMaterial,
  ShaderMaterial,
  Vector3,
} from 'three';
import { currentOrbit } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { type SamplePosition, TrailBuffer } from '@/app/TrailBuffer.ts';
import { bodies, moonsOf } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { sub } from '@/core/math/vec3.ts';
import { trailFragment, trailVertex } from '@/render/shaders/lines.ts';
import { apexPoint } from '@/scene/LabelProjector.tsx';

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

interface Trail {
  /** The planet whose system this belongs to; null for the solar system as a whole. */
  system: string | null;
  body: BodyDefinition;
  periodDays: number | null;
  buffer: TrailBuffer;
  line: Line<BufferGeometry, ShaderMaterial>;
}

function createTrail(body: BodyDefinition, system: string | null, simulation: Simulation): Trail {
  const { system: solarSystem } = simulation;
  const own = createState();
  const center = createState();
  const carrier: SamplePosition = (tdb, out) => {
    if (!system || !solarSystem.barycenterStateAt(system, tdb, center)) return false;
    apply(out, ICRF_TO_ECLIPTIC, center.position);
    return true;
  };
  const withinSystem: SamplePosition = (tdb, out) => {
    if (!system || !solarSystem.barycenterStateAt(system, tdb, center)) return false;
    if (!solarSystem.stateAt(body.id, tdb, own)) return false;
    apply(out, ICRF_TO_ECLIPTIC, sub(own.position, own.position, center.position));
    return true;
  };
  const withinSolarSystem: SamplePosition = (tdb, out) => {
    if (!solarSystem.barycenterStateAt(body.id, tdb, own)) return false;
    apply(out, ICRF_TO_ECLIPTIC, own.position);
    return true;
  };
  const buffer = system
    ? new TrailBuffer(POINTS.moon, withinSystem, carrier)
    : new TrailBuffer(POINTS[body.kind], withinSolarSystem);

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(buffer.positions, 3).setUsage(DynamicDrawUsage),
  );
  geometry.setAttribute('aAge', new BufferAttribute(buffer.ages, 1).setUsage(DynamicDrawUsage));
  const material = new ShaderMaterial({
    vertexShader: trailVertex,
    fragmentShader: trailFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSpan: { value: 1 },
      uColor: { value: new Vector3(...body.appearance.color) },
      uStrength: { value: STRENGTH[body.kind] },
    },
  });
  const line = new Line(geometry, material);
  line.frustumCulled = false;
  line.renderOrder = 1;
  line.visible = false;
  return { system, body, periodDays: null, buffer, line };
}

/** Time for one coil, read off the current orbit once. It only chooses the sampling step. */
function periodOf(trail: Trail, simulation: Simulation): number | null {
  const { body, system } = trail;
  if (body.kind === 'star') return JUPITER_YEAR;
  // A planet swings around its system's centre of mass in step with its heaviest moon.
  const partner =
    system === body.id
      ? moonsOf(system).reduce((a, b) => ((b.gm ?? 0) > (a.gm ?? 0) ? b : a))
      : body;
  return currentOrbit(simulation, partner)?.periodDays ?? null;
}

/**
 * The solar system in motion. Each trail joins the places a body really passed through, measured
 * against the chosen reference frame. See `describePaths` for how the way forward is drawn.
 */
export function MotionTrails() {
  const simulation = useSimulation();

  const { group, trails, heading, middle } = useMemo(() => {
    const planets = bodies.filter((body) => moonsOf(body.id).length > 0);
    const made = [
      ...bodies
        .filter((b) => b.kind !== 'moon' && b.kind !== 'spacecraft')
        .map((b) => createTrail(b, null, simulation)),
      ...planets.flatMap((planet) =>
        [planet, ...moonsOf(planet.id)].map((b) => createTrail(b, planet.id, simulation)),
      ),
    ];
    const arrow = new Line(
      new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]),
      new LineBasicMaterial({ color: 0x8a8578 }),
    );
    arrow.frustumCulled = false;
    // The way of the centre of mass, which the Sun's own loops wind around.
    const axis = new Line(
      new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]),
      new LineBasicMaterial({ color: 0x4a6a9a }),
    );
    axis.frustumCulled = false;
    const container = new Group();
    container.add(arrow, axis, ...made.map((trail) => trail.line));
    return { group: container, trails: made, heading: arrow, middle: axis };
  }, [simulation]);

  const turn = useMemo(() => ({ first: 0 }), []);

  useFrame(() => {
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
    if (lead) {
      const ends = heading.geometry.getAttribute('position');
      ends.setXYZ(0, ...lead.local);
      ends.setXYZ(1, ...apexPoint(simulation, paths));
      ends.needsUpdate = true;
    }

    const wobble = paths.subject === 'wobble';
    middle.visible = wobble;
    if (wobble) {
      const ends = middle.geometry.getAttribute('position');
      const [x, y, z] = rig.position;
      const back = -spanDays * paths.shortening;
      const [dx, dy, dz] = paths.drift;
      ends.setXYZ(0, -x, -y, -z);
      ends.setXYZ(1, dx * back - x, dy * back - y, dz * back - z);
      ends.needsUpdate = true;
    }

    // Each frame starts with another trail, so that all of them grow at the same time.
    const until = performance.now() + BUDGET;
    turn.first = (turn.first + 1) % trails.length;
    for (let i = 0; i < trails.length; i++) {
      const trail = trails[(turn.first + i) % trails.length];
      const { line, buffer } = trail;
      // Next to the Sun, the planets' trails would only be bars across the view.
      line.visible = trail.system === system && (!wobble || trail.body.kind === 'star');
      if (!line.visible) continue;
      trail.periodDays ??= periodOf(trail, simulation);
      const period = trail.periodDays ?? JUPITER_YEAR;
      const reach = Math.min(spanDays, (period * buffer.length) / SAMPLES_PER_ORBIT);
      buffer.update(tdb, reach / (buffer.length - 2), store.revision, rig.position, paths, until);
      line.geometry.setDrawRange(0, buffer.count);
      for (const name of ['position', 'aAge']) {
        const attribute = line.geometry.getAttribute(name) as BufferAttribute;
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, buffer.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
      line.material.uniforms.uSpan.value = buffer.step * (buffer.length - 2);
    }
  });

  return <primitive object={group} />;
}
