import { LAUNCH, STARSHIP } from '@/core/missions/starship.ts';
import type { LoosePart, MissionModel } from '@/scene/missionModels.ts';
import { build } from '@/scene/parts/craft.ts';
import { type ShipOptions, shipParts } from '@/scene/starshipBody.ts';
import {
  type BoosterOptions,
  boosterParts,
  finMover,
  FINS,
  looseFin,
} from '@/scene/starshipBooster.ts';
import { depot, tanker } from '@/scene/starshipDepot.ts';
import { entry } from '@/scene/starshipEntry.ts';
import { boostbackFires, catchFires, spaceFires } from '@/scene/starshipFires.ts';
import { smooth } from '@/scene/starshipHull.ts';
import { landed, landing } from '@/scene/starshipLanding.ts';

export { boosterParts } from '@/scene/starshipBooster.ts';

const SHIP = STARSHIP.ship / 2;

/** The fins steer while it glides: each a little, and never in step. */
const steeringFins = (much: (seconds: number) => number, since: number): LoosePart[] =>
  FINS.map((azimuth, k) => {
    const move = finMover(azimuth);
    return {
      geometry: looseFin(azimuth),
      move: (mesh, seconds) => {
        const at = seconds + since;
        const wave = Math.sin(0.62 * at + 2.1 * k) + 0.6 * Math.sin(1.37 * at + 1.3 * k);
        move(mesh, 7 * much(seconds) * wave);
        return true;
      },
    };
  });

/** A booster that has flown before, with some ice on its tanks. */
export const REUSED: BoosterOptions = { frost: 0.45, soot: 0.8 };

/** Ice is left on it from the launch, and its own fire has blackened it. Both looks are the same, so that nothing jumps. */
const FLOWN: BoosterOptions = { ...REUSED, fins: false };

/** @param since how long after the ship has left the look begins, s */
const booster = (
  much: (seconds: number) => number,
  since: number,
): Pick<MissionModel, 'geometry' | 'origin' | 'loose'> => ({
  geometry: build(boosterParts(FLOWN)),
  origin: STARSHIP.booster / 2,
  loose: steeringFins(much, since),
});

/** Seconds after the look begins, which is when the ship has left. */
const [BACK_FROM, BACK_UNTIL] = LAUNCH.boostback.map((at) => at - LAUNCH.staging);
const LANDING = LAUNCH.landingBurn[1] - LAUNCH.landingBurn[0];
/** From here on three engines are enough. */
const THREE = 9;

const ship = (options?: ShipOptions): MissionModel => ({
  geometry: build(shipParts(options)),
  origin: SHIP,
});

export const starshipLooks = {
  'super-heavy': () => ({
    // They stand still at first, as on the way up.
    ...booster((s) => smooth(0, 8, s) * (0.25 + 0.75 * smooth(BACK_UNTIL, 70, s)), 0),
    fires: boostbackFires(BACK_FROM, BACK_UNTIL),
  }),
  'super-heavy-landing': () => ({
    ...booster((s) => 1 - smooth(8, LANDING - 2, s), LAUNCH.landingBurn[0] - LAUNCH.staging),
    fires: catchFires(THREE, LANDING),
  }),
  depot,
  tanker,
  starship: () => ({ ...ship({ door: 'cargo' }), fires: spaceFires() }),
  'starship-entry': entry,
  'starship-landing': landing,
  'starship-landed': landed,
} satisfies Record<string, () => MissionModel>;
