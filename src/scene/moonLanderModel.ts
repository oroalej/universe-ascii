import type { BufferGeometry } from 'three';
import { MOON_LANDING, STARSHIP } from '@/core/missions/starship.ts';
import type { MissionModel } from '@/scene/missionModels.ts';
import { crew } from '@/scene/moonLanderCrew.ts';
import { boosterGlow, landingFires, launchFires, shipFires } from '@/scene/moonLanderFires.ts';
import { flightParts } from '@/scene/moonLanderFlight.ts';
import { hullParts } from '@/scene/moonLanderHull.ts';
import { legParts, unfoldingLegs } from '@/scene/moonLanderLegs.ts';
import { garage, lift } from '@/scene/moonLanderLift.ts';
import { build } from '@/scene/parts/craft.ts';
import { shipEngines } from '@/scene/starshipEngines.ts';
import { boosterParts, REUSED } from '@/scene/starshipModel.ts';

/** The Starship that lands on the Moon. x counts from the lower edge of its skirt, m. */
const landerParts = (legs: 'folded' | 'out'): BufferGeometry[] => [
  ...hullParts(),
  ...shipEngines(20),
  ...legParts(legs),
];

export const moonLanderLooks = {
  'moon-stack': () => ({
    geometry: build([
      ...boosterParts(REUSED),
      ...landerParts('folded').map((part) => part.translate(STARSHIP.booster, 0, 0)),
    ]),
    origin: STARSHIP.stack / 2,
    fires: launchFires(),
    loose: boosterGlow(),
  }),
  'moon-starship': () => ({
    geometry: build([
      ...hullParts({ nose: 'open', arrays: 'open' }),
      ...shipEngines(20),
      ...legParts('folded'),
    ]),
    origin: STARSHIP.ship / 2,
    fires: shipFires(),
    loose: flightParts(),
  }),
  'moon-starship-landing': () => ({
    geometry: build([...hullParts(), ...shipEngines(20)]),
    origin: STARSHIP.ship / 2,
    fires: landingFires(),
    loose: unfoldingLegs(...MOON_LANDING.legs),
  }),
  'moon-starship-landed': () => ({
    geometry: build([
      ...hullParts({ garage: 'open' }),
      ...garage(),
      ...shipEngines(20),
      ...legParts('out'),
    ]),
    origin: STARSHIP.ship / 2,
    loose: [...lift(), ...crew()],
  }),
} satisfies Record<string, () => MissionModel>;
