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
import { useSimulation } from '@/app/SimulationContext.ts';
import { TrailBuffer } from '@/app/TrailBuffer.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { motionFrames, type MotionFrame } from '@/core/physics/solarMotion.ts';
import { trailFragment, trailVertex } from '@/render/shaders/lines.ts';
import { apexPoint } from '@/scene/LabelProjector.tsx';
import { useSettings } from '@/state/settings.ts';

const POINTS = 1024;
/** Fewer samples per revolution than this and the coils of a fast planet turn into polygons. */
const SAMPLES_PER_ORBIT = 32;
const MAX_SPAN_YEARS = 256;

/** Orbital periods in days, only used to choose a sampling step. */
const PERIOD_DAYS: Readonly<Record<string, number>> = {
  mercury: 88,
  venus: 225,
  earth: 365,
  mars: 687,
  jupiter: 4333,
  saturn: 10759,
  uranus: 30687,
  neptune: 60190,
  pluto: 90560,
  sun: 4333,
};
const TRAILED = bodies.filter((body) => body.id in PERIOD_DAYS).map((body) => body.id);

/** Velocity of the solar system on ecliptic axes, km per day. */
const driftOf = (frame: MotionFrame) =>
  apply([0, 0, 0], ICRF_TO_ECLIPTIC, frame.velocity).map((v) => v * SECONDS_PER_DAY) as [
    number,
    number,
    number,
  ];

/** Time covered by the trails so that they reach a few screen widths back, snapped to powers of two. */
export function trailSpanDays(cameraDistanceKm: number, speedKmS: number): number {
  const days = (cameraDistanceKm * 2.6) / (speedKmS * SECONDS_PER_DAY);
  const years = 2 ** Math.ceil(Math.log2(days / DAYS_PER_JULIAN_YEAR));
  return Math.min(MAX_SPAN_YEARS, Math.max(1 / 16, years)) * DAYS_PER_JULIAN_YEAR;
}

/**
 * The solar system in motion. Each trail joins the places a body really passed through, measured
 * against the chosen reference frame: position(t) - velocity * (now - t). Nothing is stretched, so
 * the coils are as loose or tight as they are in reality.
 */
export function MotionTrails() {
  const simulation = useSimulation();

  const { group, trails, heading } = useMemo(() => {
    const container = new Group();
    const made = TRAILED.map((id) => {
      const state = createState();
      const buffer = new TrailBuffer(POINTS, (tdb, out) => {
        if (!simulation.system.barycenterStateAt(id, tdb, state)) return false;
        apply(out, ICRF_TO_ECLIPTIC, state.position);
        return true;
      });
      const geometry = new BufferGeometry();
      const position = new BufferAttribute(buffer.positions, 3).setUsage(DynamicDrawUsage);
      const age = new BufferAttribute(buffer.ages, 1).setUsage(DynamicDrawUsage);
      geometry.setAttribute('position', position);
      geometry.setAttribute('aAge', age);
      const color = bodyById(id)?.appearance.color ?? [1, 1, 1];
      const material = new ShaderMaterial({
        vertexShader: trailVertex,
        fragmentShader: trailFragment,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uOrigin: { value: new Vector3() },
          uDrift: { value: new Vector3() },
          uSpan: { value: 1 },
          uColor: { value: new Vector3(...color) },
          uStrength: { value: id === 'sun' ? 0.75 : 0.6 },
        },
      });
      const line = new Line(geometry, material);
      line.frustumCulled = false;
      line.renderOrder = 1;
      container.add(line);
      return { id, buffer, geometry, position, age, material };
    });
    const arrow = new Line(
      new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]),
      new LineBasicMaterial({ color: 0x8a8578 }),
    );
    arrow.frustumCulled = false;
    container.add(arrow);
    return { group: container, trails: made, heading: arrow };
  }, [simulation]);

  useFrame(() => {
    const { motion } = useSettings.getState();
    const frame = motionFrames.find((f) => f.id === motion);
    group.visible = frame !== undefined;
    if (!frame) return;

    const { store, snapshot, rig } = simulation;
    const { tdb } = snapshot;
    const span = trailSpanDays(rig.distance, frame.speed);
    const drift = driftOf(frame);
    // Older chunks for the far end of the trails, one request per 25-year file.
    for (let t = tdb; t > tdb - span; t -= 20 * DAYS_PER_JULIAN_YEAR) store.prefetch(t);
    store.prefetch(tdb - span);

    const sun = simulation.views.get('sun');
    if (sun) {
      const ends = heading.geometry.getAttribute('position');
      ends.setXYZ(0, ...sun.local);
      ends.setXYZ(1, ...apexPoint(simulation, frame.velocity));
      ends.needsUpdate = true;
    }

    for (const trail of trails) {
      const reach = Math.min(span, (PERIOD_DAYS[trail.id] * POINTS) / SAMPLES_PER_ORBIT);
      trail.buffer.update(tdb, reach / (POINTS - 2), store.revision);
      trail.geometry.setDrawRange(0, trail.buffer.count);
      trail.position.needsUpdate = true;
      trail.age.needsUpdate = true;
      const { uniforms } = trail.material;
      uniforms.uOrigin.value.set(-rig.position[0], -rig.position[1], -rig.position[2]);
      uniforms.uDrift.value.set(...drift);
      uniforms.uSpan.value = reach;
    }
  });

  return <primitive object={group} />;
}
