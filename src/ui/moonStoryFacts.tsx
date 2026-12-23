import { visitMoonStory } from '@/app/actions.ts';
import { MOLTEN } from '@/app/moonStory.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { basins } from '@/core/moon/basins.ts';
import {
  daysPerYear,
  driftAt,
  EARTH_RADIUS,
  moonAt,
  monthAt,
  tideStrength,
  widthInSky,
} from '@/core/moon/drift.ts';
import { evidence, TABLE_RADIUS } from '@/core/moon/evidence.ts';
import { agoAt, birth, daysAt, moonStory } from '@/core/moon/story.ts';
import { useSettings } from '@/state/settings.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { MoonDriftChart } from '@/ui/MoonDriftChart.tsx';
import { useLive } from '@/ui/useLive.ts';

/** Up to here time is counted from the collision, years. */
const EARLY = 30e6;
/** Half a minute, in days. */
const A_MOMENT = 0.5 / 1440;

/** When it is: "3.2 hours after the collision", "3.85 billion years ago", "in 300 million years". */
export function moonMoment(days: number): string {
  if (Math.abs(days) < A_MOMENT) return 'the two planets touch';
  const years = days / DAYS_PER_JULIAN_YEAR;
  if (years < EARLY)
    return `${format.longTime(years)} ${days < 0 ? 'before' : 'after'} the collision`;
  return format.longTimeAway(-agoAt(days));
}

const percent = (share: number): string => `${Math.round(share * 100)}%`;
/** Width of the Moon in the sky today, degrees. */
const WIDTH_TODAY = widthInSky(moonAt(0).distance);

function times(value: number): string {
  if (value > 0.95 && value < 1.05) return 'as today';
  return value < 1
    ? `${percent(value)} of today`
    : `${value < 10 ? value.toFixed(1) : format.rough(value)} times today`;
}

function collisionFacts(hours: number): Fact[] {
  return [
    ['Theia', '13% of the mass of the Earth, about as heavy as Mars'],
    ['Speed at contact', 'about 9 km/s'],
    ['Temperature', 'rock at 2,000 to 10,000 K'],
    hours > 9 && ['Left in orbit', `${birth.orbiting.toFixed(1)} Moons of rock`],
    hours > 9 && ['Lost to space', `${birth.lost.toFixed(1)} Moons`],
  ];
}

function driftFacts(days: number): Fact[] {
  const ago = agoAt(days);
  const { distance, day } = moonAt(ago);
  const away = driftAt(ago);
  return [
    ['Distance of the Moon', `${(1000 * Math.round(distance / 1000)).toLocaleString('en-US')} km`],
    ['A day', `${day.toFixed(1)} hours`],
    ['Days in a year', `${Math.round(daysPerYear(day))}`],
    ['Width in the sky', times(widthInSky(distance) / WIDTH_TODAY)],
    ['Once around the Earth', `${monthAt(distance).toFixed(1)} days`],
    ['Pull of its tides', times(tideStrength(distance))],
    [
      'Moves away by',
      away > 100 ? `${format.rough(away / 100)} m a year` : `${away.toFixed(1)} cm a year`,
    ],
    ['In radii of the Earth', (distance / EARTH_RADIUS).toFixed(1)],
  ];
}

const agoText = (ago: number): string => `${format.longTime(ago)} ago`;
const go = (ago: number) => moonStory.secondsAt(daysAt(ago));

const SOURCES = [
  'The collision as computed here: angle and speed as in Canup 2004, Icarus 168, 433; masses as in Kegerreis et al. 2022',
  'A Moon that forms within hours: Kegerreis et al. 2022, ApJL 937, L40',
  'Rock under a blow: Tillotson equation with the numbers in Reinhardt & Stadel 2017, MNRAS 467, 4252',
  'Where Theia came from: Hopp et al. 2025, Science 390',
  'Gathering within about a month: Kokubo, Ida & Makino 2000, Icarus 148, 419; about 100 years: Salmon & Canup 2012, ApJ 760, 83',
  'Age, magma ocean and crust: Maurice et al. 2020, Science Advances 6, eaba8949',
  'An older Moon that melted again: Nimmo, Kleine & Morbidelli 2024, Nature 636, 598',
  'The Earth after the collision: Zahnle et al. 2007, Space Science Reviews 129, 35',
  'Distance, day and tilt, and what old rocks say: Farhat et al. 2022, A&A 665, L1',
  'Drift today, by laser: Williams & Boggs 2016, Celest. Mech. Dyn. Astron. 126, 89',
  'Basins: Neumann et al. 2015, Science Advances 1, e1500852; order: Fassett et al. 2012, J. Geophys. Res. 117, E00H06',
  'Age of South Pole-Aitken: Su et al., told by Xu & Chen 2025, National Science Review 12, nwaf164',
  'Ages of the lava: Hiesinger et al. 2011, GSA Special Paper 477, 1',
  'Last total eclipses: Meeus, More Mathematical Astronomy Morsels, as told by Sky & Telescope',
  'Shells: Winter et al. 2020, Paleoceanogr. Paleoclimatol. 35; corals: Wells 1963, Nature 197, 948',
  'Maps: NASA SVS CGI Moon Kit; Blue Marble, NASA Earth Observatory',
];

