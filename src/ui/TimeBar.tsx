import { type FormEvent, type ReactNode, useState } from 'react';
import {
  visitApophis,
  visitVoyage,
  visitBirthday,
  visitCollision,
  visitEarthPast,
  visitKilonovaStage,
  visitLife,
  visitMeeting,
  visitMission,
  visitMoonStory,
  visitReach,
  visitTide,
  visitTripStage,
  visitVisitors,
} from '@/app/actions.ts';
import { isWaiting } from '@/app/collisions/index.ts';
import { speedIndex } from '@/app/speeds.ts';
import type { StagedTime } from '@/app/TimeControl.ts';
import { apophisStory } from '@/core/apophis/story.ts';
import { voyageStory } from '@/core/voyage/story.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { stageAt } from '@/core/galaxy/meeting.ts';
import { kilonovaStory } from '@/core/kilonova/story.ts';
import { moonStory } from '@/core/moon/story.ts';
import type { PacedStage } from '@/core/stories/stages.ts';
import { eventAt } from '@/core/stars/lifeEvents.ts';
import { formatUtc } from '@/core/time/index.ts';
import { earthEventAt } from '@/core/earth/events.ts';
import { earthMoment } from '@/ui/earthFacts.tsx';
import { voyageMoment } from '@/ui/voyageFacts.tsx';
import { apophisMoment, ApophisStepLine } from '@/ui/apophisFacts.tsx';
import { collisionMoment } from '@/ui/collisionFacts.tsx';
import { birthdayMoment } from '@/ui/birthdayFacts.tsx';
import { EventsMenu } from '@/ui/EventsMenu.tsx';
import { fallMoment, fallPace } from '@/ui/fallFacts.tsx';
import * as format from '@/ui/format.ts';
import { kilonovaMoment, KilonovaStepLine } from '@/ui/kilonovaFacts.tsx';
import { momentIn } from '@/ui/lifeFacts.tsx';
import { missionMoment } from '@/ui/missionFacts.tsx';
import { moonMoment } from '@/ui/moonStoryFacts.tsx';
import { parseUtc } from '@/ui/parseUtc.ts';
import { reachMoment, reachPace } from '@/ui/reachFacts.tsx';
import { tideMoment } from '@/ui/tideFacts.tsx';
import { tripMoment, tripPace } from '@/ui/tripFacts.tsx';
import { Upcoming } from '@/ui/Upcoming.tsx';
import { useLive } from '@/ui/useLive.ts';
import { visitorMoment } from '@/ui/visitorFacts.tsx';

/** Rounded, so that it can be read while it runs. */
const yearsFrom = (years: number, step: number): string =>
  format.capitalised(format.yearsAway(step * Math.round(years / step)));

