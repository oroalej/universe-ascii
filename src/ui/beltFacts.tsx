import { visitBelts } from '@/app/actions.ts';
import { driftsEast, EXAMPLES, exampleTimes, hasBelts } from '@/app/radiation.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { STORM_2003, STORM_2012, STORM_2024 } from '@/core/physics/earthBelts.ts';
import type { BeltPlanet } from '@/core/physics/radiationBelts.ts';
import { offsetDipole } from '@/core/physics/radiationBelts.ts';
import { harmonicsOf, modelRadius } from '@/core/physics/planetFields.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { length } from '@/core/math/vec3.ts';
import { useSettings } from '@/state/settings.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';

/** What was found, and what is only estimated. */
const NOTES: Record<BeltPlanet, readonly string[]> = {
  earth: [
    'The inner belt holds mostly fast protons. Cosmic rays hit the air and knock out neutrons, and some of those fall apart into protons on their way out. The outer belt holds mostly fast electrons, and it swells, shrinks and moves with the storms from the Sun. In the gap between them, radio waves throw the electrons into the air.',
    'The green dashes mark the edge of the thin, cold gas that turns with the Earth. The waves that empty the gap live inside it. After a quiet day it lies more than 4 radii out, and a great storm strips it down to 2 or less. The very fastest electrons, above 5 MeV, hardly ever get closer than 2.8 radii.',
    'The magnet inside the Earth is not in the middle. It sits about 600 km off, towards the western Pacific. So the inner belt comes closest to the ground over South America and the South Atlantic. The orange patch there shows the protons that a satellite meets 500 km up. The Hubble telescope does not use its sensitive ultraviolet detectors while it passes through.',
    'The protons and the usual shape come from two models by NASA, AP-8 and AE-8, for protons above 10 MeV and electrons above 1 MeV. A published model for storms moves the electrons, fed with the activity that observatories measured every three hours. It can be off by a factor of ten on a single day. NASA’s models also have fast electrons in the inner belt. The Van Allen Probes hardly ever found any there, so they are left out.',
  ],
  jupiter: [
    'No planet has stronger belts. Electrons close to Jupiter circle its field lines at nearly the speed of light and glow in radio light, which radio telescopes on the Earth can see. Here that light is pink. How bright it is follows from the number of electrons and the strength of the field.',
    'The main ring takes ions away, and there are far fewer around the orbit of Io. That is why the ions come in several belts. Their heaviest ones, oxygen and sulphur, come from the volcanoes of Io.',
    'Turned with Jupiter, the particles drift only slowly: it takes hours to days for a turn. Mostly you see them turn with the planet, which takes ten hours.',
  ],
  saturn: [
    'The rings swallow every particle that crosses them, so there is nothing where they are. The moons sweep the ions out of their orbits as well, and cut the ion belt into slices. Electrons drift past the moons more easily.',
    'In 2017 Cassini dived between Saturn and its rings, and found one more belt of protons in the narrow space there.',
  ],
  uranus: [
    'Only Voyager 2 was ever here, on 24 January 1986, and it met the belts no closer than 4.7 radii. Further in, nothing was measured, so the belts fade out there in the picture.',
    'There are many fast electrons and few protons. The moons Miranda, Ariel and Umbriel take some of them away.',
    'The magnet inside is tilted by 59° and sits a third of a radius off the middle. So the belts tumble as Uranus turns.',
  ],
  neptune: [
    'Only Voyager 2 was ever here, on 25 August 1989. It found belts of electrons with few ions, which are strongest near 7 radii. Closer in, moons and rings take the particles away, and the large moon Triton shapes the outer edge.',
    'The magnet inside is tilted by 47° and sits half a radius off the middle. So the belts tumble as Neptune turns.',
  ],
};

const SOURCES: Record<BeltPlanet, readonly string[]> = {
  earth: [
    'AE-8 (Vette 1991) and AP-8 (Sawyer & Vette 1976), NASA NSSDC, through IRBEM',
    'Electrons in storms: Shprits et al. 2005, Ann. Geophys. 23, 1467; Brautigam & Albert 2000, JGR 105, 291; Carpenter & Anderson 1992, JGR 97, 1097',
    'Activity: Kp index, GFZ Potsdam',
    'Extra belts: Baker et al. 2004, Nature 432, 878; Baker et al. 2013, Science 340, 186; Li et al. 2025, JGR Space Physics 130',
    'Edge of the fastest electrons: Baker et al. 2014, Nature 515, 531',
    'Few fast electrons in the inner belt: Fennell et al. 2015, GRL 42, 1283; NASA 2017',
    'South Atlantic Anomaly: SPENVIS; Wikipedia, South Atlantic Anomaly',
  ],
  jupiter: [
    'Roussos & Kollmann 2021, The Radiation Belts of Jupiter and Saturn, AGU Geophysical Monograph 259',
    'Radio light: Bolton et al. 2002, Nature 415, 987',
  ],
  saturn: [
    'Roussos & Kollmann 2021, The Radiation Belts of Jupiter and Saturn, AGU Geophysical Monograph 259',
    'Belt inside the rings: Roussos et al. 2018, Science 362, eaat1962',
  ],
  uranus: [
    'Stone et al. 1986, Science 233, 93',
    'Selesnick & Stone 1991, JGR 96, 5651; Cooper & Stone 1991, JGR 96, 7803',
  ],
  neptune: ['Stone et al. 1989, Science 246, 1489', 'Krimigis et al. 1989, Science 246, 1483'],
};
const FOR_ALL = [
  'Drift and swing: Walt 1994, Introduction to Geomagnetically Trapped Radiation',
  'Middle of the magnet: Fraser-Smith 1987, Rev. Geophys. 25, 1, with the field models of this app',
];

