import { type Birth, birthIn } from '@/app/BirthdayTime.ts';
import { FALLBACK, likelyCity, loadCities } from '@/app/cities.ts';
import { releaseClock } from '@/app/reach.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { leaveTrip } from '@/app/trip.ts';
import { showOverview } from '@/app/visits/solarSystem.ts';
import { visit } from '@/app/visits/visit.ts';
import type { BirthdayStageId } from '@/core/birthday/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start, so that the stage is the right one. */
const JUST_PAST = 1e-3;

/** The story of a birthday, from a stage on. It opens with an example, until somebody types their own. */
export function visitBirthday(simulation: Simulation, stage: BirthdayStageId = 'earth'): void {
  const { birthday, rig } = simulation;
  if (useSettings.getState().birthday) {
    // Back to the usual side and distance.
    rig.rotate(-rig.yaw, -rig.pitch);
    rig.zoom(birthday.shot / rig.aim);
  }
  openBirthday(simulation);
  birthday.seek(birthday.story.startOf(stage) + JUST_PAST);
  birthday.playing = true;
  birthday.setRate(1);
  simulation.notify();
}

/** @param cityId the number of a city from a link */
export function openBirthday(simulation: Simulation, cityId?: number): void {
  const { birthday, clock } = simulation;
  if (!birthday.birth.city) {
    if (birthday.companions.length === 0) birthday.tell(birthday.birth);
    void loadCities()
      .then((all) => {
        // Somebody may have been faster.
        if (birthday.birth.city) return;
        const city = all.find(({ id }) => id === cityId) ?? likelyCity(all);
        birthday.tell(birthIn(birthday.birth, city));
        simulation.notify();
      })
      .catch((error: unknown) => {
        console.warn('Could not load the cities', error);
        if (!birthday.birth.city) birthday.tell(birthIn(birthday.birth, FALLBACK));
        simulation.notify();
      });
  }
  if (useSettings.getState().birthday) return;
  // Another story may still hold the clock.
  releaseClock(simulation);
  leaveTrip(simulation);
  birthday.borrowClock(clock);
  birthday.active = true;
  // The camera leaves with the first frame of the story.
  visit(simulation, { place: { birthday: true }, fly: () => {} });
}

/** Starts the story over with somebody's own birthday. */
export function tellBirthdayOf(simulation: Simulation, birth: Omit<Birth, 'example'>): void {
  simulation.birthday.tell({ ...birth, example: false });
  visitBirthday(simulation);
}

/** The story of a birthday from a link, from where the link was copied. It waits there. */
export function showBirthday(
  simulation: Simulation,
  { born, city, timeKnown, seconds }: NonNullable<SharedView['birthday']>,
): void {
  const { birthday } = simulation;
  if (born !== null) birthday.tell({ utcMs: born, city: null, timeKnown, example: false });
  openBirthday(simulation, city ?? undefined);
  birthday.seek(seconds);
  birthday.playing = seconds <= JUST_PAST;
}

/** Leaves the story on the day of birth, to look around on that date. */
export function exploreBirthday(simulation: Simulation): void {
  const { story } = simulation.birthday;
  showOverview(simulation, 'inner');
  simulation.clock.set(story.born);
  simulation.refresh();
  simulation.notify();
}
