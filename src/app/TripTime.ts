import { ClockStory } from '@/app/ClockStory.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import { daysAhead } from '@/core/trip/coast.ts';
import { FIRST, type FlightId, type TripChoice } from '@/core/trip/choice.ts';
import { GOAL_IDS, type Goal, goalById, type GoalId, isFar } from '@/core/trip/goals.ts';
import { type Machine, machineById } from '@/core/trip/machines.ts';
import { type Film, filmOf, stageAt, type TripStage } from '@/core/trip/story.ts';
import { seekWay, type Way, wayTo } from '@/core/trip/way.ts';

/** How the camera looks at the trip, before the user moves it. All in km on ecliptic axes. */
export interface TripShot {
  /** What the center is measured from: the middle of the Sun, or that of the Earth. */
  anchor: 'sun' | 'earth';
  /** What it circles. */
  center: Vec3;
  /** The machine from there, which stays exact however far both are from the Sun. */
  craft: Vec3;
  /** On the way to another trip: what the camera has left behind, from the center. */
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
}

/** On the way from one place in a film, or from one trip, to another. */
export interface TripMove {
  from: TripPicture;
  /** What is left behind, and where in its film. Often it is still the same one. */
  leaving: { machine: Machine; film: Film; at: number } | null;
  /** How much of the way is done, 0 to 1. */
  share: number;
  elapsed: number;
  /** Zero until the way is known. */
  seconds: number;
  /** The part of it on which the date changes. */
  window: readonly [number, number];
}

/** Which trip it is, and the place in its film. It sets the clock. */
export class TripTime extends ClockStory {
  machine: Machine = machineById(FIRST.machine);
  goal: Goal = goalById(FIRST.goal);
  /** What the user wants to see where both are possible. */
  flight: FlightId = FIRST.flight;
  /** What was drawn last. */
  picture: TripPicture | null = null;
  move: TripMove | null = null;
  /** For how long the film has been running again since the last one, seconds. */
  sinceMove = Infinity;
  /** The film and the place in it that `picture` shows, seconds. */
  filmed: { machine: Machine; film: Film; at: number } | null = null;
  /** Whether the machine is still being built. Kept current by the scene. */
  waits = false;
  /** The moment for which the ways are worked out, TDB days since J2000. */
  today = utcMsToTdb(Date.now());
  /** Null where there is none. */
  private readonly ways = new Map<string, Way | null>();
  /** What is worked out a little in each frame. */
  private seeking: { key: string; steps: ReturnType<typeof seekWay> } | null = null;

  constructor(
    private readonly system: SolarSystem,
    playing: boolean,
  ) {
    super(playing);
  }

  protected get length(): number {
    return this.film?.seconds ?? Infinity;
  }

  /** Null until the positions for it are there. */
  get film(): Film | null {
    const way = this.way;
    return way && filmOf(way);
  }

  get way(): Way | null {
    return this.wayFor(this.machine, this.goal.id);
  }

  get stage(): TripStage | null {
    return this.film && stageAt(this.film, this.seconds);
  }

  /** How far the machine is, km. */
  get km(): number {
    return this.film?.kmAt(this.seconds) ?? 0;
  }

  get tdb(): number {
    return this.picture?.tdb ?? this.today;
  }

  get pace(): number {
    const { film, seconds, move } = this;
    if (!film || move) return 0;
    return (film.dateAt(seconds + 0.05) - film.dateAt(seconds - 0.05)) * 10 * this.rate;
  }

  /** Whether a machine would coast to a goal like a real spacecraft. */
  coasts(machine = this.machine, goal = this.goal): boolean {
    return this.flight === 'coast' && machine.coasts === true && goal.coasts;
  }

  /** Null until it is worked out. */
  wayFor(
    machine: Machine,
    goal: GoalId,
    coasts = this.coasts(machine, goalById(goal)),
  ): Way | null {
    return this.ways.get(`${goal} ${coasts}`) ?? null;
  }

  get choice(): TripChoice {
    return { machine: this.machine.id, goal: this.goal.id, flight: this.flight };
  }

  choose({ machine, goal, flight }: TripChoice): void {
    this.machine = machineById(machine);
    this.goal = goalById(goal);
    this.flight = flight;
  }

  /** When the story opens again hours after the last time, all ways are worked out anew. */
  renew(): void {
    const now = utcMsToTdb(Date.now());
    if (Math.abs(now - this.today) < 0.25) return;
    this.today = now;
    this.ways.clear();
    this.seeking = null;
  }

  /** Asks for the planets on all dates that a way depends on, and says whether they are there. */
  private known(goal: GoalId, coasts: boolean): boolean {
    const { system, today } = this;
    const { store } = system;
    const ahead = coasts && !isFar(goal) && goal !== 'moon' ? daysAhead(system, goal, today) : 0;
    if (ahead === null) return false;
    // One date in each of the files, which hold 25 years.
    const dates = [today - 5, today, today + YEARS_TO_MEET * 365.25, today + ahead];
    for (let years = 20; years * 365.25 < ahead; years += 20) dates.push(today + years * 365.25);
    for (const date of dates) store.prefetch(date);
    return dates.every((date) => store.hasPlanets(date));
  }

  /** Works out a way at once when it can, and says whether it is there. */
  private find(goal: GoalId, coasts: boolean): boolean {
    const key = `${goal} ${coasts}`;
    if (!this.ways.has(key) && this.known(goal, coasts)) {
      this.ways.set(key, wayTo(this.system, goal, coasts, this.today));
    }
    return !!this.ways.get(key);
  }

  /** The others for the lists on the card, in so small parts that the film does not stop. */
  private findOthers(): void {
    const until = performance.now() + PART_MS;
    do {
      if (!this.seeking) {
        const open = OTHERS.find(
          ([goal, coasts]) => !this.ways.has(`${goal} ${coasts}`) && this.known(goal, coasts),
        );
        if (!open) return;
        const steps = seekWay(this.system, ...open, this.today);
        this.seeking = { key: `${open[0]} ${open[1]}`, steps };
      }
      const { done, value } = this.seeking.steps.next();
      if (!done) continue;
      // Someone may have picked it in the meantime. A film goes on only with the way that it began with.
      if (!this.ways.has(this.seeking.key)) this.ways.set(this.seeking.key, value);
      this.seeking = null;
    } while (performance.now() < until);
  }

  /** Asks for everything that the film shows, and says whether it is there. */
  prepare(): boolean {
    this.system.store.prefetch(this.today);
    if (!this.find(this.goal.id, this.coasts())) return false;
    this.findOthers();
    return !this.waits;
  }

  override giveClockBack(clock: SimulationClock): void {
    super.giveClockBack(clock);
    // The picture stays, because the camera flies off from there.
    this.move = null;
  }

  now(): void {
    this.seconds = 0;
  }
}

/** For the other ways in each frame, milliseconds. */
const PART_MS = 3;
/** Within this time each planet comes closest to the Earth at least once. */
const YEARS_TO_MEET = 2.3;
const OTHERS: readonly (readonly [GoalId, boolean])[] = [false, true].flatMap((coasts) =>
  GOAL_IDS.filter((id) => !coasts || goalById(id).coasts).map((id) => [id, coasts] as const),
);
