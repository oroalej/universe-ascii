import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { type Settings, type ToggleId, useSettings } from '@/state/settings.ts';

/** What would hide a flash of light on its first way past the Earth and the planets. */
const DISTRACTING: readonly ToggleId[] = ['satellites', 'magnetism', 'skyLights', 'solarWind'];
/** From this far away the edge of the solar wind is in view, which the flash gets through. */
const EDGE_VIEW = 90 * AU_KM;

let last: { from: Settings; far: boolean; settings: Settings } | null = null;

/** What would hide a collision, or was not there yet at the time. */
const BESIDE_A_COLLISION: readonly ToggleId[] = [...DISTRACTING, 'asteroids', 'constellations'];
let quiet: { from: Settings; settings: Settings } | null = null;
function forCollision(from: Settings): Settings {
  if (quiet?.from === from) return quiet.settings;
  const toggles = { ...from.toggles };
  for (const id of BESIDE_A_COLLISION) toggles[id] = false;
  const settings = { ...from, toggles };
  quiet = { from, settings };
  return settings;
}

/** The settings as the scene should follow them: a story may leave out some layers that are switched on. */
export function sceneSettings({ rig }: Simulation): Settings {
  const from = useSettings.getState();
  if (from.collision) return forCollision(from);
  if (!from.reach) return from;
  const far = rig.distance > EDGE_VIEW;
  if (last?.from === from && last.far === far) return last.settings;
  const toggles = { ...from.toggles };
  for (const id of DISTRACTING) toggles[id] &&= far && id === 'solarWind';
  const settings = { ...from, toggles };
  last = { from, far, settings };
  return settings;
}