/** What happens to the Moon in the story, how it is known, and what is computed or a sketch. */
export function MoonStoryInspector() {
  const simulation = useLive();
  const { moment, seconds } = simulation.moonTime;
  const stage = moonStory.stageAt(moment);
  return (
    <Card title="Story of the Moon" kind="From a collision to its last total eclipse">
      <h3>{stage.name}</h3>
      <p>{stage.text}</p>
      {seconds < MOLTEN ? (
        <>
          <FactList facts={collisionFacts(moment * 24)} />
          <OriginSwitch />
        </>
      ) : (
        <KeyFacts facts={driftFacts(moment)} />
      )}
      <Chapter title="Distance and day">
        <MoonDriftChart ago={agoAt(moment)} />
      </Chapter>
      <Chapter title="Stages">
        <MomentList
          moments={moonStory.stages.map((one, i) => ({
            id: one.id,
            title: one.name,
            detail: format.capitalised(moonMoment(one.start)),
            current: one.id === stage.id,
            go: () => visitMoonStory(simulation, moonStory.stageStarts[i]),
          }))}
        />
      </Chapter>
      <Chapter title="What old rocks say">
        <p>
          Tides lay down thin layers of sand and mud, thicker when the Sun and the Moon pull
          together. The slow wobble of the Earth’s axis changes the climate, which leaves its own
          rhythm. Both depend on how far the Moon is.
        </p>
        <MomentList
          moments={[...evidence].reverse().map(({ id, name, ago, away, day, kind }) => ({
            id,
            title: name,
            detail: `${format.capitalised(agoText(ago))}, from ${kind === 'tides' ? 'layers of the tides' : 'the wobble of the axis'}: ${Math.round((away[0] * TABLE_RADIUS) / 1000)} thousand km, a day of ${day[0]} ± ${day[1]} hours`,
            current: false,
            go: () => visitMoonStory(simulation, go(ago)),
          }))}
        />
        <p>
          Corals count too. In 1963 John Wells found about 400 daily lines per year in corals of the
          Devonian, some 380 million years old. A shell from the time of the dinosaurs, 70 million
          years old, has 372.
        </p>
      </Chapter>
      <Chapter title="Large impacts">
        <MomentList
          moments={basins.map(({ name, width, ago, dated }) => ({
            id: name,
            title: name,
            detail: `${format.magnitude(width)} km wide, ${dated ? `about ${agoText(ago)}` : 'date not known, only its place in the order'}`,
            current: false,
            go: () => visitMoonStory(simulation, go(ago) - 1),
          }))}
        />
      </Chapter>
      <Chapter title="What is real here">
        <p>
          Measured: the drift of today, the layers in old rocks, the map of the Moon, where its
          basins are and how large. Ages come from rocks that astronauts and probes brought back,
          and from counting craters.
        </p>
        <p>
          Computed: the collision, as {format.magnitude(birth.pieces)} pieces of rock and iron that
          press on each other and pull on each other, for {Math.round(birth.end)} hours. Then the
          debris as solid balls until one Moon was left, after {Math.round(birth.gathered / 24)}{' '}
          days. The way it goes depends on small details. In eight tries, the largest moon had 32%
          to 95% of the mass of the real one. This is the closest of them, with{' '}
          {percent(birth.moon.mass)}.
        </p>
        <p>
          Not settled: whether it was one collision like this. In most computations the Moon is
          mostly made of Theia, as here, yet rocks of the Moon and the Earth have nearly the same
          mix of oxygen. A faster spin, a hotter Earth, or a Theia from next door have been
          proposed. The date is argued about too: from 4.53 to 4.35 billion years ago.
        </p>
        <p>
          Also a computation: the distance and the day in the past, by Farhat and others. Their
          result fits most of the old rocks. The first million years, and the future, are simpler
          sums of our own. The future one keeps the drift of today.
        </p>
        <p>
          A sketch: how both planets looked, cracks and crust on the melt, the drops of the spray,
          the vapour, dust and arms of the disc, the first seas and lands, and each rock that hits
          the Moon with what it throws up. The computed pieces are drawn as one flowing surface.
          Basins without a date are spread evenly between those that have one. The lava comes in the
          order of its measured ages, with the borders of today’s dark seas.
        </p>
        <p>
          Shown slower: laps of the Moon and turns of the Earth, which would be a blur. The Earth is
          slowed by the same factor all the way, so its days do get longer before your eyes. The
          bulge of the seas is drawn about ten million times too high. Time slows down where a lot
          happens. The time bar says how fast it goes.
        </p>
        <Sources sources={SOURCES} />
      </Chapter>
    </Card>
  );
}

function OriginSwitch() {
  const { origins, setOrigins } = useSettings();
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          checked={origins}
          onChange={(event) => setOrigins(event.target.checked)}
        />
        <span className="mark" aria-hidden="true" />
        Colour by origin
      </label>
      {origins && (
        <p className="muted">Orange was part of the Earth and blue was Theia. Iron is paler.</p>
      )}
    </>
  );
}
