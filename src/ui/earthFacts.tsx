import { visitEarthPast, visitEarthYear, visitLife } from '@/app/actions.ts';
import type { EarthTime } from '@/app/EarthTime.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import {
  carbonAt,
  dayAt,
  oxygenAt,
  temperatureAt,
  temperatureRecord,
} from '@/core/earth/climate.ts';
import { type EarthEvent, earthEventAt, earthEvents, extinctions } from '@/core/earth/events.ts';
import { DAY, FIRST_DAYS, HOUR, IMPACT, IMPACTOR, inYears } from '@/core/earth/impact.ts';
import { lookAt } from '@/core/earth/look.ts';
import { mapsAt, earthMaps, OLDEST_MAP } from '@/core/earth/maps.ts';
import { TODAY, sunLife } from '@/core/stars/sunLife.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

/** Within so many years of the impact, time is told from there. */
const AFTERWARDS = 5000;

const small = (seconds: number): string => {
  const size = Math.abs(seconds);
  if (size < 90) return `${Math.round(size)} seconds`;
  if (size < 1.95 * HOUR) return `${Math.round(size / 60)} minutes`;
  if (size < 1.95 * DAY) return `${format.rough(size / HOUR)} hours`;
  return format.longTime(inYears(size));
};

/** When it is: "4.4 billion years ago", "3 minutes after the impact", "today". */
export function earthMoment({
  moment,
  sinceImpact,
}: Pick<EarthTime, 'moment' | 'sinceImpact'>): string {
  if (sinceImpact > -FIRST_DAYS.approach - 1 && inYears(sinceImpact) < AFTERWARDS) {
    if (Math.abs(sinceImpact) < 0.5) return 'the impact, 66 million years ago';
    return `${small(sinceImpact)} ${sinceImpact < 0 ? 'before' : 'after'} the impact`;
  }
  return moment > -1 ? 'today' : `${format.longTime(moment)} ago`;
}

/** Of an event, whose moment is only known in years. */
const eventMoment = ({ at }: EarthEvent): string =>
  at > -20 ? 'today' : earthMoment({ moment: at, sinceImpact: (at - IMPACT) * 365.25 * DAY });

const brightness = (moment: number): string => {
  const share = sunLife.stateAt(TODAY + moment).light;
  return share > 0.995 ? 'as today' : `${Math.round(share * 100)}% of today`;
};

function facts({ moment, sinceImpact }: EarthTime): Fact[] {
  const temperature = temperatureAt(moment);
  const { radius } = lookAt(moment, sinceImpact);
  const sunExists = TODAY + moment > 0;
  const map = moment > -OLDEST_MAP * 1e6 ? earthMaps[mapsAt(moment).to].age : null;
  return [
    radius < 0.985 && ['Width', `${format.rough(2 * radius * 6371)} km`],
    temperature !== null && ['Mean temperature', `about ${Math.round(temperature)} °C`],
    oxygenAt(moment) !== null && ['Oxygen', oxygenAt(moment)!],
    carbonAt(moment) !== null && ['Carbon dioxide', carbonAt(moment)!],
    moment > -4490e6 && [
      'One day',
      moment < -4300e6 ? 'under 10 hours' : `about ${format.rough(dayAt(moment))} hours`,
    ],
    sunExists && ['Sunlight', brightness(moment)],
    [
      'Map',
      map === null ? 'none: made up' : map > 540 ? 'where the land was' : 'height of the ground',
    ],
  ];
}

const CHART = { width: 320, height: 128, top: 8, base: 108, from: -540e6, low: 0, high: 36 };
const across = (moment: number): number => (1 - moment / CHART.from) * CHART.width;
const upTo = (degrees: number): number =>
  CHART.base - ((degrees - CHART.low) / (CHART.high - CHART.low)) * (CHART.base - CHART.top);
const WARMTH = [...temperatureRecord]
  .sort(([a], [b]) => a - b)
  .map(([moment, mean]) => `${across(moment).toFixed(1)},${upTo(mean).toFixed(1)}`)
  .join(' ');

