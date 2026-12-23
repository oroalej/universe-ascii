import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { type Settings, type ToggleId, useSettings } from '@/state/settings.ts';

/** What would hide a flash of light, or a machine, on its way past the Earth and the planets. */
const DISTRACTING: readonly ToggleId[] = ['satellites', 'magnetism', 'skyLights', 'solarWind'];
/** The story of Apophis draws the satellites that it is about, and the asteroid belt is not one of its places. */
const BESIDE_APOPHIS: readonly ToggleId[] = [...DISTRACTING, 'asteroids'];
/** From this far away the edge of the solar wind is in view, which both get to. */
export const EDGE_VIEW = 90 * AU_KM;

let last: { from: Settings; far: boolean; settings: Settings } | null = null;

/** The settings as the scene should follow them: a story may leave out some layers that are switched on. */
export function sceneSettings({ rig }: Simulation): Settings {
  const from = useSettings.getState();
  if (!from.reach && !from.trip && !from.apophis) return from;
  const far = !from.apophis && rig.distance > EDGE_VIEW;
  if (last?.from === from && last.far === far) return last.settings;
  const toggles = { ...from.toggles };
  const hidden = from.apophis ? BESIDE_APOPHIS : DISTRACTING;
  for (const id of hidden) toggles[id] &&= far && id === 'solarWind';
  const settings = { ...from, toggles };
  last = { from, far, settings };
  return settings;
}
