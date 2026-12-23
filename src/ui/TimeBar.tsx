import { type FormEvent, useState } from 'react';
import { visitLife } from '@/app/actions.ts';
import { speedIndex } from '@/app/speeds.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { formatUtc } from '@/core/time/index.ts';
import { EventsMenu } from '@/ui/EventsMenu.tsx';
import * as format from '@/ui/format.ts';
import { eventAt } from '@/core/stars/lifeEvents.ts';
import { momentIn } from '@/ui/lifeFacts.tsx';
import { parseUtc } from '@/ui/parseUtc.ts';
import { useLive } from '@/ui/useLive.ts';

export function TimeBar() {
  const simulation = useLive();
  const { clock, drift, galaxyTime, life, mergerTime } = simulation;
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
    : far
      ? speed
      : clock.atLimit
        ? 'Data ends here (1800 to 2200)'
        : simulation.store.hasPlanets(clock.tdb)
          ? speed
          : 'Loading this date…';

  return (
    <section className={life.active ? 'time-bar time-bar-life' : 'time-bar'} aria-label="Time">
      {life.active && <LifeScrubber />}
      {life.active ? (
        <p className="date">{format.capitalised(momentIn(life.story, life.age))}</p>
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
      {!life.active && !mergerTime.active && <EventsMenu />}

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

/** Any point in the story of the star, with the name of each stage where it begins. */
function LifeScrubber() {
  const simulation = useLive();
  const { life } = simulation;
  const { story } = life;
  const current = story.stageAt(life.age).id;
  const step = eventAt(story.id, life.age);
  const share = (seconds: number) => `${(seconds / story.seconds) * 100}%`;
  return (
    <div className="scrubber">
      {step && (
        <p className="scrubber-step">
          <b>{step.title}.</b> {step.text}
        </p>
      )}
      <input
        type="range"
        min={0}
        max={story.seconds}
        step={0.05}
        value={life.seconds}
        aria-label="Place in the life of the star"
        aria-valuetext={`${story.stageAt(life.age).name}, ${momentIn(story, life.age)}`}
        onChange={(event) => {
          life.seek(Number(event.target.value));
          simulation.notify();
        }}
      />
      <div className="scrubber-stages">
        {story.stages.map((stage, i) => (
          <button
            key={stage.id}
            type="button"
            style={{
              left: share(story.stageStarts[i]),
              width: `calc(${share(stage.seconds)} + 4px)`,
            }}
            aria-current={(current === stage.id && 'step') || undefined}
            onClick={() => visitLife(simulation, story, stage.start)}
          >
            {stage.name}
          </button>
        ))}
        {story.landmark && (
          <button
            type="button"
            className="scrubber-today"
            style={{ left: share(story.secondsAt(story.landmark.age)) }}
            onClick={() => visitLife(simulation, story)}
          >
            {story.landmark.name}
          </button>
        )}
      </div>
    </div>
  );
}
