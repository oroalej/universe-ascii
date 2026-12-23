import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import type { City } from '@/core/birthday/cities.ts';
import { LifePath } from '@/core/birthday/journeys.ts';
import { utcOf } from '@/core/birthday/localTime.ts';
import { PlanetPath } from '@/core/birthday/planetPath.ts';
import { type BirthdayStory, tellBirthday } from '@/core/birthday/story.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/** When and where somebody was born. */
export interface Birth {
  utcMs: number;
  /** Null while the list of cities is loading. */
  city: City | null;
  /** False when only the day is known; it then counts from noon. */
  timeKnown: boolean;
  /** Nobody has typed a birthday yet. */
  example: boolean;
}

/** Noon on the first day of 2000, until somebody types a birthday. */
const EXAMPLE: Birth = {
  utcMs: Date.UTC(2000, 0, 1, 12),
  city: null,
  timeKnown: false,
  example: true,
};

/** A birth in a city that has only now loaded. */
export const birthIn = (birth: Birth, city: City): Birth => ({
  ...birth,
  city,
  utcMs: birth.example
    ? utcOf({ year: 2000, month: 1, day: 1, hour: 12, minute: 0 }, city.zone)
    : birth.utcMs,
});

/** The planets whose ways are drawn next to that of the Earth. */
const COMPANIONS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const;

/** Milliseconds in one frame for working out where the planets were. */
const BUDGET = 5;
const AT_A_TIME = 40;

/** What the clock of the solar system did before the story borrowed it. */
interface Borrowed {
  tdb: number;
  rate: number;
  playing: boolean;
}

/** The place in the story of somebody's birthday. It sets the clock of the solar system. */
export class BirthdayTime extends StagedTime {
  birth: Birth = EXAMPLE;
  story: BirthdayStory = tellBirthday(utcMsToTdb(EXAMPLE.utcMs), utcMsToTdb(Date.now()));
  /** The way of the Earth since that day, and those of the other planets. */
  life: LifePath;
  companions: readonly PlanetPath[] = [];
  /** The point that the camera circles between the planets, from the Sun, km on ecliptic axes. */
  readonly center: Vec3 = [0, 0, 0];
  /** From that point towards the camera, and up on the screen. */
  view: { backward: Vec3; up: Vec3 } = { backward: [0, -1, 0], up: [0, 0, 1] };
  private borrowed: Borrowed | null = null;

  constructor(
    private readonly system: SolarSystem,
    playing: boolean,
  ) {
    super(playing);
    this.life = new LifePath(system, this.story.born, this.story.today, 0);
  }

  protected get length(): number {
    return this.story.seconds;
  }

  /** Tells the story of another birthday, from the same stage on. */
  tell(birth: Birth): void {
    const { stage, since } = this.story.at(this.seconds);
    const born = utcMsToTdb(birth.utcMs);
    const today = Math.max(born, utcMsToTdb(Date.now()));
    this.birth = birth;
    this.story = tellBirthday(born, today);
    this.life = new LifePath(this.system, born, today, birth.city?.lat ?? 0);
    this.companions = COMPANIONS.map((id) => new PlanetPath(this.system, id, born, today));
    this.seconds = Math.min(this.length, this.story.startOf(stage.id) + since);
  }

  /** This very moment, TDB days since J2000. */
  get today(): number {
    return Math.max(this.story.born, utcMsToTdb(Date.now()));
  }

  /** What the clock shows. */
  get tdb(): number {
    return this.story.dateAt(this.seconds);
  }

  /** Days that the clock moves in a second, while the story plays. */
  get pace(): number {
    const step = 0.05;
    const from = Math.min(this.length - step, Math.max(0, this.seconds - step / 2));
    const days = this.story.dateAt(from + step) - this.story.dateAt(from);
    return (days / step) * this.rate;
  }

  /** Simulated seconds per second at the moment. */
  get clockRate(): number {
    return this.playing ? this.pace * SECONDS_PER_DAY : 0;
  }

  /** Whether the ways are known, so that the journeys can be told. */
  get ready(): boolean {
    return this.life.complete && this.companions.every(({ complete }) => complete);
  }

  /** Works on the ways of the planets for a few milliseconds. Asks for the positions they need. */
  prepare(): void {
    if (this.ready) return;
    const { store } = this.system;
    const { born, today } = this.story;
    for (let tdb = born; tdb < today; tdb += 20 * DAYS_PER_JULIAN_YEAR) store.prefetch(tdb);
    store.prefetch(today + 40);
    const until = performance.now() + BUDGET;
    for (const path of [this.life, ...this.companions]) {
      while (!path.complete) if (!path.extend(AT_A_TIME) || performance.now() > until) return;
    }
  }

  /** Keeps what the clock showed when the story opened. */
  borrowClock({ tdb, rate, playing }: SimulationClock): void {
    this.borrowed ??= { tdb, rate, playing };
  }

  /** Once the story is left, the clock goes on where it was, unless it was just set to another date. */
  giveClockBack(clock: SimulationClock): void {
    this.active = false;
    if (!this.borrowed) return;
    if (clock.tdb === this.tdb) clock.set(this.borrowed.tdb);
    clock.setRate(this.borrowed.rate);
    clock.playing = this.borrowed.playing;
    this.borrowed = null;
  }

  now(): void {
    this.seconds = 0;
  }
}
