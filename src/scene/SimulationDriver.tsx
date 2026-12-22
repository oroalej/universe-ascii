import { useFrame, useThree } from '@react-three/fiber';
import { type PerspectiveCamera, Vector3 } from 'three';
import { FIELD_OF_VIEW } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { DEG } from '@/core/constants.ts';
import { cellSize } from '@/render/ascii/glyphAtlas.ts';
import { SUB_Y } from '@/render/ascii/shapeTable.ts';
import { FRAME } from '@/scene/priorities.ts';
import { useSettings } from '@/state/settings.ts';

const UP = new Vector3(0, 0, 1);
const ORIGIN = new Vector3();
const target = new Vector3();
/** A background tab resumes with a huge delta; cap it so the clock does not leap. */
const MAX_STEP_SECONDS = 0.1;

/** Advances the simulation and points the camera, before anything else reads them. */
export function SimulationDriver() {
  const simulation = useSimulation();
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const pixelRatio = useThree((state) => state.viewport.dpr);

  useFrame((_, delta) => {
    const { fontPx, toggles } = useSettings.getState();
    simulation.aspect = size.width / size.height;
    simulation.tick(Math.min(delta, MAX_STEP_SECONDS));

    // The camera never moves: the world is placed around it, which keeps 32-bit floats accurate.
    const [x, y, z] = simulation.rig.backward;
    camera.position.copy(ORIGIN);
    camera.up.copy(UP);
    camera.lookAt(target.set(-x, -y, -z));
    camera.updateMatrixWorld();

    const sampleHeight = cellSize(fontPx, pixelRatio).height / pixelRatio / SUB_Y;
    const sampleAngle = (2 * Math.tan((FIELD_OF_VIEW * DEG) / 2) * sampleHeight) / size.height;
    simulation.views.updateCamera(
      simulation.rig.position,
      sampleAngle,
      toggles.largeBodies ? 3 : 1,
    );
  }, FRAME.simulate);

  return null;
}
