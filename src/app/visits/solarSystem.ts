import type { CameraPose } from '@/app/CameraRig.ts';
import { headingOf, nextCloud } from '@/app/eruptions.ts';
import { fieldExtent } from '@/app/magnetism.ts';
import { OVERVIEW } from '@/app/poses.ts';
import { beltFrame, beltReach } from '@/app/radiation.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { INNER_RATE, visit, type Visit } from '@/app/visits/visit.ts';
import { shieldScale, solarWindAxes } from '@/app/winds.ts';
import { AU_KM } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { dot, sub } from '@/core/math/vec3.ts';
import { HELIOSPHERE_AXES } from '@/core/physics/heliosphere.ts';
import { modelRadius } from '@/core/physics/planetFields.ts';
import type { ShieldedPlanet } from '@/core/physics/planetShields.ts';
import type { BeltPlanet } from '@/core/physics/radiationBelts.ts';

/** The edge takes years to swell and shrink. */
const HELIOSPHERE_RATE = 180 * 86_400;
export type OverviewId = 'inner' | 'outer' | 'heliosphere';
const OVERVIEWS: Record<OverviewId, Pick<Visit, 'clock' | 'needs'> & { distance: number }> = {
  inner: { distance: OVERVIEW.distance, clock: { atMost: INNER_RATE } },
  outer: { distance: 88 * AU_KM },
  heliosphere: {
    distance: 520 * AU_KM,
    clock: { rate: HELIOSPHERE_RATE },
    needs: 'solarWind',
  },
};
/** High enough to see the waves on both sides of the shield. The distance is for the Earth's. */
const SHIELD_VIEW = { pitch: 0.95, distance: 700_000 };
/**
 * One or two seconds for every hour of the wind, and for the turns of the planets from Saturn on. The
 * shield of Jupiter needs hours to follow the wind.
 */
const SHIELD_RATES: Partial<Record<ShieldedPlanet, number>> = { earth: 1800, jupiter: 6 * 3600 };
const SHIELD_RATE = 3600;
/** Fast enough to see a field turn with its planet, or the Sun. */
const FIELD_RATE = 3600;
const SOLAR_FIELD_RATE = 86_400;
/**
 * The Sun's field drapes around Venus and Mars in the plane in which they move, so it is seen best
 * from above or below. The magnetised ground of Mars is in the south.
 */
const FIELD_POSE: Record<string, Partial<CameraPose>> = {
  venus: { pitch: 1.1 },
  mars: { pitch: -0.85 },
};
/** Slow enough for the turning planet, fast enough for the storms. */
const BELT_RATE = 1800;
/** Distance in radii of the belts. */
const BELT_VIEW = { above: 0.52, highest: 1.05, distance: 2.3, sunwards: 0.6 };
interface BeltVisit {
  date?: number;
  rate?: number;
  pose?: Partial<CameraPose>;
  instant?: boolean;
}
const SPIRAL_VIEW = { yaw: OVERVIEW.yaw, pitch: 1.05, distance: 7 * AU_KM };
/** The Sun, and room for a cloud on its first hours. */
const ERUPTION_VIEW = { pitch: 0.2, distance: 2.9e6 };
/** A flare then lasts for seconds, and a cloud crosses the picture in about ten. */
const ERUPTION_RATE = 600;
/** Time on the clock before the next eruption, for the camera to get there. */
const ERUPTION_LEAD_DAYS = 25 / 1440;

/** From the side of a wind that then blows from left to right. */
function acrossWind(axes: Readonly<Mat3> | null): Pick<CameraPose, 'yaw' | 'pitch'> {
  const [x, y] = axes ? [axes[0], axes[3]] : [1, 0];
  return { yaw: Math.atan2(y, x) + Math.PI / 2, pitch: 0.24 };
}

export function showOverview(simulation: Simulation, id: OverviewId): void {
  const { distance, clock, needs } = OVERVIEWS[id];
  const pose = id === 'heliosphere' ? acrossWind(HELIOSPHERE_AXES) : OVERVIEW;
  visit(simulation, {
    ...{ clock, needs },
    place: { look: id },
    fly: (navigator) =>
      navigator.flyTo('sun', { ...pose, distance: simulation.fitOverview(distance) }),
  });
}

/** Where the solar wind meets a planet: the edge of its magnetism and the bow shock. */
export function visitShield(simulation: Simulation, id: ShieldedPlanet): void {
  visit(simulation, {
    clock: { rate: SHIELD_RATES[id] ?? SHIELD_RATE, playing: true },
    needs: 'solarWind',
    place: { focusId: id, look: 'shield' },
    fly: (navigator) =>
      navigator.flyTo(id, () => ({
        ...acrossWind(solarWindAxes(simulation, id)),
        pitch: SHIELD_VIEW.pitch,
        distance: simulation.fitOverview(SHIELD_VIEW.distance * shieldScale(id)),
      })),
  });
}

