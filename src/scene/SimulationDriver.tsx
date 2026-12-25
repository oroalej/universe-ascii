import { useFrame, useThree } from '@react-three/fiber';
import { type PerspectiveCamera, Vector3 } from 'three';
import { advanceTour, followZoom } from '@/app/actions.ts';
import { advanceCollision, clearSky, collisionView } from '@/app/collisions/index.ts';
import { MARKS_PER_CHARACTER } from '@/app/BodyViews.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { characterPx, detailNow } from '@/app/detail.ts';
import { galaxyPace } from '@/app/FarTime.ts';
import { GALAXY_CENTER, galaxyParts } from '@/app/galaxy.ts';
import { advanceApophis } from '@/app/apophis.ts';
import { advanceBirthday } from '@/app/birthday.ts';
import { advanceLife, lifeView } from '@/app/life.ts';
import { advanceKilonova } from '@/app/kilonova.ts';
import { guideMeeting } from '@/app/meeting.ts';
import { guideMerger } from '@/app/merger.ts';
import { advanceMoonStory, moonStoryView } from '@/app/moonStory.ts';
import { describePaths } from '@/app/paths.ts';
import { advanceVoyage, voyagePaths } from '@/app/voyage.ts';
import { advanceTrip } from '@/app/trip.ts';
import { shownInTrip } from '@/app/tripView.ts';
import { advanceReach, reachView } from '@/app/reach.ts';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { advanceEarth, earthView } from '@/app/earthPast.ts';
import { sceneSettings } from '@/app/sceneSettings.ts';
import { showsCraft } from '@/app/subjects.ts';
import { advanceTides, tideView } from '@/app/tides.ts';
import { skyLeft } from '@/app/weather.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { advanceVisitors } from '@/app/visitors.ts';
import { DEG } from '@/core/constants.ts';
import { cellSize } from '@/render/ascii/glyphAtlas.ts';
import { SUB_Y, sceneScale } from '@/render/ascii/shapeTable.ts';
import { FRAME } from '@/scene/priorities.ts';
import { useSettings } from '@/state/settings.ts';
import { guestOf } from '@/app/lagrange.ts';

const ORIGIN = new Vector3();
const target = new Vector3();
/** A background tab resumes with a huge delta; cap it so the clock does not leap. */
const MAX_STEP_SECONDS = 0.1;
/** The camera slowly circles the turning Galaxy, which shows its depth. Radians per second. */
const GALAXY_SWEEP = 1 * DEG;

/** Both panels with their distance to the edges, and up to where only one of them is open at a time, CSS pixels. */
const [PANELS, NARROW] = [648, 999];

