import { type FormEvent, useState } from 'react';
import { speedIndex } from '@/app/speeds.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { formatUtc } from '@/core/time/index.ts';
import * as format from '@/ui/format.ts';
import { parseUtc } from '@/ui/parseUtc.ts';
import { useLive } from '@/ui/useLive.ts';

export function TimeBar() {
  const simulation = useLive();
  const { clock, drift, galaxyTime, mergerTime } = simulation;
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
  const status = far
    ? speed
    : clock.atLimit
      ? 'Data ends here (1800 to 2200)'
      : simulation.store.hasPlanets(clock.tdb)
        ? speed
        : 'Loading this date…';

  return (
    <section className="time-bar" aria-label="Time">
      {drift.active ? (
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
          {mergerTime.active ? 'Replay' : 'Now'}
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
