import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { type Settings, type ToggleId, useSettings } from '@/state/settings.ts';

/** What would hide a flash of light, or a machine, on its way past the Earth and the planets. */
const DISTRACTING: readonly ToggleId[] = ['satellites', 'magnetism', 'skyLights', 'solarWind'];
/** The story of Apophis draws the satellites that it is about, and the asteroid belt is not one of its places. */
const BESIDE_APOPHIS: readonly ToggleId[] = [...DISTRACTING, 'asteroids'];
/** On the way through space only what moves is drawn. */
const BESIDE_THE_WAY: readonly ToggleId[] = [...BESIDE_APOPHIS, 'constellations'];
/** What would hide a collision, or was not there yet at the time. */
const BESIDE_A_COLLISION: readonly ToggleId[] = [...DISTRACTING, 'asteroids', 'constellations'];
/** From this far away the edge of the solar wind is in view, which the flash and a trip get to. */
export const EDGE_VIEW = 90 * AU_KM;

let last: { from: Settings; far: boolean; settings: Settings } | null = null;

/** The settings as the scene should follow them: a story may leave out some layers that are switched on. */
export function sceneSettings({ rig }: Simulation): Settings {
  const from = useSettings.getState();
  const { reach, trip, apophis, collision, visitor, voyage } = from;
  if (!reach && !trip && !apophis && !collision && !visitor && !voyage) return from;
  const far = !apophis && !voyage && !collision && rig.distance > EDGE_VIEW;
  if (last?.from === from && last.far === far) return last.settings;
  const toggles = { ...from.toggles };
  // The visitors come from between the stars and go back there.
  if (visitor) toggles.constellations = far;
  const hidden = voyage
    ? BESIDE_THE_WAY
    : collision
      ? BESIDE_A_COLLISION
      : apophis
        ? BESIDE_APOPHIS
        : DISTRACTING;
  for (const id of hidden) toggles[id] &&= far && id === 'solarWind' && !visitor;
  const settings = { ...from, toggles };
  last = { from, far, settings };
  return settings;
}