/** Advances the simulation and points the camera, before anything else reads them. */
export function SimulationDriver() {
  const simulation = useSimulation();
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const pixelRatio = useThree((state) => state.viewport.dpr);

  useFrame((_, delta) => {
    const { life, mission, reach, moonStory, kilonova, tide, birthday, apophis, earth } =
      useSettings.getState();
    const { collision, visitor, trip, voyage } = useSettings.getState();
    simulation.aspect = size.width / size.height;
    simulation.free = size.width > NARROW ? (size.width - PANELS) / size.height : Infinity;
    simulation.life.active = life;
    simulation.moonTime.active = moonStory;
    simulation.kilonova.active = kilonova;
    simulation.tides.active = tide !== null;
    simulation.earth.active = earth;
    simulation.birthday.active = birthday;
    simulation.trip.active = trip !== null;
    simulation.apophis.active = apophis;
    simulation.voyage.active = voyage;
    simulation.collision.active = collision !== null;
    advanceBirthday(simulation, Math.min(delta, MAX_STEP_SECONDS));
    simulation.mission.active = mission !== null;
    simulation.missionCamera.advance(Math.min(delta, MAX_STEP_SECONDS));
    advanceApophis(simulation, Math.min(delta, MAX_STEP_SECONDS));
    simulation.visitors.active = visitor !== null;
    advanceVisitors(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceKilonova(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceLife(simulation, Math.min(delta, MAX_STEP_SECONDS));
    simulation.reach.active = reach !== null;
    advanceReach(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceTides(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceMoonStory(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceEarth(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceVoyage(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceTrip(simulation, Math.min(delta, MAX_STEP_SECONDS));
    advanceCollision(simulation, Math.min(delta, MAX_STEP_SECONDS));
    simulation.tick(Math.min(delta, MAX_STEP_SECONDS));
    followZoom(simulation);
    const { toggles, motion, trueLength, galaxy, look, merger, meeting, fall, focusId, star } =
      sceneSettings(simulation);
    simulation.fallTime.active = fall !== null;
    simulation.fallPicture = simulation.fallStage.update(
      simulation,
      Math.min(delta, MAX_STEP_SECONDS),
    );

    // The camera never moves: the world is placed around it, which keeps 32-bit floats accurate.
    const [x, y, z] = simulation.rig.backward;
    camera.position.copy(ORIGIN);
    camera.up.set(...simulation.rig.up);
    camera.lookAt(target.set(-x, -y, -z));
    camera.updateMatrixWorld();

    const cell = cellSize(characterPx(), pixelRatio);
    simulation.views.samplesPerMark =
      (SUB_Y * sceneScale(cell.width, detailNow().finest)) / MARKS_PER_CHARACTER;
    const markHeight = cell.height / pixelRatio / MARKS_PER_CHARACTER;
    const markAngle = (2 * Math.tan((FIELD_OF_VIEW * DEG) / 2) * markHeight) / size.height;
    simulation.markAngle = markAngle;
    simulation.views.updateCamera(simulation.rig.position, markAngle, {
      satellites: toggles.satellites && showsCraft(simulation) && !trip,
      // The one spacecraft that the flash of light is followed to.
      focusId: reach === 'flash' ? 'voyager-1' : focusId,
      guest: guestOf(useSettings.getState()),
      clockRate:
        simulation.clockStory?.clockRate ?? (simulation.clock.playing ? simulation.clock.rate : 0),
      shown: shownInTrip(simulation),
    });
    simulation.flight.updateCamera(
      simulation.rig.position,
      markAngle,
      Math.min(delta, MAX_STEP_SECONDS),
    );
    clearSky(simulation, skyLeft(simulation));
    simulation.lifeView = lifeView(simulation, markAngle);
    simulation.reachView = reachView(simulation);
    simulation.moonView = moonStoryView(simulation, markAngle);
    simulation.tideView = tideView(simulation, markAngle);
    simulation.earthView = earthView(simulation, markAngle);
    simulation.collisionView = collisionView(simulation, markAngle);
    const { drift, galaxyTime, coreTime, spiralTime, mergerTime, meetingTime, rig, clock } =
      simulation;
    const step = Math.min(delta, MAX_STEP_SECONDS);
    meetingTime.active = meeting;
    meetingTime.fade(step);
    if (!rig.flying) meetingTime.advance(step);
    if (meeting) guideMeeting(simulation, step);
    mergerTime.active = merger;
    // The collision waits for the camera.
    if (!rig.flying) mergerTime.advance(Math.min(delta, MAX_STEP_SECONDS));
    if (merger) guideMerger(simulation, Math.min(delta, MAX_STEP_SECONDS));
    drift.active =
      !galaxy &&
      !merger &&
      !meeting &&
      !reach &&
      !fall &&
      !moonStory &&
      !kilonova &&
      !tide &&
      !earth &&
      !trip &&
      !visitor &&
      !voyage &&
      simulation.voyage.years === 0 &&
      star === null &&
      galaxyParts(simulation).neighbours > 0.5;
    drift.advance(Math.min(delta, MAX_STEP_SECONDS));
    // The stars around the Sun go back in time with the story, as far as their speeds allow.
    if (voyage) drift.set(simulation.voyage.years);
    const { disc, bubbles, streams, core, inner, stars } = galaxyParts(simulation);
    // It begins today, and not in the past that the story comes back from.
    galaxyTime.active =
      simulation.voyage.years === 0 &&
      rig.focusId === GALAXY_CENTER &&
      disc > 0.5 &&
      Math.max(cosmosParts(simulation).milkyWay, bubbles, streams) > 0.5;
    galaxyTime.usualRate = galaxyPace(look);
    galaxyTime.advance(Math.min(delta, MAX_STEP_SECONDS));
    const inCore = rig.focusId === GALAXY_CENTER && !galaxyTime.active;
    coreTime.active = inCore && core > 0.5 && inner < 0.5;
    coreTime.advance(Math.min(delta, MAX_STEP_SECONDS));
    spiralTime.active = inCore && inner >= 0.5 && stars < 0.5;
    spiralTime.advance(Math.min(delta, MAX_STEP_SECONDS));
    const turning = [galaxyTime, coreTime, spiralTime].find(({ active }) => active);
    if (turning?.playing && !rig.flying) {
      rig.rotate(GALAXY_SWEEP * Math.min(delta, MAX_STEP_SECONDS), 0);
    }
    simulation.sizeViews.update(rig.position, markAngle, life);
    advanceTour(simulation, Math.min(delta, MAX_STEP_SECONDS));
    simulation.starViews.update(rig.position, markAngle, clock.tdb, drift);
    const story =
      merger ||
      moonStory ||
      kilonova ||
      meeting ||
      fall !== null ||
      tide !== null ||
      birthday ||
      collision !== null ||
      visitor !== null ||
      earth ||
      trip !== null ||
      voyage;
    const outside = galaxy || story || !galaxyParts(simulation).home;
    simulation.paths = voyage
      ? voyagePaths(simulation)
      : outside
        ? null
        : describePaths(simulation, motion, trueLength);
  }, FRAME.simulate);

  return null;
}
