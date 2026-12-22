import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { MathUtils } from 'three';
import { DRAPED_REACH, fieldStrength } from '@/app/magnetism.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import { solarWindAxes } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, SECONDS_PER_DAY } from '@/core/constants.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { distance, type Vec3 } from '@/core/math/vec3.ts';
import { QUIET_WIND } from '@/core/physics/magnetosphere.ts';
import { barePlanets } from '@/core/physics/planetFields.ts';
import { spiralTurn } from '@/core/physics/solarField.ts';
import { flowAround, traceWind } from '@/core/physics/windFlow.ts';
import { createThreads } from '@/scene/threads.ts';
import { useSettings } from '@/state/settings.ts';

const POINTS = 121;
/** Lines one behind the other, all in the plane in which the planets move. */
const ROWS = 18;
/** The middle of a line would hit the planet head-on and stay there. */
const MISS = 0.02;
/** Radii from the middle of the planet. */
const HALF_LENGTH = 9;
const UPWIND = 14;
const DOWNWIND = -13;
const STEPS = 600;
/** Lines are in full light up to here and have faded out there. */
const FADES = [0.9 * DRAPED_REACH, 1.8 * DRAPED_REACH];
/** Radii behind the planet over which the lines close in again: an estimate. */
const WAKE = [0, 6];
/** The part of a line, radii from its middle, that is left out while it would cross the wake. */
const SPLIT = 0.15;
/** Seconds of flight per second at most, so that the lines can be followed by eye. */
const FASTEST = 16;

/** Gas on one line is held up in front of the planet, which bends the line around it. */
function drape(id: keyof typeof barePlanets) {
  const { radius } = bodyById(id)!;
  const { obstacle } = barePlanets[id];
  const speed = (QUIET_WIND.speed * SECONDS_PER_DAY) / radius.mean;
  const life = (UPWIND - DOWNWIND) / speed;
  const step = life / STEPS;
  const field = flowAround(obstacle, speed);
  const paths = Array.from({ length: POINTS }, (_, i) => {
    const u = (2 * i) / (POINTS - 1) - 1;
    // More points in the middle, where the line bends.
    const across = HALF_LENGTH * u * (0.2 + 0.8 * u * u);
    const off = Math.max(MISS, Math.abs(across));
    const line = traceWind(field, [UPWIND, off], step, -Infinity, STEPS + 1);
    return { points: line.points, off, side: Math.sign(across), ahead: across / speed / step };
  });
  return {
    id,
    radius: radius.mean,
    life,
    step,
    speed,
    paths,
    threads: createThreads(ROWS, POINTS),
  };
}

/**
 * Venus and Mars have no field of their own around them. The wind brings the Sun's, which hangs on
 * to the top of their atmosphere and drapes around them.
 */
export function DrapedFields() {
  const simulation = useSimulation();
  const clock = useMemo(() => new WindClock(FASTEST / SECONDS_PER_DAY), []);
  const all = useMemo(() => [drape('venus'), drape('mars')], []);

  useFrame((_, delta) => {
    const { toggles, motion, weatherId } = useSettings.getState();
    clock.update(simulation, delta);
    for (const { id, radius, life, step, speed, paths, threads } of all) {
      const shown = toggles.magnetism && motion === null && weatherId === null;
      const strength = shown ? fieldStrength(simulation, { id, radius, reach: DRAPED_REACH }) : 0;
      const view = simulation.views.get(id);
      const wind = strength > 0 ? solarWindAxes(simulation, id) : null;
      threads.visible = wind !== null;
      if (!wind || !view) continue;
      threads.material.uniforms.uStrength.value = 0.8 * strength;
      const scaled = wind.map((value) => value * radius) as Mat3;
      const position = threads.geometry.getAttribute('position');
      const color = threads.geometry.getAttribute('aColor');
      const place: Vec3 = [0, 0, 0];
      const [from, to] = [simulation.snapshot.get('sun'), simulation.snapshot.get(id)];
      const au = from && to ? distance(from.position, to.position) / AU_KM : 1;
      // The spiral of the Sun's field: the side of a line that trails the planet is further out.
      const slant = 1 / spiralTurn(au);
      let at = 0;
      for (let row = 0; row < ROWS; row++) {
        const age = STEPS * ((((clock.days / life + row / ROWS) % 1) + 1) % 1);
        const held = Math.min(1, (STEPS - age) / 120);
        for (const { points, off, side, ahead } of paths) {
          const exact = age + ahead * slant;
          const i = Math.min(STEPS - 1, Math.max(0, Math.floor(exact)));
          const part = Math.min(1, Math.max(0, exact - i));
          // Before and after the part that was worked out, the wind blows straight on.
          const beyond = (exact - i - part) * step * speed;
          const x = points[i * 2] * (1 - part) + points[i * 2 + 2] * part - beyond;
          const out = points[i * 2 + 1] * (1 - part) + points[i * 2 + 3] * part;
          // Behind the planet the gas closes in again, which this simple flow does not do.
          const closed = MathUtils.smoothstep(-x, WAKE[0], WAKE[1]);
          const rho = Math.sqrt(out * out * (1 - closed) + off * off * closed);
          apply(place, scaled, [x, rho * side, 0]);
          position.setXYZ(at, ...(place.map((v, axis) => v + view.local[axis]) as Vec3));
          const away = Math.hypot(x, rho);
          const faded = Math.min(1, Math.max(0, (FADES[1] - away) / (FADES[1] - FADES[0])));
          // Brighter where the lines pile up.
          const joined = off < SPLIT && x < 0 ? closed : 1;
          const light = joined * held * faded * (0.35 + 0.9 / away ** 2);
          color.setXYZ(at, 0.5 * light, 0.85 * light, light);
          at++;
        }
      }
      position.needsUpdate = true;
      color.needsUpdate = true;
    }
  });

  return (
    <>
      {all.map(({ id, threads }) => (
        <primitive key={id} object={threads} />
      ))}
    </>
  );
}
