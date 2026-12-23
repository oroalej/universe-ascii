import { type FormEvent, type ReactNode, useState } from 'react';
import { visitLife, visitReach } from '@/app/actions.ts';
import { speedIndex } from '@/app/speeds.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { formatUtc } from '@/core/time/index.ts';
import { EventsMenu } from '@/ui/EventsMenu.tsx';
import * as format from '@/ui/format.ts';
import { momentIn } from '@/ui/lifeFacts.tsx';
import { parseUtc } from '@/ui/parseUtc.ts';
import { reachMoment, reachPace } from '@/ui/reachFacts.tsx';
import { useLive } from '@/ui/useLive.ts';

export function TimeBar() {
  const simulation = useLive();
  const { clock, drift, galaxyTime, life, mergerTime, reach } = simulation;
  const story = life.active || reach.active;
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
  const status = life.active
    ? `${backwards ? 'Back ' : ''}${format.longTime(life.story.yearsPerSecond(life.seconds) * life.rate)} / s`
    : reach.active
      ? reachPace(simulation)
      : far
        ? speed
        : clock.atLimit
          ? 'Data ends here (1800 to 2200)'
          : simulation.store.hasPlanets(clock.tdb)
            ? speed
            : 'Loading this date…';

  return (
    <section className={story ? 'time-bar time-bar-life' : 'time-bar'} aria-label="Time">
      {life.active && <LifeScrubber />}
      {reach.active && <ReachScrubber />}
      {life.active ? (
        <p className="date">{format.capitalised(momentIn(life.story, life.age))}</p>
      ) : reach.active ? (
        <p className="date">{reachMoment(simulation)}</p>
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
          {mergerTime.active
            ? 'Replay'
            : (life.active && !life.story.landmark) || (reach.active && reach.id !== 'radio')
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

/** Any point in the story of the star, with the name of each stage where it begins. */
function LifeScrubber() {
  const simulation = useLive();
  const { life } = simulation;
  const { story } = life;
  const { landmark } = story;
  return (
    <StageScrubber
      label="Place in the life of the star"
      time={life}
      story={story}
      stage={story.stageAt(life.age)}
      moment={momentIn(story, life.age)}
      go={(i) => visitLife(simulation, story, story.stages[i].start)}
    >
      {landmark && (
        <button
          type="button"
          className="scrubber-today"
          style={{ left: `${(story.secondsAt(landmark.age) / story.seconds) * 100}%` }}
          onClick={() => visitLife(simulation, story)}
        >
          {landmark.name}
        </button>
      )}
    </StageScrubber>
  );
}

/** The same for the light and the radio waves of the Earth. */
function ReachScrubber() {
  const simulation = useLive();
  const { reach } = simulation;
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

interface Stage {
  id: string;
  name: string;
  /** How long the story takes over it. */
  seconds: number;
}

interface StageScrubberProps {
  label: string;
  time: { seconds: number; seek: (seconds: number) => void };
  story: { stages: readonly Stage[]; stageStarts: readonly number[]; seconds: number };
  /** The one that the story has got to. */
  stage: Pick<Stage, 'id' | 'name'>;
  /** When that is, in words. */
  moment: string;
  /** Goes to the start of a stage. */
  go: (stage: number) => void;
  /** Other marks on it. */
  children?: ReactNode;
}

function StageScrubber({ label, time, story, stage, moment, go, children }: StageScrubberProps) {
  const simulation = useLive();
  const share = (seconds: number) => `${(seconds / story.seconds) * 100}%`;
  return (
    <div className="scrubber">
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
