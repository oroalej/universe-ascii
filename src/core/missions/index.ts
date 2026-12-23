import { apollo11 } from '@/core/missions/apollo11.ts';
import { artemis2 } from '@/core/missions/artemis2.ts';
import { cassini } from '@/core/missions/cassini.ts';
import type { Mission } from '@/core/missions/Mission.ts';
import { rosetta } from '@/core/missions/rosetta.ts';
import { starshipMars } from '@/core/missions/starshipMars.ts';
import { starshipMoon } from '@/core/missions/starshipMoon.ts';

export {
  burnAt,
  type Craft,
  type CraftLook,
  type Mission,
  type MissionId,
  type MissionMark,
  type MissionStage,
  phaseAt,
  standsAt,
} from '@/core/missions/Mission.ts';

/** Every mission that can be replayed, the oldest first, and then those that are planned. */
export const missions: readonly Mission[] = [
  ...[apollo11, cassini, rosetta, artemis2],
  ...[starshipMoon, starshipMars],
];

/** Undefined for unknown ids, which can arrive through links. */
export const missionById = (id: string | null): Mission | undefined =>
  missions.find((mission) => mission.id === id);
