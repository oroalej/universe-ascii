import { visitMeeting } from '@/app/actions.ts';
import { MEETING_VIEWS } from '@/app/placeViews.ts';
import {
  apartAt,
  closingSpeedAt,
  isOne,
  type Outcome,
  type OutcomeId,
  STAR_COUNT,
  stageAt,
  starFrames,
  sunLikeStars,
} from '@/core/galaxy/meeting.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { sunLife, TODAY } from '@/core/stars/sunLife.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

const SOURCES = [
  'How the orbits are worked out, the odds of 2025, and the “miss”: Sawala et al. 2025, Nature Astronomy, arXiv 2408.00064',
  'Odds of March 2026: Wu et al. 2026, arXiv 2603.22863',
  'Odds of December 2026, and the “merger”: Wu, Zhang & Huang 2026, arXiv 2612.10982, not yet reviewed by other scientists',
  'A different motion of Andromeda: Gaia Collaboration 2026, arXiv 2612.04025',
  'Mergers in simulations of the growing universe: Häkkinen et al. 2026, arXiv 2612.24092, abstract only',
  'What becomes of the Sun, tilt and spin of Andromeda: van der Marel et al. 2012, ApJ 753, 9, arXiv 1205.6865',
  'Black holes in the middle: Schiavi et al. 2020, A&A 642, A30, arXiv 2102.10938',
  'Stars do not collide: NASA 2012, “NASA’s Hubble Shows Milky Way is Destined for Head-On Collision”',
  'Stars of the Milky Way: Bland-Hawthorn & Gerhard 2016, arXiv 1602.07702',
  'Stars of Andromeda: Tamm et al. 2012, arXiv 1208.5712; Courteau et al. 2011, arXiv 1106.3564',
  'Triangulum Galaxy: Corbelli et al. 2014, arXiv 1409.2665. Large Magellanic Cloud: van der Marel et al. 2004, arXiv astro-ph/0404192',
];

/** Years from today to the end of the simulation. */
const LAST_YEARS = starFrames.times[starFrames.times.length - 1] * 1e6;

const far = (kpc: number): string => format.farAway(kpc * KPC_KM);
/** "about 83%" */
const percent = (share: number): string => `about ${Math.round(share * 100)}%`;

function liveFacts(outcome: Outcome, myr: number): Fact[] {
  const closing = closingSpeedAt(outcome.id, myr);
  const sun: Fact = ['The Sun’s own stage', sunLife.stageAt(TODAY + myr * 1e6).name];
  if (isOne(outcome, myr)) return [sun];
  return [
    ['Between the middles', far(apartAt(outcome.id, myr))],
    [closing < 0 ? 'Moving apart at' : 'Closing in at', `${Math.round(Math.abs(closing))} km/s`],
    sun,
  ];
}

/** What makes the one shown here special. */
const CLOSEST: Record<OutcomeId, string> = { merge: 'First pass', miss: 'Closest' };

/** How the Milky Way and the Andromeda Galaxy may meet: what happens now, how likely it is, and what is not known. */
export function MeetingInspector() {
  const simulation = useLive();
  const { outcome, myr } = simulation.meetingTime;
  const stage = stageAt(outcome, myr);
  const { closest } = outcome;
  return (
    <Card
      title="Milky Way meets Andromeda"
      kind={stage.name}
      views={MEETING_VIEWS}
      view={outcome.id}
    >
      <p>{stage.text}</p>
      <FactList facts={liveFacts(outcome, myr)} />
      <Chapter title="How likely is it?">
        <p>
          Nobody can be sure. Andromeda comes towards us at about 110 km/s. What decides is how fast
          it moves to the side, and that is very hard to measure. New measurements have changed the
          answer:
        </p>
        <Facts
          facts={[
            ['Study of 2025', 'about 50%'],
            ['March 2026', '90%'],
            ['December 2026', '94%'],
          ]}
        />
        <p>
          These are the chances that the two become one galaxy within 10 billion years. The last one
          uses the newest data of the Gaia spacecraft and puts the merger 5.1 billion years from
          now. Other scientists have not reviewed it yet. The model of 2025 counts two galaxies as
          one once their middles are within 65,000 light-years, so it takes longer until they really
          are.
        </p>
        <p>
          The question is still open. The Gaia team itself measured a much faster motion to the side
          with the same spacecraft. We put that into our copy of the model, and then the two never
          merge. Another team found in December 2026 that simulations of the whole growing universe
          give more mergers than models like this one.
        </p>
      </Chapter>
      <Chapter title="The Sun and the Earth">
        <p>
          Stars are so far apart that they will hardly ever hit each other. NASA says that the Earth
          and the solar system are in no danger of being destroyed. But the Sun would get a new
          place in the new galaxy.
        </p>
        <p>
          In the merger, the yellow dots are {starFrames.parts.suns} simulated stars that circle the
          Milky Way as the Sun does. Nobody can tell which of them would be the Sun. This is how{' '}
          {sunLikeStars.count} such stars end up {format.longTime(LAST_YEARS)} from now:
        </p>
        <Facts
          facts={[
            ['Further out than today', percent(sunLikeStars.further)],
            ['Beyond 160,000 light-years', percent(sunLikeStars.beyond50)],
            ['Half of them within', far(sunLikeStars.median)],
          ]}
        />
        <p>
          A study of 2012 found about 85% and 10% for the first two. By the time the galaxies meet,
          life on Earth has other troubles: the Sun gets brighter, and in about a billion years the
          oceans start to boil away.
        </p>
      </Chapter>
      <Chapter title="Stages">
        <MomentList
          moments={outcome.stages.map((one) => ({
            id: one.id,
            title: one.name,
            detail: `${format.capitalised(format.longTimeAway(one.start * 1e6))}, for ${format.longTime((one.end - one.start) * 1e6)}`,
            current: one.id === stage.id,
            go: () => visitMeeting(simulation, outcome, one.start),
          }))}
        />
        <Facts
          facts={[
            [CLOSEST[outcome.id], format.longTimeAway(closest.myr * 1e6)],
            ['Middles then apart', far(closest.apart)],
          ]}
        />
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: where the four galaxies are today, how fast they come towards us or move away,
          and how the discs of the Milky Way and Andromeda are tilted. The motion to the side and
          the weight of the galaxies, most of it dark matter, are known less well.
        </p>
        <p>
          Worked out: the paths. We rebuilt the model of the 2025 study, and it gives the published
          odds to within a few percent. “They merge” uses the middle values of the study of December
          2026. “They miss” is one of the possible futures in the 2025 study, close to the average
          of those without a merger.
        </p>
        <p>
          Simulated: the stars of the Milky Way and Andromeda. We let more than half a million
          particles pull on each other and show {format.number(STAR_COUNT)} of them. Each one stands
          for millions of stars.
        </p>
        <p>
          Left out: gas, the birth of new stars and the growth of the universe, which is weak at
          this distance. The two giant black holes are left out as well. One study expects them to
          merge about 17 million years after their galaxies.
        </p>
        <p>
          Examples: the arms, and the stars of the two small galaxies. The colours are chosen to
          tell the galaxies apart: blue for the Milky Way, gold for Andromeda. The small galaxies
          keep their shape here, but in reality they would be torn apart. A galaxy that has been
          swallowed fades from view.
        </p>
        <Sources sources={SOURCES} />
      </Chapter>
    </Card>
  );
}
