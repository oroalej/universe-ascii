import { visitFlyby } from '@/app/actions.ts';
import { currentSolarDay } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { type Flyby, flybysOf } from '@/core/bodies/stories/flybys.ts';
import { bodyNotes } from '@/core/bodies/stories/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import { distance } from '@/core/math/vec3.ts';
import { surfaceGravity } from '@/core/physics/properties.ts';
import { useSettings } from '@/state/settings.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';

/** A flyby counts as in view for this many days before and after. */
const FLYBY_DAYS = 3;
const isNear = ({ tdb }: Flyby, now: number): boolean => Math.abs(tdb - now) < FLYBY_DAYS;

/** Whether this is a probe that is just passing something. */
export const flybyInView = ({ snapshot }: Simulation, { id }: BodyDefinition): boolean =>
  flybysOf(id).some((flyby) => flyby.probe === id && isNear(flyby, snapshot.tdb));

/** What a body is known for, who found it, and what has been there. */
export function StorySections({
  simulation,
  body,
}: {
  simulation: Simulation;
  body: BodyDefinition;
}) {
  const notes = bodyNotes[body.id];
  if (!notes) return null;
  const { found, named, visits = [], stories, pages, others = [] } = notes;
  const flybys = flybysOf(body.id);
  const sources = [
    ...pages.map((page) => `Wikipedia, “${page}”, read in December 2026`),
    ...others,
    ...(flybys.length > 0
      ? ['Distances and times of the flybys: NASA, as given on the Wikipedia pages of the probes']
      : []),
  ];
  const origin: Fact[] = [
    found !== undefined && ['Found', found],
    named !== undefined && ['Name', named],
  ];
  const isCraft = body.spacecraft !== undefined;
  return (
    <>
      <Chapter id="stories" title="Stories">
        {stories.map(([title, text]) => (
          <section key={title}>
            <h4>{title}</h4>
            <p>{text}</p>
          </section>
        ))}
        {isCraft && named && <p className="muted">Name: {named}.</p>}
        <Sources sources={sources} />
      </Chapter>
      {!isCraft && (found ?? named ?? visits.length + flybys.length > 0) && (
        <Chapter
          id="visits"
          title={visits.length + flybys.length > 0 ? 'Discovery and visitors' : 'Discovery'}
        >
          <TextFacts facts={origin} />
          <TextFacts title="Sent there" facts={visits} />
          <FlybyList simulation={simulation} body={body} flybys={flybys} />
        </Chapter>
      )}
      {isCraft && flybys.length > 0 && (
        <Chapter id="visits" title="Flybys">
          <FlybyList simulation={simulation} body={body} flybys={flybys} />
        </Chapter>
      )}
    </>
  );
}

/** Like a list of facts, for values that are sentences. */
function TextFacts({ title, facts }: { title?: string; facts: readonly Fact[] }) {
  return (
    <div className="text-facts">
      <Facts title={title} facts={facts} />
    </div>
  );
}

function FlybyList({
  simulation,
  body,
  flybys,
}: {
  simulation: Simulation;
  body: BodyDefinition;
  flybys: readonly Flyby[];
}) {
  const focusId = useSettings((state) => state.focusId);
  if (flybys.length === 0) return null;
  return (
    <section>
      <h4>Ride along on the real path</h4>
      <MomentList
        moments={flybys.map((flyby) => {
          const { id, probe, tdb, km, what } = flyby;
          const other = bodyById(probe === body.id ? flyby.body : probe);
          return {
            id,
            title: `${other?.name}, ${format.date(tdb)}`,
            detail: `${what} ${format.large(km)} km from the centre.`,
            current: focusId === probe && isNear(flyby, simulation.snapshot.tdb),
            go: () => visitFlyby(simulation, flyby),
          };
        })}
      />
    </section>
  );
}

/** Kilograms, in the examples of what someone would weigh. */
const VISITOR = 70;
/** Smaller bodies are too far from a ball for a comparison of widths to say much. */
const ROUND = 100;

function weight(kg: number): string {
  if (kg >= 0.95) return `${format.rough(kg)} kg`;
  const grams = kg * 1000;
  return grams < 1 ? 'less than 1 g' : `${format.rough(grams)} g`;
}

/** "11 × the Earth’s" or "38% of the Earth’s" */
function ratio(value: number, whose: string): string {
  return value >= 1
    ? `${format.rough(value)} × ${whose}`
    : `${format.rough(value * 100)}% of ${whose}`;
}

/** Size, weight, days and the sky, measured by what people know. */
export function homeFacts(simulation: Simulation, body: BodyDefinition): Fact[] {
  const { snapshot } = simulation;
  const earth = bodyById('earth');
  const moon = bodyById('moon');
  const own = snapshot.get(body.id);
  const sun = snapshot.get('sun');
  if (!earth?.gm || !moon || !own || !sun || body.id === 'earth') return [];
  const { id, gm, radius, parent, kind } = body;
  const big = id === 'sun' || kind === 'planet';
  const standard = big ? earth : moon;
  const gravity = gm && surfaceGravity(gm, radius.mean);
  const usual = surfaceGravity(earth.gm, earth.radius.mean);
  const day = id === 'sun' ? null : currentSolarDay(simulation, body);
  const planet = kind === 'moon' && parent ? bodyById(parent) : undefined;
  const center = planet && snapshot.get(planet.id);
  // How wide the Moon is in our sky, at its mean distance.
  const usualMoon = moon.radius.mean / MOON_DISTANCE_KM;
  return [
    id !== 'moon' &&
      radius.mean > ROUND && [
        'Width',
        ratio(radius.mean / standard.radius.mean, big ? 'the Earth’s' : 'our Moon’s'),
      ],
    id === 'moon' && ['Width', ratio(radius.mean / earth.radius.mean, 'the Earth’s')],
    gravity !== null && [`${VISITOR} kg feel like`, weight((VISITOR * gravity) / usual)],
    day !== null && ['Sunrise to sunrise', format.duration(day)],
    id !== 'sun' &&
      id !== 'moon' && [
        'Sun in its sky',
        ratio(AU_KM / distance(own.position, sun.position), 'its width here'),
      ],
    planet !== undefined &&
      center !== undefined && [
        `${planet.name} in its sky`,
        ratio(
          planet.radius.mean / distance(own.position, center.position) / usualMoon,
          'our Moon’s width',
        ),
      ],
  ];
}

/** Mean distance of the Moon from the Earth: NASA NSSDCA, Moon fact sheet. */
const MOON_DISTANCE_KM = 384_400;
