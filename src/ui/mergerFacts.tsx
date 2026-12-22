import { useState } from 'react';
import {
  ARM_CHANGE,
  FIRST_WAVE,
  lapRate,
  LENGTH_KM,
  MERGER,
  pairAt,
  PLANCK_POWER,
  powerAt,
  radiatedUntil,
  signalAt,
  speedAt,
  TIME_SECONDS,
  TOTAL_MASS,
  TRAVEL_GYR,
  waveHertz,
} from '@/core/gravity/firstWave.ts';
import { useSettings } from '@/state/settings.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { Panel } from '@/ui/Panel.tsx';
import { useLive } from '@/ui/useLive.ts';
import { playWave } from '@/ui/waveSound.ts';

const SOURCES = [
  'Discovery, time and strength: Abbott et al. 2016, Phys. Rev. Lett. 116, 061102',
  'Masses, spin, energy, distance and place on the sky: GWTC-1, Phys. Rev. X 9, 031040',
  'Way of the holes and shape of the wave: SEOBNRv4, Bohé et al. 2017, Phys. Rev. D 95, 044028, computed with LALSuite',
  'Tilt of the orbit: Abbott et al. 2016, Phys. Rev. Lett. 116, 241102',
  'Gas around this pair: Khan et al. 2018, Phys. Rev. D 97, 044036',
  'Glow of such gas, and its two colours: NASA Goddard, Schnittman and Powell 2021, svs.gsfc.nasa.gov/13831',
  'Space as a sheet: LIGO and SXS 2016, “Warped Space and Time Around Colliding Black Holes”',
  'Search for light: Connaughton et al. 2016, ApJL 826, L6; Savchenko et al. 2016, ApJL 820, L36',
  'How such a pair would look: Bohn et al. 2015, Class. Quantum Grav. 32, 065002',
  'Comparison with the light of the universe: LIGO press release, 11 February 2016',
  'Travel time: Planck 2018 cosmology, A&A 641, A6',
];

const [heavier, lighter] = FIRST_WAVE.masses;
/** Width of the point of no return of a hole that does not spin, km. */
const widthOf = (suns: number): number => (4 * LENGTH_KM * suns) / TOTAL_MASS;
const finalWidth =
  (widthOf(FIRST_WAVE.finalMass) / 2) * (1 + Math.sqrt(1 - FIRST_WAVE.finalSpin ** 2));
const km = (value: number): string => `${format.rough(value)} km`;
/** The wave is too weak to matter below this share of its peak power. */
const QUIET = 1e-4;

