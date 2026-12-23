import {
  enceladusActivity,
  enceladusAnomaly,
  isActiveMoon,
  tritonSunLatitude,
} from '@/app/plumes.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG } from '@/core/constants.ts';
import { launchSpeed, pullOf } from '@/core/plumes/ballistics.ts';
import { geysers } from '@/core/plumes/enceladus.ts';
import { activePlumes, hotSpots, isPlumeRecord } from '@/core/plumes/io.ts';
import { CLOUD_KM, COLUMN_KM, tritonState } from '@/core/plumes/triton.ts';
import { Chapter } from '@/ui/Card.tsx';
import { Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

/** What a moon throws up, and how much of that is known. */
export function PlumeSection({ simulation, id }: { simulation: Simulation; id: string }) {
  if (!isActiveMoon(id) || Number.isNaN(simulation.snapshot.tdb)) return null;
  if (id === 'io') return <Volcanoes tdb={simulation.snapshot.tdb} />;
  if (id === 'enceladus') return <IceGeysers simulation={simulation} />;
  return <DarkGeysers simulation={simulation} />;
}

function Volcanoes({ tdb }: { tdb: number }) {
  const active = activePlumes(tdb);
  const [tallest] = active;
  const recorded = isPlumeRecord(tdb);
  return (
    <Chapter id="plumes" title="Volcanoes">
      <Facts
        facts={[
          ['Plumes', `${active.length} active${recorded ? '' : ', as an example'}`],
          tallest && ['Tallest', `${tallest.plume.name}, ${format.rough(tallest.height)} km high`],
          tallest && [
            'Leaves the vent at',
            format.speed(launchSpeed(pullOf(bodyById('io')!), tallest.height)),
          ],
          ['Hot spots', `${hotSpots.length}, up to 200 km wide`],
        ]}
      />
      <p>
        {recorded
          ? 'These are plumes that a spacecraft saw on this date.'
          : 'Nobody watches Io all the time. Each plume here is real, and its place, height and width were measured, but whether it is active on this date is an example. Voyager 1 in March 1979 and New Horizons in March 2007 saw the real ones: find them in Events, under “Past”.'}
      </p>
      <p>
        The tides of Jupiter knead Io until its rock melts. Most plumes are frost of sulphur dioxide
        that lava boils away. The giants, such as Pele and Tvashtar, are gas from the lava itself.
        Without air the grains fly like stones, and fall in a ring around the vent.
      </p>
      <p>
        The glowing spots are all those that two large telescopes found from 2013 to 2018. They
        shine in infrared, so the colours are made up, and so are the threads in the plumes. Small
        ones flare up on made-up dates.
      </p>
    </Chapter>
  );
}

function IceGeysers({ simulation }: { simulation: Simulation }) {
  const travelled = enceladusAnomaly(simulation) / DEG;
  const toFar = (180 - travelled + 360) % 360;
  return (
    <Chapter id="plumes" title="Geysers">
      <Facts
        facts={[
          ['Mapped', `${geysers.length}, along four cracks`],
          ['Output now', `${Math.round(enceladusActivity(simulation) * 100)}% of the most`],
          ['Strongest', `in ${format.rough((toFar / 360) * 32.9)} hours`],
        ]}
      />
      <p>
        Water from an ocean under the ice sprays out of the “tiger stripes” at the south pole. Each
        geyser stands where Cassini’s cameras found it and leans the way it was measured. Most of
        the ice falls back as snow. The rest makes Saturn’s E ring.
      </p>
      <p>
        Saturn’s tides squeeze the cracks. On the far side of the orbit the spray is three to four
        times as bright as on the near side. Slower changes over the years are left out. The spray
        is drawn brighter than it is and changes less than it should, so that it can always be seen.
        How bright each jet is compared with the others is invented.
      </p>
    </Chapter>
  );
}

const DARK_STATES = {
  seen: 'Voyager 2 saw these two in August 1989, on the only visit so far.',
  possible:
    'Nobody has been here since Voyager 2 in 1989, so it is not known whether they are active on this date. They are drawn as an example.',
  unlikely:
    'If sunlight drives them, as many think, they need summer in the south. On this date the Sun stands too far north, so they are not drawn.',
};

function DarkGeysers({ simulation }: { simulation: Simulation }) {
  const latitude = tritonSunLatitude(simulation);
  const state = tritonState(simulation.snapshot.tdb, latitude);
  return (
    <Chapter id="plumes" title="Geysers">
      <Facts
        facts={[
          ['Known for certain', 'Mahilani and Hili'],
          ['Columns', `${COLUMN_KM.height} km high`],
          ['Clouds', `Over ${CLOUD_KM - 50} km long, to the west`],
          [
            'Sun overhead at',
            `${Math.abs(latitude).toFixed(0)}° ${latitude < 0 ? 'south' : 'north'}`,
          ],
        ]}
      />
      <p>{DARK_STATES[state]}</p>
      <p>
        Gas breaks through the nitrogen ice and carries dark dust up. At 8 km the thin wind takes it
        along. The size of the clouds and the speed of the wind are measured, their wisps are
        invented.
      </p>
    </Chapter>
  );
}
