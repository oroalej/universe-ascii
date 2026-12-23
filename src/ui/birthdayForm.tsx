import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { tellBirthdayOf } from '@/app/actions.ts';
import type { Birth } from '@/app/BirthdayTime.ts';
import { cities } from '@/app/cities.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { type City, findCities } from '@/core/birthday/cities.ts';
import { civilAt, utcOf } from '@/core/birthday/localTime.ts';

const LIST = 'birthday-cities';
const two = (value: number): string => String(value).padStart(2, '0');
const nameOf = ({ name, country }: City): string => `${name}, ${country}`;

/** The positions of the planets start here. */
const FIRST_DAY = '1800-01-04';
const HALF_A_DAY = 12 * 3_600_000;

/** Asks when and where somebody was born. */
export function BirthdayForm({ birth, onDone }: { birth: Birth; onDone: () => void }) {
  const simulation = useSimulation();
  const zone = birth.city?.zone ?? 'UTC';
  const known = civilAt(birth.utcMs, zone);
  const [date, setDate] = useState(
    birth.example ? '' : `${known.year}-${two(known.month)}-${two(known.day)}`,
  );
  const [time, setTime] = useState(
    birth.example || !birth.timeKnown ? '' : `${two(known.hour)}:${two(known.minute)}`,
  );
  const [city, setCity] = useState<City | null>(birth.city);
  const [query, setQuery] = useState<string | null>(null);
  const [chosen, setChosen] = useState(0);
  const [problem, setProblem] = useState('');
  const hits = query === null ? [] : findCities(cities(), query);

  const pick = (hit: City) => {
    setCity(hit);
    setQuery(null);
    setProblem('');
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && hits.length > 0) {
      event.preventDefault();
      setChosen((chosen + step + hits.length) % hits.length);
    } else if (event.key === 'Enter' && query !== null && hits[chosen]) {
      event.preventDefault();
      pick(hits[chosen]);
    } else if (event.key === 'Escape') setQuery(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const place = query === null ? city : hits[chosen];
    if (!place) return setProblem('Pick a city from the list. The closest large one will do.');
    const [year, month, day] = date.split('-').map(Number);
    if (!year || !month || !day) return setProblem('Type the whole date: day, month and year.');
    const [hour, minute] = (time || '12:00').split(':').map(Number);
    let utcMs = utcOf({ year, month, day, hour, minute }, place.zone);
    // Somebody born today, with no time given, was not born at a noon that is still to come.
    if (!time && utcMs - Date.now() < HALF_A_DAY) utcMs = Math.min(utcMs, Date.now());
    if (date < FIRST_DAY) return setProblem('The positions of the planets start in 1800.');
    if (utcMs > Date.now()) return setProblem('That moment is still to come.');
    tellBirthdayOf(simulation, { utcMs, city: place, timeKnown: time !== '' });
    onDone();
  };

  return (
    <form className="birthday-form" onSubmit={submit}>
      <label>
        <span>Born on</span>
        <input
          type="date"
          value={date}
          min={FIRST_DAY}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(event) => {
            setDate(event.target.value);
            setProblem('');
          }}
        />
      </label>
      <label>
        <span>At</span>
        <input
          type="time"
          value={time}
          aria-describedby="birthday-time-note"
          onChange={(event) => setTime(event.target.value)}
        />
      </label>
      <div className="birthday-city">
        <label>
          <span>In or near</span>
          <input
            type="text"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={LIST}
            aria-activedescendant={hits.length > 0 ? `${LIST}-${chosen}` : undefined}
            autoComplete="off"
            placeholder="City"
            value={query ?? (city ? nameOf(city) : '')}
            onFocus={(event) => event.target.select()}
            onBlur={() => setQuery((typed) => (typed?.trim() ? typed : null))}
            onChange={(event) => {
              setQuery(event.target.value);
              setChosen(0);
              setProblem('');
            }}
            onKeyDown={onKeyDown}
          />
        </label>
        {hits.length > 0 && (
          <ul id={LIST} role="listbox" aria-label="Cities">
            {hits.map((hit, i) => (
              <li
                key={hit.id}
                id={`${LIST}-${i}`}
                role="option"
                aria-selected={i === chosen}
                className="hit"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => pick(hit)}
              >
                <span className="row-name">{hit.name}</span>
                <span className="muted">{hit.country}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {problem && (
        <p role="alert" className="warning">
          {problem}
        </p>
      )}
      <button type="submit" className="button">
        Show my birthday
      </button>
      <p className="muted" id="birthday-time-note">
        Local time, if you know it. All of this stays in your browser. Only a link that you copy
        contains it.
      </p>
    </form>
  );
}
