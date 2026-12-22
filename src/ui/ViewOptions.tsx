import { showMotion } from '@/app/actions.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { useSettings, FONT_SIZES, type ToggleId } from '@/state/settings.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';
import { Panel } from '@/ui/Panel.tsx';
import * as format from '@/ui/format.ts';

const TOGGLES: readonly { id: ToggleId; label: string }[] = [
  { id: 'orbits', label: 'Orbits' },
  { id: 'labels', label: 'Names' },
  { id: 'asteroids', label: 'Asteroids' },
  { id: 'constellations', label: 'Constellation lines' },
  { id: 'milkyWay', label: 'Milky Way' },
  { id: 'clouds', label: 'Clouds on Earth' },
  { id: 'strongColors', label: 'Stronger colours' },
  { id: 'largeBodies', label: 'Enlarge small bodies' },
];

interface ViewOptionsProps {
  onClose: () => void;
  onCopyFrame: () => void;
  onCopyLink: () => void;
  onHide: () => void;
}

export function ViewOptions({ onClose, onCopyFrame, onCopyLink, onHide }: ViewOptionsProps) {
  const simulation = useSimulation();
  const { toggles, toggle, motion, fontPx, setFontPx } = useSettings();
  const frame = motionFrames.find((f) => f.id === motion);

  return (
    <Panel title="View" side="left" onClose={onClose}>
      <fieldset>
        <legend>Show</legend>
        {TOGGLES.map(({ id, label }) => (
          <label key={id} className="check">
            <input type="checkbox" checked={toggles[id]} onChange={() => toggle(id)} />
            <span className="mark" aria-hidden="true" />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Motion through space, measured against</legend>
        <label className="check">
          <input
            type="radio"
            name="motion"
            checked={motion === null}
            onChange={() => showMotion(simulation, null)}
          />
          <span className="mark" aria-hidden="true" />
          Off (Sun stays put)
        </label>
        {motionFrames.map(({ id, name, speed }) => (
          <label key={id} className="check">
            <input
              type="radio"
              name="motion"
              checked={motion === id}
              onChange={() => showMotion(simulation, id)}
            />
            <span className="mark" aria-hidden="true" />
            {name}
            <span className="muted">{Math.round(speed)} km/s</span>
          </label>
        ))}
        {frame && (
          <p className="note">
            The solar system moves at {format.speed(frame.speed)} relative to {frame.relativeTo}.
            Trails show the real path, not stretched or squeezed. Source: {frame.source}.
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>Character size</legend>
        <div className="button-row">
          {FONT_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className="button"
              aria-pressed={fontPx === size}
              onClick={() => setFontPx(size)}
            >
              {size}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="button-row">
        <button type="button" className="button" onClick={onCopyFrame}>
          Copy as text
        </button>
        <button type="button" className="button" onClick={onCopyLink}>
          Copy link
        </button>
        <button type="button" className="button" onClick={onHide}>
          Hide controls
        </button>
      </div>

      <details>
        <summary>Keyboard shortcuts</summary>
        <dl className="facts">
          <Shortcut keys="Space" action="Play or pause" />
          <Shortcut keys=", ." action="Slower, faster" />
          <Shortcut keys="R" action="Reverse time" />
          <Shortcut keys="N" action="Jump to now" />
          <Shortcut keys="1 2 3" action="Inner, outer, Earth" />
          <Shortcut keys="O L A" action="Orbits, names, asteroids" />
          <Shortcut keys="+ − arrows" action="Move the camera" />
          <Shortcut keys="H" action="Hide controls" />
        </dl>
      </details>

      <p className="note">
        <a href={`${import.meta.env.BASE_URL}credits.html`}>Data, images and licences</a>
      </p>
    </Panel>
  );
}

function Shortcut({ keys, action }: { keys: string; action: string }) {
  return (
    <div>
      <dt>{keys}</dt>
      <dd>{action}</dd>
    </div>
  );
}
