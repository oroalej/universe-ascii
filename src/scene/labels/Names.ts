import type { Camera } from 'three';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { sceneSettings } from '@/app/sceneSettings.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { pickCosmic } from '@/scene/cosmicMarks.ts';
import { ApexName } from '@/scene/labels/ApexName.ts';
import { ApophisNames } from '@/scene/labels/ApophisNames.ts';
import { BeltNames } from '@/scene/labels/BeltNames.ts';
import { BirthdayNames } from '@/scene/labels/BirthdayNames.ts';
import { BodyNames, locateOnScreen, MiddleName, SunFromOutside } from '@/scene/labels/BodyNames.ts';
import { CollisionNames } from '@/scene/labels/CollisionNames.ts';
import { CosmosNames } from '@/scene/labels/CosmosNames.ts';
import { EclipseName, FlareName, WeatherName } from '@/scene/labels/EventNames.ts';
import { EarthNames } from '@/scene/labels/EarthNames.ts';
import { FallNames } from '@/scene/labels/FallNames.ts';
import { GalaxyNames } from '@/scene/labels/GalaxyNames.ts';
import { KilonovaNames } from '@/scene/labels/KilonovaNames.ts';
import { LabelBoard } from '@/scene/labels/LabelBoard.ts';
import { LandingNames } from '@/scene/labels/LandingNames.ts';
import { LifeNames } from '@/scene/labels/LifeNames.ts';
import { MeetingNames } from '@/scene/labels/MeetingNames.ts';
import { MergerNames } from '@/scene/labels/MergerNames.ts';
import { MissionNames, MissionPlaceNames } from '@/scene/labels/MissionNames.ts';
import type { NameGroup, View } from '@/scene/labels/NameGroup.ts';
import { CometNames, StreamNames, WindNames } from '@/scene/labels/PartNames.ts';
import { PlumeNames } from '@/scene/labels/PlumeNames.ts';
import { PointNames } from '@/scene/labels/PointNames.ts';
import { TripNames } from '@/scene/labels/TripNames.ts';
import { ReachNames } from '@/scene/labels/ReachNames.ts';
import { SizeNames } from '@/scene/labels/SizeNames.ts';
import { StarNames } from '@/scene/labels/StarNames.ts';
import { MoonStoryNames } from '@/scene/labels/MoonStoryNames.ts';
import { TideNames } from '@/scene/labels/TideNames.ts';
import { VoyageNames } from '@/scene/labels/VoyageNames.ts';
import { VisitorDates, VisitorNames } from '@/scene/labels/VisitorNames.ts';

/** Those that come first get the room when two names would overlap. */
const IN_ORDER = [
  // Before the names of satellites, which would take their place.
  ...[MissionNames, MiddleName, MissionPlaceNames],
  ...[EclipseName, FlareName, WeatherName],
  ...[ReachNames, SunFromOutside, FallNames, SizeNames, LifeNames],
  ...[MoonStoryNames, KilonovaNames, TideNames, CollisionNames, BirthdayNames, ApophisNames],
  ...[EarthNames, TripNames, VoyageNames],
  ...[StarNames, GalaxyNames, CosmosNames],
  ...[LandingNames, PlumeNames, PointNames, BeltNames, VisitorNames, BodyNames, VisitorDates],
  ...[CometNames, WindNames, StreamNames, MergerNames, MeetingNames, ApexName],
];

/** All names on the screen. */
export class Names {
  private readonly board: LabelBoard;
  private readonly groups: readonly NameGroup[];

  constructor(private readonly simulation: Simulation) {
    const board = new LabelBoard(simulation.labels);
    this.board = board;
    this.groups = IN_ORDER.map((Kind) => new Kind(simulation, board));
  }

  private readonly pick = (x: number, y: number): string | null =>
    pickCosmic(this.simulation, this.board.project, x, y);

  /** Runs in every frame, after everything else has moved. */
  update(camera: Camera, size: { width: number; height: number }, pixelRatio: number): void {
    const { simulation, board } = this;
    const settings = sceneSettings(simulation);
    const {
      toggles,
      motion,
      merger,
      moonStory,
      kilonova,
      meeting,
      fall,
      tide,
      birthday,
      apophis,
      voyage,
      earth,
      mission,
      trip,
    } = settings;
    const galaxy = galaxyParts(simulation);
    const story =
      merger || moonStory || kilonova || meeting || fall !== null || tide !== null || earth;
    const outside = settings.galaxy || story || !galaxy.home;
    const dated =
      birthday ||
      apophis ||
      voyage ||
      settings.collision !== null ||
      mission !== null ||
      trip !== null;
    const atRest = toggles.labels && motion === null && !dated && !outside;
    const view: View = { settings, outside, atRest, galaxy, cosmos: cosmosParts(simulation) };
    board.begin(camera, size, pixelRatio);
    locateOnScreen(simulation, board, view);
    for (const group of this.groups) group.place(view);
    board.finish();
    simulation.pickPlace = this.pick;
  }
}
