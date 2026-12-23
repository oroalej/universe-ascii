import { tripWith, visitTrip } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { relativeSunlight } from '@/core/physics/properties.ts';
import { LIFTED } from '@/core/trip/craft.ts';
import {
  isMachine,
  type Machine,
  MACHINE_KINDS,
  type MachineKind,
  machines,
} from '@/core/trip/machines.ts';
import { EARTHS_TO_STAR, marbleLight, marblePace, marbles } from '@/core/trip/marble.ts';
import { ABOVE_EARTH, PASSED } from '@/core/trip/road.ts';
import {
  BEATS,
  dateAt,
  ESCAPE,
  FAR,
  type FarId,
  inOrder,
  ROAD_KM,
  secondsFor,
  type TripStageId,
} from '@/core/trip/story.ts';
import {
  FAR_KM,
  farText,
  kmDone,
  kmText,
  speedOf,
  tell,
  timeCompared,
  timeText,
  TRIP_SOURCES,
} from '@/core/trip/telling.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

const { mean: EARTH_KM, equatorial } = bodyById('earth')!.radius;
const EQUATOR_KM = 2 * Math.PI * equatorial;
const whole = (value: number): string => Math.round(value).toLocaleString('en-US');

/** Places that the trip gets to, in their order. */
const GOALS = [...PASSED, 'edge', ...FAR] as const;
type GoalId = (typeof GOALS)[number];
const GOAL_NAMES: Record<GoalId, string> = {
  moon: 'the Moon',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptune',
  edge: 'the edge of the solar wind',
  star: 'the next star',
  galaxy: 'the middle of the Milky Way',
  all: 'the oldest light',
};
const isGoal = (id: TripStageId): id is GoalId => GOALS.some((goal) => goal === id);
const isFar = (id: TripStageId): id is FarId => FAR.some((far) => far === id);
const goalKm = (id: GoalId): number => (isFar(id) ? FAR_KM[id] : ROAD_KM[id]);
const lightNeeds = (km: number): string => timeText(km / SPEED_OF_LIGHT_KMS);
/** Space grows too fast for anything to get to the last place. The times for it leave that out. */
const still = (goal: GoalId): string => (goal === 'all' ? ', if space stood still' : '');

/** What the time bar shows: a date at first, and then for how long the vehicle has been on its way. */
export function tripMoment(simulation: Simulation): string {
  const { trip } = simulation;
  const { machine, seconds, stage } = trip;
  if (stage.id === 'record' || stage.id === 'reach') return format.date(trip.tdb);
  if (seconds < BEATS.go) return 'Before the start';
  return `After ${timeText(secondsFor(machine, kmDone(seconds)))}`;
}

/** How much time passes in a second of the film. */
export function tripPace(simulation: Simulation): string {
  const { machine, seconds, today, stage, rate } = simulation.trip;
  const [before, after] = [seconds - 0.05, seconds + 0.05];
  const passes =
    seconds < BEATS.go
      ? (dateAt(machine, after, today) - dateAt(machine, before, today)) * 10 * SECONDS_PER_DAY
      : (secondsFor(machine, kmDone(after)) - secondsFor(machine, kmDone(before))) * 10;
  if (stage.id === 'line' || !(passes > 0)) return 'The clock waits';
  return `${rate < 0 ? 'Back ' : ''}${timeText(passes * Math.abs(rate))} / s`;
}