/** Two black holes that collide: what happens now, what was measured, and what is not known. */
export function MergerInspector({ onClose }: { onClose: () => void }) {
  const { mergerTime } = useLive();
  const { seconds } = mergerTime;
  return (
    <Panel title="The first gravitational wave" side="right" onClose={onClose}>
      <p className="muted">GW150914, 14 September 2015</p>
      <p>
        Two black holes circle each other faster and faster until they are one. The crash shakes
        space itself. After {format.number(TRAVEL_GYR).slice(0, 3)} billion years that shaking
        reached the Earth, and two LIGO detectors in the United States felt it. It was the first
        time ever, and earned the 2017 Nobel Prize in Physics.
      </p>
      <Signal seconds={seconds} />
      <Facts title="At this moment" facts={liveFacts(mergerTime.time)} />
      <section>
        <h3>What you see</h3>
        <p>
          <strong>Close by:</strong> black holes give off no light. They show as dark discs, because
          they swallow the light behind them and bend what passes by. Gas that falls towards them
          glows, orange around the heavier hole and blue around the lighter one. The side that comes
          towards you is brighter. The arcs around each disc are the far side of the gas and the
          other hole, seen around the corner.
        </p>
        <GasSwitch />
        <p>
          <strong>From further out:</strong> space itself, drawn as a flat sheet. The funnel is
          where time runs slowly, and it almost stops at the edge of a hole. The ripples are the
          waves: space is stretched where it is <span className="wave-stretch">pink</span> and
          squeezed where it is <span className="wave-squeeze">blue</span>, along the line to the
          middle. They rush outwards at the speed of light.
        </p>
        <p className="muted">
          Time slows down towards the crash, or the last laps would be over in a blink. The camera
          moves by itself until you turn or zoom it.
        </p>
      </section>
      <Facts
        title="The collision"
        facts={[
          ['Before', `${heavier} and ${lighter} Suns`],
          ['After', `${FIRST_WAVE.finalMass} Suns`],
          ['Turned into waves', `${FIRST_WAVE.radiated} Suns`],
          ['Width before', `${km(widthOf(heavier))} and ${km(widthOf(lighter))}`],
          ['Width after', km(finalWidth)],
          ['Distance', `about ${format.number(TRAVEL_GYR).slice(0, 3)} billion light-years`],
        ]}
      />
      <p>
        For a moment the waves carried {format.scientific(FIRST_WAVE.peakPower)} watts, about 50
        times the light of everything we can see in the universe. Here on Earth they changed each 4
        km arm of the detectors by 1/{Math.round(1 / ARM_CHANGE / 10) * 10} of the width of a
        proton.
      </p>
      <section>
        <h3>What is real here</h3>
        <p>
          Measured: the masses, to about 10%, the final spin and the wave. The way of the holes
          comes from a model fitted to supercomputer solutions of Einstein’s equations. Added up,
          its waves carry the energy that was measured.
        </p>
        <p>
          Simplified: each hole bends light as it would alone, and the two effects are added. The
          picture stands still while light crosses it, and the spin of the new hole is left out,
          which would shift its shadow a little. The melting and wobbling at the end is a sketch at
          the right pace.
        </p>
        <p>
          Assumed: the gas. Nobody knows if there was any, and no light from the crash was
          confirmed. Its ring, streams and jets follow a computer simulation of this very pair, but
          the lumps are examples and the colours are chosen. Without gas there is nothing to see but
          bent starlight.
        </p>
        <p>
          Not to scale: the height of the waves and the depth of the funnel. The waves really fade
          faster on their way out. A flat sheet also leaves out one of the three directions of
          space.
        </p>
        <p>
          Not known: in which galaxy it happened, and how the orbit was tilted. The stars and the
          Milky Way behind it are our own sky and examples, so that there is light to bend.
        </p>
        <details>
          <summary>Sources</summary>
          <ul className="sources">
            {SOURCES.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      </section>
    </Panel>
  );
}

function GasSwitch() {
  const { gas, setGas } = useSettings();
  return (
    <label className="check">
      <input type="checkbox" checked={gas} onChange={(event) => setGas(event.target.checked)} />
      <span className="mark" aria-hidden="true" />
      Glowing gas
    </label>
  );
}

function liveFacts(time: number): Fact[] {
  const one = time > MERGER;
  const power = powerAt(time) * PLANCK_POWER;
  const loud = power > QUIET * FIRST_WAVE.peakPower;
  return [
    ['Apart', one ? 'One hole' : km(pairAt(time).distance * LENGTH_KM)],
    !one && ['Laps', `${format.rough(lapRate(time) / TIME_SECONDS)} per second`],
    !one && ['Speed', `${Math.round(speedAt(time) * 100)}% of light`],
    ['Waves', loud ? `${Math.round(waveHertz(time))} per second` : 'Gone quiet'],
    ['Turned into waves', `${radiatedUntil(time).toFixed(2)} Suns`],
  ];
}

const CHART = { width: 280, height: 84, from: -0.2, to: 0.05 };
const chartX = (seconds: number): number =>
  ((seconds - CHART.from) / (CHART.to - CHART.from)) * CHART.width;
const CURVE = Array.from({ length: 561 }, (_, i) => {
  const seconds = CHART.from + ((CHART.to - CHART.from) * i) / 560;
  const y = CHART.height / 2 - signalAt(seconds / TIME_SECONDS) * (CHART.height / 2 - 4);
  return `${chartX(seconds).toFixed(1)},${y.toFixed(1)}`;
}).join(' ');

/** The wave at the detectors, with a line at the moment in view, and its sound. */
function Signal({ seconds }: { seconds: number }) {
  const [silent, setSilent] = useState(false);
  const at = chartX(seconds);
  return (
    <section>
      <h3>The signal</h3>
      <svg
        className="wave-chart"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label="The wave gets faster and stronger until the crash, and then dies away."
      >
        <line x1="0" x2={CHART.width} y1={CHART.height / 2} y2={CHART.height / 2} />
        <polyline points={CURVE} />
        {at >= 0 && at <= CHART.width && (
          <line className="wave-now" x1={at} x2={at} y1="0" y2={CHART.height} />
        )}
      </svg>
      <p className="muted">A quarter of a second, as calculated for the detectors.</p>
      <div className="button-row">
        <button
          type="button"
          className="button"
          onClick={() => {
            playWave().then(
              () => setSilent(false),
              () => setSilent(true),
            );
          }}
        >
          Hear it
        </button>
      </div>
      <p>
        {silent
          ? 'This browser did not play the sound.'
          : 'First at its real pitch, a low thump that needs good speakers, then higher.'}
      </p>
    </section>
  );
}
