import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { spiralStrength } from '@/app/magnetism.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { sun as sunBody } from '@/core/bodies/catalog/sun.ts';
import { AU_KM, DEG, TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, multiply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { sheetLatitude, solarState, spiralTurn } from '@/core/physics/solarField.ts';
import { createThreads } from '@/scene/threads.ts';
import { useSettings } from '@/state/settings.ts';

const POINTS = 90;
const REACH_AU = 4;
/** Lines on the wavy sheet, and on either side of it. */
const SHEET_LINES = 30;
const SIDE_LINES = 6;
const SIDE_LATITUDE = 58 * DEG;

/**
 * The Sun's field between the planets. The wind carries it straight out while the Sun turns, which
 * winds it into a spiral, and a wavy sheet divides the half that points out from the one that
 * points in.
 */
export function SolarSpiral() {
  const simulation = useSimulation();
  const threads = useMemo(() => createThreads(SHEET_LINES + 2 * SIDE_LINES, POINTS), []);

  useFrame(() => {
    const { toggles, motion } = useSettings.getState();
    const strength = toggles.solarSpiral && motion === null ? spiralStrength(simulation) : 0;
    const view = simulation.views.get('sun');
    threads.visible = strength > 0 && view !== undefined && sunBody.rotation !== null;
    if (!threads.visible || !view || !sunBody.rotation) return;
    const { tdb } = simulation.snapshot;
    const { tilt, north } = solarState(tdb);
    const axes = multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(sunBody.rotation, tdb, identity()));
    threads.material.uniforms.uStrength.value = 0.9 * strength;
    const position = threads.geometry.getAttribute('position');
    const color = threads.geometry.getAttribute('aColor');
    const place: Vec3 = [0, 0, 0];
    for (let line = 0; line < SHEET_LINES + 2 * SIDE_LINES; line++) {
      const side = line - SHEET_LINES;
      const longitude = (TAU * line) / (side < 0 ? SHEET_LINES : SIDE_LINES);
      const upper = side < SIDE_LINES;
      const latitude = side < 0 ? sheetLatitude(tilt, longitude) : (upper ? 1 : -1) * SIDE_LATITUDE;
      const outward = upper === north > 0;
      const [red, green, blue] =
        side < 0 ? [0.5, 0.32, 0.85] : outward ? [1, 0.45, 0.2] : [0.25, 0.5, 1];
      for (let i = 0; i < POINTS; i++) {
        const au = 0.05 + REACH_AU * (i / (POINTS - 1)) ** 1.3;
        const turn = longitude - spiralTurn(au);
        const flat = au * AU_KM * Math.cos(latitude);
        apply(place, axes, [
          flat * Math.cos(turn),
          flat * Math.sin(turn),
          au * AU_KM * Math.sin(latitude),
        ]);
        const at = line * POINTS + i;
        position.setXYZ(at, ...(place.map((value, axis) => value + view.local[axis]) as Vec3));
        const light = (1 - i / (POINTS - 1)) ** 0.8;
        color.setXYZ(at, red * light, green * light, blue * light);
      }
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
  });

  return <primitive object={threads} />;
}