/** Mean temperatures since the first animals, with the five great extinctions. */
function TemperatureChart() {
  const { earth } = useLive();
  const now = across(earth.moment);
  return (
    <>
      <svg
        className="wave-chart tide-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="Mean temperature of the Earth over 540 million years: between 8 and 33 degrees, with cold spells 445 and 300 million years ago and today, and peaks 250 and 90 million years ago."
      >
        <line x1="0" x2={CHART.width} y1={CHART.base} y2={CHART.base} />
        {extinctions.map(({ at, name }) => (
          <line
            key={name}
            className="tide-limit"
            x1={across(at)}
            x2={across(at)}
            y1={CHART.top}
            y2={CHART.base}
          />
        ))}
        <polyline points={WARMTH} />
        {[10, 20, 30].map((degrees) => (
          <text key={degrees} x="0" y={upTo(degrees) + 4}>
            {degrees}°
          </text>
        ))}
        {now >= 0 && <line className="wave-now" x1={now} x2={now} y1={CHART.top} y2={CHART.base} />}
        {[500, 400, 300, 200, 100].map((age) => (
          <text key={age} x={across(-age * 1e6)} y={CHART.base + 14} textAnchor="middle">
            {age}
          </text>
        ))}
        <text x={CHART.width} y={CHART.base + 14} textAnchor="end">
          today
        </text>
      </svg>
      <p className="muted">
        Mean temperature in °C, by millions of years ago, from Scotese et al. 2021. The dashed lines
        are the five great extinctions. Another study, Judd et al. 2024, finds 11 to 36 °C over the
        same time, so take single values with care.
      </p>
    </>
  );
}

