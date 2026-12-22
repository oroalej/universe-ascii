import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { streamStrengths } from '@/app/meteors.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { identity } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { type MeteorShower, showers, streamTrack } from '@/core/physics/meteors.ts';
import { createGrains, type Flow, moveGrains, ONE, spread, THREE, TWO } from '@/scene/grains.ts';
import { useSettings } from '@/state/settings.ts';

const GRAINS = 1300;
/** Dust is followed this far from the Sun, au. */
const REACH_AU = 5;
const WIDEST_DEGREES = 12;
const COLORS: readonly Vec3[] = [
  [0.45, 0.95, 0.85],
  [0.95, 0.75, 0.95],
  [0.75, 0.9, 0.5],
  [0.6, 0.75, 1],
  [1, 0.72, 0.6],
];

/** Grains that follow the orbit of the stream, spread as widely as the shower lasts. */
function dust(shower: MeteorShower): Flow {
  const { points, length, days: life } = streamTrack(shower, REACH_AU);
  const step = life / (length - 1);
  const orbits = Array.from({ length: GRAINS }, (_, index) => {
    // The rate falls off exponentially on both sides, so the grains lie the same way.
    const late = index % 2 === 1;
    const far = -Math.log(1 - 0.98 * spread(index, TWO)) / Math.LN10;
    const turn = Math.min(WIDEST_DEGREES, far / shower.slope[late ? 1 : 0]) * (late ? 1 : -1);
    const size = 1 + (spread(index, THREE) - 0.5) * Math.min(0.12, Math.abs(turn) * DEG);
    return [Math.cos(turn * DEG) * size, Math.sin(turn * DEG) * size, size];
  });
  return (index, days, out) => {
    const at = ((((days + spread(index, ONE) * life) % life) + life) % life) / step;
    const i = Math.min(length - 2, Math.floor(at));
    const part = at - i;
    const on = (axis: number) =>
      points[i * 3 + axis] * (1 - part) + points[i * 3 + 3 + axis] * part;
    const [x, y, z] = [on(0), on(1), on(2)];
    const [cos, sin, size] = orbits[index];
    out[0] = x * cos - y * sin;
    out[1] = x * sin + y * cos;
    out[2] = z * size;
    const r = Math.hypot(x, y, z);
    out[3] = Math.min(1, (1.02 - r / REACH_AU) * 3);
  };
}

/** The dust that comets left along their orbits, while the Earth is near it. */
export function MeteorStreams() {
  const simulation = useSimulation();
  const clock = useMemo(() => new WindClock(12), []);
  const streams = useMemo(
    () =>
      showers.map((shower, index) => ({
        points: createGrains({ count: GRAINS, color: COLORS[index % COLORS.length] }),
        shower,
        flow: null as Flow | null,
      })),
    [],
  );
  const axes = useMemo(() => identity(), []);

  useFrame((_, delta) => {
    const { toggles, motion } = useSettings.getState();
    clock.update(simulation, delta);
    // The spiral fills the same space, and both together are a tangle.
    const shown = toggles.meteors && !toggles.solarSpiral && motion === null;
    const strengths = streamStrengths(simulation, shown);
    const sun = simulation.views.get('sun');
    streams.forEach((stream, index) => {
      const { points, shower } = stream;
      points.visible = strengths[index] > 0 && sun !== undefined;
      if (!points.visible || !sun) return;
      stream.flow ??= dust(shower);
      points.material.uniforms.uStrength.value = 0.75 * strengths[index];
      const { flow } = stream;
      moveGrains(points, { flow, count: GRAINS, unit: AU_KM }, clock.days, axes, sun.local);
    });
  });

  return (
    <>
      {streams.map(({ points, shower }) => (
        <primitive key={shower.id} object={points} />
      ))}
    </>
  );
}
