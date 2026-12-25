import type { CameraPose } from '@/app/CameraRig.ts';
import { hasPoints } from '@/app/lagrange.ts';
import { LIFE_POSES, shotNow } from '@/app/life.ts';
import { loadMeetingStars, meetingPose } from '@/app/meeting.ts';
import { MERGER_VIEWS } from '@/app/merger.ts';
import { hasBelts } from '@/app/radiation.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { showApophis } from '@/app/visits/apophis.ts';
import { showBirthday } from '@/app/visits/birthday.ts';
import { showCollision } from '@/app/visits/collisions.ts';
import { GALAXY_VIEWS, visitCosmicView, visitCosmos } from '@/app/visits/cosmos.ts';
import { showEarthPast } from '@/app/visits/earth.ts';
import { showFall } from '@/app/visits/fall.ts';
import { showKilonova } from '@/app/visits/kilonova.ts';
import { showMission } from '@/app/visits/missions.ts';
import { followPaths } from '@/app/visits/paths.ts';
import { showMoonStory } from '@/app/visits/moonStory.ts';
import { visitPoints } from '@/app/visits/points.ts';
import { showTrip } from '@/app/visits/trip.ts';
import { visitReach } from '@/app/visits/reach.ts';
import { visitSize } from '@/app/visits/sizes.ts';
import { visitBelts } from '@/app/visits/solarSystem.ts';
import { visitStar } from '@/app/visits/stars.ts';
import { showTide } from '@/app/visits/tides.ts';
import { showVoyage } from '@/app/visits/voyage.ts';
import { visit } from '@/app/visits/visit.ts';
import { visitVisitors } from '@/app/visits/visitors.ts';
import { weatherById } from '@/app/weather.ts';
import { type OutcomeId, outcomes } from '@/core/galaxy/meeting.ts';
import { landingById } from '@/core/landings/index.ts';
import { type MissionId, missionById } from '@/core/missions/index.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { lifeById } from '@/core/stars/lives.ts';
import { useSettings } from '@/state/settings.ts';

/** Shows a view from a link, or the planets on their paths when the link names no body. */
export function applyView(simulation: Simulation, view: SharedView): void {
  const { setMotion, setTrueLength, setLook } = useSettings.getState();
  setMotion(view.motion);
  setTrueLength(view.trueLength);
  // A story that is open goes back to the date of the link, not to the one from before it.
  if (view.tdb !== null) simulation.clockStory?.goBackTo(view.tdb);
  if (view.place) showPlace(simulation, view.place, poseOf(view));
  else if (view.galaxy) showGalaxy(simulation, view);
  else if (view.mission) openMission(simulation, view, view.mission);
  else if (view.merger) showMerger(simulation, view);
  else if (view.meeting) showMeeting(simulation, view, view.meeting);
  else if (view.kilonova) showKilonova(simulation, view, poseOf(view));
  else if (view.life) showLife(simulation, view, view.life);
  else if (view.fall) showFall(simulation, view.fall, poseOf(view));
  else if (view.moonStory !== null) showMoonStory(simulation, view.moonStory, poseOf(view));
  else if (view.tide) showTide(simulation, view.tide, poseOf(view));
  else if (view.apophis !== null) showApophis(simulation, view.apophis);
  else if (view.voyage !== null) showVoyage(simulation, view.voyage);
  else if (view.collision) showCollision(simulation, view.collision, poseOf(view));
  else if (view.birthday) showBirthday(simulation, view.birthday);
  else if (view.trip) showTrip(simulation, view.trip);
  else if (view.earth) showEarthPast(simulation, view.earth, poseOf(view));
  else if (view.reach) {
    const { part, seconds } = view.reach;
    visitReach(simulation, part, seconds, { playing: false, pose: poseOf(view), instant: true });
  } else if (view.visitor) {
    const { id, seconds } = view.visitor;
    visitVisitors(simulation, id, seconds, { playing: false, pose: poseOf(view), instant: true });
  } else if (view.focus) showFocus(simulation, view, view.focus);
  else followPaths(simulation, 'planets', true);
  setLook(view.look);
  simulation.notify();
}

/** What the link says about the camera. The rest is as usual. */
function poseOf({ distance, yaw, pitch }: SharedView): Partial<CameraPose> {
  return {
    ...(distance !== null && { distance }),
    ...(yaw !== null && { yaw }),
    ...(pitch !== null && { pitch }),
  };
}