/** The whole magnetic field of the Sun or a planet, with the Sun on the left. */
export function visitField(simulation: Simulation, id: string): void {
  const { radius, reach } = fieldExtent(id);
  const sun = id === 'sun';
  visit(simulation, {
    clock: { rate: sun ? SOLAR_FIELD_RATE : FIELD_RATE, playing: true },
    needs: 'magnetism',
    place: { focusId: id, look: 'field' },
    fly: (navigator) =>
      navigator.flyTo(id, () => ({
        ...acrossWind(sun ? null : solarWindAxes(simulation, id)),
        ...FIELD_POSE[id],
        distance: simulation.fitDistance(radius * Math.max(6, (sun ? 2.1 : 2.9) * reach)),
      })),
  });
}

/** How far up to look from, to see belts from a latitude of their own: they lie across the magnet, not the ecliptic. */
function overBelts(simulation: Simulation, id: BeltPlanet, yaw: number): number {
  const axes = beltFrame(simulation, id)?.axes;
  if (!axes) return BELT_VIEW.above;
  // The end of the magnet that is north of the ecliptic.
  const north = Math.sign(axes[8]) || 1;
  const [x, y, z] = [axes[2], axes[5], axes[8]].map((v) => v * north);
  const level = x * Math.cos(yaw) + y * Math.sin(yaw);
  const lean = Math.atan2(level, z);
  const most = Math.asin(Math.min(1, Math.sin(BELT_VIEW.above) / Math.hypot(level, z)));
  const { views } = simulation;
  const toSun = sub([0, 0, 0], views.get('sun')!.local, views.get(id)!.local);
  // From above them, unless that is too steep, or only the dark side of Saturn's rings can be seen from there.
  const below = most - lean > BELT_VIEW.highest || (id === 'saturn' && dot(toSun, [x, y, z]) < 0);
  const pitch = below ? -most - lean : most - lean;
  return Math.max(-BELT_VIEW.highest, pitch);
}

/** The belts of particles around a planet, with the Sun on the left. */
export function visitBelts(
  simulation: Simulation,
  id: BeltPlanet,
  { date, rate = BELT_RATE, pose, instant }: BeltVisit = {},
): void {
  simulation.radiation.load();
  visit(simulation, {
    clock: { date, rate, playing: true },
    place: { focusId: id, look: 'belts', belts: true },
    fly: (navigator) =>
      navigator.flyTo(
        id,
        () => {
          // Closer to the Sun, so that more of the day side can be seen.
          const yaw = acrossWind(solarWindAxes(simulation, id)).yaw - BELT_VIEW.sunwards;
          const reach = modelRadius(id) * beltReach(id);
          return {
            ...{ yaw, pitch: overBelts(simulation, id, yaw) },
            distance: simulation.fitDistance(reach * BELT_VIEW.distance),
            ...pose,
          };
        },
        instant,
      ),
  });
}

/** The Sun's field between the planets, from above. */
export function visitSpiral(simulation: Simulation): void {
  const distance = simulation.fitOverview(SPIRAL_VIEW.distance);
  visit(simulation, {
    clock: { rate: SOLAR_FIELD_RATE, playing: true },
    place: { spiral: true, look: 'spiral' },
    fly: (navigator) => navigator.flyTo('sun', { ...SPIRAL_VIEW, distance }),
  });
}

/** Goes to the next cloud of plasma that leaves the Sun, and looks at it from the side. */
export function visitEruptions(simulation: Simulation): void {
  let next: ReturnType<typeof nextCloud> = null;
  const launch = () => {
    next = nextCloud(simulation.clock.tdb + ERUPTION_LEAD_DAYS);
    return next ? next.leaves - ERUPTION_LEAD_DAYS : undefined;
  };
  visit(simulation, {
    clock: { date: launch, rate: ERUPTION_RATE, playing: true },
    needs: 'solarWind',
    place: { eruptions: true, look: 'eruptions' },
    fly: (navigator) =>
      navigator.flyTo('sun', () => {
        const [x, y] = next ? headingOf(next.cloud) : [0, 0];
        return {
          // Over the edge of the Sun, against the dark sky.
          ...(next && { yaw: Math.atan2(y, x) + 1.2 }),
          pitch: ERUPTION_VIEW.pitch,
          distance: simulation.fitDistance(ERUPTION_VIEW.distance),
        };
      }),
  });
}
