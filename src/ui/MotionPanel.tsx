import { followPaths, type PathTarget, setMotionFrame, stopMotion } from '@/app/actions.ts';
import { HEIGHT_FACTOR } from '@/app/galaxy.ts';
import { outerMoon } from '@/app/paths.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { length } from '@/core/math/vec3.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';
import { SUN_PATH_MYR } from '@/scene/galaxyMarks.ts';
import { useSettings } from '@/state/settings.ts';
import { Panel } from '@/ui/Panel.tsx';
import * as format from '@/ui/format.ts';
import { useLive } from '@/ui/useLive.ts';

const SYSTEMS = bodies.filter((body) => outerMoon(body.id) !== null);

const sameTarget = (a: PathTarget | null, b: PathTarget): boolean =>
  typeof a === 'object' && typeof b === 'object' ? a?.system === b.system : a === b;

/** Chooses whose path to follow through space, and says how it is drawn. */
export function MotionPanel({ onClose }: { onClose: () => void }) {
  const simulation = useLive();
  const { motion, trueLength, galaxy, setTrueLength } = useSettings();
  const { paths } = simulation;
  const current: PathTarget | null = galaxy ? 'galaxy' : (paths?.subject ?? null);

  const choice = (target: PathTarget, label: string, detail: string) => (
    <li key={label}>
      <button
        type="button"
        className="moment"
        aria-pressed={sameTarget(current, target)}
        onClick={() => followPaths(simulation, target)}
      >
        <span>{label}</span>
        <span className="muted">{detail}</span>
      </button>
    </li>
  );

  return (
    <Panel title="Motion" side="left" onClose={onClose}>
      <section>
        <h3>Follow the paths of</h3>
        <ul className="moment-list">
          {choice('planets', 'Planets, asteroids and comets', 'They coil around the moving Sun.')}
          {choice('wobble', 'The Sun, up close', 'The planets pull it around in small loops.')}
          {choice('galaxy', 'The Sun around the Galaxy', 'One lap takes about 220 million years.')}
        </ul>
      </section>
      <section>
        <h3>Follow the moons of</h3>
        <div className="button-row">
          {SYSTEMS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              className="button"
              aria-pressed={sameTarget(current, { system: id })}
              onClick={() => followPaths(simulation, { system: id })}
            >
              {name}
            </button>
          ))}
        </div>
      </section>

      {galaxy && (
        <section>
          <label className="check">
            <input
              type="checkbox"
              checked={trueLength}
              onChange={(event) => setTrueLength(event.target.checked)}
            />
            <span className="mark" aria-hidden="true" />
            Real height
          </label>
          <p className="note">
            The yellow line is the Sun’s path over the last {SUN_PATH_MYR} million years, about two
            laps. It is no circle: the Sun swings in and out, and the bar and the arms pull it off
            its course. The dotted line is a perfect circle, to compare.{' '}
            {trueLength
              ? 'Its way up and down is drawn at its real height, about 1% of its distance from the centre.'
              : `Its way up and down is drawn ${HEIGHT_FACTOR} times higher than it is, so that you can see it from the side.`}
          </p>
        </section>
      )}

      {paths && (
        <>
          <fieldset>
            <legend>Measured against</legend>
            {motionFrames.map(({ id, name, speed }) => (
              <label key={id} className="check">
                <input
                  type="radio"
                  name="motion"
                  checked={motion === id}
                  onChange={() => setMotionFrame(simulation, id)}
                />
                <span className="mark" aria-hidden="true" />
                {name}
                <span className="muted">{Math.round(speed)} km/s</span>
              </label>
            ))}
          </fieldset>
          <section>
            <label className="check">
              <input
                type="checkbox"
                checked={trueLength}
                onChange={(event) => setTrueLength(event.target.checked)}
              />
              <span className="mark" aria-hidden="true" />
              Real length
            </label>
            <p className="note">
              {bodyById(typeof paths.subject === 'object' ? paths.subject.system : 'sun')?.name}{' '}
              moves at {format.speed(length(paths.velocity))} relative to {paths.frame.relativeTo}.{' '}
              {paths.shortening < 0.95
                ? `That way forward is drawn ${format.rough(1 / paths.shortening)} times shorter than it is, so that you can see the curves. The orbits themselves are to scale.`
                : 'Everything is drawn at its real length. The curves are still there, but so stretched that they can look straight.'}{' '}
              Trails cover {format.roughDuration(paths.spanDays)}. Source for the speed:{' '}
              {paths.frame.source}.
            </p>
          </section>
        </>
      )}

      {current !== null && (
        <div className="button-row">
          <button type="button" className="button" onClick={() => stopMotion(simulation)}>
            Back to still orbits
          </button>
        </div>
      )}
    </Panel>
  );
}