export function TimeBar() {
  const simulation = useLive();
  const { clock, clockStory, coreTime, drift, galaxyTime, life, mergerTime, moonTime, spiralTime } =
    simulation;
  const { meetingTime, kilonova, fallTime, tides, earth, reach } = simulation;
  const { birthday, trip, apophis, visitors, collision, mission, voyage } = simulation;
  const { control, speeds } = simulation.time;
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const index = speedIndex(control.rate, speeds);
  const backwards = control.rate < 0;
  const label = mergerTime.active ? format.slowness(mergerTime.pace) : speeds[index].label;
  const speed = `${backwards ? 'Back ' : ''}${label}`;

  const change = (update: () => void) => {
    update();
    simulation.notify();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const tdb = parseUtc(draft ?? '');
    if (tdb === null) {
      setInvalid(true);
      return;
    }
    change(() => (mission.active ? mission.setDate(tdb) : clock.set(tdb)));
    setDraft(null);
  };

  const far =
    drift.active || galaxyTime.active || coreTime.active || spiralTime.active || mergerTime.active;
  const stories = [life, moonTime, kilonova, meetingTime, fallTime, tides, earth, reach];
  const staged = clockStory !== null || [...stories, mission].some(({ active }) => active);
  const yearsPerSecond = moonTime.active
    ? moonStory.perSecond(moonTime.seconds) / DAYS_PER_JULIAN_YEAR
    : kilonova.active
      ? kilonovaStory.perSecond(kilonova.seconds) / (DAYS_PER_JULIAN_YEAR * SECONDS_PER_DAY)
      : meetingTime.active
        ? meetingTime.yearsPerSecond
        : tides.active
          ? tides.story.perSecond(tides.seconds) / DAYS_PER_JULIAN_YEAR
          : earth.active
            ? earth.story.perSecond(earth.seconds)
            : clockStory
              ? clockStory.pace / DAYS_PER_JULIAN_YEAR
              : life.active
                ? life.story.yearsPerSecond(life.seconds)
                : 0;
  const pace = fallTime.active
    ? fallPace(fallTime)
    : `${format.anyTime(yearsPerSecond * (clockStory ? 1 : control.rate))} / s`;
  const filmed = `${backwards ? 'Back ' : ''}${format.filmPace(mission.pace)}`;
  const status = mission.active
    ? filmed
    : reach.active
      ? reachPace(simulation)
      : trip.active
        ? tripPace(simulation)
        : birthday.active && yearsPerSecond === 0
          ? 'The clock waits'
          : collision.active && isWaiting(simulation)
            ? 'Loading the story…'
            : staged
              ? `${backwards ? 'Back ' : ''}${pace}`
              : far
                ? speed
                : clock.atLimit
                  ? 'Data ends here (1800 to 2200)'
                  : simulation.store.hasPlanets(clock.tdb)
                    ? speed
                    : 'Loading this date…';

  return (
    <section
      className={`time-bar${staged ? ' time-bar-story' : ''}${earth.active || trip.active ? ' time-bar-long' : ''}${mission.active ? ' time-bar-mission' : ''}`}
      aria-label="Time"
    >
      {staged && <Scrubber />}
      {visitors.active ? (
        <p className="date">{visitorMoment(simulation)}</p>
      ) : birthday.active ? (
        <p className="date">{birthdayMoment(simulation)}</p>
      ) : trip.active ? (
        <p className="date">{tripMoment(simulation)}</p>
      ) : apophis.active ? (
        <p className="date">{apophisMoment(simulation)}</p>
      ) : voyage.active ? (
        <p className="date">{format.capitalised(voyageMoment(simulation))}</p>
      ) : fallTime.active ? (
        <p className="date">{fallMoment(fallTime.story, fallTime.moment)}</p>
      ) : moonTime.active ? (
        <p className="date">{format.capitalised(moonMoment(moonTime.moment))}</p>
      ) : kilonova.active ? (
        <p className="date">{format.capitalised(kilonovaMoment(kilonova.moment))}</p>
      ) : tides.active ? (
        <p className="date">{format.capitalised(tideMoment(tides.story, tides.moment))}</p>
      ) : collision.active ? (
        <p className="date">{collisionMoment(collision)}</p>
      ) : earth.active ? (
        <p className="date">{format.capitalised(earthMoment(earth))}</p>
      ) : life.active ? (
        <p className="date">{format.capitalised(momentIn(life.story, life.age))}</p>
      ) : meetingTime.active ? (
        <p className="date">{format.capitalised(format.longTimeAway(meetingTime.myr * 1e6))}</p>
      ) : reach.active ? (
        <p className="date">{reachMoment(simulation)}</p>
      ) : drift.active ? (
        <p className="date">
          {format.farYear(2000 + clock.tdb / DAYS_PER_JULIAN_YEAR + drift.years)}{' '}
          <span className="muted">{format.yearsAway(drift.years)}</span>
        </p>
      ) : galaxyTime.active ? (
        <p className="date">{format.capitalised(format.millionsAway(galaxyTime.years / 1e6))}</p>
      ) : coreTime.active ? (
        <p className="date">{yearsFrom(coreTime.years, 1e4)}</p>
      ) : spiralTime.active ? (
        <p className="date">{yearsFrom(spiralTime.years, 100)}</p>
      ) : mergerTime.active ? (
        <p className="date">
          {format.toCrash(mergerTime.seconds)} <span className="muted">on arrival</span>
        </p>
      ) : mission.active && mission.stage.when ? (
        <p className="date">
          {mission.stage.when} <Upcoming />
        </p>
      ) : draft === null ? (
        <button
          type="button"
          className="date"
          title="Type a date"
          onClick={() => {
            setDraft(formatUtc(clock.tdb).slice(0, 16));
            setInvalid(false);
          }}
        >
          {formatUtc(clock.tdb)} <span className="muted">UTC</span>
          {mission.active && mission.story.planned && (
            <>
              {' '}
              <Upcoming />
            </>
          )}
        </button>
      ) : (
        <form className="date-form" onSubmit={submit}>
          <input
            autoFocus
            aria-label="Date and time in UTC, year-month-day hour:minute"
            aria-invalid={invalid}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setInvalid(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setDraft(null);
            }}
          />
          <button type="submit" className="button">
            Go
          </button>
          {invalid && (
            <p role="alert" className="date-error">
              Write the date like 2027-08-02 09:40
            </p>
          )}
        </form>
      )}
      {!staged && !mergerTime.active && <EventsMenu />}

      <div className="button-row">
        <button
          type="button"
          className="button play"
          onClick={() => change(() => control.togglePlaying())}
        >
          {control.playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={backwards}
          onClick={() => change(() => control.reverse())}
        >
          Reverse
        </button>
        <button type="button" className="button" onClick={() => change(() => control.now())}>
          {mergerTime.active
            ? 'Replay'
            : staged &&
                !(life.active && life.story.landmark) &&
                !(reach.active && reach.id === 'radio')
              ? 'Start'
              : 'Now'}
        </button>
      </div>

      <label className="speed">
        <input
          type="range"
          min={0}
          max={speeds.length - 1}
          step={1}
          value={index}
          aria-label="Speed of time"
          aria-valuetext={speeds[index].label}
          onChange={(event) =>
            change(() =>
              control.setRate(speeds[Number(event.target.value)].rate * (backwards ? -1 : 1)),
            )
          }
        />
        <output>{status}</output>
      </label>
    </section>
  );
}

