import { type FormEvent, type ReactNode, useState } from 'react';
import { visitLife, visitMeeting } from '@/app/actions.ts';
import { speedIndex } from '@/app/speeds.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { stageAt } from '@/core/galaxy/meeting.ts';
import { formatUtc } from '@/core/time/index.ts';
import { EventsMenu } from '@/ui/EventsMenu.tsx';
import * as format from '@/ui/format.ts';
import { momentIn } from '@/ui/lifeFacts.tsx';
import { parseUtc } from '@/ui/parseUtc.ts';
import { useLive } from '@/ui/useLive.ts';

export function TimeBar() {
  const simulation = useLive();
  const { clock, drift, galaxyTime, life, meetingTime, mergerTime } = simulation;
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
    change(() => clock.set(tdb));
    setDraft(null);
  };

  const far = drift.active || galaxyTime.active || mergerTime.active;
  const story = life.active || meetingTime.active;
  const yearsPerSecond = meetingTime.active
    ? meetingTime.yearsPerSecond
    : life.active && life.story.yearsPerSecond(life.seconds);
  const status = yearsPerSecond
    ? `${backwards ? 'Back ' : ''}${format.longTime(yearsPerSecond * control.rate)} / s`
    : far
      ? speed
      : clock.atLimit
        ? 'Data ends here (1800 to 2200)'
        : simulation.store.hasPlanets(clock.tdb)
          ? speed
          : 'Loading this date…';

  return (
    <section className={story ? 'time-bar time-bar-story' : 'time-bar'} aria-label="Time">
      {life.active && <LifeScrubber />}
      {meetingTime.active && <MeetingScrubber />}
      {life.active ? (
        <p className="date">{format.capitalised(momentIn(life.story, life.age))}</p>
      ) : meetingTime.active ? (
        <p className="date">{format.capitalised(format.longTimeAway(meetingTime.myr * 1e6))}</p>
      ) : drift.active ? (
        <p className="date">
          {format.farYear(2000 + clock.tdb / DAYS_PER_JULIAN_YEAR + drift.years)}{' '}
          <span className="muted">{format.yearsAway(drift.years)}</span>
        </p>
      ) : galaxyTime.active ? (
        <p className="date">{format.capitalised(format.millionsAway(galaxyTime.years / 1e6))}</p>
      ) : mergerTime.active ? (
        <p className="date">
          {format.toCrash(mergerTime.seconds)} <span className="muted">on arrival</span>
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
      {!story && !mergerTime.active && <EventsMenu />}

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
          {mergerTime.active ? 'Replay' : life.active && !life.story.landmark ? 'Start' : 'Now'}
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

interface ScrubberProps {
  label: string;
  /** Where the story is, in words. */
  text: string;
  seconds: number;
  total: number;
  stages: readonly { id: string; name: string; from: number; seconds: number; go: () => void }[];
  current: string;
  seek: (seconds: number) => void;
  children?: ReactNode;
}
const share = (part: number, total: number): string => `${(part / total) * 100}%`;

/** Any point in a story, with the name of each stage where it begins. */
function Scrubber(props: ScrubberProps) {
  const { label, text, seconds, total, stages, current, seek, children } = props;
  return (
    <div className="scrubber">
      <input
        type="range"
        min={0}
        max={total}
        step={0.05}
        value={seconds}
        aria-label={label}
        aria-valuetext={text}
        onChange={(event) => seek(Number(event.target.value))}
      />
      <div className="scrubber-stages">
        {stages.map((stage) => (
          <button
            key={stage.id}
            type="button"
            style={{
              left: share(stage.from, total),
              width: `calc(${share(stage.seconds, total)} + 4px)`,
            }}
            aria-current={(current === stage.id && 'step') || undefined}
            onClick={stage.go}
          >
            {stage.name}
          </button>
        ))}
        {children}
      </div>
    </div>
  );
}

function LifeScrubber() {
  const simulation = useLive();
  const { life } = simulation;
  const { story } = life;
  const stage = story.stageAt(life.age);
  return (
    <Scrubber
      label="Place in the life of the star"
      text={`${stage.name}, ${momentIn(story, life.age)}`}
      seconds={life.seconds}
      total={story.seconds}
      stages={story.stages.map(({ id, name, seconds, start }, i) => ({
        ...{ id, name, seconds, from: story.stageStarts[i] },
        go: () => visitLife(simulation, story, start),
      }))}
      current={stage.id}
      seek={(seconds) => {
        life.seek(seconds);
        simulation.notify();
      }}
    >
      {story.landmark && (
        <button
          type="button"
          className="scrubber-today"
          style={{ left: share(story.secondsAt(story.landmark.age), story.seconds) }}
          onClick={() => visitLife(simulation, story)}
        >
          {story.landmark.name}
        </button>
      )}
    </Scrubber>
  );
}

function MeetingScrubber() {
  const simulation = useLive();
  const { meetingTime } = simulation;
  const { outcome, myr } = meetingTime;
  const stage = stageAt(outcome, myr);
  return (
    <Scrubber
      label="Place in the story of the two galaxies"
      text={`${stage.name}, ${format.longTimeAway(myr * 1e6)}`}
      seconds={meetingTime.seconds}
      total={outcome.seconds}
      stages={outcome.stages.map(({ id, name, seconds, start }, i) => ({
        ...{ id, name, seconds, from: outcome.stageStarts[i] },
        go: () => visitMeeting(simulation, outcome, start),
      }))}
      current={stage.id}
      seek={(seconds) => {
        meetingTime.seek(seconds);
        simulation.notify();
      }}
    />
  );
}
