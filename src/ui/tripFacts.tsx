import type { ReactNode } from 'react';
import { visitTrip } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { distance, length } from '@/core/math/vec3.ts';
import { relativeSunlight } from '@/core/physics/properties.ts';
import { realFlights, FLOWN_SOURCES } from '@/core/trip/flown.ts';
import { GOAL_KINDS, type Goal, goals, isFar, isGoal } from '@/core/trip/goals.ts';
import { isMachine, type Machine, MACHINE_KINDS, machines } from '@/core/trip/machines.ts';
import { marbleLight, marblePace, marblesTo } from '@/core/trip/marble.ts';
import { ESCAPE, type Film, GO, inOrder, secondsFor, secondsTo } from '@/core/trip/story.ts';
import {
  couldGo,
  kmOf,
  speedOf,
  tell,
  timeCompared,
  TRIP_SOURCES,
  tripText,
} from '@/core/trip/telling.ts';
import { dayText, farText, timeText } from '@/core/trip/units.ts';
import { fromSun, type Way } from '@/core/trip/way.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
/** Space grows too fast for anything to get to the last place. The times for it leave that out. */
const still = ({ id }: Goal): string => (id === 'all' ? ', if space stood still' : '');

/** What the time bar shows: the date, or for how long the vehicle has been on its way. */
export function tripMoment(simulation: Simulation): string {
  const { film, machine, seconds } = simulation.trip;
  if (!film) return 'Loading the planets…';
  if (seconds < GO) return 'Before the start';
  const { way } = film;
  const time = timeText(secondsFor(machine, way, film.kmAt(seconds)));
  return way.coast ? `${format.date(film.dateAt(seconds))}, after ${time}` : `After ${time}`;
}

/** How much time passes in a second of the film. */
export function tripPace(simulation: Simulation): string {
  const { film, machine, seconds, rate } = simulation.trip;
  if (!film) return 'The clock waits';
  const at = (time: number): number =>
    time < GO
      ? (film.dateAt(time) - film.dateAt(GO)) * SECONDS_PER_DAY
      : secondsFor(machine, film.way, film.kmAt(time));
  const passes = (at(seconds + 0.05) - at(seconds - 0.05)) * 10;
  if (!(passes > 0)) return 'The clock waits';
  return `${rate < 0 ? 'Back ' : ''}${timeText(passes * Math.abs(rate))} / s`;
}

/** How fast a coasting spacecraft goes around the Sun or the Earth, km/s. */
function coastingSpeed({ km: all, flownAt, daysAt }: Way, km: number): number {
  const [from, to] = [Math.max(0, km - all / 500), Math.min(all, km + all / 500)];
  return (flownAt(to) - flownAt(from)) / ((daysAt(to) - daysAt(from)) * SECONDS_PER_DAY);
}

function liveFacts(simulation: Simulation, film: Film): Fact[] {
  const { machine, seconds } = simulation.trip;
  const { way } = film;
  const { coast, goal } = way;
  if (seconds < GO) {
    return [
      coast ? ['Leaves', dayText(coast.leaves)] : ['Distance', farText(way.km)],
      coast && ['Arrives', dayText(coast.arrives)],
      coast ? ['Length of the way', farText(kmOf(way))] : ['Speed', machine.official],
      ['Light needs', timeText(kmOf(way) / SPEED_OF_LIGHT_KMS)],
    ];
  }
  const km = film.kmAt(seconds);
  const time = secondsFor(machine, way, km);
  const place = way.fromSun(km);
  // On a straight way the Earth stays where it was at the start.
  const earth = coast && fromSun(simulation.system, 'earth', film.dateAt(seconds));
  const home = earth ? distance(place, earth.position) : length(way.fromEarth(km));
  const sunlight = 100 * relativeSunlight(length(place) / AU_KM);
  const around = goal.id === 'moon' ? 'Speed around the Earth' : 'Speed around the Sun';
  return [
    ['Time so far', timeText(time)],
    timeCompared(time),
    [
      coast && goal.id !== 'moon' ? 'Way around the Sun' : 'Way so far',
      unbroken(farText(way.flownAt(km))),
    ],
    coast ? [around, format.speed(coastingSpeed(way, km))] : ['Speed', machine.official],
    ['From the Earth', unbroken(farText(home))],
    ['Radio call home', timeText(home / SPEED_OF_LIGHT_KMS)],
    goal.id !== 'moon' &&
      length(place) < 200 * AU_KM && [
        'Sunlight',
        `${sunlight < 1 ? sunlight.toPrecision(1) : whole(sunlight)}% of ours`,
      ],
  ];
}

/** Without a line break in "light-years". */
const unbroken = (text: string): string => text.replace('-', '-\u2060');