function liveFacts(simulation: Simulation): Fact[] {
  const { machine, seconds, stage } = simulation.trip;
  const { official, measured, when, who, size, speed } = machine;
  switch (stage.id) {
    case 'record':
      return [
        [machine.ofToday ? 'Speed today' : 'Top speed', official],
        ['Measured from', measured],
        ['When', when],
        who !== undefined && ['Who', who],
        ['Length', `${size.toLocaleString('en-US')} m`],
      ];
    case 'reach':
      return [
        ['In one second', kmText(speed)],
        // That one goes around higher up, which takes longer.
        machine.id !== 'station' && ['Once around the Earth', timeText(EQUATOR_KM / speed)],
        ['Light is faster by', `${whole(SPEED_OF_LIGHT_KMS / speed)} times`],
      ];
    case 'line':
      return [
        ['To Neptune', kmText(ROAD_KM.neptune)],
        ['To the edge', kmText(ROAD_KM.edge)],
        ['Light needs', lightNeeds(ROAD_KM.edge)],
        [`${machine.short} needs`, timeText(secondsFor(machine, ROAD_KM.edge))],
      ];
    case 'pair':
      return [
        ['The Earth', `${whole(2 * EARTH_KM)} km wide`],
        ['The Moon', `${whole(2 * bodyById('moon')!.radius.mean)} km wide`],
        ['Light needs', lightNeeds(ROAD_KM.moon)],
        [`${machine.short} needs`, timeText(secondsFor(machine, ROAD_KM.moon))],
      ];
  }
  if (seconds < BEATS.go) return [[machine.ofToday ? 'Speed today' : 'Top speed', official]];
  const km = kmDone(seconds);
  const time = secondsFor(machine, km);
  const out = ROAD_KM.moon < km && km <= ROAD_KM.edge;
  // The road starts at the Earth, which is one distance out itself.
  const sunlight = 100 * relativeSunlight(1 + km / AU_KM);
  return [
    ['So far', farText(km)],
    ['Time', timeText(time)],
    timeCompared(time),
    stage.id !== 'all' && ['Radio call home', lightNeeds(km)],
    out && ['Sunlight', `${sunlight < 1 ? sunlight.toPrecision(1) : whole(sunlight)}% of ours`],
  ];
}

/** A trip with one vehicle that shows how large and how empty space is. */
export function TripInspector() {
  const simulation = useLive();
  const { trip } = simulation;
  const { machine, stage, seconds } = trip;
  const { id, title, facts, truly, sources } = machine;
  return (
    <Card title="How big space is" kind={title}>
      <VehiclePicker machine={machine} go={(picked) => tripWith(simulation, picked)} />
      <h3>{stage.name}</h3>
      <p>{tell(machine, stage.id)}</p>
      <FactList facts={liveFacts(simulation)} />
      {seconds >= BEATS.line.to && !isFar(stage.id) && <Road km={trip.km} machine={machine} />}
      <Chapter title="How long to…">
        <MomentList
          moments={GOALS.map((goal) => ({
            id: goal,
            title: format.capitalised(GOAL_NAMES[goal]),
            detail: `${farText(goalKm(goal))}${still(goal)}. Light: ${lightNeeds(goalKm(goal))}`,
            aside: timeText(secondsFor(machine, goalKm(goal))),
            current: goal === stage.id,
            go: () => visitTrip(simulation, goal),
          }))}
        />
      </Chapter>
      <Chapter title="Compared with others">
        <Others simulation={simulation} goal={isGoal(stage.id) ? stage.id : 'moon'} />
      </Chapter>
      <Chapter title="If the Earth were a marble">
        <Marble machine={machine} />
      </Chapter>
      <Chapter id="about" title={`More about ${machine.short}`}>
        <div className="text-facts">
          <Facts key={id} facts={facts} />
        </div>
      </Chapter>
      <Chapter title="Could it really go there?">
        <p>{truly}</p>
        <FactList
          facts={[
            [format.capitalised(speedOf(machine)), format.speed(machine.speed)],
            ['To leave the Earth', format.speed(ESCAPE.earth)],
            ['To leave the Sun', format.speed(ESCAPE.sun)],
          ]}
        />
        <p className="muted">
          The last two are for one push at the start and no air, from the ground and from the
          distance of the Earth. Real craft fly long curves, and let planets throw them on.
        </p>
      </Chapter>
      <Chapter title="What is real here">
        <Real />
        <Sources sources={[...sources, ...TRIP_SOURCES]} />
      </Chapter>
    </Card>
  );
}

