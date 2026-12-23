import { missions, type MissionId } from '@/core/missions/index.ts';
import { landmarks } from '@/core/missions/launchPad.ts';
import { seenAfloat } from '@/core/missions/recovery.ts';
import { craters } from '@/core/missions/tranquility.ts';
import { things, walkers } from '@/core/missions/moonwalk.ts';

/** Ids of the names in the replay of a mission. */
export const craftMark = (id: string): string => `mission-craft-${id}`;
export const placeMark = (mission: MissionId, label: string): string =>
  `mission-place-${mission}-${label}`;
/** Something around the launch pad. */
export const landmarkMark = (id: string): string => `mission-landmark-${id}`;
/** A crater next to Eagle on the Moon. */
export const craterMark = (name: string): string => `mission-crater-${name}`;
/** Something around Columbia in the Pacific. */
export const afloatMark = (id: string): string => `mission-afloat-${id}`;
/** Somebody or something next to Eagle on the Moon. */
export const moonwalkMark = (id: string): string => `mission-moonwalk-${id}`;

export const missionMarks: readonly { id: string; label: string }[] = [
  ...missions.flatMap((mission) => [
    ...mission.craft.map(({ id, phases }) => ({ id: craftMark(id), label: phases[0].name })),
    ...mission.marks.map(({ label }) => ({ id: placeMark(mission.id, label), label })),
  ]),
  ...landmarks.map(({ id, name }) => ({ id: landmarkMark(id), label: name })),
  ...craters.flatMap(({ name }) => (name ? [{ id: craterMark(name), label: name }] : [])),
  ...seenAfloat.map(({ id, name }) => ({ id: afloatMark(id), label: name })),
  ...[...walkers, ...things].map(({ id, name }) => ({ id: moonwalkMark(id), label: name })),
];