/** How long a vehicle takes to a place, with a film of the flight. */
export function TripInspector() {
  const simulation = useLive();
  const { trip } = simulation;
  const { machine, goal, film, stage } = trip;
  const { inText: { name, short } = machine } = machine;
  const title = 'How long would it take?';
  const kind = `${format.capitalised(name)} to ${goal.inText}`;
  const pickers = (
    <div className="trip-pickers">
      <Picker
        label="With"
        what="Vehicle"
        value={machine.id}
        kinds={MACHINE_KINDS}
        options={machines.map(({ id, kind, name, short }) => ({
          ...{ id, kind, name: name.length > LONGEST ? short : name },
        }))}
        pick={(id) => isMachine(id) && visitTrip(simulation, { machine: id })}
      />
      <Picker
        label="To"
        what="Destination"
        value={goal.id}
        kinds={GOAL_KINDS}
        options={goals}
        pick={(id) => isGoal(id) && visitTrip(simulation, { goal: id })}
      />
    </div>
  );
  if (!film || !stage) {
    return (
      <Card title={title} kind={kind}>
        {pickers}
        <p className="muted">Loading the planets…</p>
      </Card>
    );
  }
  const { way } = film;
  const flights = realFlights[goal.id];
  return (
    <Card title={title} kind={kind}>
      {pickers}
      <Answer simulation={simulation} way={way} />
      <h3>{stage.name}</h3>
      <p>{tell(machine, film, stage.id)}</p>
      <FactList facts={liveFacts(simulation, film)} />
      <Chapter title="How long to other places">
        <Goals simulation={simulation} />
      </Chapter>
      <Chapter title={`Other vehicles to ${goal.inText}`}>
        <Others simulation={simulation} />
      </Chapter>
      {flights && (
        <Chapter title="Who really went there">
          <MomentList
            moments={flights.map(({ name, year, time, detail }) => ({
              ...{ id: name, title: `${name}, ${year}`, detail, aside: time },
            }))}
          />
        </Chapter>
      )}
      <Chapter title="Could it really go there?">
        <Really machine={machine} way={way} />
      </Chapter>
      <Chapter title="If the Earth were a marble">
        <Marble machine={machine} way={way} />
      </Chapter>
      <Chapter id="about" title={`More about ${short}`}>
        <About machine={machine} />
      </Chapter>
      <Chapter title="What is real here">
        <Real way={way} />
        <Sources
          sources={[...machine.sources, ...TRIP_SOURCES, ...(flights ? FLOWN_SOURCES : [])]}
        />
      </Chapter>
    </Card>
  );
}

/** Letters that fit into a closed list. Longer names are cut there. */
const LONGEST = 24;