/** Most galaxies are only known once their list has been loaded. */
function showPlace(simulation: Simulation, id: string, pose: Partial<CameraPose>): void {
  const show = (): boolean => {
    const place = simulation.cosmos.place(id);
    if (place) visitCosmos(simulation, place, pose, true);
    return place !== undefined;
  };
  if (show()) return;
  visitCosmicView(simulation, 'local-group', true);
  void simulation.cosmos.load().then(show);
}

function showGalaxy(simulation: Simulation, view: SharedView): void {
  const { above } = GALAXY_VIEWS;
  const distance = simulation.fitDistance(above.distance);
  visit(simulation, {
    place: { galaxy: true, motion: view.motion },
    fly: (navigator) => navigator.flyToGalaxy({ ...above, distance, ...poseOf(view) }, true),
  });
  // Only the one that belongs to the distance runs; the others go back to today.
  for (const time of [simulation.galaxyTime, simulation.coreTime, simulation.spiralTime]) {
    time.set(view.years ?? 0);
  }
}

function showMerger(simulation: Simulation, view: SharedView): void {
  const { holes } = MERGER_VIEWS;
  const pose = { ...holes, distance: simulation.fitDistance(holes.distance), ...poseOf(view) };
  visit(simulation, {
    place: { merger: true, motion: view.motion },
    fly: (navigator) => navigator.flyToMerger(pose, view.distance === null, true),
  });
  if (view.seconds !== null) simulation.mergerTime.set(view.seconds);
}

/** The replay waits at the moment of the link, with the camera of that stage. */
function openMission(simulation: Simulation, view: SharedView, id: MissionId): void {
  const story = missionById(id);
  if (!story) return;
  showMission(simulation, story);
  const { mission, missionCamera } = simulation;
  mission.setDate(view.tdb ?? story.launch);
  mission.playing = false;
  missionCamera.open(poseOf(view));
}

function showMeeting(simulation: Simulation, view: SharedView, outcome: OutcomeId): void {
  const { meetingTime } = simulation;
  void loadMeetingStars();
  meetingTime.outcome = outcomes[outcome];
  meetingTime.setMyr((view.years ?? 0) / 1e6);
  meetingTime.active = true;
  meetingTime.shown = 1;
  const pose = { ...meetingPose(simulation), ...poseOf(view) };
  visit(simulation, {
    place: { meeting: true, motion: view.motion },
    fly: (navigator) => navigator.flyToMeeting(pose, view.distance === null, true),
  });
}

function showLife(
  simulation: Simulation,
  view: SharedView,
  { star, age }: NonNullable<SharedView['life']>,
): void {
  const { life, rig } = simulation;
  life.story = lifeById(star);
  life.setAge(age);
  life.playing = false;
  // The cut through a star has a distance of its own.
  useSettings.getState().setLook(view.look);
  life.shot = shotNow(simulation);
  life.active = true;
  const { distance = simulation.fitDistance(life.shot), ...angles } = poseOf(view);
  const { yaw, pitch } = LIFE_POSES[life.story.id];
  visit(simulation, {
    place: { life: true, look: view.look, motion: view.motion },
    fly: (navigator) => navigator.flyTo('sun', { yaw, pitch, ...angles }, true),
  });
  // A white dwarf is seen from closer than the Sun of today allows.
  rig.carry(distance / rig.distance, 0);
}

function showFocus(simulation: Simulation, view: SharedView, id: string): void {
  const pose = poseOf(view);
  const star = starPlace(id);
  if (star) return visitStar(simulation, star, pose, true);
  const size = sizeEntry(id);
  if (size) return visitSize(simulation, size, pose, true);
  if (view.points && hasPoints(id)) return visitPoints(simulation, id, view.points, pose, true);
  if (view.look === 'belts' && hasBelts(id)) {
    return visitBelts(simulation, id, { pose, instant: true });
  }
  const site = view.site ? landingById(view.site) : undefined;
  const storm = view.weather ? weatherById(view.weather) : undefined;
  simulation.drift.set(view.years ?? 0);
  visit(simulation, {
    // Storms take days, and may be on the night side at any one moment.
    clock: { rate: storm?.rate ?? 1 },
    place: {
      ...{ focusId: id, siteId: site?.id ?? null, weatherId: storm?.id ?? null },
      seenFrom: view.seenFrom,
      motion: view.motion,
    },
    fly: (navigator) => {
      if (site) navigator.flyToSite(site, pose, true);
      else if (storm) navigator.flyToAnchor({ ...storm, rate: undefined }, pose, true);
      else navigator.flyTo(id, pose, true);
    },
  });
}