function VehiclePicker({ machine, go }: { machine: Machine; go: (id: Machine['id']) => void }) {
  const ofKind = (kind: MachineKind) => machines.filter((one) => one.kind === kind);
  return (
    <label className="vehicle">
      <span>Vehicle</span>
      <select
        value={machine.id}
        onChange={({ target }) => {
          if (isMachine(target.value)) go(target.value);
        }}
      >
        {MACHINE_KINDS.map(({ id, label }) => (
          <optgroup key={id} label={label}>
            {ofKind(id).map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function Others({ simulation, goal }: { simulation: Simulation; goal: GoalId }) {
  const km = goalKm(goal);
  const { trip } = simulation;
  return (
    <>
      <p>
        From the Earth to {GOAL_NAMES[goal]}, {farText(km)}, always at the speed given here
        {still(goal)}:
      </p>
      <MomentList
        moments={[
          {
            ...{ id: 'light', title: 'Light', detail: `${whole(SPEED_OF_LIGHT_KMS)} km/s` },
            aside: lightNeeds(km),
          },
          ...inOrder.map((machine) => ({
            ...{ id: machine.id, title: machine.name, detail: machine.official },
            aside: timeText(secondsFor(machine, km)),
            current: machine.id === trip.machine.id,
            go: () => tripWith(simulation, machine.id),
          })),
        ]}
      />
    </>
  );
}

function Marble({ machine }: { machine: Machine }) {
  return (
    <>
      <p>On that scale, with everything as far apart as on this trip:</p>
      <FactList facts={marbles} />
      <Facts
        title="How fast they would go"
        facts={[
          [machine.short, marblePace(machine)],
          ['Light', marbleLight],
        ]}
      />
      <p>
        To the next star it would still be {EARTHS_TO_STAR.toFixed(1)} times as far as the real
        Earth is wide.
      </p>
    </>
  );
}

const STRIP = { width: 280, height: 44, line: 16 };
/** On the strip, how wide Jupiter would be, in its pixels. */
const JUPITER_WIDE = ((2 * bodyById('jupiter')!.radius.mean) / ROAD_KM.edge) * STRIP.width;
const PLACES = [
  { id: 'earth', name: 'Earth', anchor: 'start' },
  { id: 'jupiter', name: null, anchor: 'middle' },
  { id: 'saturn', name: null, anchor: 'middle' },
  { id: 'uranus', name: null, anchor: 'middle' },
  { id: 'neptune', name: 'Neptune', anchor: 'middle' },
  { id: 'edge', name: 'Edge', anchor: 'end' },
] as const;

/** The whole road from the Earth to the edge of the solar wind, at one scale. */
function Road({ km, machine }: { km: number; machine: Machine }) {
  const x = (at: number): number => (at / ROAD_KM.edge) * STRIP.width;
  const here = x(km);
  return (
    <figure className="trip-road">
      <svg
        viewBox={`-4 0 ${STRIP.width + 8} ${STRIP.height}`}
        role="img"
        aria-label={`The road from the Earth to the edge, at one scale. ${machine.name} has done ${((100 * km) / ROAD_KM.edge).toFixed(1)} percent of it.`}
      >
        <line x1="0" x2={STRIP.width} y1={STRIP.line} y2={STRIP.line} />
        <line className="trip-done" x1="0" x2={here} y1={STRIP.line} y2={STRIP.line} />
        {PLACES.map(({ id, name, anchor }) => (
          <g key={id}>
            <line x1={x(ROAD_KM[id])} x2={x(ROAD_KM[id])} y1={STRIP.line - 5} y2={STRIP.line + 5} />
            {name && (
              <text x={x(ROAD_KM[id])} y={STRIP.line + 20} textAnchor={anchor}>
                {name}
              </text>
            )}
          </g>
        ))}
        <circle cx={here} cy={STRIP.line} r="3.5" />
      </svg>
      <figcaption className="muted">
        The road at one scale. The marks are the four large planets. Jupiter itself would be about{' '}
        {JUPITER_WIDE.toFixed(3)} pixels wide.
      </figcaption>
    </figure>
  );
}

function Real() {
  return (
    <>
      <p>
        Real: the speeds, each as it was published. All sizes and distances. Each planet stays on
        its real orbit, at a distance from the Sun that it really has. The numbers at the top are
        the way so far, divided by the speed.
      </p>
      <p>
        Not real: the planets never line up like this, and no road leads past them. Most vehicles
        hold their top speed only for a short time, and on this trip nothing pulls or brakes. It
        begins {whole(Math.round((ABOVE_EARTH - EARTH_KM) / 100) * 100)} km above the Arctic Circle.
      </p>
      <p>
        The film is slow next to a planet and leaps across the gaps, or it would run for years. The
        edges of the road and the lights on them are only there to show that it moves. The Sun is
        behind the vehicle all the way, so an extra light from the camera shows it.
      </p>
      <p>
        The vehicles are drawn for this app after photographs and published measures. Those that set
        their record in the air or on the ground are shown {whole(LIFTED)} km above that place, to
        have the Earth in the picture. For all of them the speed counts from what it was measured
        from then: the Sun, the Earth, the ground or the air.
      </p>
      <p>
        Beyond the edge, only the distances are real, as they are today. In the time that such a way
        takes, the stars would move on, and the universe would grow.
      </p>
    </>
  );
}