/** Storms after which the Earth had one more belt for a while. */
const STORMS = [
  {
    id: '2003',
    title: 'October 2003',
    detail: 'The gap fills up with electrons, and stays intense for about two weeks.',
    date: STORM_2003 - 1,
  },
  {
    id: '2012',
    title: 'September 2012',
    detail:
      'The Van Allen Probes, only days in space, find a third belt. A shock wave from the Sun wipes it out after four weeks.',
    date: STORM_2012 - 1,
  },
  {
    id: '2024',
    title: 'May 2024',
    detail:
      'A small satellite finds a belt of electrons in the gap that lasts for three months, and one of protons that lasts longer.',
    date: STORM_2024 - 0.5,
  },
];
/** Six hours a second, to see days of a storm. */
const STORM_RATE = 21_600;

const ENERGY = (mev: number) => `${mev} MeV`;

/** Such as "14 minutes". */
const turn = (minutes: number): string =>
  minutes < 100 ? `${format.rough(minutes)} minutes` : format.roughDuration(minutes / 1440);

function motionFacts(id: BeltPlanet, tdb: number): Fact[] {
  return EXAMPLES[id].map((example) => {
    const { around } = exampleTimes(id, example, tdb);
    const name = example.kind === 'ions' ? 'Protons' : 'Electrons';
    const way = driftsEast(id, example.kind) ? 'eastwards' : 'westwards';
    return [
      `${name}, ${ENERGY(example.energy)}`,
      `Once around in ${turn(around)}, ${way}, at ${example.l} radii`,
    ];
  });
}

function earthFacts({ radiation, snapshot, aurora }: Simulation): Fact[] {
  const { earth } = radiation;
  if (!earth || !aurora.data) return [];
  const { tdb } = snapshot;
  earth.moveTo(tdb);
  const { l, flux } = earth.outerPeak(tdb);
  const { kp, measuredOn } = radiation.storminessAt(tdb);
  const known = Math.abs(measuredOn - tdb) < 1;
  return [
    ['Most protons', 'At 1.7 radii, 4,500 km above the equator'],
    ['Most electrons', `At ${l.toFixed(1)} radii on this date`],
    ['Electrons there', `${format.rough(10 ** flux)} through every cm² per second`],
    [
      'Magnetic activity',
      `Kp ${kp.toFixed(0)}, ${known ? 'measured' : `example from ${format.date(measuredOn)}`}`,
    ],
  ];
}

/** Belts of particles that are trapped in the magnetic field of a planet. */
export function BeltSection({ simulation, id }: { simulation: Simulation; id: string }) {
  const inView = useSettings((settings) => settings.belts);
  if (!hasBelts(id)) return null;
  const { tdb } = simulation.snapshot;
  if (id === 'earth') simulation.radiation.load();
  const name = id === 'earth' ? 'the Earth' : bodyById(id)!.name;
  const { center } = offsetDipole(harmonicsOf(id, 2000 + tdb / DAYS_PER_JULIAN_YEAR));
  const [ions, electrons] = EXAMPLES[id].map((one) => exampleTimes(id, one, tdb));
  const slowed = electrons.around * 60 < 11 * simulation.clock.rate;
  return (
    <Chapter id="belts" title="Radiation belts">
      <Facts
        facts={[
          ...(id === 'earth' ? earthFacts(simulation) : []),
          ...motionFacts(id, tdb),
          ['Middle of the magnet', `${format.distance(length(center) * modelRadius(id))} off`],
        ]}
      />
      <p>
        The magnetic field of {name} is a trap for fast particles. They circle around its lines,
        swing from pole to pole and back, and drift around the planet, ions one way and electrons
        the other. Here the belts are cut open towards you. Orange shows ions and blue shows
        electrons{id !== 'earth' && ', each on its own side, because they fill the same space'}. The
        lighter the colour, the more there are, and each thin line on the cut is a step of about
        three times more or fewer. The marks along the equator count radii of the planet.
      </p>
      {NOTES[id].map((text) => (
        <p key={text}>{text}</p>
      ))}
      {id === 'earth' && (
        <section>
          <h4>Storms that made one more belt</h4>
          <MomentList
            moments={STORMS.map(({ date, ...storm }) => ({
              ...storm,
              go: () => visitBelts(simulation, 'earth', { date, rate: STORM_RATE }),
            }))}
          />
        </section>
      )}
      {id !== 'earth' && (
        <p className="muted">
          Where the belts and their gaps are was measured. How strong they are compared with each
          other is an estimate, and they stay as they are because nobody could watch them for long.
        </p>
      )}
      {inView && (
        <p className="muted">
          The clouds that drift around are made up, and only show the motion: the further out, the
          faster, so that each is drawn out into a spiral before a new one takes its place. The two
          spirals are examples of single particles. A swing really takes{' '}
          {Math.min(ions.swing, electrons.swing).toFixed(1)} to{' '}
          {Math.max(ions.swing, electrons.swing).toFixed(1)} seconds and is shown slower
          {slowed && ', and so is the drift at this speed of the clock'}. Their circles are drawn
          much wider than they are.
          {id === 'earth' &&
            ' How strong the three extra belts were is an estimate. Dates without a measurement use the activity of the same time one or more solar cycles of 11 years away, as an example.'}
        </p>
      )}
      <Sources sources={[...SOURCES[id], ...FOR_ALL]} />
    </Chapter>
  );
}