/** Any point in the story, with the name of each stage where it begins. */
function Scrubber() {
  const simulation = useLive();
  const { life, meetingTime, moonTime, kilonova, fallTime, reach, tides, earth } = simulation;
  const { birthday, trip, apophis, visitors, collision, mission, voyage } = simulation;
  if (mission.active) {
    const { story, stage } = mission;
    return (
      <StageScrubber
        label="Place in the mission"
        time={mission}
        story={story}
        stage={stage}
        moment={missionMoment(mission)}
        go={(i) => visitMission(simulation, story, story.stages[i].id)}
      />
    );
  }
  if (meetingTime.active) {
    const { outcome, myr } = meetingTime;
    return (
      <StageScrubber
        label="Place in the story of the two galaxies"
        time={meetingTime}
        story={outcome}
        stage={stageAt(outcome, myr)}
        moment={format.longTimeAway(myr * 1e6)}
        go={(i) => visitMeeting(simulation, outcome, outcome.stages[i].start)}
      />
    );
  }
  if (birthday.active) {
    const { story, seconds } = birthday;
    return (
      <StageScrubber
        label="Place in the story"
        time={birthday}
        story={story}
        stage={story.at(seconds).stage}
        moment={birthdayMoment(simulation)}
        go={(i) => visitBirthday(simulation, story.stages[i].id)}
      />
    );
  }
  if (trip.active && trip.film && trip.stage) {
    return (
      <StageScrubber
        label="Place in the trip"
        time={trip}
        story={trip.film}
        stage={trip.stage}
        moment={tripMoment(simulation)}
        go={(i) => visitTripStage(simulation, i)}
      />
    );
  }
  if (apophis.active) {
    return (
      <StageScrubber
        label="Place in the story of Apophis"
        time={apophis}
        story={apophisStory}
        stage={apophis.place.stage}
        moment={apophisMoment(simulation)}
        step={<ApophisStepLine seconds={apophis.seconds} />}
        go={(i) => visitApophis(simulation, apophisStory.stages[i].id)}
      />
    );
  }
  if (voyage.active) {
    return (
      <StageScrubber
        label="Place in the story of our way through space"
        time={voyage}
        story={voyageStory}
        stage={voyageStory.at(voyage.seconds).stage}
        moment={voyageMoment(simulation)}
        go={(i) => visitVoyage(simulation, voyageStory.stages[i].id)}
      />
    );
  }
  if (visitors.active) {
    const { story, seconds } = visitors;
    return (
      <StageScrubber
        label="Place in the story of the visitors"
        time={visitors}
        story={story}
        stage={story.stageAt(seconds)}
        moment={visitorMoment(simulation)}
        go={(i) => visitVisitors(simulation, story.id, story.stageStarts[i])}
      />
    );
  }
  if (reach.active) {
    const { course } = reach;
    return (
      <StageScrubber
        label="Place in the story"
        time={reach}
        story={course}
        stage={course.stageAt(reach.seconds)}
        moment={reachMoment(simulation)}
        go={(i) => visitReach(simulation, reach.id, course.stageStarts[i])}
      />
    );
  }
  if (fallTime.active) {
    const { story, seconds, moment } = fallTime;
    return (
      <StageScrubber
        label="Place in your fall"
        time={fallTime}
        story={story}
        stage={story.stageOf(seconds)}
        moment={fallMoment(story, moment)}
        go={(i) => {
          fallTime.seek(story.stageStarts[i] + 1e-3);
          simulation.notify();
        }}
      />
    );
  }
  if (moonTime.active) {
    const { moment } = moonTime;
    return (
      <StageScrubber
        label="Place in the story of the Moon"
        time={moonTime}
        story={moonStory}
        stage={moonStory.stageAt(moment)}
        moment={moonMoment(moment)}
        go={(i) => visitMoonStory(simulation, moonStory.stageStarts[i])}
      />
    );
  }
  if (kilonova.active) {
    const { moment } = kilonova;
    return (
      <StageScrubber
        label={kilonovaStory.title}
        time={kilonova}
        story={kilonovaStory}
        stage={kilonovaStory.stageAt(moment)}
        moment={kilonovaMoment(moment)}
        step={<KilonovaStepLine time={moment} />}
        go={(i) => visitKilonovaStage(simulation, i)}
      />
    );
  }
  if (tides.active) {
    const { story, moment } = tides;
    return (
      <StageScrubber
        label={story.title}
        time={tides}
        story={story}
        stage={story.stageAt(moment)}
        moment={tideMoment(story, moment)}
        go={(i) => visitTide(simulation, story.id, story.stageStarts[i])}
      />
    );
  }
  if (collision.active) {
    const { story, seconds } = collision;
    return (
      <StageScrubber
        label={story.title}
        time={collision}
        story={story}
        stage={story.stageAt(seconds)}
        moment={collisionMoment(collision)}
        go={(i) => visitCollision(simulation, story.id, story.stageStarts[i])}
      />
    );
  }
  if (earth.active) {
    const { story, seconds } = earth;
    const step = earthEventAt(earth.moment);
    return (
      <StageScrubber
        label={story.title}
        time={earth}
        story={story}
        stage={story.stageAt(seconds)}
        moment={earthMoment(earth)}
        step={
          <p className="scrubber-step">
            <b>{step.title}.</b> {step.text}
          </p>
        }
        go={(i) => visitEarthPast(simulation, story.stageStarts[i])}
      />
    );
  }
  const { story, age } = life;
  const step = eventAt(story.id, age);
  return (
    <StageScrubber
      label="Place in the life of the star"
      time={life}
      story={story}
      stage={story.stageAt(age)}
      moment={momentIn(story, age)}
      step={
        step && (
          <p className="scrubber-step">
            <b>{step.title}.</b> {step.text}
          </p>
        )
      }
      go={(i) => visitLife(simulation, story, story.stages[i].start)}
    >
      {story.landmark && (
        <button
          type="button"
          className="scrubber-today"
          style={{ left: `${(story.secondsAt(story.landmark.age) / story.seconds) * 100}%` }}
          onClick={() => visitLife(simulation, story)}
        >
          {story.landmark.name}
        </button>
      )}
    </StageScrubber>
  );
}