interface PickerProps {
  /** Next to it. */
  label: string;
  what: string;
  value: string;
  kinds: readonly { id: string; label: string }[];
  options: readonly { id: string; kind: string; name: string }[];
  pick: (id: string) => void;
}
function Picker({ label, what, value, kinds, options, pick }: PickerProps) {
  return (
    <label>
      <span>{label}</span>
      <select aria-label={what} value={value} onChange={({ target }) => pick(target.value)}>
        {kinds.map(({ id: kind, label: group }) => (
          <optgroup key={kind} label={group}>
            {options
              .filter((option) => option.kind === kind)
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** The time that it takes, in large letters. */
function Answer({ simulation, way }: { simulation: Simulation; way: Way }) {
  const { trip } = simulation;
  const { machine, goal } = trip;
  const { coast } = way;
  const both = machine.coasts && goal.coasts;
  let how: ReactNode = `Straight ahead at ${speedOf(machine)}, ${machine.official}${still(goal)}`;
  if (coast) how = `Leaves on ${dayText(coast.leaves)}, arrives on ${dayText(coast.arrives)}`;
  return (
    <>
      <p className="trip-answer">
        <strong>{tripText(machine, way)}</strong>
        <span className="muted">{how}</span>
      </p>
      {both && (
        <div className="button-row" role="group" aria-label="Kind of flight">
          {(
            [
              ['coast', 'Realistic'],
              ['straight', 'At top speed'],
            ] as const
          ).map(([flight, label]) => (
            <button
              key={flight}
              type="button"
              className="button"
              aria-pressed={trip.flight === flight}
              onClick={() => visitTrip(simulation, { flight })}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** All places for this vehicle. */
function Goals({ simulation }: { simulation: Simulation }) {
  const { trip } = simulation;
  const { machine } = trip;
  return (
    <MomentList
      moments={goals.flatMap((goal) => {
        const way = trip.wayFor(machine, goal.id);
        if (!way) return [];
        const how = way.coast ? 'Realistic' : 'Straight ahead';
        return {
          ...{ id: goal.id, title: goal.name, aside: tripText(machine, way) },
          detail: `${how}, ${farText(kmOf(way))}${still(goal)}`,
          current: goal.id === trip.goal.id,
          go: () => visitTrip(simulation, { goal: goal.id }),
        };
      })}
    />
  );
}

/** All vehicles for this place, straight ahead. */
function Others({ simulation }: { simulation: Simulation }) {
  const { trip } = simulation;
  const { goal } = trip;
  const way = trip.wayFor(trip.machine, goal.id, false);
  if (!way) return null;
  return (
    <>
      <p>
        Straight ahead over {farText(way.km)}, always at the speed given here{still(goal)}:
      </p>
      <MomentList
        moments={[
          {
            ...{ id: 'light', title: 'Light', detail: `${whole(SPEED_OF_LIGHT_KMS)} km/s` },
            aside: timeText(way.km / SPEED_OF_LIGHT_KMS),
          },
          ...inOrder.map((machine) => ({
            ...{ id: machine.id, title: machine.name, detail: machine.official },
            aside: timeText(secondsTo(machine, way)),
            // Straight ahead like all others in this list.
            current: machine.id === trip.machine.id && !trip.coasts(),
            go: () =>
              visitTrip(simulation, {
                machine: machine.id,
                ...(machine.coasts && { flight: 'straight' }),
              }),
          })),
        ]}
      />
    </>
  );
}

function Really({ machine, way }: { machine: Machine; way: Way }) {
  const { coast, goal } = way;
  return (
    <>
      <p>{couldGo(machine, goal)}</p>
      <FactList
        facts={[
          [
            coast ? 'Fastest so far' : format.capitalised(speedOf(machine)),
            format.speed(machine.speed),
          ],
          coast && [`Push to get to ${goal.inText}`, format.speed(coast.push)],
          !coast && ['To leave the Earth', format.speed(ESCAPE.earth)],
          !coast && ['To leave the Sun', format.speed(ESCAPE.sun)],
        ]}
      />
      <p className="muted">
        {coast
          ? 'The push is by how much it has to speed up from a circle 200 km above the Earth.'
          : 'The last two are for one push at the start and no air, from the ground and from the distance of the Earth.'}
      </p>
    </>
  );
}

function Marble({ machine, way }: { machine: Machine; way: Way }) {
  return (
    <>
      <p>The same trip, if the Earth were one centimetre wide:</p>
      <FactList facts={marblesTo(way)} />
      <Facts
        title="How fast they would go"
        facts={[!way.coast && [machine.short, marblePace(machine)], ['Light', marbleLight]]}
      />
    </>
  );
}

function About({ machine }: { machine: Machine }) {
  const { title, record, reach, facts, measured, when, who, size, official, ofToday } = machine;
  return (
    <>
      <p>{record}</p>
      <p>{reach}</p>
      <FactList
        facts={[
          [ofToday ? 'Speed today' : 'Top speed', official],
          ['Measured from', measured],
          ['When', when],
          who !== undefined && ['Who', who],
          ['Length', `${size.toLocaleString('en-US')} m`],
        ]}
      />
      <div className="text-facts">
        <Facts title={title} facts={facts} />
      </div>
    </>
  );
}

function Real({ way: { coast, goal, last } }: { way: Way }) {
  return (
    <>
      {coast ? (
        <>
          <p>
            {goal.id === 'moon'
              ? 'Worked out for this app: one push near the Earth, and then half of an ellipse up to where the Moon is when it is full.'
              : `Worked out for this app: after one push, the spacecraft gets to ${goal.inText} in less than half a turn around the Sun. The good days for that come again and again. The app takes the first one that needs at most 5% more push than the best.`}{' '}
            All places are where they really will be then.
          </p>
          <p>
            Left out: small corrections on the way, the pull of other planets, and braking at the
            end. This is not the plan of a real mission.
          </p>
        </>
      ) : (
        <p>
          An example: no vehicle can fly straight ahead like this. Most hold their top speed only
          for a short time, and the pull of the Earth and the Sun would bend their way and change
          their speed.
          {isFar(goal.id)
            ? ' The distance is that of today. In the time that this takes, the stars would move on.'
            : goal.id === 'moon'
              ? ' The Earth and the Moon stand still here, on the day of the next full Moon.'
              : ` The planets stand still here, on the day when ${goal.inText} is closest to the Earth next.`}
        </p>
      )}
      <p>
        True to scale: all sizes, distances and times. The film is slow next to the Earth
        {last !== null && ` and next to ${goal.inText}`}, and leaps across the rest, or it would
        take as long as the trip.
      </p>
      <p>
        The vehicles are drawn for this app after photographs and published measures. The lines and
        lights beside them only show that they move, and an extra light from the camera shows them.
      </p>
    </>
  );
}
