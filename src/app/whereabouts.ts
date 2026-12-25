import { NEIGHBOURHOOD_KM } from '@/app/actions.ts';
import { cosmosParts, scaleAt } from '@/app/cosmosParts.ts';
import { galaxyParts, HOME_REACH_KM } from '@/app/galaxy.ts';
import { WOBBLE_VIEW_KM } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { type LookId, useSettings } from '@/state/settings.ts';

/** From near to far, and the stories beside them. The menus are sorted by these. */
export type StepId = 'solar' | 'stars' | 'milky-way' | 'galaxies' | 'universe' | 'stories';

const STEP_OF: Record<CosmicPlace['kind'], StepId> = {
  nebula: 'milky-way',
  'star cluster': 'milky-way',
  galaxy: 'galaxies',
  landmark: 'universe',
};

/** Which part of the menus belongs to what is in view, or to where the camera is flying to. */
export function stepOf({ rig, cosmos }: Simulation): StepId {
  const settings = useSettings.getState();
  const {
    life,
    mission,
    birthday,
    apophis,
    voyage,
    moonStory,
    fall,
    tide,
    earth,
    reach,
    trip,
    collision,
    merger,
    meeting,
    kilonova,
    size,
  } = settings;
  const farAway = merger || meeting || kilonova;
  const nearby =
    life || birthday || apophis || moonStory || fall || tide || earth || reach || trip || voyage;
  const story = nearby || mission || settings.visitor || collision || farAway || size;
  if (story) return 'stories';
  if (settings.star) return 'stars';
  const place = settings.cosmos && cosmos.place(settings.cosmos);
  if (place) return STEP_OF[place.kind];
  if (!settings.galaxy) {
    if (rig.focusId !== 'sun' || rig.aim < HOME_REACH_KM) return 'solar';
    if (rig.aim < NEIGHBOURHOOD_KM) return 'stars';
  }
  const scale = scaleAt(rig.aim);
  if (scale === 'milky-way') return 'milky-way';
  return scale === 'local-group' || scale === 'galaxies' ? 'galaxies' : 'universe';
}

const SUN_LOOKS: readonly (LookId | null)[] = ['field', 'spiral', 'eruptions'];

/** Whether the view is about the solar system as a whole, and not about one body in it. */
export function isWholeSystem(simulation: Simulation): boolean {
  const { focusId, look } = useSettings.getState();
  if (focusId !== 'sun' || SUN_LOOKS.includes(look) || stepOf(simulation) !== 'solar') return false;
  return simulation.rig.aim > WOBBLE_VIEW_KM;
}

/** The camera at rest near a body. */
export const CLOSE_UP = 'close-up';

/** Which part of the centre of the Milky Way is in view. */
export function centerView(simulation: Simulation) {
  const { hole, stars, inner, core, disc } = galaxyParts(simulation);
  if (hole > 0.5) return 'hole';
  if (stars > 0.5) return 'stars';
  if (inner > 0.5) return 'mini-spiral';
  return core > 0.5 && disc < 0.5 ? 'core' : null;
}

/** Which of the views of a place is chosen: the id of an entry from app/placeViews.ts. */
export function currentView(simulation: Simulation): string {
  const { motion, weatherId, siteId, look, focusId, fall, voyage } = useSettings.getState();
  if (fall) return fall;
  if (voyage) return 'voyage';
  if (motion !== null) {
    return focusId === 'sun' && !isWholeSystem(simulation) ? 'wobble' : 'paths';
  }
  switch (stepOf(simulation)) {
    case 'milky-way': {
      const center = centerView(simulation);
      if (center) return center;
      return cosmosParts(simulation).nebulae > 0.5 ? 'nebulae' : (look ?? CLOSE_UP);
    }
    case 'galaxies':
    case 'universe':
      return scaleAt(simulation.rig.aim);
    default:
      return siteId ?? weatherId ?? look ?? CLOSE_UP;
  }
}
