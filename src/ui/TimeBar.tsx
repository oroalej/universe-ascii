import { type FormEvent, useState } from 'react';
import { SPEEDS, speedIndex } from '@/app/speeds.ts';
import { formatUtc } from '@/core/time/index.ts';
import { parseUtc } from '@/ui/parseUtc.ts';
import { useLive } from '@/ui/useLive.ts';

export function TimeBar() {
  const simulation = useLive();
  const { clock } = simulation;
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const index = speedIndex(clock.rate);
  const backwards = clock.rate < 0;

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

  const status = clock.atLimit
    ? 'Data ends here (1800 to 2200)'
    : simulation.store.hasPlanets(clock.tdb)
      ? `${backwards ? 'Back ' : ''}${SPEEDS[index].label}`
      : 'Loading this date…';

  return (
    <section className="time-bar" aria-label="Time">
      {draft === null ? (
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
          onClick={() => change(() => clock.togglePlaying())}
        >
          {clock.playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={backwards}
          onClick={() => change(() => clock.reverse())}
        >
          Reverse
        </button>
        <button type="button" className="button" onClick={() => change(() => clock.now())}>
          Now
        </button>
      </div>

      <label className="speed">
        <input
          type="range"
          min={0}
          max={SPEEDS.length - 1}
          step={1}
          value={index}
          aria-label="Speed of time"
          aria-valuetext={SPEEDS[index].label}
          onChange={(event) =>
            change(() =>
              clock.setRate(SPEEDS[Number(event.target.value)].rate * (backwards ? -1 : 1)),
            )
          }
        />
        <output>{status}</output>
      </label>
    </section>
  );
}
