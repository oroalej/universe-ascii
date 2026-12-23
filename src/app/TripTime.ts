import { ClockLoan } from '@/app/ClockLoan.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { type Anchor, TRACKS } from '@/core/trip/craft.ts';
import { LineUp, placeInLine } from '@/core/trip/lineUp.ts';
import { fastest, isMachine, type Machine, type MachineId } from '@/core/trip/machines.ts';
import { buildRoad, type Road } from '@/core/trip/road.ts';
import {
  dateAt,
  dateAtStop,
  kmAt,
  lastDate,
  openingDate,
  TRIP_SECONDS,
  TRIP_TDB,
  tripMachine,
  type TripStage,
  stageAt,
} from '@/core/trip/story.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/** How the camera looks at the trip, before the user moves it. All in km on ecliptic axes. */
export interface TripShot {
  /** What the center is measured from. */
  anchor: Anchor;
  /** What it circles. */
  center: Vec3;
  /** The machine from there, which stays exact however far both are from the Sun. */
  craft: Vec3;
  /** On the way to another machine, or to the start line: what the camera has left behind, from the center. */
  left: Vec3 | null;
  /** Unit vectors: from the center towards the camera, and up. */
  backward: Vec3;
  up: Vec3;
  distance: number;
}

/** Everything on the screen that depends on the place in the film. */
export interface TripPicture {
  shot: TripShot;
  /** What the calendar shows, TDB days since J2000. */
  tdb: number;
  /** Where the planets are, radians, in the order of `PLANETS`. */
  longitudes: readonly number[];
}

/** On the way from one place in the film, or from one machine, to another. */
export interface TripMove {
  from: TripPicture;
  /** The machine that is left behind, and where in the film: often it is still the same one. */
  leaving: Machine;
  at: number;
  /** How much of the way is done, 0 to 1. */
  share: number;
  elapsed: number;
  /** Zero until the way is known. */
  seconds: number;
  /** The part of it on which the date and the planets change. */
  window: readonly [number, number];
}

/** The place in the film of the trip. It sets the clock and moves the planets into line. */
export class TripTime extends StagedTime {
  machine: Machine = fastest;
  readonly lineUp: LineUp;
  road: Road | null = null;
  /** Where the Earth is in the line when the trip starts, from the Sun, km. */
  homeInLine: Vec3 | null = null;
  /** What was drawn last. */
  picture: TripPicture | null = null;
  move: TripMove | null = null;
  /** For how long the film has been running again since the last one, seconds. */
  sinceMove = Infinity;
  /** The place in the film that `picture` shows, seconds. */
  filmed = 0;
  /** Whether the machine is still being built. Kept current by the scene. */
  waits = false;
  /** This very moment when the story was opened, TDB days since J2000. */
  today = utcMsToTdb(Date.now());
  private readonly loan = new ClockLoan();

  constructor(
    private readonly system: SolarSystem,
    playing: boolean,
  ) {
    super(playing);
    this.lineUp = new LineUp(system);
  }

  protected get length(): number {
    return TRIP_SECONDS;
  }

  get stage(): TripStage {
    return stageAt(this.seconds);
  }

  /** How far the machine is along the road, km. */
  get km(): number {
    return kmAt(this.seconds);
  }

  /** What the clock shows. */
  get tdb(): number {
    return this.picture?.tdb ?? this.dateAt(this.seconds);
  }

  dateAt(seconds: number): number {
    return dateAt(this.machine, seconds, this.today);
  }

  choose(id: string): MachineId {
    if (isMachine(id)) this.machine = tripMachine(id);
    return this.machine.id;
  }

  /** Asks for everything that the film of the machine shows, and says whether it is there. */
  prepare(): boolean {
    const { system, machine, today } = this;
    const { store } = system;
    const dates = [openingDate(machine, today), lastDate(machine, today), TRIP_TDB];
    for (const date of dates) store.prefetch(date);
    store.prefetchPaths();
    const track = TRACKS[machine.id];
    if (track && store.isWaitingFor(track)) return false;
    if (this.waits || !dates.every((date) => store.hasPlanets(date))) return false;
    this.road ??= buildRoad(system, dateAtStop);
    this.homeInLine ??= placeInLine(system, 'earth', TRIP_TDB);
    return this.road !== null && this.homeInLine !== null;
  }

  /** The date that the clock goes back to, while the story has it. */
  get dateBefore(): number | null {
    return this.loan.date;
  }

  borrowClock(clock: SimulationClock): void {
    this.loan.take(clock);
  }

  giveClockBack(clock: SimulationClock): void {
    this.active = false;
    this.loan.giveBack(clock, this.tdb);
    // The picture stays, because the camera flies off from there.
    this.move = null;
  }

  now(): void {
    this.seconds = 0;
  }
}
