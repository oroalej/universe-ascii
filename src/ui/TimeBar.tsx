import { type FormEvent, useState } from 'react';
import { visitLife, visitMission } from '@/app/actions.ts';
import { speedIndex } from '@/app/speeds.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { formatUtc } from '@/core/time/index.ts';
import { EventsMenu } from '@/ui/EventsMenu.tsx';
import * as format from '@/ui/format.ts';
import { momentIn } from '@/ui/lifeFacts.tsx';
import { parseUtc } from '@/ui/parseUtc.ts';
import { useLive } from '@/ui/useLive.ts';

export function TimeBar() {
  const simulation = useLive();
  const { clock, drift, galaxyTime, life, mergerTime, mission } = simulation;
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

  const far = drift.active || galaxyTime.active || mergerTime.active;
  const status = life.active
    ? `${backwards ? 'Back ' : ''}${format.longTime(life.story.yearsPerSecond(life.seconds) * life.rate)} / s`
    : mission.active
      ? `${backwards ? 'Back ' : ''}${format.filmPace(mission.pace)}`
      : far
        ? speed
        : clock.atLimit
          ? 'Data ends here (1800 to 2200)'
          : simulation.store.hasPlanets(clock.tdb)
            ? speed
            : 'Loading this date…';

  return (
    <section
      className={
        life.active
          ? 'time-bar time-bar-life'
          : mission.active
            ? 'time-bar time-bar-life time-bar-mission'
            : 'time-bar'
      }
      aria-label="Time"
    >
      {life.active && <LifeScrubber />}
      {mission.active && <MissionScrubber />}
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
      {!life.active && !mergerTime.active && !mission.active && <EventsMenu />}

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
            : mission.active || (life.active && !life.story.landmark)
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

interface ScrubberProps {
  /** What the slider is called, and what it says about the moment shown. */
  label: string;
  moment: string;
  story: {
    seconds: number;
    stageStarts: readonly number[];
    stages: readonly { id: string; name: string; seconds: number }[];
  };
  /** Seconds into the story, and the id of the stage there. */
  at: number;
  current: string;
  seek: (seconds: number) => void;
  /** Goes to a stage, by its place in the list. */
  go: (index: number) => void;
  landmark?: { name: string; at: number; go: () => void };
}

/** Any point in a story, with the name of each stage where it begins. */
function Scrubber({ label, moment, story, at, current, seek, go, landmark }: ScrubberProps) {
  const share = (seconds: number) => `${(seconds / story.seconds) * 100}%`;
  return (
    <div className="scrubber">
      <input
        type="range"
        min={0}
        max={story.seconds}
        step={0.05}
        value={at}
        aria-label={label}
        aria-valuetext={moment}
        onChange={(event) => seek(Number(event.target.value))}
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
            onClick={() => go(i)}
          >
            {stage.name}
          </button>
        ))}
        {landmark && (
          <button
            type="button"
            className="scrubber-today"
            style={{ left: share(landmark.at) }}
            onClick={landmark.go}
          >
            {landmark.name}
          </button>
        )}
      </div>
    </div>
  );
}

function LifeScrubber() {
  const simulation = useLive();
  const { life } = simulation;
  const { story } = life;
  const stage = story.stageAt(life.age);
  const { landmark } = story;
  return (
    <Scrubber
      label="Place in the life of the star"
      moment={`${stage.name}, ${momentIn(story, life.age)}`}
      story={story}
      at={life.seconds}
      current={stage.id}
      seek={(seconds) => {
        life.seek(seconds);
        simulation.notify();
      }}
      go={(i) => visitLife(simulation, story, story.stages[i].start)}
      landmark={
        landmark && {
          name: landmark.name,
          at: story.secondsAt(landmark.age),
          go: () => visitLife(simulation, story),
        }
      }
    />
  );
}

function MissionScrubber() {
  const simulation = useLive();
  const { mission } = simulation;
  const { story, stage } = mission;
  return (
    <Scrubber
      label="Place in the mission"
      moment={`${stage.name}, ${format.date(mission.tdb)}`}
      story={story}
      at={mission.seconds}
      current={stage.id}
      seek={(seconds) => {
        mission.seek(seconds);
        simulation.notify();
      }}
      go={(i) => visitMission(simulation, story, story.stages[i].id)}
    />
  );
}
