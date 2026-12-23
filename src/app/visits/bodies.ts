import { tailPose } from '@/app/comets.ts';
import { type ActiveMoon, enceladusPose, ioPose, tritonPose } from '@/app/plumes.ts';
import type { CameraPose } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visitorInView } from '@/app/visitors.ts';
import { visitCosmos } from '@/app/visits/cosmos.ts';
import { visitSize } from '@/app/visits/sizes.ts';
import { visitStar } from '@/app/visits/stars.ts';
import { CLOSE_UP_RATE, INNER_RATE, SATELLITE_RATE, visit } from '@/app/visits/visit.ts';
import type { WeatherView } from '@/app/weather.ts';
import { bodyById, isSatellite } from '@/core/bodies/index.ts';
import { type LandingSite, touchdownTdb } from '@/core/landings/index.ts';
import { cometActivity, type CometId, nearestPerihelion } from '@/core/physics/cometTails.ts';
import { VOYAGER_2 } from '@/core/plumes/triton.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';

const TOUCHDOWN_RATE = 60;
/** Slow enough for the camera to keep up with a turning planet on its way there. */
const APPROACH_RATE = 600;
/** Fast enough to see the tails swing around, slow enough to see them wave. */
const TAIL_RATE = 86_400;
/** Days before and after its closest point to the Sun between which a comet is worth a visit. */
const TAIL_SEASON = { before: 25, after: 60 };
/**
 * Views of the plumes on a moon: how far away in its radii, and seconds on the clock per second. At
 * these speeds the grains fly as fast as they really do, and take ten seconds or so.
 */
const PLUME_VIEWS: Record<ActiveMoon, { radii: number; rate: number; pose: PlumePose }> = {
  io: { radii: 3.3, rate: 60, pose: ioPose },
  enceladus: { radii: 4.6, rate: 600, pose: enceladusPose },
  triton: { radii: 1.42, rate: 600, pose: tritonPose },
};
type PlumePose = (simulation: Simulation) => Partial<CameraPose>;

/** A close-up of a body, a star or anything else with an id, standing still. */
export function focusBody(simulation: Simulation, id: string): void {
  const star = starPlace(id);
  if (star) return visitStar(simulation, star);
  const size = sizeEntry(id);
  if (size) return visitSize(simulation, size);
  const cosmic = simulation.cosmos.place(id);
  if (cosmic) return visitCosmos(simulation, cosmic);
  const body = bodyById(id);
  if (!body) return;
  const atMost = isSatellite(body) ? SATELLITE_RATE : id === 'sun' ? INNER_RATE : CLOSE_UP_RATE;
  // From its story to the visitor itself, on the date that the story is at.
  const date = id === visitorInView(simulation) ? simulation.clock.tdb : undefined;
  visit(simulation, {
    clock: { date, atMost },
    place: { focusId: id },
    fly: (navigator) => navigator.flyTo(id),
  });
}

/**
 * Above a landing site, turning with the ground. From the list that is at the moment of touchdown;
 * a click on a name on the ground stays on the date it was made.
 */
export function visitLanding(
  simulation: Simulation,
  site: LandingSite,
  when: 'touchdown' | 'now' = 'touchdown',
): void {
  visit(simulation, {
    clock:
      when === 'touchdown'
        ? { date: touchdownTdb(site), rate: TOUCHDOWN_RATE, playing: true }
        : { atMost: CLOSE_UP_RATE },
    needs: 'satellites',
    place: { focusId: site.body, siteId: site.id },
    fly: (navigator) => navigator.flyToSite(site),
  });
}

/** Above a storm, turning with it. The clock only moves if the storm is over, or in the dark. */
export function visitWeather(simulation: Simulation, view: WeatherView): void {
  visit(simulation, {
    clock: {
      date: () => view.date?.(simulation) ?? undefined,
      ...{ rate: APPROACH_RATE, playing: true },
    },
    place: { focusId: view.body, weatherId: view.id },
    fly: (navigator) => navigator.flyToAnchor(view),
  });
}

/** The tails of a comet from the side. If it is asleep, the clock goes to its closest passage in time. */
export function visitTails(simulation: Simulation, id: CometId): void {
  const season = () => {
    const { tdb } = simulation.clock;
    const perihelion = nearestPerihelion(cometActivity[id], tdb);
    const past = tdb - perihelion;
    const asleep = past < -TAIL_SEASON.before || past > TAIL_SEASON.after;
    return asleep ? perihelion - TAIL_SEASON.before : undefined;
  };
  visit(simulation, {
    clock: { date: season, rate: TAIL_RATE, playing: true },
    place: { focusId: id, look: 'tails' },
    fly: (navigator) => navigator.flyTo(id, () => tailPose(simulation, id)),
  });
}

/**
 * Volcanoes on Io, or geysers on Enceladus or Triton. Those of Triton were only seen when Voyager 2 flew
 * past in 1989, so the clock goes there.
 */
export function visitPlumes(simulation: Simulation, id: ActiveMoon): void {
  const { radii, rate, pose } = PLUME_VIEWS[id];
  visit(simulation, {
    clock: { date: id === 'triton' ? VOYAGER_2 : undefined, rate, playing: true },
    needs: 'skyLights',
    place: { focusId: id, eruptions: true, look: 'plumes' },
    fly: (navigator) =>
      navigator.flyTo(id, () => ({
        ...pose(simulation),
        distance: simulation.fitDistance(radii * bodyById(id)!.radius.mean),
      })),
  });
}
