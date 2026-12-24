import type { CameraPose } from '@/app/CameraRig.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { FARTHEST } from '@/app/life.ts';
import { loadMeetingStars, meetingPose } from '@/app/meeting.ts';
import { MERGER_VIEWS, type MergerViewId } from '@/app/merger.ts';
import { EVERYTHING_KM } from '@/app/Navigator.ts';
import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { AU_KM } from '@/core/constants.ts';
import { type Outcome, outcomes } from '@/core/galaxy/meeting.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { useSettings } from '@/state/settings.ts';

/**
 * Views of the Galaxy, with the direction from its centre on galactic axes: the Sun is at a yaw of
 * half a turn. Distances in km.
 */
export const GALAXY_VIEWS = {
  above: { yaw: Math.PI + 0.35, pitch: 1.05, distance: 33 * KPC_KM },
  side: { yaw: Math.PI + 0.9, pitch: 0.035, distance: 27 * KPC_KM },
  core: { yaw: Math.PI + 0.5, pitch: 0.45, distance: 0.47 * KPC_KM },
  'mini-spiral': { yaw: Math.PI + 0.12, pitch: -0.42, distance: 0.0068 * KPC_KM },
  bubbles: { yaw: Math.PI + 1.1, pitch: 0.06, distance: 44 * KPC_KM },
  streams: { yaw: Math.PI + 1.25, pitch: 0.3, distance: 125 * KPC_KM },
  stars: { yaw: Math.PI + 0.25, pitch: 0.2, distance: 5200 * AU_KM },
  hole: { yaw: Math.PI, pitch: 0, distance: 48 * GRAVITATIONAL_RADIUS_KM },
} satisfies Record<string, CameraPose>;
export type GalaxyViewId = keyof typeof GALAXY_VIEWS;
/** The shortest orbit there takes 12 years; the gas next to the black hole needs half an hour. */
const GALAXY_RATES: Partial<Record<GalaxyViewId, number>> = { stars: 365.25 * 86_400, hole: 600 };

/** Views from further and further out. The Milky Way is always in the middle. */
const COSMIC_VIEWS = {
  'local-group': { yaw: Math.PI + 1.2, pitch: 0.5, distance: 1.75 * MPC_KM },
  galaxies: { yaw: Math.PI + 0.6, pitch: 0.55, distance: 42 * MPC_KM },
  superclusters: { yaw: Math.PI + 0.9, pitch: 0.4, distance: 620 * MPC_KM },
  universe: { yaw: Math.PI + 0.9, pitch: 0.35, distance: 37_000 * MPC_KM },
} satisfies Record<string, CameraPose>;
export type CosmicViewId = keyof typeof COSMIC_VIEWS;
/** Most nebulae with a name are within this view around the Sun. */
const NEBULA_MAP = { yaw: -1.75, pitch: 0.75, distance: 3.4 * KPC_KM };
/** Zooming out from the Sun any further than this shows the Milky Way, km. */
export const NEIGHBOURHOOD_KM = 150 * LIGHT_YEAR_KM;

const fitted = (simulation: Simulation, pose: CameraPose): CameraPose => ({
  ...pose,
  distance: simulation.fitDistance(pose.distance),
});

/** Shows the Milky Way, the stars at its centre, or the black hole. */
export function visitGalaxy(simulation: Simulation, id: GalaxyViewId): void {
  const pose = fitted(simulation, GALAXY_VIEWS[id]);
  // The bubbles are young: they would be gone long before the Galaxy has turned.
  simulation.galaxyTime.setRate(id === 'bubbles' ? 1e6 : 5e6);
  if (id === 'bubbles') simulation.galaxyTime.now();
  visit(simulation, {
    clock: { rate: GALAXY_RATES[id], playing: true },
    place: { galaxy: true, look: id },
    fly: (navigator) => navigator.flyToGalaxy(pose),
  });
}

/** Shows our group of galaxies, or what is around it. */
export function visitCosmicView(simulation: Simulation, id: CosmicViewId, instant?: boolean): void {
  const pose = fitted(simulation, COSMIC_VIEWS[id]);
  visit(simulation, {
    place: { galaxy: true },
    fly: (navigator) => navigator.flyToGalaxy(pose, instant),
  });
}

/** Shows the nebulae and star clusters around the Sun. */
export function showNebulaMap(simulation: Simulation): void {
  const pose = fitted(simulation, NEBULA_MAP);
  visit(simulation, {
    place: { galaxy: true, look: 'nebulae' },
    fly: (navigator) => navigator.flyTo('sun', pose),
  });
}

/** Flies to a nebula, a star cluster, a galaxy or something even further away. */
export function visitCosmos(
  simulation: Simulation,
  place: CosmicPlace,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  void simulation.cosmos.load();
  visit(simulation, {
    place: { cosmos: place.id },
    fly: (navigator) => navigator.flyToCosmos(place, pose, instant),
  });
}

/** Two black holes that collide, from close by or from where their waves show. */
export function visitMerger(simulation: Simulation, id: MergerViewId): void {
  if (!useSettings.getState().merger) simulation.mergerTime.now();
  const pose = fitted(simulation, MERGER_VIEWS[id]);
  visit(simulation, {
    place: { merger: true, look: id },
    fly: (navigator) => navigator.flyToMerger(pose, id === 'holes'),
  });
}

/** The story of the Milky Way and Andromeda, from a time in millions of years from today on. */
export function visitMeeting(
  simulation: Simulation,
  outcome: Outcome = outcomes.merge,
  myr = 0,
): void {
  const { meetingTime, rig } = simulation;
  void loadMeetingStars();
  meetingTime.outcome = outcome;
  meetingTime.setMyr(myr);
  meetingTime.playing = true;
  meetingTime.setRate(1);
  // Within the story the camera only moves on, and takes the lead again.
  if (useSettings.getState().meeting) {
    rig.guided = !prefersReducedMotion();
    return simulation.notify();
  }
  meetingTime.active = true;
  const pose = meetingPose(simulation);
  visit(simulation, {
    place: { meeting: true },
    fly: (navigator) => navigator.flyToMeeting(pose, true),
  });
}

/** Zooming out from the Sun goes on through the Milky Way to everything there is, and back. */
export function followZoom(simulation: Simulation): void {
  const { rig, cosmos, life, trip, mission } = simulation;
  const { galaxy, setGalaxy } = useSettings.getState();
  if (rig.focusId === 'sun' && !mission.active) {
    // The story of a star's life stays among the closest stars, and the trip may still wait to start here.
    rig.maxDistance = life.active ? FARTHEST : EVERYTHING_KM;
    const outside = rig.distance > NEIGHBOURHOOD_KM;
    if (outside !== galaxy && !rig.flying && !life.active && !trip.active) setGalaxy(outside);
  }
  if (cosmos.galaxies.length === 0 && cosmosParts(simulation).galaxies > 0) {
    void cosmos.load().then(() => simulation.notify());
  }
}
