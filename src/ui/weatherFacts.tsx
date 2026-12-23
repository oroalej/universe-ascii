import type { ComponentType } from 'react';
import { visitWeather } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { dayBlur, sunOverNorthPole, weatherOf } from '@/app/weather.ts';
import {
  RED_SPOT_RECORD,
  RED_SPOT_TURN_DAYS,
  redSpotPlace,
  redSpotSize,
  redSpotSystem2,
} from '@/core/weather/greatRedSpot.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG } from '@/core/constants.ts';
import { rotationPeriodDays } from '@/core/physics/spin.ts';
import { marsDustAt } from '@/core/weather/marsDust.ts';
import { marsSolarLongitude, marsYear } from '@/core/weather/marsSeason.ts';
import { globalStorms } from '@/core/weather/marsStorms.ts';
import { HEXAGON_FOUND, HEXAGON_WIDTH_KM, polarWind } from '@/core/weather/saturnHexagon.ts';
import { Chapter } from '@/ui/Card.tsx';
import { useSettings } from '@/state/settings.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';

interface Storms {
  title: string;
  Content: ComponentType<{ simulation: Simulation }>;
}
const STORMS: Record<string, Storms | undefined> = {
  jupiter: { title: 'Great Red Spot', Content: RedSpot },
  saturn: { title: 'Hexagon storm', Content: Hexagon },
  mars: { title: 'Dust storms', Content: Dust },
};

/** The storms of Jupiter, Saturn and Mars on the date of the clock. */
export function WeatherSection({ simulation, id }: { simulation: Simulation; id: string }) {
  if (Number.isNaN(simulation.snapshot.tdb)) return null;
  const storms = STORMS[id];
  if (!storms) return null;
  const { title, Content } = storms;
  return (
    <Chapter id="weather" title={title}>
      <Content simulation={simulation} />
      <DaylightNote simulation={simulation} id={id} />
    </Chapter>
  );
}

function DaylightNote({ simulation, id }: { simulation: Simulation; id: string }) {
  const rotation = bodyById(id)?.rotation;
  if (!rotation || dayBlur(simulation, id) < 0.5) return null;
  const hours = format.rough(rotationPeriodDays(rotation) * 24);
  return (
    <p>
      A day takes {hours} hours here, which is too fast to watch at this speed. The camera turns
      with the planet, and the light is the average of a whole day.
    </p>
  );
}

