import { marsPlaces } from '@/core/missions/marsBase.ts';
import { MARS_LANDING } from '@/core/missions/starship.ts';
import { once } from '@/core/once.ts';
import {
  cranes,
  domes,
  farFields,
  field,
  flights,
  greenhouses,
  homes,
  lamps,
  pads,
  roads,
  works,
} from '@/scene/marsBaseCity.ts';
import { people, robots } from '@/scene/marsBaseCrews.ts';
import { bar, GREY } from '@/scene/marsBaseMachines.ts';
import { headingTo, type Piece, standing, together } from '@/scene/marsBasePieces.ts';
import { flying, landedShip, openHold, schedules } from '@/scene/marsBaseShips.ts';
import { cables, CREW, crewDowns, crewRovers, firstCargo, letDown } from '@/scene/marsBaseWorks.ts';
import type { LoosePart, MissionModel } from '@/scene/missionModels.ts';
import { box, build } from '@/scene/parts/craft.ts';

/**
 * The Mars base around the first Starship there, which is not a part of this model: it stands at the origin. Axes are up,
 * east and north, in m, and seconds count from its landing.
 *
 * Every kind of thing here has been published by SpaceX or in a study of such a base, as the files with the parts say.
 * Where the things stand, how large most of them are, how they look close by, and when each of them comes is made up.
 */

/** The platform on which people come down from their ship. */
const platform = (): Piece['parts'] => [
  box([0.24, 3.4, 3.4], [0.2, 0, 0], GREY),
  ...[-1.6, 1.6].flatMap((y) => [
    bar([0.3, y, -1.6], [1.4, y, -1.6], 0.1, GREY),
    bar([0.3, y, 1.6], [1.4, y, 1.6], 0.1, GREY),
    bar([1.4, y, -1.6], [1.4, y, 1.6], 0.1, GREY),
  ]),
];

/** The look begins when the engines light for the landing. Everything here counts from the touchdown after that. */
const fromTouchdown = (part: LoosePart): LoosePart => ({
  ...part,
  move: (mesh, seconds, clock) => part.move(mesh, seconds - MARS_LANDING.touchdown, clock),
});

const cargo = once(firstCargo);
const crew = once(crewRovers);
const lift = once(() => {
  const { crewPad, crewFoot } = marsPlaces;
  return letDown(crewPad, crewFoot, CREW.first, standing(crewFoot, headingTo(crewPad, crewFoot)));
});

/** All that moves or comes later, in steps that each take a small part of the time. */
const steps: readonly (() => LoosePart)[] = [
  () => together([...robots(cargo().rides), ...people(lift(), crew().moves)]),
  () =>
    together([
      ...cargo().machines,
      ...cargo().cables,
      ...crew().pieces,
      { parts: platform(), move: lift() },
      ...cables(marsPlaces.crewPad, marsPlaces.crewFoot, [...crewDowns, CREW.first]),
      ...cranes(),
      ...greenhouses(),
    ]),
  () => together([...cargo().plant, ...homes(), ...lamps()]),
  () => together([...cargo().rows, ...farFields()]),
  () => together([...cargo().ground, ...pads(), ...roads()], false),
  () => together([...domes(), ...works()]),
  () =>
    together([...flights.map(landedShip), ...flights.filter(({ near }) => near).flatMap(openHold)]),
].map(once);

const base = (): MissionModel => ({
  geometry: build(field()),
  origin: 0,
  loose: [...steps.map((step) => step()), ...schedules(flights).map(flying)].map(fromTouchdown),
});

export const marsBaseSteps: readonly (() => void)[] = [cargo, crew, ...steps];

export const marsBaseLooks = { 'mars-base': base } satisfies Record<string, () => MissionModel>;