type ScrubberStage = Pick<PacedStage, 'id' | 'name' | 'seconds'>;
interface StageScrubberProps {
  label: string;
  time: StagedTime;
  story: {
    stages: readonly ScrubberStage[];
    stageStarts: readonly number[];
    /** How long all of it takes. */
    seconds: number;
  };
  /** The one that the story has got to. */
  stage: ScrubberStage;
  /** When that is, in words. */
  moment: string;
  /** What just happened, above the bar. */
  step?: ReactNode;
  /** Goes to the start of a stage. */
  go: (stage: number) => void;
  /** Other marks on it. */
  children?: ReactNode;
}

function StageScrubber({
  label,
  time,
  story,
  stage,
  moment,
  step,
  go,
  children,
}: StageScrubberProps) {
  const simulation = useLive();
  const share = (seconds: number) => `${(seconds / story.seconds) * 100}%`;
  return (
    <div className="scrubber">
      {step}
      <input
        type="range"
        min={0}
        max={story.seconds}
        step={0.05}
        value={time.seconds}
        aria-label={label}
        aria-valuetext={`${stage.name}, ${moment}`}
        onChange={(event) => {
          time.seek(Number(event.target.value));
          simulation.notify();
        }}
      />
      <div className="scrubber-stages">
        {story.stages.map(({ id, name, seconds }, i) => (
          <button
            key={id}
            type="button"
            style={{ left: share(story.stageStarts[i]), width: `calc(${share(seconds)} + 4px)` }}
            aria-current={(stage.id === id && 'step') || undefined}
            onClick={() => go(i)}
          >
            {name}
          </button>
        ))}
        {children}
      </div>
    </div>
  );
}