function RedSpot({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  const { length } = redSpotSize(tdb);
  const { equatorial, polar } = bodyById('jupiter')!.radius;
  const place = redSpotPlace(tdb);
  const lat = place.lat * DEG;
  // Radius of the circle of latitude it sits on.
  const around =
    (equatorial * polar * Math.cos(lat)) /
    Math.hypot(polar * Math.cos(lat), equatorial * Math.sin(lat));
  const west = (degrees: number) => `${Math.round(((degrees % 360) + 360) % 360)}° W`;
  const perYear = redSpotSystem2(tdb + 183) - redSpotSystem2(tdb - 183);
  const facts: Fact[] = [
    ['Length', `${format.rough(length * DEG * around)} km`],
    ['System II longitude', west(redSpotSystem2(tdb))],
    ['System III longitude', west(-place.lon)],
    ['Drift', `${Math.round(Math.abs(perYear))}° ${perYear > 0 ? 'west' : 'east'} per year`],
    ['Turns once in', `${RED_SPOT_TURN_DAYS.toFixed(1)} days`],
  ];
  return (
    <>
      <Facts facts={facts} />
      <p>
        {tdb < RED_SPOT_RECORD.start
          ? 'The record of this spot starts in 1831, so its place here is a guess.'
          : tdb > RED_SPOT_RECORD.end
            ? 'Its place is worked out from the last measurement, in June 2026, and its usual drift. Each year ahead makes that less certain.'
            : 'Its place is the measured one for this date. Observers have followed it since 1831.'}{' '}
        It is a storm that has been shrinking for over a century: in 1879 it was 39,000 km long,
        three times the width of the Earth. How fast it turns follows from winds measured in 2020.
      </p>
      <p>
        The belts stream at the wind speeds that Cassini measured in December 2000, and the picture
        is from the same month. Single clouds come and go here, and are not those of this date.
      </p>
    </>
  );
}

function Hexagon({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  const height = sunOverNorthPole(simulation);
  const facts: Fact[] = [
    ['Width', `${format.rough(HEXAGON_WIDTH_KM)} km`],
    ['Wind along it', `${format.rough(polarWind(75.5))} m/s`],
    ['Wind at the pole', `${format.rough(polarWind(88.3))} m/s`],
    height !== null && [
      'Sun at the pole',
      height > 0 ? `${height.toFixed(1)}° high` : `${(-height).toFixed(1)}° below the horizon`,
    ],
  ];
  return (
    <>
      <Facts facts={facts} />
      <p>
        {height !== null &&
          height <= 0 &&
          'The north pole is in its long winter night now, so the hexagon is dark. '}
        A jet stream around the north pole has six nearly straight sides, each a little longer than
        the Earth is wide. It turns with the planet, while the clouds race along it and around the
        storm in the middle.
      </p>
      <p>
        The latitudes, winds and drift are measured.{' '}
        {tdb < HEXAGON_FOUND
          ? 'The first pictures of the hexagon are those of the Voyagers from 1980 and 1981, so it is assumed for this date. '
          : 'Where its corners point is known best from 2008 to 2020. '}
        Inside it turned from bluish to golden between 2012 and 2016. Its colour in other seasons is
        assumed, and the single clouds are invented.
      </p>
    </>
  );
}

const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
const REGIONS = {
  A: 'in southern spring',
  B: 'around the shrinking southern polar cap, from just before southern summer on',
  C: 'in southern summer',
} as const;

function Dust({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  const { global, regional } = marsDustAt(tdb);
  const ls = marsSolarLongitude(tdb);
  const day = global ? tdb - global.start : 0;
  const facts: Fact[] = [
    ['Mars year', String(marsYear(tdb))],
    ['Season in the south', SEASONS[(Math.floor(ls / 90) + 2) % 4]],
    [
      'Dust storm',
      global
        ? day < 0
          ? 'About to begin'
          : `Global, day ${Math.floor(day) + 1}`
        : regional
          ? 'Regional'
          : 'None',
    ],
    global !== null && ['Began in', global.place],
    global !== null && ['Thickest dust', `Optical depth ${global.depth}`],
  ];
  return (
    <>
      <Facts facts={facts} />
      {global ? (
        <p>
          This storm is real.{' '}
          {global.followed
            ? 'The dust spreads the way spacecraft saw it, roughly from day to day.'
            : 'When it began is on record. Its way over the planet is not in this app, so it spreads here like the storms of 2001 and 2018.'}{' '}
          At an optical depth of 1 a bit over a third of the direct sunlight gets through, and at 5
          less than one percent. The {global.depth} here is {global.depthFrom}. In 1971 only Olympus
          Mons and the three Tharsis volcanoes stood out of the dust.
        </p>
      ) : regional ? (
        <p>
          Storms like this one come {REGIONS[regional.id]}, in most Mars years. Their season and
          size are typical, but the place and the day are examples.
        </p>
      ) : (
        <p>
          Large dust storms come mostly in southern spring and summer, when Mars is closest to the
          Sun. Every three to four Mars years, on average, one of them grows around the whole
          planet. The last on record here was in 2018, and nobody can predict the next for certain.
        </p>
      )}
      {(global || regional) && <p>The single billows of dust are invented.</p>}
      <StormList />
    </>
  );
}

/** The latest first. Each one sets the date. */
function StormList() {
  const simulation = useSimulation();
  const weatherId = useSettings((state) => state.weatherId);
  return (
    <section>
      <h4>{globalStorms.length} global dust storms</h4>
      <MomentList
        moments={weatherOf('mars')
          .map((view, i) => {
            const { title, start, place } = globalStorms[i];
            return {
              id: view.id,
              title,
              detail: `${format.date(start)}, from ${place}`,
              current: view.id === weatherId,
              go: () => visitWeather(simulation, view),
            };
          })
          .reverse()}
      />
    </section>
  );
}
