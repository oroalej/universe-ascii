import { HEIGHT_FACTOR } from '@/app/galaxy.ts';
import { setMotionFrame } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { length } from '@/core/math/vec3.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';
import { SUN_PATH_MYR } from '@/core/galaxy/sunPath.ts';
import { useSettings } from '@/state/settings.ts';
import { Chapter } from '@/ui/Card.tsx';
import * as format from '@/ui/format.ts';

function TrueLength({ label }: { label: string }) {
  const { trueLength, setTrueLength } = useSettings();
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={trueLength}
        onChange={(event) => setTrueLength(event.target.checked)}
      />
      <span className="mark" aria-hidden="true" />
      {label}
    </label>
  );
}

/** How the paths through space are drawn, while they are shown. */
export function MotionSection({ simulation }: { simulation: Simulation }) {
  const motion = useSettings((state) => state.motion);
  const { paths } = simulation;
  if (!paths) return null;
  const { subject, velocity, frame, shortening, spanDays } = paths;
  const name = bodyById(typeof subject === 'object' ? subject.system : 'sun')?.name;
  return (
    <Chapter id={subject === 'wobble' ? 'wobble' : 'paths'} title="Paths through space">
      <p>
        {name} moves at {format.speed(length(velocity))} relative to {frame.relativeTo}.{' '}
        {shortening < 0.95
          ? `That way forward is drawn ${format.rough(1 / shortening)} times shorter than it is, so that you can see the curves. The orbits themselves are to scale.`
          : 'Everything is drawn at its real length. The curves are still there, but so stretched that they can look straight.'}{' '}
        Trails cover {format.roughDuration(spanDays)}.
      </p>
      <TrueLength label="Real length" />
      <details>
        <summary>Measured against</summary>
        {motionFrames.map(({ id, name: label, speed }) => (
          <label key={id} className="check">
            <input
              type="radio"
              name="motion"
              checked={motion === id}
              onChange={() => setMotionFrame(simulation, id)}
            />
            <span className="mark" aria-hidden="true" />
            {label}
            <span className="muted">{Math.round(speed)} km/s</span>
          </label>
        ))}
        <p className="note">Source: {frame.source}.</p>
      </details>
    </Chapter>
  );
}

/** How the Sun's path around the Galaxy is drawn. */
export function GalacticPathNote() {
  const trueLength = useSettings((state) => state.trueLength);
  return (
    <>
      <p>
        The yellow line shows the last {SUN_PATH_MYR} million years, about two laps. The bar and the
        arms pull the Sun off its course, so it is not the perfect circle that the dots draw.{' '}
        {trueLength
          ? 'Its way up and down is at its real height, about 1% of its distance from the centre.'
          : `Its way up and down is drawn ${HEIGHT_FACTOR} times higher than it is.`}
      </p>
      <TrueLength label="Real height" />
    </>
  );
}
