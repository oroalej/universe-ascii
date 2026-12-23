import { visitMission } from '@/app/actions.ts';
import { craftDistance, relativeTo, ROCKS } from '@/app/MissionFlight.ts';
import type { MissionTime } from '@/app/MissionTime.ts';
import type { PlaceView } from '@/app/placeViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { groundSpeed } from '@/app/missionAttitude.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { length } from '@/core/math/vec3.ts';
import { type Mission, type MissionId, missions } from '@/core/missions/index.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { missionNotes } from '@/ui/missionNotes.tsx';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

/** Heights above the ground say more than distances from the middle below this many radii. */
const LOW = 4;

/** Missions whose crew counted hours, minutes and seconds all the way. */
const WITH_CREW: ReadonlySet<MissionId> = new Set<MissionId>(['apollo-11', 'artemis-2']);

const pad = (value: number): string => String(value).padStart(2, '0');

/** Time to or since the launch: "102:45:40" for Apollo, as its crew counted it, and days or years for the others. */
function missionTime({ id, launch }: Mission, tdb: number): string {
  const days = Math.abs(tdb - launch);
  if (!WITH_CREW.has(id) && days >= 2) {
    const years = Math.floor(days / 365.25);
    const rest = Math.floor(days - years * 365.25);
    const dayText = `${rest} ${rest === 1 ? 'day' : 'days'}`;
    return years === 0 ? dayText : `${years} ${years === 1 ? 'year' : 'years'}, ${dayText}`;
  }
  const seconds = Math.round(days * SECONDS_PER_DAY);
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

/** Metres close to the ground, and km further up. */
const height = (km: number): string =>
  km < 1 ? `${format.rough(Math.max(0, km) * 1000)} m` : format.distance(km);
const pace = (kmS: number): string =>
  kmS < 1e-6 ? 'Stands still' : kmS < 0.1 ? `${format.number(kmS * 1000)} m/s` : format.speed(kmS);

/** What the craft of the stage is doing right now. */
function liveFacts(simulation: Simulation): Fact[] {
  const { flight, mission, snapshot } = simulation;
  const { story, stage } = mission;
  // Its clock and the planets stand for years that nobody can date yet.
  if (stage.when) return [['When', stage.when], ...(stage.facts ?? [])];
  const start = story.id === 'starship-mars' ? 'departure' : 'launch';
  const time: [string, string] = [
    `${mission.tdb < story.launch ? 'Until' : 'Since'} ${start}`,
    missionTime(story, mission.tdb),
  ];
  const view = flight.whole(stage.craft);
  const body = bodyById(stage.center);
  const own = view?.available && relativeTo(simulation, view, stage.center);
  const earth = view?.available && relativeTo(simulation, view, 'earth');
  if (!view || !body || !own || !earth) return [time];
  const away = length(own.position);
  const place = applyTranspose([0, 0, 0], bodyAxes(body, snapshot.tdb), own.position);
  const radii = semiAxes(body.radius);
  // Along the line to the middle, which is as good as straight down on bodies that are nearly round.
  const above = away * (1 - 1 / Math.hypot(...place.map((value, i) => value / radii[i])));
  const low = !body.appearance.shape && above < LOW * body.radius.mean;
  const name = body.id === 'sun' ? 'the Sun' : body.name;
  const speed = low
    ? length(groundSpeed(body.id, snapshot.tdb, own.position, own.velocity))
    : length(own.velocity);
  const home = length(earth.position);
  const partner = flight.list.find(
    (other) =>
      other !== view &&
      other.available &&
      !ROCKS.has(other.look) &&
      craftDistance(other, view) > 0.001,
  );
  return [
    time,
    low ? [`Above ${name}`, height(above)] : [`From ${name}`, format.distance(away)],
    [low ? 'Speed over the ground' : `Speed around ${name}`, pace(speed)],
    body.id !== 'earth' && ['Signal to Earth takes', format.lightTime(home)],
    partner !== undefined && [`To ${partner.name}`, height(craftDistance(partner, view))],
  ];
}

/** When a stage begins. The bases grow over years that nobody can date yet. */
export const stageDate = (story: Mission, i: number): string =>
  story.stages[i].when ?? format.date(i === 0 ? story.launch : story.stages[i].start);

/** For the slider: the date, or the years that a stage stands for. */
export const missionMoment = ({ stage, tdb }: MissionTime): string =>
  stage.when ?? format.date(tdb);

/** A button for each mission that can be replayed, and for each one that is still to come. */
const MISSIONS: readonly PlaceView[] = missions.map((story) => ({
  id: story.id,
  label: story.name,
  group: story.planned ? 'Upcoming: planned, not flown yet' : 'Flown',
  go: (simulation) => visitMission(simulation, story),
}));

/** The replay of a space mission: what happens now, its stages, its craft, and what is known. */
export function MissionInspector() {
  const simulation = useLive();
  const { mission } = simulation;
  const { story, stage } = mission;
  const notes = missionNotes[story.id];
  return (
    <Card
      title={story.title}
      kind={stage.name}
      notice={
        story.planned && (
          <>
            <strong>Upcoming, not flown yet.</strong> {story.planned.hoped} The dates, the paths and
            the look of the base here are examples, after the plans of {story.planned.asOf}.
          </>
        )
      }
      views={MISSIONS}
      view={story.id}
    >
      <p>{stage.text}</p>
      <KeyFacts facts={liveFacts(simulation)} />
      <Chapter title={story.planned ? 'Stages, with example dates' : 'Stages'}>
        <MomentList
          moments={story.stages.map((one, i) => ({
            id: one.id,
            title: one.name,
            detail: stageDate(story, i),
            current: one.id === stage.id,
            go: () => visitMission(simulation, story, one.id),
          }))}
        />
      </Chapter>
      <Chapter title="The spacecraft">
        {notes.craft.map(({ name, text, facts }) => (
          <section key={name}>
            <h4>{name}</h4>
            <p>{text}</p>
            <FactList facts={facts} />
          </section>
        ))}
      </Chapter>
      <Chapter title={story.planned ? 'What is known, and what is not' : 'What is real here'}>
        {notes.real}
        <Sources sources={notes.sources} />
      </Chapter>
    </Card>
  );
}
