import { MOON_BASE, PLACES } from '@/core/missions/moonBase.ts';
import { once } from '@/core/once.ts';
import type { MissionModel } from '@/scene/missionModels.ts';
import { goal } from '@/scene/moonBaseGoal.ts';
import { living } from '@/scene/moonBaseLiving.ts';
import { dust } from '@/scene/moonBaseMoves.ts';
import { outpost } from '@/scene/moonBaseOutpost.ts';
import { settled, shine, standing } from '@/scene/moonBaseParts.ts';
import { blueMoonOne, cargoShip } from '@/scene/moonBaseShips.ts';
import { build } from '@/scene/parts/craft.ts';

/**
 * The Moon base that grows around the first Starship on the Moon, in m: x up from the ground, y to the east, z to the
 * north, with the place of that ship at the origin. The ship itself is not a part of it.
 *
 * Every kind of thing in it is planned or was proposed by NASA, by one of its partners or by SpaceX: each file names its
 * sources. Where things stand, which ship brings what, and when, is made up. NASA wants to begin with 25 launches that
 * bring rovers, drills, instruments and power, then a reactor, radio and a rover with a cabin, and then houses for people
 * who stay (nasa.gov/moonbase-phases, nasa.gov/reference/moonbase-about, and payloadspace.com, "NASA Shares Details of
 * Its Moon Base Buildout Plan"). SpaceX wants factories and a mass driver in the end (sec.gov, SpaceX's Form S-1 of 2026).
 */

/** From these moments on, everything that is at rest is drawn as one thing. */
const TOGETHER = [MOON_BASE.living, 1590] as const;

const ship = once(() => build(cargoShip('near')).hull);
/** The first robots, a place to live in, and what SpaceX wants in the end, in steps that each take a part of the time. */
const steps = [() => outpost(ship()), () => living(ship()), goal].map(once);

/** Everything comes one after the other. */
function parts() {
  const chapters = steps.map((step) => step());
  const things = chapters.flatMap((chapter) => chapter.things);
  return [
    dust(chapters.flatMap(({ landings }) => landings)),
    shine(chapters.flatMap(({ shines }) => shines)),
    ...settled(things, TOGETHER),
  ];
}

export const moonBaseSteps: readonly (() => void)[] = [ship, ...steps];

export const moonBaseLooks = {
  'moon-base': () => ({
    geometry: build(standing(blueMoonOne(), PLACES.pathfinder, 100)),
    origin: 0,
    loose: parts(),
  }),
} satisfies Record<string, () => MissionModel>;