/** What is known about the Earth of the past, and what is a model or a sketch. */
export function EarthInspector() {
  const simulation = useSimulation();
  const { earth } = useLive();
  const { story, seconds, moment } = earth;
  const stage = story.stageAt(seconds);
  const now = earthEventAt(moment);
  return (
    <Card title={story.title} kind="4,567 million years, seen from space">
      <h3>{stage.name}</h3>
      <p>{stage.text}</p>
      <FactList facts={facts(earth)} />
      <Chapter title="Step by step">
        <MomentList
          moments={earthEvents.map((event) => ({
            id: `${event.at}`,
            title: event.title,
            detail: `${format.capitalised(eventMoment(event))}. ${event.text}`,
            current: event === now,
            go: () => visitEarthYear(simulation, event.at),
          }))}
        />
      </Chapter>
      <Chapter title="Temperature">
        <TemperatureChart />
      </Chapter>
      <Chapter title="Five great extinctions">
        <MomentList
          moments={extinctions.map(({ at, name, lost, why }) => ({
            id: name,
            title: name,
            aside: `${Math.round(lost * 100)}% lost`,
            detail: `${format.capitalised(format.longTime(at))} ago: ${why}`,
            go: () => visitEarthYear(simulation, at),
          }))}
        />
        <p className="muted">
          Share of all species, by Barnosky et al. 2011. Such numbers are estimates: another study
          finds 81% in the sea for the end of the Permian. What caused each of them is still
          studied, and often it was more than one thing.
        </p>
      </Chapter>
      <Chapter title="Stages">
        <MomentList
          moments={story.stages.map(({ id, name, start }, i) => ({
            id,
            title: name,
            detail:
              id === 'impact' || id === 'dark-years'
                ? '66 million years ago'
                : `From ${format.longTime(start)} ago`,
            current: id === stage.id,
            go: () => visitEarthPast(simulation, story.stageStarts[i]),
          }))}
        />
      </Chapter>
      <Chapter title="What comes next">
        <p>
          The Sun grows brighter by about a tenth in a billion years. How that ends for the Earth is
          told in the life of the Sun.
        </p>
        <button type="button" className="button" onClick={() => visitLife(simulation, sunLife)}>
          Life of a star
        </button>
      </Chapter>
      <Chapter title="What is real here">
        <p>
          <strong>The last 540 million years:</strong> published maps, one for every five million
          years. They give the height of the ground and the depth of the sea, and a model of the
          plates says how the land moves from one map to the next. The older a map is, the less sure
          it is: no sea floor is left from before about 200 million years ago. The maps are smooth,
          so ridges, small bays and river valleys are added by computation. They show what such land
          looks like, not where each valley lay.
        </p>
        <p>
          <strong>1.8 billion to 540 million years ago:</strong> where the continents were follows
          from published models, too. Coasts, mountains and heights are made up before 690 million
          years ago, and rough after that. The story changes from one model to the other below the
          ice of the first snowball. How far east or west a continent lay is not known for such
          times, so the older model was turned to fit.
        </p>
        <p>
          <strong>Before that:</strong> nobody has a map. The islands and all coasts are made up,
          and so is where the large bodies hit.
        </p>
        <p>
          <strong>Climate:</strong> rain and warmth since 540 million years ago come from a
          published climate model, one run for every ten million years. Deserts, steppes, forests
          and the size of the rivers follow from them. The model tends to give the tropics two belts
          of rain instead of one, and today’s rivers come out too large in some places. The ice
          sheets of the last 80,000 years, and the lakes along their edge, are computed. Those of
          earlier ice ages are drawn like them. Older ice follows a painted atlas. Before 700,000
          years ago, single ice ages are not shown.
        </p>
        <p>
          <strong>Snowball Earth:</strong> near the equator more ice turns to vapour than falls as
          snow. In models this leaves bare, bluish ice there, dark with dust and ash, and dry land.
          The lines between them are sketched.
        </p>
        <p>
          <strong>The impact:</strong> the asteroid and the way the rock flies that it throws up
          follow published numbers. When the wave gets where is computed here from the depth of the
          sea of that time, and fits the published computation in the first hour, after four and
          after 24. How high it was at each place is not shown: many coasts lay sheltered from it.
          It is drawn on top of the dust, or it would be hidden. The shape of the asteroid and its
          craters are an example: nobody has seen it. Its trail, the flash, fire, smoke, dust and
          the glow of the sky are sketches of what the studies describe.
        </p>
        <p>
          <strong>Sketches:</strong> steam, haze, lava and the colours of the first seas. The clouds
          are those of today from satellites, moved by the winds and thicker where the model has
          rain. Lava is drawn over the area that it covered, but not in its exact shape. Between the
          first rocks far more was going on than can be shown: a few large crashes stand for all of
          them.
        </p>
        <p>
          <strong>Shown slower or not at all:</strong> the Earth turned once in 9 to 24 hours, which
          would be a blur here. Instead it turns so that you see the side where something happens.
          What took a blink, like the return of the ice, is spread over some seconds, a little
          before and after its date. The impacts of the first billions of years and the Gaskiers ice
          age are held for longer than they lasted. The Moon is left out: its birth has a story of
          its own, "Story of the Moon". The stars behind are those of today.
        </p>
      </Chapter>
      <Sources
        sources={[
          'Heights, coasts and plates since 540 million years ago: Scotese & Wright 2018, PaleoDEM Resource, and PALEOMAP PaleoAtlas, CC BY 4.0',
          'Plates back to 1.8 billion years ago: Cao et al. 2024, Geoscience Frontiers 15, 101922, CC BY 4.0',
          'Temperatures: Scotese et al. 2021, Earth-Science Reviews 215, 103503, CC BY 4.0',
          'Rain and warmth on the maps: Li et al. 2022, Scientific Data 9, 371, CC BY 4.0. Deserts and forests by the limits of Köppen: Peel et al. 2007, Hydrology and Earth System Sciences 11, 1633. Rivers: Budyko 1974, Climate and Life',
          'Ice of the last 80,000 years: PaleoMIST 1.0, Gowan et al. 2021, Nature Communications 12, 1199, CC BY 4.0',
          `The impact: ${IMPACTOR.width} km at ${IMPACTOR.speed} km/s, Range et al. 2022, AGU Advances 3, e2021AV000627; Collins et al. 2020, Nature Communications 11, 1480. Cold: Brugger et al. 2017, Geophysical Research Letters 44, 419`,
          'Snowball Earth: Hoffman et al. 2017, Science Advances 3, e1600983',
          'Length of the day: Wu et al. 2023, Science Advances 9, eadd2499; Lantink et al. 2022, PNAS 119, e2117146119',
          'Oxygen: Poulton et al. 2021, Nature 592, 232; Mills et al. 2023, Annual Review of Earth and Planetary Sciences 51, 253',
          'Carbon dioxide: Lüthi et al. 2008, Nature 453, 379; Hoffman et al. 2017, Science Advances 3, e1600983',
          `This step: ${now.source}`,
        ]}
      />
    </Card>
  );
}
